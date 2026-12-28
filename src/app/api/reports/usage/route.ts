import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'

export const revalidate = 0

export async function GET() {
  try {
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
      return NextResponse.json({ error: 'Solo administradores.' }, { status: 403 })
    }

    const now = new Date()
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    const [monthAgg, allTimeAgg, recentLogs] = await Promise.all([
      prisma.reportUsageLog.aggregate({
        where: { createdAt: { gte: monthStart } },
        _count: { id: true },
        _sum: {
          inputTokens: true,
          outputTokens: true,
          totalTokens: true,
          estimatedCostUsd: true,
        },
      }),
      prisma.reportUsageLog.aggregate({
        _count: { id: true },
        _sum: {
          inputTokens: true,
          outputTokens: true,
          totalTokens: true,
          estimatedCostUsd: true,
        },
      }),
      prisma.reportUsageLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          id: true,
          reportId: true,
          userEmail: true,
          firmName: true,
          jurisdiction: true,
          periodLabel: true,
          model: true,
          inputTokens: true,
          cachedInputTokens: true,
          outputTokens: true,
          reasoningTokens: true,
          totalTokens: true,
          estimatedCostUsd: true,
          durationMs: true,
          createdAt: true,
        },
      }),
    ])

    return NextResponse.json({
      month: {
        reportsCount: monthAgg._count.id || 0,
        inputTokens: monthAgg._sum.inputTokens || 0,
        outputTokens: monthAgg._sum.outputTokens || 0,
        totalTokens: monthAgg._sum.totalTokens || 0,
        estimatedCostUsd: Number((monthAgg._sum.estimatedCostUsd || 0).toFixed(6)),
      },
      allTime: {
        reportsCount: allTimeAgg._count.id || 0,
        inputTokens: allTimeAgg._sum.inputTokens || 0,
        outputTokens: allTimeAgg._sum.outputTokens || 0,
        totalTokens: allTimeAgg._sum.totalTokens || 0,
        estimatedCostUsd: Number((allTimeAgg._sum.estimatedCostUsd || 0).toFixed(6)),
      },
      recent: recentLogs.map((r: any) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    })
  } catch (error: any) {
    console.error('[API_REPORTS_USAGE_ERROR]', error)
    return NextResponse.json({ error: error.message || 'Error al cargar consumo IA.' }, { status: 500 })
  }
}
