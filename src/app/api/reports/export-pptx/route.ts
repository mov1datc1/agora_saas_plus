import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import { generateIntelligenceReportPptx } from '@/lib/reportPptxGenerator'
import type { IntelligenceReportData } from '@/types/intelligenceReport'
import type { ReportSectionsConfig } from '@/lib/reportPdfGenerator'

export const maxDuration = 60
export const revalidate = 0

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
        include: { subscription: true },
      }),
      prisma.systemConfig.findUnique({ where: { id: 'global' }, select: { copilotEnabled: true } }),
    ])

    const isAdmin = dbUser?.role === 'ADMIN' || dbUser?.role === 'SUPERADMIN'
    const hasSub = dbUser?.subscription?.status === 'ACTIVE' || dbUser?.subscription?.status === 'TRIAL'
    if (!dbUser || (!isAdmin && (!hasSub || !sysConfig?.copilotEnabled))) {
      return NextResponse.json({ error: 'Acceso restringido.' }, { status: 403 })
    }

    const body = (await req.json()) as {
      report?: IntelligenceReportData
      sections?: Partial<ReportSectionsConfig>
    }

    if (!body?.report?.meta?.firmBaseName) {
      return NextResponse.json({ error: 'Datos del reporte inválidos.' }, { status: 400 })
    }

    const pptxBuffer = await generateIntelligenceReportPptx(body.report, body.sections)

    const safeFirm = body.report.meta.firmBaseName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40)
    const safeJuris = (body.report.meta.jurisdiction || 'LatAm')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
    const dateStamp = new Date().toISOString().slice(0, 10)
    const filename = `Agora_Reporte_360_${safeFirm}_${safeJuris}_${dateStamp}.pptx`

    return new NextResponse(new Uint8Array(pptxBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error: any) {
    console.error('[API_REPORTS_EXPORT_PPTX_ERROR]', error)
    return NextResponse.json(
      { error: error?.message || 'Error al generar el archivo PowerPoint (.pptx).' },
      { status: 500 }
    )
  }
}
