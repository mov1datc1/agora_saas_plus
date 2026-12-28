import { NextResponse } from 'next/server'
import { openai } from '@ai-sdk/openai'
import { generateText } from 'ai'
import prisma from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import { computeOpenAiUsageCost } from '@/lib/aiPricing'
import type {
  IntelligenceReportRequest,
  IntelligenceReportData,
  MultiYearRankRow,
  KpiMatrixRow,
  ServiceMixRow,
  TimeSeriesPoint,
  SedePerformanceRow,
  AiExecutiveInsights,
  AiUsageTelemetry,
} from '@/types/intelligenceReport'

export const maxDuration = 60
export const revalidate = 0

const ALLOWED_TYPES = ['M&A', 'Emisiones', 'Financiamientos'] as const

const FINANCIAL_ROLE_KEYWORDS = [
  'prestamista',
  'colocador',
  'estructurador',
  'suscriptor',
  'agente',
  'asegurador',
  'fiduciario',
  'banco',
  'lender',
  'arranger',
  'underwriter',
  'bookrunner',
  'financiador',
  'acreedor',
]

const FINANCIAL_NAME_KEYWORDS = [
  'banco',
  'bank',
  'itaú',
  'itau',
  'santander',
  'bbva',
  'scotiabank',
  'citibank',
  'citigroup',
  'citi ',
  'j.p. morgan',
  'jp morgan',
  'jpmorgan',
  'goldman sachs',
  'morgan stanley',
  'bnp paribas',
  'hsbc',
  'bofa',
  'bancomext',
  'btg pactual',
  'bradesco',
  'credicorp',
  'bancolombia',
  'davivienda',
  'bci',
  'smbc',
  'sumitomo',
  'mizuho',
  'mufg',
  'crédit agricole',
  'credit agricole',
  'ing bank',
  'natixis',
  'sabadell',
  'deutsche bank',
  'ubs',
  'barclays',
  'lazard',
  'rothschild',
  'corporación andina',
  'caf ',
  'bid invest',
  'idb invest',
  'ifc',
  'international finance corporation',
  'bndes',
  'banobras',
  'nafin',
  'bcp',
  'interbank',
  'scotiabank',
  'jefferies',
  'xp investimentos',
  'safra',
  'banco de chile',
  'banco estado',
  'banco de crédito',
  'financier',
  'capital markets',
  'securities',
]

function isFinancialEntity(companyName: string, role?: string | null): boolean {
  const r = (role || '').toLowerCase()
  if (FINANCIAL_ROLE_KEYWORDS.some(k => r.includes(k))) return true
  const n = (companyName || '').toLowerCase()
  return FINANCIAL_NAME_KEYWORDS.some(k => n.includes(k))
}

function splitFirmName(fullName: string): { base: string; sede: string } {
  const clean = fullName.trim()
  const lastDash = clean.lastIndexOf(' - ')
  if (lastDash > 0) {
    return {
      base: clean.substring(0, lastDash).trim(),
      sede: clean.substring(lastDash + 3).trim(),
    }
  }
  return { base: clean, sede: 'Sede Principal' }
}

function cleanExcerptText(html?: string | null): string {
  if (!html) return ''
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function getEffectiveDate(tx: { dateClosed: Date | null; dateAnnounced: Date | null }): Date | null {
  return tx.dateClosed || tx.dateAnnounced || null
}

function formatUsdCompact(val: number): string {
  if (!val || val <= 0) return 'USD 0'
  if (val >= 1e9) return `USD ${(val / 1e9).toFixed(2)}B`
  if (val >= 1e6) return `USD ${(val / 1e6).toFixed(1)}M`
  return `USD ${Math.round(val).toLocaleString('en-US')}`
}

function calcGrowthPct(current: number, prev: number): number | null {
  if (prev <= 0) return current > 0 ? 100 : null
  return Number((((current - prev) / prev) * 100).toFixed(1))
}

function resolveDateRange(preset: IntelligenceReportRequest['periodPreset'], customStart?: string, customEnd?: string): {
  start: Date
  end: Date
  label: string
} {
  const now = new Date()
  const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999))

  if (preset === 'custom' && customStart && customEnd) {
    const start = new Date(`${customStart}T00:00:00.000Z`)
    const end = new Date(`${customEnd}T23:59:59.999Z`)
    return {
      start,
      end,
      label: `Periodo Personalizado (${customStart} a ${customEnd})`
    }
  }

  if (preset === '3m') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, now.getUTCDate()))
    return { start, end: endOfToday, label: 'Último Trimestre (3 meses)' }
  }
  if (preset === '6m') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, now.getUTCDate()))
    return { start, end: endOfToday, label: 'Últimos 6 Meses' }
  }
  if (preset === '4s') {
    const start = new Date(Date.UTC(now.getUTCFullYear() - 2, now.getUTCMonth(), 1))
    return { start, end: endOfToday, label: 'Últimos 4 Semestres (24 meses)' }
  }
  if (preset === '3y') {
    const start = new Date(Date.UTC(now.getUTCFullYear() - 2, 0, 1))
    return { start, end: endOfToday, label: `Histórico Trienal (${now.getUTCFullYear() - 2}–${now.getUTCFullYear()})` }
  }
  // default: ytd
  const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1))
  return { start, end: endOfToday, label: `Año en Curso (${now.getUTCFullYear()} YTD)` }
}

