import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import type { DealmakerRow, DealmakerTransaction } from '@/types/dealmakers'

export const revalidate = 0

const ALLOWED_TYPES = ['M&A', 'Financiamientos', 'Emisiones'] as const

const LATAM_PRIORITY = [
  'México',
  'Brasil',
  'Chile',
  'Colombia',
  'Perú',
  'Argentina',
  'Costa Rica',
  'Ecuador',
  'Uruguay',
  'Guatemala',
  'Panamá',
  'República Dominicana',
  'Venezuela',
  'Bolivia',
  'Paraguay',
  'El Salvador',
  'Honduras',
  'Nicaragua',
]

function normalizeKey(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function splitFirmBase(fullName: string): string {
  const clean = fullName.trim()
  const idx = clean.indexOf(' - ')
  return idx > 0 ? clean.slice(0, idx).trim() : clean
}

function getEffectiveDate(tx: { dateClosed: Date | null; dateAnnounced: Date | null }): Date | null {
  return tx.dateClosed || tx.dateAnnounced
}

export async function GET(request: Request) {
  try {
    // Strict Admin-Only RBAC (hidden and blocked for SaaS, Trial, and Legacy end-users)
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const dbUser = await prisma.user.findUnique({
      where: { email: user.email },
      select: { role: true },
    })

    if (!dbUser || (dbUser.role !== 'ADMIN' && dbUser.role !== 'SUPERADMIN')) {
      return NextResponse.json(
        { error: 'Acceso restringido exclusivamente a administradores de Ágora.' },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(request.url)

    const countryParam = searchParams.get('country') || 'México'
    const typeParam = searchParams.get('type') || 'Todas'
    const firmParam = searchParams.get('firm') || 'Todas'
    const search = (searchParams.get('search') || '').trim()
    const dateStart = searchParams.get('dateStart') || ''
    const dateEnd = searchParams.get('dateEnd') || ''
    const scopeParam = (searchParams.get('scope') || (countryParam === 'Todos' ? 'all' : 'local')) as 'local' | 'all'
    const excludeGlobalMega = searchParams.get('excludeGlobalMega') === 'true'
    const sortBy = (searchParams.get('sortBy') || 'deals') as 'deals' | 'value' | 'name'
    const sortOrder = (searchParams.get('sortOrder') || 'desc') as 'desc' | 'asc'
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '50', 10) || 50))

    const isLatamWide = !countryParam || countryParam === 'Todos' || countryParam === 'Toda Latinoamérica'
    const effectiveScope: 'local' | 'all' = isLatamWide ? 'all' : scopeParam

    // Canonical UTC boundary matching /api/operations and /api/metrics/firms
    const nowUTC = new Date()
    const endOfTodayUTC = new Date(Date.UTC(nowUTC.getUTCFullYear(), nowUTC.getUTCMonth(), nowUTC.getUTCDate() + 1))

    const txWhere: any = {
      type: typeParam && typeParam !== 'Todas' && typeParam !== 'Todos'
        ? typeParam
        : { in: [...ALLOWED_TYPES] },
      ...(isLatamWide ? {} : { country: { contains: countryParam, mode: 'insensitive' } }),
    }

    if (dateStart || dateEnd) {
      const dateGte = dateStart ? new Date(`${dateStart}T00:00:00.000Z`) : new Date('1990-01-01T00:00:00.000Z')
      let dateLt = endOfTodayUTC
      if (dateEnd) {
        dateLt = new Date(`${dateEnd}T00:00:00.000Z`)
        dateLt.setUTCDate(dateLt.getUTCDate() + 1)
      }
      txWhere.AND = [
        {
          OR: [
            { dateClosed: { gte: dateGte, lt: dateLt } },
            { dateClosed: null, dateAnnounced: { gte: dateGte, lt: dateLt } },
          ]
        }
      ]
    } else {
      txWhere.dateAnnounced = {
        gte: new Date('1990-01-01T00:00:00.000Z'),
        lt: endOfTodayUTC,
      }
    }

    const [rawTxs, rawCountries] = await Promise.all([
      prisma.transaction.findMany({
        where: txWhere,
        select: {
          id: true,
          title: true,
          type: true,
          value: true,
          valueString: true,
          country: true,
          dateAnnounced: true,
          dateClosed: true,
          excerpt: true,
          industry: { select: { name: true } },
          industries: { select: { industry: { select: { name: true } } } },
          advisors: {
            select: {
              firm: { select: { id: true, name: true, country: true } }
            }
          },
          companies: {
            select: {
              company: { select: { name: true } }
            }
          },
          lawyers: {
            select: {
              lawyer: {
                select: {
                  id: true,
                  name: true,
                  firm: { select: { id: true, name: true, country: true } }
                }
              }
            }
          }
        }
      }),
      prisma.firm.findMany({
        where: { country: { not: null } },
        select: { country: true },
        distinct: ['country']
      })
    ])

    // Optional TTR-style filter: exclude multi-country global megadeals (>= $8B with >= 2 jurisdictions)
    let excludedGlobalMegas = 0
    const filteredTxs = rawTxs.filter(tx => {
      if (!excludeGlobalMega || isLatamWide) return true
      const val = tx.value ? Number(tx.value) : 0
      const countryParts = (tx.country || '').split(',').map(c => c.trim()).filter(Boolean)
      if (val >= 8_000_000_000 && countryParts.length >= 2) {
        excludedGlobalMegas++
        return false
      }
      return true
    })

    // Aggregate per normalized lawyer name
    interface LawyerAgg {
      primaryId: string
      lawyerIds: Set<string>
      name: string
      dbFirmName: string | null
      dbFirmCountry: string | null
      txMap: Map<string, typeof filteredTxs[number]>
      localCoOccur: Map<string, { name: string; country: string; count: number }>
    }

    const lawyerMap = new Map<string, LawyerAgg>()

    for (const tx of filteredTxs) {
      const txFirmsUnique = new Map<string, { name: string; country: string }>()
      for (const adv of tx.advisors) {
        if (!adv.firm?.name) continue
        if (!txFirmsUnique.has(adv.firm.name)) {
          txFirmsUnique.set(adv.firm.name, {
            name: adv.firm.name.trim(),
            country: (adv.firm.country || 'Internacional').trim(),
          })
        }
      }

      const seenInTx = new Set<string>()
      for (const tl of tx.lawyers) {
        const lw = tl.lawyer
        if (!lw?.name) continue
        const cleanName = lw.name.trim()
        if (!cleanName || cleanName.length < 3) continue
        const norm = normalizeKey(cleanName)
        if (seenInTx.has(norm)) continue
        seenInTx.add(norm)

        let agg = lawyerMap.get(norm)
        if (!agg) {
          agg = {
            primaryId: lw.id,
            lawyerIds: new Set([lw.id]),
            name: cleanName,
            dbFirmName: lw.firm?.name?.trim() || null,
            dbFirmCountry: lw.firm?.country?.trim() || null,
            txMap: new Map(),
            localCoOccur: new Map(),
          }
          lawyerMap.set(norm, agg)
        } else {
          agg.lawyerIds.add(lw.id)
          if (!agg.dbFirmName && lw.firm?.name) {
            agg.dbFirmName = lw.firm.name.trim()
            agg.dbFirmCountry = lw.firm.country?.trim() || null
          }
        }

        if (!agg.txMap.has(tx.id)) {
          agg.txMap.set(tx.id, tx)
          for (const f of txFirmsUnique.values()) {
            const cur = agg.localCoOccur.get(f.name) || { name: f.name, country: f.country, count: 0 }
            cur.count++
            agg.localCoOccur.set(f.name, cur)
          }
        }
      }
    }

    const allAggs = Array.from(lawyerMap.values())

    // Pick top 150 candidates (union of top deals & top value) to resolve 100% accurate historical primary firm
    // This eliminates stale/wrong Lawyer.firmId entries (e.g. cross-border co-advisor stored during legacy sync)
    const preRankedByDeals = [...allAggs]
      .sort((a, b) => b.txMap.size - a.txMap.size)
      .slice(0, 120)
    const preRankedByVal = [...allAggs]
      .sort((a, b) => {
        const va = Array.from(a.txMap.values()).reduce((s, t) => s + Number(t.value || 0), 0)
        const vb = Array.from(b.txMap.values()).reduce((s, t) => s + Number(t.value || 0), 0)
        return vb - va
      })
      .slice(0, 80)

    const candidateLawyerIds = new Set<string>()
    for (const a of [...preRankedByDeals, ...preRankedByVal]) {
      for (const lid of a.lawyerIds) candidateLawyerIds.add(lid)
    }

    // Batched historical co-occurrence query (single round-trip ~25ms)
    const histFirmByLawyerId = new Map<string, Array<{ name: string; country: string; count: number }>>()
    if (candidateLawyerIds.size > 0) {
      const idArray = Array.from(candidateLawyerIds)
      const histRows = await prisma.$queryRaw<Array<{ lawyerId: string; firmName: string; firmCountry: string | null; cnt: bigint }>>`
        SELECT
          tl."lawyerId" AS "lawyerId",
          f."name" AS "firmName",
          f."country" AS "firmCountry",
          COUNT(DISTINCT tl."transactionId") AS cnt
        FROM "TransactionLawyer" tl
        INNER JOIN "TransactionAdvisor" ta ON ta."transactionId" = tl."transactionId"
        INNER JOIN "Firm" f ON f."id" = ta."firmId"
        WHERE tl."lawyerId" IN (${Prisma.join(idArray)})
        GROUP BY tl."lawyerId", f."name", f."country"
        ORDER BY tl."lawyerId", cnt DESC
      `

      for (const row of histRows) {
        const list = histFirmByLawyerId.get(row.lawyerId) || []
        if (list.length < 6) {
          list.push({
            name: row.firmName.trim(),
            country: (row.firmCountry || 'Internacional').trim(),
            count: Number(row.cnt),
          })
          histFirmByLawyerId.set(row.lawyerId, list)
        }
      }
    }

    const resolveBestFirm = (agg: LawyerAgg): { name: string; country: string } => {
      // Combine historical co-occurrence counts across all IDs of this lawyer
      const mergedHist = new Map<string, { name: string; country: string; count: number }>()
      for (const lid of agg.lawyerIds) {
        for (const item of histFirmByLawyerId.get(lid) || []) {
          const cur = mergedHist.get(item.name) || { name: item.name, country: item.country, count: 0 }
          cur.count += item.count
          mergedHist.set(item.name, cur)
        }
      }

      const pool = mergedHist.size > 0 ? Array.from(mergedHist.values()) : Array.from(agg.localCoOccur.values())
      if (pool.length === 0) {
        return {
          name: agg.dbFirmName || 'Firma no especificada',
          country: agg.dbFirmCountry || 'Internacional',
        }
      }

      // Score firms: primary count wins, but prefer specific local offices over "- Global" when very close
      // and prefer firms matching the selected country on ties.
      const maxCount = Math.max(...pool.map(p => p.count))
      const scored = pool.map(p => {
        const isGlobalSuffix = /\s-\sGlobal$/i.test(p.name)
        const matchesCountry = !isLatamWide && p.country.toLowerCase() === countryParam.toLowerCase()
        const matchesDbFirm = agg.dbFirmName ? p.name.toLowerCase() === agg.dbFirmName.toLowerCase() : false
        let score = p.count * 10
        if (!isGlobalSuffix && p.count >= maxCount * 0.65) score += 4
        if (matchesCountry && p.count >= maxCount * 0.65) score += 3
        if (matchesDbFirm && p.count >= maxCount * 0.85) score += 2
        return { ...p, score }
      })
      scored.sort((a, b) => b.score - a.score || b.count - a.count)
      return { name: scored[0].name, country: scored[0].country }
    }

    // Build full list of dealmakers with inferred firms
    const builtDealmakers: DealmakerRow[] = []
    const firmOptionsSet = new Set<string>()

    for (const agg of allAggs) {
      const resolvedFirm = resolveBestFirm(agg)
      const firmaBase = splitFirmBase(resolvedFirm.name)

      // Scope filter: 'local' keeps only lawyers whose firm is in the chosen country (e.g. México)
      if (effectiveScope === 'local' && !isLatamWide) {
        const firmMatchesCountry =
          resolvedFirm.country.toLowerCase() === countryParam.toLowerCase() ||
          resolvedFirm.name.toLowerCase().includes(`- ${countryParam.toLowerCase()}`)
        if (!firmMatchesCountry) continue
      }

      firmOptionsSet.add(firmaBase)

      const txs = Array.from(agg.txMap.values())
      let montoAcumulado = 0
      let operacionesPublicas = 0
      let operacionesConfidenciales = 0
      let ma = 0, financiamientos = 0, emisiones = 0

      const mappedTxs: DealmakerTransaction[] = txs
        .map(tx => {
          const v = tx.value ? Number(tx.value) : 0
          if (v > 0) {
            montoAcumulado += v
            operacionesPublicas++
          } else {
            operacionesConfidenciales++
          }
          if (tx.type === 'M&A') ma++
          else if (tx.type === 'Financiamientos') financiamientos++
          else if (tx.type === 'Emisiones') emisiones++

          const eff = getEffectiveDate(tx)
          const inds = [
            ...new Set([
              ...(tx.industries?.map(ti => ti.industry?.name).filter(Boolean) || []),
              ...(tx.industry?.name ? [tx.industry.name] : []),
            ])
          ]
          return {
            id: tx.id,
            title: tx.title,
            type: tx.type,
            monto: v > 0 ? v : null,
            montoString: tx.valueString || (v > 0 ? `$${(v / 1e6).toFixed(1)}M` : 'Confidencial'),
            pais: tx.country || 'N/D',
            fecha: eff ? eff.toISOString() : null,
            industria: inds.join(', ') || 'General',
            firmas: [...new Set(tx.advisors.map(a => a.firm?.name).filter(Boolean))].join(', ') || 'N/D',
            empresas: [...new Set(tx.companies.map(c => c.company?.name).filter(Boolean))].join(', ') || 'N/D',
            excerpt: tx.excerpt || '',
          }
        })
        .sort((a, b) => (b.monto || 0) - (a.monto || 0) || (b.fecha || '').localeCompare(a.fecha || ''))

      const topAreaEntry = ([
        ['M&A', ma],
        ['Financiamientos', financiamientos],
        ['Emisiones', emisiones],
      ] as Array<[string, number]>).sort((a, b) => b[1] - a[1])[0]

      builtDealmakers.push({
        id: agg.primaryId,
        rankingPosition: 0,
        rankByDeals: 0,
        rankByValue: null,
        abogado: agg.name,
        firma: resolvedFirm.name,
        firmaBase,
        paisFirma: resolvedFirm.country,
        numeroOperaciones: txs.length,
        operacionesPublicas,
        operacionesConfidenciales,
        montoAcumulado,
        ticketPromedio: operacionesPublicas > 0 ? montoAcumulado / operacionesPublicas : 0,
        breakdown: { ma, financiamientos, emisiones },
        topArea: topAreaEntry && topAreaEntry[1] > 0 ? topAreaEntry[0] : 'M&A',
        transacciones: mappedTxs,
      })
    }

    // Assign canonical Volume & Value ranks BEFORE firm/search filtering so positions reflect true market standing
    const sortedByDealsAll = [...builtDealmakers].sort(
      (a, b) => b.numeroOperaciones - a.numeroOperaciones || b.montoAcumulado - a.montoAcumulado || a.abogado.localeCompare(b.abogado)
    )
    sortedByDealsAll.forEach((d, idx) => { d.rankByDeals = idx + 1 })

    const sortedByValueAll = builtDealmakers
      .filter(d => d.montoAcumulado > 0)
      .sort((a, b) => b.montoAcumulado - a.montoAcumulado || b.numeroOperaciones - a.numeroOperaciones || a.abogado.localeCompare(b.abogado))
    sortedByValueAll.forEach((d, idx) => { d.rankByValue = idx + 1 })

    // Optional firm filter & search filter
    let displayList = [...sortedByDealsAll]
    if (firmParam && firmParam !== 'Todas') {
      const fTarget = normalizeKey(firmParam)
      displayList = displayList.filter(
        d => normalizeKey(d.firmaBase) === fTarget || normalizeKey(d.firma).includes(fTarget)
      )
    }

    if (search) {
      const q = normalizeKey(search)
      displayList = displayList.filter(
        d =>
          normalizeKey(d.abogado).includes(q) ||
          normalizeKey(d.firma).includes(q) ||
          normalizeKey(d.firmaBase).includes(q)
      )
    }

    // Leaderboards for LinkedIn / Email Card Studio (respecting firm filter if set, else full market!)
    const cardBase = firmParam && firmParam !== 'Todas' ? displayList : sortedByDealsAll
    const topByDeals = [...cardBase]
      .sort((a, b) => b.numeroOperaciones - a.numeroOperaciones || b.montoAcumulado - a.montoAcumulado || a.abogado.localeCompare(b.abogado))
      .slice(0, 10)
    const topByValue = cardBase
      .filter(d => d.montoAcumulado > 0)
      .sort((a, b) => b.montoAcumulado - a.montoAcumulado || b.numeroOperaciones - a.numeroOperaciones || a.abogado.localeCompare(b.abogado))
      .slice(0, 10)

    // Sort display list by requested column
    displayList.sort((a, b) => {
      if (sortBy === 'value') {
        const diff = a.montoAcumulado - b.montoAcumulado
        if (diff !== 0) return sortOrder === 'desc' ? -diff : diff
        return b.numeroOperaciones - a.numeroOperaciones
      }
      if (sortBy === 'name') {
        const cmp = a.abogado.localeCompare(b.abogado)
        return sortOrder === 'desc' ? -cmp : cmp
      }
      const diff = a.numeroOperaciones - b.numeroOperaciones
      if (diff !== 0) return sortOrder === 'desc' ? -diff : diff
      return b.montoAcumulado - a.montoAcumulado
    })

    displayList.forEach((d, idx) => {
      d.rankingPosition = sortBy === 'value' ? (d.rankByValue || idx + 1) : (sortBy === 'deals' ? d.rankByDeals : idx + 1)
    })

    const totalCount = displayList.length
    const totalPages = Math.max(1, Math.ceil(totalCount / limit))
    const paginatedData = displayList.slice((page - 1) * limit, page * limit)

    // Canonical countries list
    const existingSet = new Set(rawCountries.map(c => c.country?.trim()).filter(Boolean) as string[])
    const orderedCountries = [
      'Todos',
      ...LATAM_PRIORITY.filter(c => existingSet.has(c)),
      ...Array.from(existingSet)
        .filter(c => !LATAM_PRIORITY.includes(c) && c !== 'Internacional')
        .sort(),
    ]

    const totalDisclosedValue = filteredTxs.reduce((s, t) => s + Number(t.value || 0), 0)
    const leaderDealsObj = topByDeals[0] || null
    const leaderValObj = topByValue[0] || null

    return NextResponse.json({
      data: paginatedData,
      topByDeals,
      topByValue,
      stats: {
        totalTransactions: filteredTxs.length,
        totalDisclosedValue,
        totalDealmakers: builtDealmakers.length,
        totalFirms: firmOptionsSet.size,
        excludedGlobalMegas,
        leaderByDeals: leaderDealsObj
          ? { name: leaderDealsObj.abogado, firm: leaderDealsObj.firmaBase, deals: leaderDealsObj.numeroOperaciones, value: leaderDealsObj.montoAcumulado }
          : null,
        leaderByValue: leaderValObj
          ? { name: leaderValObj.abogado, firm: leaderValObj.firmaBase, deals: leaderValObj.numeroOperaciones, value: leaderValObj.montoAcumulado }
          : null,
      },
      countries: orderedCountries,
      firms: ['Todas', ...Array.from(firmOptionsSet).sort((a, b) => a.localeCompare(b))],
      metadata: {
        totalCount,
        page,
        limit,
        totalPages,
        country: isLatamWide ? 'Toda Latinoamérica' : countryParam,
        type: typeParam,
        scope: effectiveScope,
        excludeGlobalMega,
        dateStart,
        dateEnd,
      }
    })
  } catch (error: any) {
    console.error('[API_METRICS_DEALMAKERS_ERROR]', error)
    return NextResponse.json(
      { error: error.message || 'Error al cargar el ranking de Dealmakers.' },
      { status: 500 }
    )
  }
}
