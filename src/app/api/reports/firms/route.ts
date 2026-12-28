import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import type { FirmGroupOption } from '@/types/intelligenceReport'

export const revalidate = 0

const LATAM_PRIORITY = [
  'Toda Latinoamérica',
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

export async function GET() {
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
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const [firms, rawIndustries] = await Promise.all([
      prisma.firm.findMany({
        select: {
          id: true,
          name: true,
          country: true,
          _count: {
            select: {
              transactions: true
            }
          }
        }
      }),
      prisma.industry.findMany({
        select: {
          name: true,
          _count: {
            select: {
              transactions: true,
              transactionLinks: true,
            }
          }
        }
      })
    ])

    const groupsMap = new Map<string, {
      baseName: string
      totalDeals: number
      countryDeals: Map<string, number>
      sedes: Array<{ id: string; name: string; sede: string; country: string; dealsCount: number }>
    }>()

    const availableCountries = new Set<string>()

    for (const f of firms) {
      const dealsCount = f._count.transactions
      if (dealsCount <= 0) continue

      const { base, sede } = splitFirmName(f.name)
      const normalizedCountry = (f.country || 'Internacional').trim()
      if (normalizedCountry && normalizedCountry !== 'Internacional') {
        availableCountries.add(normalizedCountry)
      }

      if (!groupsMap.has(base)) {
        groupsMap.set(base, {
          baseName: base,
          totalDeals: 0,
          countryDeals: new Map(),
          sedes: []
        })
      }

      const group = groupsMap.get(base)!
      group.totalDeals += dealsCount
      group.countryDeals.set(normalizedCountry, (group.countryDeals.get(normalizedCountry) || 0) + dealsCount)
      group.sedes.push({
        id: f.id,
        name: f.name.trim(),
        sede,
        country: normalizedCountry,
        dealsCount
      })
    }

    const firmGroups: FirmGroupOption[] = Array.from(groupsMap.values())
      .map(g => {
        const sortedSedes = g.sedes.sort((a, b) => b.dealsCount - a.dealsCount)
        const countriesRanked = Array.from(g.countryDeals.entries()).sort((a, b) => b[1] - a[1])
        const primaryLatam = countriesRanked.find(([c]) => LATAM_PRIORITY.includes(c))?.[0]
        const primaryCountry = primaryLatam || (countriesRanked[0]?.[0] !== 'Internacional' ? countriesRanked[0]?.[0] : 'Toda Latinoamérica') || 'Toda Latinoamérica'

        return {
          baseName: g.baseName,
          totalDeals: g.totalDeals,
          countries: countriesRanked.map(([c]) => c),
          primaryCountry,
          sedes: sortedSedes
        }
      })
      .sort((a, b) => b.totalDeals - a.totalDeals)

    const jurisdictions: string[] = []
    for (const c of LATAM_PRIORITY) {
      if (c === 'Toda Latinoamérica' || availableCountries.has(c)) {
        jurisdictions.push(c)
        availableCountries.delete(c)
      }
    }
    const remaining = Array.from(availableCountries).sort((a, b) => a.localeCompare(b))

    const industries = [
      'Todas',
      ...rawIndustries
        .map(i => ({ name: i.name.trim(), cnt: Math.max(i._count.transactionLinks || 0, i._count.transactions || 0) }))
        .filter(i => i.cnt > 0 && i.name)
        .sort((a, b) => b.cnt - a.cnt)
        .map(i => i.name)
    ]

    return NextResponse.json({
      firmGroups,
      jurisdictions: [...jurisdictions, ...remaining],
      industries,
      totalFirmsCount: firmGroups.length
    })
  } catch (error: any) {
    console.error('[API_REPORTS_FIRMS_ERROR]', error)
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