const MONTH_SHORT_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const [dbUser, sysConfig] = await Promise.all([
      prisma.user.findUnique({
        where: { email: user.email },
        include: { subscription: true }
      }),
      prisma.systemConfig.findUnique({ where: { id: 'global' }, select: { copilotEnabled: true } })
    ])

    const isAdmin = dbUser?.role === 'ADMIN' || dbUser?.role === 'SUPERADMIN'
    const hasSub = dbUser?.subscription?.status === 'ACTIVE' || dbUser?.subscription?.status === 'TRIAL'
    if (!dbUser || (!isAdmin && (!hasSub || !sysConfig?.copilotEnabled))) {
      return NextResponse.json({ error: 'Acceso restringido a administradores o suscriptores habilitados.' }, { status: 403 })
    }

    const body: IntelligenceReportRequest = await req.json()
    const {
      firmBaseName,
      selectedFirmIds = [],
      jurisdiction = 'México',
      coCountryFilter = 'Todos',
      industryFilter = 'Todas',
      periodPreset = 'ytd',
      dateStart: customStart,
      dateEnd: customEnd,
      serviceFilter = 'Todas',
      rankSortBy = 'deals',
      reportFormat = 'full',
      includeAiInsights = true,
      customClientLabel = '',
    } = body
    const hasCoCountry = Boolean(coCountryFilter && coCountryFilter !== 'Todos' && coCountryFilter !== 'Toda Latinoamérica' && coCountryFilter.toLowerCase() !== jurisdiction.toLowerCase())
    const hasIndustryFilter = Boolean(industryFilter && industryFilter !== 'Todas')

    if (!firmBaseName || !firmBaseName.trim()) {
      return NextResponse.json({ error: 'Debes seleccionar una firma legal.' }, { status: 400 })
    }

    // 1. Resolve target firm records (selected sedes or all sedes of baseName)
    const matchingFirms = await prisma.firm.findMany({
      where: selectedFirmIds.length > 0
        ? { id: { in: selectedFirmIds } }
        : {
            OR: [
              { name: { equals: firmBaseName.trim(), mode: 'insensitive' } },
              { name: { startsWith: `${firmBaseName.trim()} - `, mode: 'insensitive' } },
            ]
          },
      select: { id: true, name: true, country: true }
    })

    if (matchingFirms.length === 0) {
      return NextResponse.json({ error: 'No se encontraron sedes registradas para la firma seleccionada.' }, { status: 404 })
    }

    const targetFirmIdSet = new Set(matchingFirms.map(f => f.id))
    const allFirmSedes = await prisma.firm.findMany({
      where: {
        OR: [
          { name: { equals: firmBaseName.trim(), mode: 'insensitive' } },
          { name: { startsWith: `${firmBaseName.trim()} - `, mode: 'insensitive' } },
        ]
      },
      select: { id: true }
    })
    const allSedesIncluded = selectedFirmIds.length === 0 || selectedFirmIds.length >= allFirmSedes.length

    // 2. Compute date windows: selected period + 3-year benchmark window (Y, Y-1, Y-2)
    const { start: periodStart, end: periodEnd, label: periodLabel } = resolveDateRange(periodPreset, customStart, customEnd)
    const refYear = periodEnd.getUTCFullYear()
    const years: [number, number, number] = [refYear, refYear - 1, refYear - 2]
    const threeYearStart = new Date(Date.UTC(refYear - 2, 0, 1))
    const queryStart = periodStart < threeYearStart ? periodStart : threeYearStart
    const queryEnd = new Date(Math.max(periodEnd.getTime(), Date.UTC(refYear, 11, 31, 23, 59, 59, 999)))

    const isLatamWide = !jurisdiction || jurisdiction === 'Toda Latinoamérica' || jurisdiction === 'Latinoamérica' || jurisdiction === 'Todos'
    const typeFilter = serviceFilter && serviceFilter !== 'Todas' ? serviceFilter : { in: [...ALLOWED_TYPES] }

    const dateWhereClause = {
      OR: [
        { dateClosed: { gte: queryStart, lte: queryEnd } },
        { dateClosed: null, dateAnnounced: { gte: queryStart, lte: queryEnd } },
      ]
    }

    const txSelect = {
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
      advisors: { select: { firm: { select: { id: true, name: true, country: true } } } },
      companies: { select: { role: true, company: { select: { name: true } } } },
      lawyers: { select: { lawyer: { select: { name: true } } } },
    } as const

    // 3. Execute parallel Prisma queries: market transactions + target firm transactions + historical date range
    const [marketRawTxsAll, firmRawTxsAll, historicalFirmTxDates] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          type: typeFilter,
          ...(isLatamWide ? {} : { country: { contains: jurisdiction, mode: 'insensitive' } }),
          ...dateWhereClause,
        },
        select: txSelect
      }),
      prisma.transaction.findMany({
        where: {
          type: typeFilter,
          advisors: { some: { firmId: { in: Array.from(targetFirmIdSet) } } },
          ...dateWhereClause,
        },
        select: txSelect
      }),
      prisma.transaction.findMany({
        where: {
          type: { in: [...ALLOWED_TYPES] },
          advisors: { some: { firmId: { in: Array.from(targetFirmIdSet) } } },
        },
        select: { dateClosed: true, dateAnnounced: true }
      })
    ])

    const matchesExtraFilters = (tx: any) => {
      if (hasCoCountry) {
        if (!(tx.country || '').toLowerCase().includes(coCountryFilter.toLowerCase())) return false
      }
      if (hasIndustryFilter) {
        const inds = [
          ...(tx.industries?.map((ti: any) => ti.industry?.name).filter(Boolean) || []),
          ...(tx.industry?.name ? [tx.industry.name] : []),
        ] as string[]
        if (!inds.some(n => n.toLowerCase() === industryFilter.toLowerCase())) return false
      }
      return true
    }

    const marketRawTxs = (hasCoCountry || hasIndustryFilter) ? marketRawTxsAll.filter(matchesExtraFilters) : marketRawTxsAll
    const firmRawTxs = (hasCoCountry || hasIndustryFilter) ? firmRawTxsAll.filter(matchesExtraFilters) : firmRawTxsAll

    const totalHistoricalFirmDeals = historicalFirmTxDates.length
    let historicalStartYear: number | null = null
    let historicalEndYear: number | null = null
    for (const row of historicalFirmTxDates) {
      const eff = getEffectiveDate(row)
      if (!eff) continue
      const yr = eff.getUTCFullYear()
      if (yr < 1990 || yr > 2100) continue
      if (historicalStartYear === null || yr < historicalStartYear) historicalStartYear = yr
      if (historicalEndYear === null || yr > historicalEndYear) historicalEndYear = yr
    }

    // Helper: filter by selected period
    const inPeriod = (tx: any) => {
      const d = getEffectiveDate(tx)
      return d !== null && d >= periodStart && d <= periodEnd
    }

    // Deduplicate market transactions & firm transactions
    const marketPeriodTxs = marketRawTxs.filter(inPeriod)
    const firmPeriodAllTxs = firmRawTxs.filter(inPeriod)
    // Firm transactions within the chosen jurisdiction (for apples-to-apples market share!)
    const firmPeriodInJurisdictionTxs = isLatamWide
      ? firmPeriodAllTxs
      : firmPeriodAllTxs.filter(tx => (tx.country || '').toLowerCase().includes(jurisdiction.toLowerCase()))

    // Strictly use deals within the selected jurisdiction so Scorecard, Rankings,
    // Service Mix, and Time Series are ALWAYS 100% apples-to-apples.
    const firmFocusPeriodTxs = firmPeriodInJurisdictionTxs
    const firmFocusIds = new Set(firmFocusPeriodTxs.map(t => t.id))

    const getVal = (tx: any) => (tx.value ? Number(tx.value) : 0)
    const getIndustries = (tx: any): string[] => {
      const list = (tx.industries?.map((ti: any) => ti.industry?.name).filter(Boolean) || []) as string[]
      if (list.length === 0 && tx.industry?.name) list.push(tx.industry.name)
      const unique = [...new Set(list)]
      return unique.length > 0 ? unique : ['Varios / Sin Clasificar']
    }
    const getCountries = (tx: any): string[] => {
      if (!tx.country) return []
      return [...new Set((tx.country as string).split(',').map(c => c.trim()).filter(Boolean))]
    }

    // 4. Aggregate ALL firms in the benchmark market.
    // CRITICAL CONSISTENCY RULE (v5.12.1):
    // When specific sedes are selected (allSedesIncluded === false), ONLY transactions advised by
    // targetFirmIdSet count toward the target firm's ranking row. Unselected sibling sedes of the
    // same brand are grouped separately ("<Brand> (Otras sedes)") so the Scorecard and Ranking Table
    // ALWAYS show 100% identical deal counts, USD amounts, and market shares.
    const targetDisplayKey = allSedesIncluded
      ? firmBaseName.trim()
      : (matchingFirms.length === 1 ? matchingFirms[0].name.trim() : `${firmBaseName.trim()} (${matchingFirms.length} sedes)`)

    interface FirmAgg {
      name: string
      country: string
      isTarget: boolean
      periodIds: Set<string>
      periodPublic: number
      periodConf: number
      periodVal: number
      byYear: Record<number, { ids: Set<string>; val: number }>
      byService: Record<string, { ids: Set<string>; pub: number; val: number }>
    }

    const firmAggMap = new Map<string, FirmAgg>()
    const ensureFirmAgg = (key: string, country: string, isTarget: boolean): FirmAgg => {
      if (!firmAggMap.has(key)) {
        firmAggMap.set(key, {
          name: key,
          country,
          isTarget,
          periodIds: new Set(),
          periodPublic: 0,
          periodConf: 0,
          periodVal: 0,
          byYear: {
            [years[0]]: { ids: new Set(), val: 0 },
            [years[1]]: { ids: new Set(), val: 0 },
            [years[2]]: { ids: new Set(), val: 0 },
          },
          byService: {
            'M&A': { ids: new Set(), pub: 0, val: 0 },
            'Financiamientos': { ids: new Set(), pub: 0, val: 0 },
            'Emisiones': { ids: new Set(), pub: 0, val: 0 },
          }
        })
      }
      const existing = firmAggMap.get(key)!
      if (isTarget) existing.isTarget = true
      return existing
    }

    for (const tx of marketRawTxs) {
      const effDate = getEffectiveDate(tx)
      if (!effDate) continue
      const y = effDate.getUTCFullYear()
      const isInSel = effDate >= periodStart && effDate <= periodEnd
      const val = getVal(tx)
      const svc = ALLOWED_TYPES.includes(tx.type as any) ? tx.type : null

      for (const adv of tx.advisors || []) {
        const f = adv.firm
        if (!f?.name) continue
        const isTarget = targetFirmIdSet.has(f.id)
        let baseKey: string
        if (isTarget) {
          baseKey = targetDisplayKey
        } else {
          const parsedBase = splitFirmName(f.name).base
          // If sibling sede of the same brand was NOT selected, keep it separate from targetDisplayKey
          if (!allSedesIncluded && parsedBase.toLowerCase() === firmBaseName.trim().toLowerCase()) {
            baseKey = `${parsedBase} (Otras sedes)`
          } else {
            baseKey = parsedBase
          }
        }
        const agg = ensureFirmAgg(baseKey, f.country || jurisdiction, isTarget)

        if (isInSel && !agg.periodIds.has(tx.id)) {
          agg.periodIds.add(tx.id)
          if (val > 0) {
            agg.periodVal += val
            agg.periodPublic++
          } else {
            agg.periodConf++
          }
          if (svc && !agg.byService[svc].ids.has(tx.id)) {
            agg.byService[svc].ids.add(tx.id)
            if (val > 0) {
              agg.byService[svc].pub++
              agg.byService[svc].val += val
            }
          }
        }

        if (agg.byYear[y] && !agg.byYear[y].ids.has(tx.id)) {
          agg.byYear[y].ids.add(tx.id)
          if (val > 0) agg.byYear[y].val += val
        }
      }
    }

    // Ensure target firm exists in map even if 0 deals in selected jurisdiction
    ensureFirmAgg(targetDisplayKey, jurisdiction, true)

    // Compute per-year rankings (by deals desc, then value desc — standard legal market ranking)
    const allFirmAggs = Array.from(firmAggMap.values())

    const computeRankMap = (getter: (a: FirmAgg) => { deals: number; val: number }, sortBy: 'deals' | 'value') => {
      const active = allFirmAggs.filter(a => (sortBy === 'value' ? getter(a).val > 0 : getter(a).deals > 0))
      active.sort((a, b) => {
        const ga = getter(a)
        const gb = getter(b)
        if (sortBy === 'value') {
          if (gb.val !== ga.val) return gb.val - ga.val
          return gb.deals - ga.deals
        }
        if (gb.deals !== ga.deals) return gb.deals - ga.deals
        return gb.val - ga.val
      })
      const map = new Map<string, number>()
      active.forEach((a, idx) => map.set(a.name, idx + 1))
      return map
    }

    const rankPeriodDeals = computeRankMap(a => ({ deals: a.periodIds.size, val: a.periodVal }), 'deals')
    const rankPeriodValue = computeRankMap(a => ({ deals: a.periodIds.size, val: a.periodVal }), 'value')
    const rankY1 = computeRankMap(a => ({ deals: a.byYear[years[1]].ids.size, val: a.byYear[years[1]].val }), rankSortBy)
    const rankY2 = computeRankMap(a => ({ deals: a.byYear[years[2]].ids.size, val: a.byYear[years[2]].val }), rankSortBy)

    const rankedFirmsAll: MultiYearRankRow[] = allFirmAggs
      .filter(a => a.periodIds.size > 0)
      .sort((a, b) => {
        if (rankSortBy === 'value') {
          if (b.periodVal !== a.periodVal) return b.periodVal - a.periodVal
          return b.periodIds.size - a.periodIds.size
        }
        if (b.periodIds.size !== a.periodIds.size) return b.periodIds.size - a.periodIds.size
        return b.periodVal - a.periodVal
      })
      .map((a, idx) => {
        const y0Deals = a.byYear[years[0]].ids.size
        const y1Deals = a.byYear[years[1]].ids.size
        const y0Val = a.byYear[years[0]].val
        const y1Val = a.byYear[years[1]].val
        return {
          name: a.name,
          country: a.country,
          dealsCurrent: a.periodIds.size,
          publicDealsCurrent: a.periodPublic,
          confidentialDealsCurrent: a.periodConf,
          valueCurrent: a.periodVal,
          rankCurrent: idx + 1,
          dealsPrev1: y1Deals,
          valuePrev1: y1Val,
          rankPrev1: rankY1.get(a.name) || null,
          dealsPrev2: a.byYear[years[2]].ids.size,
          valuePrev2: a.byYear[years[2]].val,
          rankPrev2: rankY2.get(a.name) || null,
          growthDealsPct: calcGrowthPct(y0Deals, y1Deals),
          growthValuePct: calcGrowthPct(y0Val, y1Val),
          isTargetFirm: a.isTarget,
        }
      })

    const topPrimeFirms = rankedFirmsAll.slice(0, 10)
    const primeFirmNames = new Set(topPrimeFirms.map(f => f.name))
    const targetFirmInAll = rankedFirmsAll.find(f => f.isTargetFirm) || null
    const targetFirmRowIfOutsideTop10 = targetFirmInAll && targetFirmInAll.rankCurrent > 10 ? targetFirmInAll : null

    // Emerging firms (#11..#35 sorted by selected ranking metric & growth — Slide 14 of PPTX)
    const emergingFirms = rankedFirmsAll
      .slice(10, 35)
      .sort((a, b) => {
        if (rankSortBy === 'value') {
          if (b.valueCurrent !== a.valueCurrent) return b.valueCurrent - a.valueCurrent
          return b.dealsCurrent - a.dealsCurrent
        }
        if (b.dealsCurrent !== a.dealsCurrent) return b.dealsCurrent - a.dealsCurrent
        return (b.growthDealsPct ?? -999) - (a.growthDealsPct ?? -999)
      })
      .slice(0, 10)

    // 5. Scorecard KPIs
    const firmDeals = firmFocusPeriodTxs.length
    const firmPublicDeals = firmFocusPeriodTxs.filter(t => getVal(t) > 0).length
    const firmConfidentialDeals = firmDeals - firmPublicDeals
    const firmValue = firmFocusPeriodTxs.reduce((s, t) => s + getVal(t), 0)
    const firmAvgTicket = firmPublicDeals > 0 ? firmValue / firmPublicDeals : 0
    const firmCrossBorderDeals = firmFocusPeriodTxs.filter(t => getCountries(t).length >= 2).length
    const firmCrossBorderPct = firmDeals > 0 ? Number(((firmCrossBorderDeals / firmDeals) * 100).toFixed(1)) : 0

    const marketDeals = marketPeriodTxs.length
    const marketPublicDeals = marketPeriodTxs.filter(t => getVal(t) > 0).length
    const marketValue = marketPeriodTxs.reduce((s, t) => s + getVal(t), 0)
    const marketAvgTicket = marketPublicDeals > 0 ? marketValue / marketPublicDeals : 0

    const marketShareDealsPct = marketDeals > 0 ? Number(((firmDeals / marketDeals) * 100).toFixed(1)) : 0
    const marketShareValuePct = marketValue > 0 ? Number(((firmValue / marketValue) * 100).toFixed(1)) : 0
    const rankByDeals = rankPeriodDeals.get(targetDisplayKey) || null
    const rankByValue = rankPeriodValue.get(targetDisplayKey) || null

    const tierLabel: IntelligenceReportData['scorecard']['tierLabel'] =
      !rankByDeals ? 'Sin Actividad en Periodo'
      : rankByDeals <= 10 ? 'Firma Prime (Top 10)'
      : rankByDeals <= 25 ? 'Firma Emergente (#11–#25)'
      : 'Firma Especializada / Boutique'

    const targetAgg = firmAggMap.get(targetDisplayKey)!
    const yoyDealsDeltaPct = calcGrowthPct(targetAgg.byYear[years[0]].ids.size, targetAgg.byYear[years[1]].ids.size)
    const yoyValueDeltaPct = calcGrowthPct(targetAgg.byYear[years[0]].val, targetAgg.byYear[years[1]].val)

    // 6. Multi-horizon Time Series (Slide 3 & Doc Pág. 5: 6M, 4 Semesters, 3 Years — Firma vs Mercado AND Prime Top 10 vs Otras)
    const txHasPrime = (tx: any): boolean => {
      for (const a of tx.advisors || []) {
        if (!a.firm?.name) continue
        const key = targetFirmIdSet.has(a.firm.id)
          ? targetDisplayKey
          : (!allSedesIncluded && splitFirmName(a.firm.name).base.toLowerCase() === firmBaseName.trim().toLowerCase()
            ? `${splitFirmName(a.firm.name).base} (Otras sedes)`
            : splitFirmName(a.firm.name).base)
        if (primeFirmNames.has(key)) return true
      }
      return false
    }

    const buildSeriesPoint = (label: string, mTxs: any[], fTxs: any[]): TimeSeriesPoint => {
      const fVal = fTxs.reduce((s, t) => s + getVal(t), 0)
      const mVal = mTxs.reduce((s, t) => s + getVal(t), 0)
      let primeDeals = 0, primeValue = 0, otherDeals = 0, otherValue = 0
      for (const tx of mTxs) {
        const v = getVal(tx)
        if (txHasPrime(tx)) { primeDeals++; primeValue += v } else { otherDeals++; otherValue += v }
      }
      return {
        label,
        firmDeals: fTxs.length,
        firmValue: fVal,
        marketDeals: mTxs.length,
        marketValue: mVal,
        primeDeals,
        primeValue,
        otherDeals,
        otherValue,
        shareDealsPct: mTxs.length > 0 ? Number(((fTxs.length / mTxs.length) * 100).toFixed(1)) : 0,
        shareValuePct: mVal > 0 ? Number(((fVal / mVal) * 100).toFixed(1)) : 0,
      }
    }

    const monthly6m: TimeSeriesPoint[] = []
    for (let i = 5; i >= 0; i--) {
      const mStart = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() - i, 1))
      const mEnd = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() - i + 1, 0, 23, 59, 59, 999))
      const mLabel = `${MONTH_SHORT_ES[mStart.getUTCMonth()]} ${String(mStart.getUTCFullYear()).slice(-2)}`

      const mMarket = marketRawTxs.filter(tx => { const d = getEffectiveDate(tx); return d && d >= mStart && d <= mEnd })
      const mFirm = firmRawTxs.filter(tx => {
        const d = getEffectiveDate(tx)
        const countryOk = isLatamWide || (tx.country || '').toLowerCase().includes(jurisdiction.toLowerCase())
        return d && d >= mStart && d <= mEnd && countryOk
      })
      monthly6m.push(buildSeriesPoint(mLabel, mMarket, mFirm))
    }

    const semesters4: TimeSeriesPoint[] = []
    const curSem = periodEnd.getUTCMonth() < 6 ? 1 : 2
    let sYear = periodEnd.getUTCFullYear()
    let sHalf = curSem
    const semDefs: Array<{ year: number; half: number }> = []
    for (let i = 0; i < 4; i++) {
      semDefs.unshift({ year: sYear, half: sHalf })
      if (sHalf === 1) { sHalf = 2; sYear -= 1 } else { sHalf = 1 }
    }
    for (const sd of semDefs) {
      const sStart = new Date(Date.UTC(sd.year, sd.half === 1 ? 0 : 6, 1))
      const sEnd = new Date(Date.UTC(sd.year, sd.half === 1 ? 6 : 12, 0, 23, 59, 59, 999))
      const sMarket = marketRawTxs.filter(tx => { const d = getEffectiveDate(tx); return d && d >= sStart && d <= sEnd })
      const sFirm = firmRawTxs.filter(tx => {
        const d = getEffectiveDate(tx)
        const countryOk = isLatamWide || (tx.country || '').toLowerCase().includes(jurisdiction.toLowerCase())
        return d && d >= sStart && d <= sEnd && countryOk
      })
      semesters4.push(buildSeriesPoint(`S${sd.half} ${sd.year}`, sMarket, sFirm))
    }

    const years3: TimeSeriesPoint[] = [years[2], years[1], years[0]].map(y => {
      const yStart = new Date(Date.UTC(y, 0, 1))
      const yEnd = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999))
      const yMarket = marketRawTxs.filter(tx => { const d = getEffectiveDate(tx); return d && d >= yStart && d <= yEnd })
      const yFirm = firmRawTxs.filter(tx => {
        const d = getEffectiveDate(tx)
        const countryOk = isLatamWide || (tx.country || '').toLowerCase().includes(jurisdiction.toLowerCase())
        return d && d >= yStart && d <= yEnd && countryOk
      })
      return buildSeriesPoint(String(y), yMarket, yFirm)
    })

    // 7. KPI Matrix: Prime (Top 10) vs Otras — Aggregate + by Service (Slide 6 of PPTX)
    const buildKpiMatrixRow = (label: string, txs: any[]): KpiMatrixRow => {
      let primeDeals = 0, primeValue = 0, otherDeals = 0, otherValue = 0
      let finPrimeDeals = 0, finPrimeValue = 0, finOtherDeals = 0, finOtherValue = 0

      for (const tx of txs) {
        const val = getVal(tx)
        const txFirmBases = (tx.advisors || []).map((a: any) => {
          if (!a.firm?.name) return null
          if (targetFirmIdSet.has(a.firm.id)) return targetDisplayKey
          const parsedBase = splitFirmName(a.firm.name).base
          if (!allSedesIncluded && parsedBase.toLowerCase() === firmBaseName.trim().toLowerCase()) {
            return `${parsedBase} (Otras sedes)`
          }
          return parsedBase
        }).filter(Boolean)
        const hasPrime = txFirmBases.some((b: string) => primeFirmNames.has(b))
        const hasFinEntity = (tx.companies || []).some((c: any) => c.company?.name && isFinancialEntity(c.company.name, c.role))

        if (hasPrime) {
          primeDeals++
          primeValue += val
          if (hasFinEntity) { finPrimeDeals++; finPrimeValue += val }
        } else {
          otherDeals++
          otherValue += val
          if (hasFinEntity) { finOtherDeals++; finOtherValue += val }
        }
      }

      const total = primeDeals + otherDeals
      return {
        segment: label,
        primeDeals,
        primeValue,
        otherDeals,
        otherValue,
        finPrimeDeals,
        finPrimeValue,
        finOtherDeals,
        finOtherValue,
        primeConcentrationPct: total > 0 ? Number(((primeDeals / total) * 100).toFixed(1)) : 0,
      }
    }

    const kpiMatrix: KpiMatrixRow[] = [
      buildKpiMatrixRow('Consolidado (3 Áreas Transaccionales)', marketPeriodTxs),
      buildKpiMatrixRow('M&A / Adquisiciones', marketPeriodTxs.filter(t => t.type === 'M&A')),
      buildKpiMatrixRow('Financiamientos', marketPeriodTxs.filter(t => t.type === 'Financiamientos')),
      buildKpiMatrixRow('Emisiones / Capital Markets', marketPeriodTxs.filter(t => t.type === 'Emisiones')),
    ]

    // 8. Service Mix & Per-Service Ranking (with per-area Amount, Ranking Vol/Val, and Avg Ticket Firma vs Mercado)
    const serviceMix: ServiceMixRow[] = (['M&A', 'Financiamientos', 'Emisiones'] as const).map(svc => {
      const mTxs = marketPeriodTxs.filter(t => t.type === svc)
      const fTxs = firmFocusPeriodTxs.filter(t => t.type === svc)
      const mVal = mTxs.reduce((s, t) => s + getVal(t), 0)
      const fVal = fTxs.reduce((s, t) => s + getVal(t), 0)
      const mPub = mTxs.filter(t => getVal(t) > 0).length
      const fPub = fTxs.filter(t => getVal(t) > 0).length
      const fConf = fTxs.length - fPub
      const fAvgTicket = fPub > 0 ? fVal / fPub : 0
      const mAvgTicket = mPub > 0 ? mVal / mPub : 0

      const svcByDeals = allFirmAggs
        .filter(a => a.byService[svc].ids.size > 0)
        .sort((a, b) => b.byService[svc].ids.size - a.byService[svc].ids.size || b.byService[svc].val - a.byService[svc].val)

      const svcByValue = svcByDeals
        .filter(a => a.byService[svc].val > 0)
        .sort((a, b) => b.byService[svc].val - a.byService[svc].val || b.byService[svc].ids.size - a.byService[svc].ids.size)

      const rDealsIdx = svcByDeals.findIndex(a => a.isTarget)
      const rValIdx = svcByValue.findIndex(a => a.isTarget)

      return {
        service: svc,
        firmDeals: fTxs.length,
        firmPublicDeals: fPub,
        firmConfidentialDeals: fConf,
        firmValue: fVal,
        firmAvgTicket: fAvgTicket,
        firmMixPct: firmDeals > 0 ? Number(((fTxs.length / firmDeals) * 100).toFixed(1)) : 0,
        marketDeals: mTxs.length,
        marketPublicDeals: mPub,
        marketValue: mVal,
        marketAvgTicket: mAvgTicket,
        marketMixPct: marketDeals > 0 ? Number(((mTxs.length / marketDeals) * 100).toFixed(1)) : 0,
        firmMarketShareDealsPct: mTxs.length > 0 ? Number(((fTxs.length / mTxs.length) * 100).toFixed(1)) : 0,
        firmMarketShareValuePct: mVal > 0 ? Number(((fVal / mVal) * 100).toFixed(1)) : 0,
        firmRankByDeals: rDealsIdx >= 0 ? rDealsIdx + 1 : null,
        firmRankByValue: rValIdx >= 0 ? rValIdx + 1 : null,
        activeFirmsInService: svcByDeals.length,
        topCompetitors: svcByDeals.slice(0, 5).map(a => ({
          name: a.name,
          deals: a.byService[svc].ids.size,
          value: a.byService[svc].val,
          isTarget: a.isTarget,
        }))
      }
    })

    // 9. Sede Breakdown (for multi-office firms)
    const sedeMap = new Map<string, {
      id: string; name: string; sede: string; country: string;
      ids: Set<string>; pub: number; conf: number; val: number;
      svcCount: Record<string, number>; indCount: Record<string, number>
    }>()
    for (const f of matchingFirms) {
      const { sede } = splitFirmName(f.name)
      sedeMap.set(f.id, {
        id: f.id,
        name: f.name.trim(),
        sede,
        country: f.country || 'Internacional',
        ids: new Set(),
        pub: 0,
        conf: 0,
        val: 0,
        svcCount: {},
        indCount: {},
      })
    }
    for (const tx of firmFocusPeriodTxs) {
      const val = getVal(tx)
      const inds = getIndustries(tx)
      for (const adv of tx.advisors || []) {
        const s = sedeMap.get(adv.firm?.id)
        if (!s || s.ids.has(tx.id)) continue
        s.ids.add(tx.id)
        if (val > 0) { s.pub++; s.val += val } else { s.conf++ }
        s.svcCount[tx.type] = (s.svcCount[tx.type] || 0) + 1
        for (const ind of inds) s.indCount[ind] = (s.indCount[ind] || 0) + 1
      }
    }
    const sedeBreakdown: SedePerformanceRow[] = Array.from(sedeMap.values())
      .filter(s => s.ids.size > 0)
      .sort((a, b) => b.ids.size - a.ids.size || b.val - a.val)
      .map(s => ({
        id: s.id,
        name: s.name,
        sede: s.sede,
        country: s.country,
        deals: s.ids.size,
        publicDeals: s.pub,
        confidentialDeals: s.conf,
        value: s.val,
        avgTicket: s.pub > 0 ? s.val / s.pub : 0,
        topService: Object.entries(s.svcCount).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/D',
        topIndustry: Object.entries(s.indCount).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/D',
      }))

    // 10. Top 10 Industries + White-Space Radar (Slides 9 & 16)
    interface GenericAgg {
      name: string
      periodIds: Set<string>
      periodPub: number
      periodConf: number
      periodVal: number
      currentH1Ids: Set<string>
      currentH1Val: number
      firmIds: Set<string>
      byYear: Record<number, { ids: Set<string>; val: number }>
    }
    const makeGenericAgg = (name: string): GenericAgg => ({
      name,
      periodIds: new Set(),
      periodPub: 0,
      periodConf: 0,
      periodVal: 0,
      currentH1Ids: new Set(),
      currentH1Val: 0,
      firmIds: new Set(),
      byYear: {
        [years[0]]: { ids: new Set(), val: 0 },
        [years[1]]: { ids: new Set(), val: 0 },
        [years[2]]: { ids: new Set(), val: 0 },
      }
    })

    const indMap = new Map<string, GenericAgg>()
    const finMap = new Map<string, GenericAgg>()
    const corpMap = new Map<string, GenericAgg>()

    const h1Start = new Date(Date.UTC(years[0], 0, 1))
    const h1End = new Date(Date.UTC(years[0], 5, 30, 23, 59, 59, 999))

    for (const tx of marketRawTxs) {
      const effDate = getEffectiveDate(tx)
      if (!effDate) continue
      const y = effDate.getUTCFullYear()
      const isInSel = effDate >= periodStart && effDate <= periodEnd
      const isInH1 = effDate >= h1Start && effDate <= h1End
      const val = getVal(tx)
      const isFirm = firmFocusIds.has(tx.id) || (tx.advisors || []).some((a: any) => targetFirmIdSet.has(a.firm?.id))

      // Industries
      for (const indName of getIndustries(tx)) {
        if (!indMap.has(indName)) indMap.set(indName, makeGenericAgg(indName))
        const g = indMap.get(indName)!
        if (isInSel && !g.periodIds.has(tx.id)) {
          g.periodIds.add(tx.id)
          if (val > 0) { g.periodPub++; g.periodVal += val } else { g.periodConf++ }
          if (isFirm) g.firmIds.add(tx.id)
        }
        if (isInH1 && !g.currentH1Ids.has(tx.id)) {
          g.currentH1Ids.add(tx.id)
          if (val > 0) g.currentH1Val += val
        }
        if (g.byYear[y] && !g.byYear[y].ids.has(tx.id)) {
          g.byYear[y].ids.add(tx.id)
          if (val > 0) g.byYear[y].val += val
        }
      }

      // Companies vs Financial Entities
      for (const comp of tx.companies || []) {
        const cName = comp.company?.name?.trim()
        if (!cName) continue
        const targetMap = isFinancialEntity(cName, comp.role) ? finMap : corpMap
        if (!targetMap.has(cName)) targetMap.set(cName, makeGenericAgg(cName))
        const g = targetMap.get(cName)!
        if (isInSel && !g.periodIds.has(tx.id)) {
          g.periodIds.add(tx.id)
          if (val > 0) { g.periodPub++; g.periodVal += val } else { g.periodConf++ }
          if (isFirm) g.firmIds.add(tx.id)
        }
        if (isInH1 && !g.currentH1Ids.has(tx.id)) {
          g.currentH1Ids.add(tx.id)
          if (val > 0) g.currentH1Val += val
        }
        if (g.byYear[y] && !g.byYear[y].ids.has(tx.id)) {
          g.byYear[y].ids.add(tx.id)
          if (val > 0) g.byYear[y].val += val
        }
      }
    }

    const finalizeGenericMap = (map: Map<string, GenericAgg>, sortBy: 'deals' | 'value' = 'deals'): MultiYearRankRow[] => {
      const arr = Array.from(map.values()).filter(g => g.periodIds.size > 0)
      const rY1 = new Map<string, number>()
      const rY2 = new Map<string, number>()
      Array.from(map.values())
        .filter(g => g.byYear[years[1]].ids.size > 0)
        .sort((a, b) => sortBy === 'value'
          ? (b.byYear[years[1]].val - a.byYear[years[1]].val || b.byYear[years[1]].ids.size - a.byYear[years[1]].ids.size)
          : (b.byYear[years[1]].ids.size - a.byYear[years[1]].ids.size || b.byYear[years[1]].val - a.byYear[years[1]].val))
        .forEach((g, i) => rY1.set(g.name, i + 1))
      Array.from(map.values())
        .filter(g => g.byYear[years[2]].ids.size > 0)
        .sort((a, b) => sortBy === 'value'
          ? (b.byYear[years[2]].val - a.byYear[years[2]].val || b.byYear[years[2]].ids.size - a.byYear[years[2]].ids.size)
          : (b.byYear[years[2]].ids.size - a.byYear[years[2]].ids.size || b.byYear[years[2]].val - a.byYear[years[2]].val))
        .forEach((g, i) => rY2.set(g.name, i + 1))

      arr.sort((a, b) => {
        if (sortBy === 'value') return b.periodVal - a.periodVal || b.periodIds.size - a.periodIds.size
        return b.periodIds.size - a.periodIds.size || b.periodVal - a.periodVal
      })

      return arr.map((g, idx) => {
        const sharePct = g.periodIds.size > 0 ? Number(((g.firmIds.size / g.periodIds.size) * 100).toFixed(1)) : 0
        return {
          name: g.name,
          dealsCurrent: g.periodIds.size,
          publicDealsCurrent: g.periodPub,
          confidentialDealsCurrent: g.periodConf,
          valueCurrent: g.periodVal,
          rankCurrent: idx + 1,
          dealsPrev1: g.byYear[years[1]].ids.size,
          valuePrev1: g.byYear[years[1]].val,
          rankPrev1: rY1.get(g.name) || null,
          dealsPrev2: g.byYear[years[2]].ids.size,
          valuePrev2: g.byYear[years[2]].val,
          rankPrev2: rY2.get(g.name) || null,
          growthDealsPct: calcGrowthPct(g.byYear[years[0]].ids.size, g.byYear[years[1]].ids.size),
          growthValuePct: calcGrowthPct(g.byYear[years[0]].val, g.byYear[years[1]].val),
          currentH1Value: g.currentH1Val,
          firmDealsInItem: g.firmIds.size,
          firmSharePct: sharePct,
          workedWithFirm: g.firmIds.size > 0,
          isWhiteSpace: g.periodIds.size >= 3 && sharePct < 5,
        }
      })
    }

    const allIndustriesRanked = finalizeGenericMap(indMap, rankSortBy)
    const topIndustries = allIndustriesRanked.slice(0, 10)
    const whiteSpaceIndustries = allIndustriesRanked
      .filter(i => i.name !== 'Varios / Sin Clasificar' && (i.firmDealsInItem || 0) === 0 && i.dealsCurrent >= 2)
      .slice(0, 6)
    const topFinancialEntities = finalizeGenericMap(finMap, rankSortBy).slice(0, 10)
    const topCompanies = finalizeGenericMap(corpMap, rankSortBy).slice(0, 10)

    // 11. Internal Firm Intelligence: Top Lawyers, Cross-Border Corridors, Frequent Counterparts
    const lawyerMap = new Map<string, { name: string; deals: number; value: number; svcCount: Record<string, number> }>()
    const corridorMap = new Map<string, { country: string; deals: number; value: number }>()
    const counterpartMap = new Map<string, { name: string; sharedDeals: number; sharedValue: number }>()

    for (const tx of firmFocusPeriodTxs) {
      const val = getVal(tx)

      // Lawyers on the firm's deals
      for (const l of tx.lawyers || []) {
        const lName = l.lawyer?.name?.trim()
        if (!lName) continue
        if (!lawyerMap.has(lName)) lawyerMap.set(lName, { name: lName, deals: 0, value: 0, svcCount: {} })
        const agg = lawyerMap.get(lName)!
        agg.deals++
        agg.value += val
        agg.svcCount[tx.type] = (agg.svcCount[tx.type] || 0) + 1
      }

      // Cross-border partner countries
      const txCountries = getCountries(tx)
      for (const c of txCountries) {
        if (!isLatamWide && c.toLowerCase() === jurisdiction.toLowerCase()) continue
        if (!corridorMap.has(c)) corridorMap.set(c, { country: c, deals: 0, value: 0 })
        const cAgg = corridorMap.get(c)!
        cAgg.deals++
        cAgg.value += val
      }

      // Co-advising / opposing firms in same transactions
      const seenOtherBases = new Set<string>()
      for (const adv of tx.advisors || []) {
        const f = adv.firm
        if (!f?.name || targetFirmIdSet.has(f.id)) continue
        const otherBase = splitFirmName(f.name).base
        if (otherBase.toLowerCase() === firmBaseName.trim().toLowerCase() || seenOtherBases.has(otherBase)) continue
        seenOtherBases.add(otherBase)
        if (!counterpartMap.has(otherBase)) counterpartMap.set(otherBase, { name: otherBase, sharedDeals: 0, sharedValue: 0 })
        const cp = counterpartMap.get(otherBase)!
        cp.sharedDeals++
        cp.sharedValue += val
      }
    }

    const topLawyers = Array.from(lawyerMap.values())
      .sort((a, b) => b.deals - a.deals || b.value - a.value)
      .slice(0, 10)
      .map(l => ({
        name: l.name,
        deals: l.deals,
        value: l.value,
        topService: Object.entries(l.svcCount).sort((a, b) => b[1] - a[1])[0]?.[0] || 'M&A',
      }))

    const crossBorderCorridors = Array.from(corridorMap.values())
      .sort((a, b) => b.deals - a.deals || b.value - a.value)
      .slice(0, 8)
      .map(c => ({
        ...c,
        pct: firmDeals > 0 ? Number(((c.deals / firmDeals) * 100).toFixed(1)) : 0,
      }))

    const frequentCounterparts = Array.from(counterpartMap.values())
      .sort((a, b) => b.sharedDeals - a.sharedDeals || b.sharedValue - a.sharedValue)
      .slice(0, 8)

    // 12. Emblematic Deals (Top 5 Firm + Top 5 Market)
    const mapEmblematic = (tx: any, isFirmDeal: boolean) => {
      const val = getVal(tx)
      const eff = getEffectiveDate(tx)
      const uniqueFirmNames = [...new Set((tx.advisors || []).map((a: any) => a.firm?.name).filter(Boolean))]
      return {
        id: tx.id,
        title: tx.title,
        type: tx.type,
        value: val > 0 ? val : null,
        valueString: tx.valueString || (val > 0 ? formatUsdCompact(val) : 'Valor confidencial'),
        date: eff ? eff.toISOString().slice(0, 10) : 'N/D',
        country: tx.country || 'N/D',
        industries: getIndustries(tx).join(', '),
        firms: uniqueFirmNames.join(', ') || 'N/D',
        companies: [...new Set((tx.companies || []).map((c: any) => c.company?.name).filter(Boolean))].join(', ') || 'N/D',
        lawyers: [...new Set((tx.lawyers || []).map((l: any) => l.lawyer?.name).filter(Boolean))].slice(0, 6).join(', ') || 'N/D',
        excerpt: cleanExcerptText(tx.excerpt).slice(0, 380),
        isFirmDeal,
      }
    }

    const emblematicFirmDeals = [...firmFocusPeriodTxs]
      .sort((a, b) => getVal(b) - getVal(a) || (getEffectiveDate(b)?.getTime() || 0) - (getEffectiveDate(a)?.getTime() || 0))
      .slice(0, 5)
      .map(tx => mapEmblematic(tx, true))

    const emblematicMarketDeals = [...marketPeriodTxs]
      .sort((a, b) => getVal(b) - getVal(a) || (getEffectiveDate(b)?.getTime() || 0) - (getEffectiveDate(a)?.getTime() || 0))
      .slice(0, 5)
      .map(tx => mapEmblematic(tx, firmFocusIds.has(tx.id)))

    const emblematicFinancialDeals = marketPeriodTxs
      .filter(tx => (tx.companies || []).some((c: any) => c.company?.name && isFinancialEntity(c.company.name, c.role)))
      .sort((a, b) => getVal(b) - getVal(a) || (getEffectiveDate(b)?.getTime() || 0) - (getEffectiveDate(a)?.getTime() || 0))
      .slice(0, 3)
      .map(tx => mapEmblematic(tx, firmFocusIds.has(tx.id)))

    // 13. Executive AI Insights (OpenAI GPT-6.1 Terra with GPT-6 Luna & deterministic fallback)
    const strongestService = [...serviceMix].sort((a, b) => b.firmDeals - a.firmDeals || b.firmValue - a.firmValue)[0]
    const topFirmInd = [...topIndustries].sort((a, b) => (b.firmDealsInItem || 0) - (a.firmDealsInItem || 0))[0]
    const untargetedBanks = topFinancialEntities.filter(f => !f.workedWithFirm).slice(0, 3)
    const untargetedCorps = topCompanies.filter(c => !c.workedWithFirm).slice(0, 3)
    const jurisdictionLabel = isLatamWide ? 'Toda Latinoamérica' : jurisdiction
    const scopeLabel = serviceFilter === 'Todas'
      ? 'las 3 áreas transaccionales combinadas (M&A, Financiamientos y Emisiones)'
      : `el área transaccional de ${serviceFilter}`
    const historicalRangeLabel = historicalStartYear && historicalEndYear
      ? `${historicalStartYear}–${historicalEndYear}`
      : 'histórico Ágora'

    const activeServiceMix = serviceMix.filter(s => s.firmDeals > 0)
    const perAreaSummaryText = activeServiceMix.length > 0
      ? activeServiceMix
          .map(s => `${s.service}: ${s.firmDeals} ops (${formatUsdCompact(s.firmValue)}, ${s.firmRankByDeals ? `#${s.firmRankByDeals} Vol` : 's/r'}${s.firmRankByValue ? ` / #${s.firmRankByValue} Monto` : ''}, ticket prom. ${formatUsdCompact(s.firmAvgTicket)})`)
          .join('; ')
      : 'sin operaciones registradas en las áreas filtradas durante el periodo'

    const deterministicInsights: AiExecutiveInsights = {
      source: 'deterministic',
      headline: rankByDeals
        ? `${targetDisplayKey} ocupa la posición #${rankByDeals} en volumen consolidado${rankByValue ? ` (#${rankByValue} en monto divulgado)` : ''} en ${jurisdictionLabel} con ${firmDeals} operaciones (${marketShareDealsPct}%) y ${formatUsdCompact(firmValue)} asesorados.`
        : `Radiografía estratégica de ${targetDisplayKey} frente al mercado transaccional de ${jurisdictionLabel} (${marketDeals} operaciones).`,
      resumenEjecutivo: [
        `Durante el periodo analizado (${periodLabel}), considerando ${scopeLabel}, el mercado de ${jurisdictionLabel} registró ${marketDeals} operaciones por un monto acumulado divulgado de ${formatUsdCompact(marketValue)} (ticket promedio de ${formatUsdCompact(marketAvgTicket)}). En este universo, ${targetDisplayKey} asesoró ${firmDeals} transacciones (${firmPublicDeals} con monto divulgado y ${firmConfidentialDeals} confidenciales) por ${formatUsdCompact(firmValue)}, logrando una cuota global de ${marketShareDealsPct}% en volumen y ${marketShareValuePct}% en valor.`,
        `Desglose por área transaccional de ${targetDisplayKey}: ${perAreaSummaryText}. La concentración del segmento Prime (Top 10 firmas) representa el ${kpiMatrix[0]?.primeConcentrationPct || 0}% de las operaciones en ${jurisdictionLabel}, mientras la firma mantiene un alcance cross-border del ${firmCrossBorderPct}%.`
      ],
      fortalezasCompetitivas: [
        strongestService && strongestService.firmDeals > 0
          ? `Principal motor en ${strongestService.service}: ${strongestService.firmDeals} operaciones por ${formatUsdCompact(strongestService.firmValue)} (${strongestService.firmMarketShareDealsPct}% de cuota en el área, Ranking ${strongestService.firmRankByDeals ? `#${strongestService.firmRankByDeals} en volumen` : 'N/D'}${strongestService.firmRankByValue ? ` y #${strongestService.firmRankByValue} en monto` : ''}, ticket promedio ${formatUsdCompact(strongestService.firmAvgTicket)}).`
          : `Track record histórico consolidado de ${totalHistoricalFirmDeals} transacciones verificadas en Ágora LexLatin (${historicalRangeLabel}).`,
        topFirmInd && (topFirmInd.firmDealsInItem || 0) > 0
          ? `Tracción sectorial comprobada en ${topFirmInd.name}, donde ${targetDisplayKey} asesoró ${topFirmInd.firmDealsInItem} de ${topFirmInd.dealsCurrent} transacciones (${topFirmInd.firmSharePct}% de cuota sectorial).`
          : `Ticket promedio divulgado global de ${formatUsdCompact(firmAvgTicket)} frente a la media de ${formatUsdCompact(marketAvgTicket)} en ${jurisdictionLabel}.`,
        crossBorderCorridors.length > 0
          ? `Capacidad transfronteriza activa (${firmCrossBorderPct}% de operaciones cross-border), liderada por el corredor con ${crossBorderCorridors[0].country} (${crossBorderCorridors[0].deals} operaciones).`
          : `Base sólida de ${totalHistoricalFirmDeals} transacciones históricas documentadas en Ágora LexLatin (${historicalRangeLabel}).`
      ],
      oportunidadesComerciales: [
        whiteSpaceIndustries.length > 0
          ? `Espacios blancos sectoriales (M&A, Financiamientos y Emisiones): ${whiteSpaceIndustries.slice(0, 3).map(w => `${w.name} (${w.dealsCurrent} ops / ${formatUsdCompact(w.valueCurrent)})`).join(', ')} concentran fuerte actividad sin presencia actual de la firma.`
          : `Profundizar cuota en las industrias líderes (${topIndustries.slice(0, 2).map(i => i.name).join(' y ')}) donde el mercado concentra la mayor liquidez.`,
        untargetedBanks.length > 0
          ? `Entidades financieras objetivo para Financiamientos y Emisiones (sin mandatos registrados en el periodo): ${untargetedBanks.map(b => `${b.name} (${b.dealsCurrent} ops)`).join(', ')}.`
          : `Fortalecer relaciones recurrentes con la banca de inversión líder activa en Financiamientos y Emisiones en ${jurisdictionLabel}.`,
        untargetedCorps.length > 0
          ? `Corporativos emisores y adquirentes objetivo para M&A y Emisiones sin cobertura actual: ${untargetedCorps.map(c => `${c.name} (${c.dealsCurrent} ops)`).join(', ')}.`
          : `Expandir participación en áreas transaccionales con menor cuota relativa según el desglose por práctica.`
      ],
      posicionamientoCompetitivo: `En el ranking consolidado (${scopeLabel}), ${targetDisplayKey} se ubica en el segmento ${tierLabel}${rankByDeals ? ` (#${rankByDeals} en volumen${rankByValue ? `, #${rankByValue} en monto divulgado` : ''})` : ''}, compitiendo frente a ${topPrimeFirms.filter(f => !f.isTargetFirm).slice(0, 3).map(f => `${f.name} (${f.dealsCurrent} ops / ${formatUsdCompact(f.valueCurrent)})`).join(', ')}.${strongestService && strongestService.firmDeals > 0 ? ` Por área específica, destaca en ${strongestService.service} (${strongestService.firmRankByDeals ? `#${strongestService.firmRankByDeals} Vol` : 'actividad activa'}).` : ''}`,
      perspectivaProximoTrimestre: `Recomendación estratégica BD: priorizar acercamientos comerciales en los sectores white-space identificados y estructurar propuestas de valor dirigidas a las entidades financieras y corporativos activos en ${jurisdictionLabel}, apalancando el track record de los casos emblemáticos del periodo.`
    }

    let aiInsights: AiExecutiveInsights = deterministicInsights
    let finalTelemetry: AiUsageTelemetry = {
      model: includeAiInsights ? 'deterministic-fallback' : 'deterministic',
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningTokens: 0,
      textTokens: 0,
      totalTokens: 0,
      inputCostUsd: 0,
      outputCostUsd: 0,
      estimatedCostUsd: 0,
      durationMs: 0,
      ratesLabel: 'Motor Determinístico BI ($0.00)',
    }

    if (includeAiInsights && process.env.OPENAI_API_KEY) {
      const dataBrief = {
        firmaEvaluada: targetDisplayKey,
        marcaBase: firmBaseName.trim(),
        sedesIncluidas: matchingFirms.map(f => f.name),
        todasLasSedesIncluidas: allSedesIncluded,
        jurisdiccionBenchmark: jurisdictionLabel,
        alcanceAreasTransaccionales: scopeLabel,
        periodo: periodLabel,
        rangoHistoricoAgora: historicalRangeLabel,
        scorecardConsolidado: {
          firmDeals, firmDisclosedValueDeals: firmPublicDeals, firmConfidentialDeals,
          firmValue: formatUsdCompact(firmValue), firmAvgTicket: formatUsdCompact(firmAvgTicket),
          marketDeals, marketValue: formatUsdCompact(marketValue), marketAvgTicket: formatUsdCompact(marketAvgTicket),
          marketShareDealsPct, marketShareValuePct, rankByDeals, rankByValue,
          totalFirmasActivasMercado: rankedFirmsAll.length, tierLabel, yoyDealsDeltaPct, firmCrossBorderPct
        },
        desglosePorAreaTransaccional: serviceMix.map(s => ({
          area: s.service,
          firmDeals: s.firmDeals,
          firmDisclosedValueDeals: s.firmPublicDeals,
          firmConfidentialDeals: s.firmConfidentialDeals,
          firmValue: formatUsdCompact(s.firmValue),
          firmAvgTicket: formatUsdCompact(s.firmAvgTicket),
          marketDeals: s.marketDeals,
          marketValue: formatUsdCompact(s.marketValue),
          marketAvgTicket: formatUsdCompact(s.marketAvgTicket),
          cuotaVolumenPct: s.firmMarketShareDealsPct,
          cuotaValorPct: s.firmMarketShareValuePct,
          rankingVolumenArea: s.firmRankByDeals,
          rankingMontoArea: s.firmRankByValue,
          firmasActivasEnArea: s.activeFirmsInService,
        })),
        primeConcentrationPct: kpiMatrix[0]?.primeConcentrationPct,
        topCompetitorsConsolidado: topPrimeFirms.slice(0, 6).map(f => ({ name: f.name, deals: f.dealsCurrent, val: formatUsdCompact(f.valueCurrent), isTarget: f.isTargetFirm })),
        topIndustries: topIndustries.slice(0, 6).map(i => ({ name: i.name, marketDeals: i.dealsCurrent, firmDeals: i.firmDealsInItem, val: formatUsdCompact(i.valueCurrent) })),
        whiteSpaceIndustries: whiteSpaceIndustries.slice(0, 4).map(i => ({ name: i.name, marketDeals: i.dealsCurrent, val: formatUsdCompact(i.valueCurrent) })),
        untargetedBanks: untargetedBanks.map(b => ({ name: b.name, deals: b.dealsCurrent, val: formatUsdCompact(b.valueCurrent) })),
        untargetedCorps: untargetedCorps.map(c => ({ name: c.name, deals: c.dealsCurrent, val: formatUsdCompact(c.valueCurrent) })),
        topCorridors: crossBorderCorridors.slice(0, 4),
        topEmblematicFirmDeal: emblematicFirmDeals[0]?.title || null,
      }

      const aiPrompt = `Eres el Director de Inteligencia de Mercado Legal de LexLatin / Ágora Plus, preparando un informe estratégico de consultoría (nivel McKinsey/Chambers) para el Comité de Dirección y Socios de "${targetDisplayKey}".

REGLAS ESTRICTAS DE PRECISIÓN, TERMINOLOGÍA Y CLARIDAD:
1. Usa EXCLUSIVAMENTE los datos reales del JSON (NUNCA inventes cifras, rankings ni empresas, y NUNCA contradigas scorecardConsolidado ni desglosePorAreaTransaccional).
2. Terminología unificada obligatoria: usa siempre "áreas transaccionales" (M&A, Financiamientos y Emisiones) y "monto divulgado" (NUNCA digas "monto público" porque se confunde con sector público/gobierno).
3. En el Párrafo 1 del resumenEjecutivo DEBES dejar explícito el alcance del reporte (${scopeLabel}) y reportar las cifras consolidadas exactas de "${targetDisplayKey}" en ${jurisdictionLabel}.
4. En el Párrafo 2 del resumenEjecutivo DEBES resumir el desempeño desglosado por cada área transaccional activa (citando monto acumulado, posición en ranking del área y ticket promedio), dejando cristalino que el reporte abarca las 3 áreas combinadas (o el área filtrada).
5. En "oportunidadesComerciales" (recomendaciones estratégicas de Business Development basadas en huecos de mercado) DEBES especificar explícitamente a qué área(s) transaccional(es) aplica cada oportunidad (ej. M&A, Financiamientos, Emisiones o las 3 áreas).
6. En "posicionamientoCompetitivo" DEBES separar claramente la posición en el ranking consolidado (${scopeLabel}) del posicionamiento por área específica (NUNCA mezcles Financiamientos con operaciones consolidadas sin aclararlo).
7. Nunca afirmes que la firma "lidera el mercado" si su rankByDeals no es #1.

Responde ÚNICAMENTE con un JSON válido (sin markdown ni bloques de código) con esta estructura exacta:
{
  "headline": "Titular ejecutivo preciso de 1 línea con la posición exacta, volumen y monto divulgado de ${targetDisplayKey} en ${jurisdictionLabel}",
  "resumenEjecutivo": ["Párrafo 1 (50-70 palabras): alcance exacto (${scopeLabel}), desempeño consolidado de la firma vs mercado y cuota", "Párrafo 2 (55-75 palabras): desglose claro por áreas transaccionales activas (M&A, Financiamientos, Emisiones) indicando monto acumulado, posición por área y ticket promedio"],
  "fortalezasCompetitivas": ["Fortaleza 1 citando área transaccional exacta, ranking de área, monto o ticket promedio", "Fortaleza 2 con cifra exacta", "Fortaleza 3 con cifra exacta"],
  "oportunidadesComerciales": ["Recomendación BD 1 citando industrias white-space, cifras y áreas transaccionales aplicables", "Recomendación BD 2 citando entidades financieras objetivo (Financiamientos/Emisiones)", "Recomendación BD 3 citando corporativos objetivo o área transaccional con mayor potencial de crecimiento"],
  "posicionamientoCompetitivo": "Análisis conciso (45-60 palabras) diferenciando claramente el ranking consolidado frente al Top 10 vs. el liderazgo por área transaccional específica",
  "perspectivaProximoTrimestre": "Recomendación táctica accionable para el próximo trimestre (40-55 palabras) para el equipo de Business Development"
}

DATOS REALES DE ÁGORA:
${JSON.stringify(dataBrief)}`

      const candidateModels = [...new Set([
        process.env.OPENAI_REPORT_MODEL || 'gpt-6.1-terra',
        'gpt-6-luna',
      ])]

      for (const modelId of candidateModels) {
        const aiStartMs = Date.now()
        try {
          const isReasoning = /^(gpt-6|gpt-5|o[134])/.test(modelId)
          const { text, usage } = await generateText({
            model: openai(modelId),
            ...(isReasoning
              ? { providerOptions: { openai: { forceReasoning: true, reasoningEffort: 'low' } } }
              : { temperature: 0.25 }),
            prompt: aiPrompt,
          })
          const durationMs = Date.now() - aiStartMs

          const inputTokens = usage?.inputTokens ?? 0
          const cachedInputTokens = usage?.inputTokenDetails?.cacheReadTokens ?? usage?.cachedInputTokens ?? 0
          const outputTokens = usage?.outputTokens ?? 0
          const reasoningTokens = usage?.outputTokenDetails?.reasoningTokens ?? usage?.reasoningTokens ?? 0
          const textTokens = usage?.outputTokenDetails?.textTokens ?? Math.max(0, outputTokens - reasoningTokens)
          const totalTokens = usage?.totalTokens ?? (inputTokens + outputTokens)
          const cost = computeOpenAiUsageCost({
            model: modelId,
            inputTokens,
            cachedInputTokens,
            outputTokens,
          })

          const telemetryObj: AiUsageTelemetry = {
            model: modelId,
            inputTokens,
            cachedInputTokens,
            outputTokens,
            reasoningTokens,
            textTokens,
            totalTokens,
            inputCostUsd: cost.inputCostUsd,
            outputCostUsd: cost.outputCostUsd,
            estimatedCostUsd: cost.estimatedCostUsd,
            durationMs,
            ratesLabel: cost.ratesLabel,
          }

          const cleanedJson = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim()
          const parsed = JSON.parse(cleanedJson)
          if (parsed?.headline && Array.isArray(parsed?.resumenEjecutivo) && Array.isArray(parsed?.oportunidadesComerciales)) {
            finalTelemetry = telemetryObj
            aiInsights = {
              source: 'openai',
              modelUsed: modelId,
              telemetry: isAdmin ? telemetryObj : undefined,
              headline: parsed.headline,
              resumenEjecutivo: parsed.resumenEjecutivo,
              fortalezasCompetitivas: parsed.fortalezasCompetitivas || deterministicInsights.fortalezasCompetitivas,
              oportunidadesComerciales: parsed.oportunidadesComerciales,
              posicionamientoCompetitivo: parsed.posicionamientoCompetitivo || deterministicInsights.posicionamientoCompetitivo,
              perspectivaProximoTrimestre: parsed.perspectivaProximoTrimestre || deterministicInsights.perspectivaProximoTrimestre,
            }
            break
          }
        } catch (aiErr) {
          console.warn(`[REPORT_AI_FALLBACK:${modelId}]`, aiErr)
        }
      }
    }

    if (!aiInsights.telemetry && isAdmin) {
      aiInsights = { ...aiInsights, telemetry: finalTelemetry }
    }

    const reportId = `AG-BI-${refYear}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`

    // Persist AI token & cost log for admin observability (non-blocking)
    await prisma.reportUsageLog.create({
      data: {
        reportId,
        userId: dbUser.id,
        userEmail: dbUser.email,
        firmName: targetDisplayKey,
        jurisdiction: isLatamWide ? 'Toda Latinoamérica' : jurisdiction,
        periodLabel,
        model: finalTelemetry.model,
        inputTokens: finalTelemetry.inputTokens,
        cachedInputTokens: finalTelemetry.cachedInputTokens,
        outputTokens: finalTelemetry.outputTokens,
        reasoningTokens: finalTelemetry.reasoningTokens,
        totalTokens: finalTelemetry.totalTokens,
        estimatedCostUsd: finalTelemetry.estimatedCostUsd,
        durationMs: finalTelemetry.durationMs,
      },
    }).catch((logErr: any) => console.error('[REPORT_USAGE_LOG_ERROR]', logErr))

    const payload: IntelligenceReportData = {
      meta: {
        generatedAt: new Date().toISOString(),
        reportId,
        firmBaseName: firmBaseName.trim(),
        selectedSedesLabels: matchingFirms.map(f => f.name.trim()),
        allSedesIncluded,
        jurisdiction: isLatamWide ? 'Toda Latinoamérica' : jurisdiction,
        coCountryFilter: hasCoCountry ? coCountryFilter : 'Todos',
        industryFilter: hasIndustryFilter ? industryFilter : 'Todas',
        periodLabel,
        periodPreset,
        dateStart: periodStart.toISOString().slice(0, 10),
        dateEnd: periodEnd.toISOString().slice(0, 10),
        serviceFilter,
        rankSortBy,
        reportFormat,
        customClientLabel: customClientLabel.trim() || `Comité de Dirección · ${firmBaseName.trim()}`,
        yearsLabel: years,
      },
      scorecard: {
        firmDeals,
        firmPublicDeals,
        firmConfidentialDeals,
        firmValue,
        firmAvgTicket,
        firmCrossBorderDeals,
        firmCrossBorderPct,
        marketDeals,
        marketPublicDeals,
        marketValue,
        marketAvgTicket,
        marketActiveFirms: rankedFirmsAll.length,
        marketShareDealsPct,
        marketShareValuePct,
        rankByDeals,
        rankByValue,
        tierLabel,
        yoyDealsDeltaPct,
        yoyValueDeltaPct,
        totalHistoricalFirmDeals,
        historicalStartYear,
        historicalEndYear,
      },
      aiInsights,
      timeSeries: {
        monthly6m,
        semesters4,
        years3,
      },
      kpiMatrix,
      topPrimeFirms,
      targetFirmRowIfOutsideTop10,
      emergingFirms,
      serviceMix,
      sedeBreakdown,
      topIndustries,
      whiteSpaceIndustries,
      topFinancialEntities,
      topCompanies,
      topLawyers,
      crossBorderCorridors,
      frequentCounterparts,
      emblematicFirmDeals,
      emblematicMarketDeals,
      emblematicFinancialDeals,
    }

    return NextResponse.json(payload)
  } catch (error: any) {
    console.error('[API_REPORTS_INTELLIGENCE_ERROR]', error)
    return NextResponse.json({ error: error.message || 'Error al generar el reporte de inteligencia.' }, { status: 500 })
  }
}
