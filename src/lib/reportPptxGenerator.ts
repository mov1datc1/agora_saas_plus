import PptxGenJS from 'pptxgenjs'
import type {
  IntelligenceReportData,
  MultiYearRankRow,
} from '@/types/intelligenceReport'
import {
  DEFAULT_FULL_SECTIONS,
  type ReportSectionsConfig,
} from '@/lib/reportPdfGenerator'

const C = {
  NAVY: '0B1220',
  NAVY_MID: '132036',
  NAVY_SOFT: '1E293B',
  SLATE_900: '0F172A',
  SLATE_700: '334155',
  SLATE_500: '64748B',
  SLATE_300: 'CBD5E1',
  SLATE_200: 'E2E8F0',
  BG_LIGHT: 'F8FAFC',
  WHITE: 'FFFFFF',
  CORAL: 'E05C50',
  CORAL_LIGHT: 'FFF1F0',
  CORAL_SOFT: 'FCA5A5',
  GOLD: 'B45309',
  GOLD_BG: 'FFFBEB',
  GOLD_BORDER: 'FDE68A',
  EMERALD: '047857',
  EMERALD_BG: 'ECFDF5',
  EMERALD_BORDER: 'A7F3D0',
  BLUE: '2563EB',
  BLUE_SOFT: '94A3B8',
}

const FONT = 'Calibri'

function fmtUsd(val: number | null | undefined): string {
  if (!val || val <= 0) return '—'
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`
  if (val >= 1e3) return `$${(val / 1e3).toFixed(0)}K`
  return `$${Math.round(val).toLocaleString('en-US')}`
}

function fmtDelta(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`
}

function fmtRank(r: number | null | undefined): string {
  return r ? `#${r}` : '—'
}

function trunc(text: string | null | undefined, max: number): string {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (s.length <= max) return s
  return `${s.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

type TableRow = PptxGenJS.TableRow
type TableCell = PptxGenJS.TableCell

function headerCell(text: string, align: 'left' | 'right' | 'center' = 'left', opts: Partial<PptxGenJS.TableCellProps> = {}): TableCell {
  return {
    text,
    options: {
      fill: { color: C.NAVY },
      color: C.WHITE,
      bold: true,
      fontSize: 7.5,
      fontFace: FONT,
      align,
      valign: 'middle',
      ...opts,
    },
  }
}

function bodyCell(
  text: string,
  align: 'left' | 'right' | 'center' = 'left',
  opts: Partial<PptxGenJS.TableCellProps> = {}
): TableCell {
  return {
    text,
    options: {
      color: C.SLATE_900,
      fontSize: 7.5,
      fontFace: FONT,
      align,
      valign: 'middle',
      ...opts,
    },
  }
}

export async function generateIntelligenceReportPptx(
  report: IntelligenceReportData,
  sectionsInput?: Partial<ReportSectionsConfig>
): Promise<Buffer> {
  const sections: ReportSectionsConfig = {
    ...DEFAULT_FULL_SECTIONS,
    ...(sectionsInput || {}),
  }

  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE' // 13.333 x 7.5 inches
  const displayFirmName = report.meta.allSedesIncluded
    ? report.meta.firmBaseName
    : report.meta.selectedSedesLabels.length === 1
      ? report.meta.selectedSedesLabels[0]
      : `${report.meta.firmBaseName} (${report.meta.selectedSedesLabels.length} sedes)`

  const [y0, y1, y2] = report.meta.yearsLabel
  const genDateStr = new Date(report.meta.generatedAt).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  pptx.title = `Reporte Inteligente 360° — ${displayFirmName}`
  pptx.subject = `Inteligencia Transaccional ${report.meta.jurisdiction} (${report.meta.periodLabel})`
  pptx.author = 'Ágora Plus · LexLatin'
  pptx.company = 'LexLatin'

  // Pre-calculate total slide count for clean footers
  const totalSlides =
    2 +
    (sections.evolution ? 1 : 0) +
    (sections.primeMatrix ? 1 : 0) +
    (sections.serviceAndSedes ? 1 : 0) +
    (sections.industries ? 1 : 0) +
    (sections.entities ? 1 : 0) +
    (sections.talentAndDeals ? 2 : 0)

  let slideIdx = 0

  const addStandardChrome = (
    slide: PptxGenJS.Slide,
    kicker: string,
    title: string,
    subtitle: string
  ) => {
    slideIdx += 1
    slide.background = { color: C.BG_LIGHT }

    // Top thin coral accent line
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.06,
      fill: { color: C.CORAL },
      line: { type: 'none' },
    })

    // Header band
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0.06,
      w: 13.333,
      h: 0.92,
      fill: { color: C.WHITE },
      line: { type: 'none' },
    })
    slide.addShape(pptx.ShapeType.line, {
      x: 0.45,
      y: 0.98,
      w: 12.433,
      h: 0,
      line: { color: C.SLATE_200, width: 1 },
    })

    // Eyebrow & title
    slide.addText(kicker.toUpperCase(), {
      x: 0.45,
      y: 0.14,
      w: 9.2,
      h: 0.2,
      fontFace: FONT,
      fontSize: 8.5,
      bold: true,
      color: C.CORAL,
      charSpacing: 1.2,
    })
    slide.addText(title, {
      x: 0.45,
      y: 0.34,
      w: 9.4,
      h: 0.36,
      fontFace: FONT,
      fontSize: 18,
      bold: true,
      color: C.SLATE_900,
    })
    slide.addText(subtitle, {
      x: 0.45,
      y: 0.7,
      w: 9.8,
      h: 0.22,
      fontFace: FONT,
      fontSize: 9,
      color: C.SLATE_500,
    })

    // Brand badge on right
    slide.addText('ÁGORA PLUS · LEXLATIN', {
      x: 10.1,
      y: 0.2,
      w: 2.78,
      h: 0.22,
      fontFace: FONT,
      fontSize: 9.5,
      bold: true,
      color: C.NAVY,
      align: 'right',
    })
    slide.addText(`${trunc(displayFirmName, 32)} · ${report.meta.jurisdiction}`, {
      x: 9.8,
      y: 0.44,
      w: 3.08,
      h: 0.22,
      fontFace: FONT,
      fontSize: 8,
      color: C.SLATE_500,
      align: 'right',
    })

    // Footer bar
    slide.addShape(pptx.ShapeType.line, {
      x: 0.45,
      y: 7.12,
      w: 12.433,
      h: 0,
      line: { color: C.SLATE_200, width: 0.75 },
    })
    slide.addText(
      `Confidencial · ${report.meta.customClientLabel} · Fuente: Ágora Plus LexLatin (${report.meta.periodLabel}) · ID ${report.meta.reportId}`,
      {
        x: 0.45,
        y: 7.17,
        w: 10.4,
        h: 0.24,
        fontFace: FONT,
        fontSize: 7.5,
        color: C.SLATE_500,
      }
    )
    slide.addText(`Diapositiva ${slideIdx} de ${totalSlides}`, {
      x: 11.1,
      y: 7.17,
      w: 1.78,
      h: 0.24,
      fontFace: FONT,
      fontSize: 7.5,
      bold: true,
      color: C.SLATE_700,
      align: 'right',
    })
  }

  // ============================================================================
  // SLIDE 1 — EXECUTIVE COVER (DARK NAVY)
  // ============================================================================
  {
    slideIdx += 1
    const s = pptx.addSlide()
    s.background = { color: C.NAVY }

    // Left vertical coral stripe
    s.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 0.16,
      h: 7.5,
      fill: { color: C.CORAL },
      line: { type: 'none' },
    })

    // Decorative right dark panel
    s.addShape(pptx.ShapeType.rect, {
      x: 9.65,
      y: 0,
      w: 3.683,
      h: 7.5,
      fill: { color: C.NAVY_MID },
      line: { type: 'none' },
    })
    s.addShape(pptx.ShapeType.line, {
      x: 9.65,
      y: 0.6,
      w: 0,
      h: 6.3,
      line: { color: C.NAVY_SOFT, width: 1.2 },
    })

    // Top eyebrow pill
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.65,
      y: 0.65,
      w: 4.9,
      h: 0.34,
      rectRadius: 0.15,
      fill: { color: '2D1C22' },
      line: { color: C.CORAL, width: 0.75 },
    })
    s.addText('ÁGORA PLUS · LEXLATIN · REPORTE INTELIGENTE 360°', {
      x: 0.65,
      y: 0.65,
      w: 4.9,
      h: 0.34,
      fontFace: FONT,
      fontSize: 8.5,
      bold: true,
      color: C.CORAL_SOFT,
      align: 'center',
      valign: 'middle',
      charSpacing: 0.8,
    })

    // Tier pill
    s.addShape(pptx.ShapeType.roundRect, {
      x: 5.7,
      y: 0.65,
      w: 2.55,
      h: 0.34,
      rectRadius: 0.15,
      fill: { color: C.CORAL },
      line: { type: 'none' },
    })
    s.addText(report.scorecard.tierLabel.toUpperCase(), {
      x: 5.7,
      y: 0.65,
      w: 2.55,
      h: 0.34,
      fontFace: FONT,
      fontSize: 8,
      bold: true,
      color: C.WHITE,
      align: 'center',
      valign: 'middle',
    })

    // Main Firm Title
    s.addText(displayFirmName, {
      x: 0.65,
      y: 1.35,
      w: 8.65,
      h: 1.25,
      fontFace: FONT,
      fontSize: displayFirmName.length > 34 ? 30 : 38,
      bold: true,
      color: C.WHITE,
      valign: 'middle',
    })

    s.addText(
      `Radiografía Estratégica, Posicionamiento Competitivo y Oportunidades de Business Development en ${report.meta.jurisdiction}`,
      {
        x: 0.65,
        y: 2.65,
        w: 8.5,
        h: 0.78,
        fontFace: FONT,
        fontSize: 15,
        color: C.SLATE_300,
      }
    )

    // Metadata specs grid on left
    const scopeText = report.meta.serviceFilter === 'Todas'
      ? 'Consolidado (M&A · Financiamientos · Emisiones)'
      : `Área Transaccional: ${report.meta.serviceFilter}`
    const filterExtras = [
      report.meta.industryFilter && report.meta.industryFilter !== 'Todas' ? `Industria: ${report.meta.industryFilter}` : null,
      report.meta.coCountryFilter && report.meta.coCountryFilter !== 'Todos' ? `Corredor: ${report.meta.coCountryFilter} ↔ ${report.meta.jurisdiction}` : null,
    ].filter(Boolean).join('  ·  ')

    const metaRows: Array<[string, string]> = [
      ['MERCADO BENCHMARK', `${report.meta.jurisdiction}${filterExtras ? ` (${filterExtras})` : ''}`],
      ['PERIODO ANALIZADO', `${report.meta.periodLabel} (${report.meta.dateStart} al ${report.meta.dateEnd})`],
      ['ALCANCE TRANSACCIONAL', scopeText],
      ['SEDES INCLUIDAS', report.meta.allSedesIncluded ? `Todas las sedes consolidadas (${report.meta.selectedSedesLabels.length})` : report.meta.selectedSedesLabels.join(', ')],
      ['DESTINATARIO', report.meta.customClientLabel],
    ]

    metaRows.forEach(([lbl, val], idx) => {
      const y = 3.72 + idx * 0.54
      s.addText(lbl, {
        x: 0.65,
        y,
        w: 2.35,
        h: 0.36,
        fontFace: FONT,
        fontSize: 8,
        bold: true,
        color: C.CORAL_SOFT,
        valign: 'middle',
      })
      s.addText(trunc(val, 78), {
        x: 3.05,
        y,
        w: 6.2,
        h: 0.36,
        fontFace: FONT,
        fontSize: 10.5,
        color: C.WHITE,
        valign: 'middle',
      })
      s.addShape(pptx.ShapeType.line, {
        x: 0.65,
        y: y + 0.42,
        w: 8.5,
        h: 0,
        line: { color: C.NAVY_SOFT, width: 0.6 },
      })
    })

    // Right panel: 4 Executive Scorecard Preview Cards
    s.addText('RESUMEN EJECUTIVO', {
      x: 10.0,
      y: 0.7,
      w: 2.9,
      h: 0.28,
      fontFace: FONT,
      fontSize: 9,
      bold: true,
      color: C.CORAL_SOFT,
      charSpacing: 1.2,
    })

    const coverKpis = [
      {
        label: 'OPERACIONES EN PERIODO',
        value: String(report.scorecard.firmDeals),
        sub: `Cuota ${report.scorecard.marketShareDealsPct}% · Mercado ${report.scorecard.marketDeals} ops`,
        accent: true,
      },
      {
        label: 'MONTO DIVULGADO',
        value: fmtUsd(report.scorecard.firmValue),
        sub: `${report.scorecard.marketShareValuePct}% de ${fmtUsd(report.scorecard.marketValue)}`,
      },
      {
        label: 'RANKING CONSOLIDADO',
        value: `${fmtRank(report.scorecard.rankByDeals)} Vol`,
        sub: `Monto: ${fmtRank(report.scorecard.rankByValue)} · YoY ${fmtDelta(report.scorecard.yoyDealsDeltaPct)}`,
      },
      {
        label: 'TICKET PROM. / CROSS-BORDER',
        value: fmtUsd(report.scorecard.firmAvgTicket),
        sub: `${report.scorecard.firmCrossBorderPct}% multijurisdicción`,
      },
    ]

    coverKpis.forEach((k, i) => {
      const y = 1.18 + i * 1.38
      s.addShape(pptx.ShapeType.roundRect, {
        x: 10.0,
        y,
        w: 2.95,
        h: 1.2,
        rectRadius: 0.1,
        fill: { color: k.accent ? '2E1B20' : C.NAVY_SOFT },
        line: { color: k.accent ? C.CORAL : '334155', width: k.accent ? 1.2 : 0.75 },
      })
      s.addText(k.label, {
        x: 10.16,
        y: y + 0.12,
        w: 2.65,
        h: 0.22,
        fontFace: FONT,
        fontSize: 7.5,
        bold: true,
        color: k.accent ? C.CORAL_SOFT : C.SLATE_300,
      })
      s.addText(k.value, {
        x: 10.16,
        y: y + 0.36,
        w: 2.65,
        h: 0.44,
        fontFace: FONT,
        fontSize: 22,
        bold: true,
        color: C.WHITE,
      })
      s.addText(k.sub, {
        x: 10.16,
        y: y + 0.84,
        w: 2.65,
        h: 0.26,
        fontFace: FONT,
        fontSize: 8,
        color: C.SLATE_300,
      })
    })

    // Cover footer
    s.addText(`Generado el ${genDateStr} · Reporte ${report.meta.reportId} · Documento Confidencial · Ágora Plus LexLatin`, {
      x: 0.65,
      y: 6.95,
      w: 8.6,
      h: 0.28,
      fontFace: FONT,
      fontSize: 8,
      color: C.SLATE_500,
    })
  }

  // ============================================================================
  // SLIDE 2 — SCORECARD CONSOLIDADO, DESGLOSE POR ÁREA & STORYTELLING IA
  // ============================================================================
  {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '01 · Diagnóstico Ejecutivo & Scorecard Consolidado',
      `Radiografía Estratégica de ${trunc(displayFirmName, 44)}`,
      `Indicadores clave en ${report.meta.jurisdiction}, desempeño por área transaccional y hallazgos estratégicos BD.`
    )

    // 6 KPI tiles across top
    const histLbl = report.scorecard.historicalStartYear && report.scorecard.historicalEndYear
      ? `Histórico ${report.scorecard.historicalStartYear}–${report.scorecard.historicalEndYear}`
      : 'Histórico Ágora'

    const tiles = [
      { lbl: 'OPS EN PERIODO', val: String(report.scorecard.firmDeals), sub: `Cuota ${report.scorecard.marketShareDealsPct}% (Mkt ${report.scorecard.marketDeals})`, accent: true },
      { lbl: 'MONTO DIVULGADO', val: fmtUsd(report.scorecard.firmValue), sub: `${report.scorecard.marketShareValuePct}% de ${fmtUsd(report.scorecard.marketValue)}` },
      { lbl: 'RANKING CONSOLIDADO', val: fmtRank(report.scorecard.rankByDeals), sub: `Monto ${fmtRank(report.scorecard.rankByValue)} · YoY ${fmtDelta(report.scorecard.yoyDealsDeltaPct)}` },
      { lbl: 'TICKET PROMEDIO', val: fmtUsd(report.scorecard.firmAvgTicket), sub: `Mercado: ${fmtUsd(report.scorecard.marketAvgTicket)}` },
      { lbl: 'CROSS-BORDER', val: `${report.scorecard.firmCrossBorderPct}%`, sub: `${report.scorecard.firmCrossBorderDeals} ops multijurisdicción` },
      { lbl: histLbl.toUpperCase(), val: String(report.scorecard.totalHistoricalFirmDeals), sub: `${report.scorecard.firmPublicDeals} div. · ${report.scorecard.firmConfidentialDeals} conf.` },
    ]

    const tileW = 1.98
    const tileGap = 0.11
    tiles.forEach((t, i) => {
      const x = 0.45 + i * (tileW + tileGap)
      s.addShape(pptx.ShapeType.roundRect, {
        x,
        y: 1.08,
        w: tileW,
        h: 0.94,
        rectRadius: 0.08,
        fill: { color: t.accent ? C.NAVY : C.WHITE },
        line: { color: t.accent ? C.CORAL : C.SLATE_200, width: t.accent ? 1.2 : 0.75 },
      })
      s.addText(t.lbl, {
        x: x + 0.1,
        y: 1.14,
        w: tileW - 0.2,
        h: 0.18,
        fontFace: FONT,
        fontSize: 6.8,
        bold: true,
        color: t.accent ? C.CORAL_SOFT : C.SLATE_500,
      })
      s.addText(t.val, {
        x: x + 0.1,
        y: 1.33,
        w: tileW - 0.2,
        h: 0.36,
        fontFace: FONT,
        fontSize: 16.5,
        bold: true,
        color: t.accent ? C.WHITE : C.SLATE_900,
      })
      s.addText(trunc(t.sub, 30), {
        x: x + 0.1,
        y: 1.73,
        w: tileW - 0.2,
        h: 0.22,
        fontFace: FONT,
        fontSize: 6.8,
        color: t.accent ? C.SLATE_300 : C.SLATE_500,
      })
    })

    // Per-Area Strip (M&A, Financiamientos, Emisiones)
    const areaW = 4.04
    const areaGap = 0.155
    report.serviceMix.slice(0, 3).forEach((sm, idx) => {
      const x = 0.45 + idx * (areaW + areaGap)
      s.addShape(pptx.ShapeType.roundRect, {
        x,
        y: 2.13,
        w: areaW,
        h: 0.88,
        rectRadius: 0.06,
        fill: { color: C.WHITE },
        line: { color: C.SLATE_200, width: 0.75 },
      })
      s.addShape(pptx.ShapeType.rect, {
        x,
        y: 2.13,
        w: areaW,
        h: 0.05,
        fill: { color: C.CORAL },
        line: { type: 'none' },
      })
      s.addText(sm.service, {
        x: x + 0.12,
        y: 2.21,
        w: 2.0,
        h: 0.24,
        fontFace: FONT,
        fontSize: 10,
        bold: true,
        color: C.SLATE_900,
      })
      s.addText(`${sm.firmDeals} ops (${sm.firmMarketShareDealsPct}%)`, {
        x: x + 2.1,
        y: 2.21,
        w: 1.82,
        h: 0.24,
        fontFace: FONT,
        fontSize: 8.5,
        bold: true,
        color: C.CORAL,
        align: 'right',
      })
      s.addText(
        `Monto: ${fmtUsd(sm.firmValue)}  ·  Posición: ${fmtRank(sm.firmRankByDeals)} Vol / ${fmtRank(sm.firmRankByValue)} Val\nTicket Prom.: ${fmtUsd(sm.firmAvgTicket)} (Mercado: ${fmtUsd(sm.marketAvgTicket)})`,
        {
          x: x + 0.12,
          y: 2.48,
          w: areaW - 0.24,
          h: 0.48,
          fontFace: FONT,
          fontSize: 8,
          color: C.SLATE_700,
        }
      )
    })

    // AI Headline Banner
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.45,
      y: 3.12,
      w: 12.433,
      h: 0.54,
      rectRadius: 0.06,
      fill: { color: C.NAVY },
      line: { type: 'none' },
    })
    s.addShape(pptx.ShapeType.rect, {
      x: 0.45,
      y: 3.12,
      w: 0.09,
      h: 0.54,
      fill: { color: C.CORAL },
      line: { type: 'none' },
    })
    s.addText(trunc(report.aiInsights.headline, 165), {
      x: 0.65,
      y: 3.16,
      w: 12.1,
      h: 0.46,
      fontFace: FONT,
      fontSize: 10.5,
      bold: true,
      color: C.WHITE,
      valign: 'middle',
    })

    // Left Column: Executive Summary + Competitive Positioning
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.45,
      y: 3.78,
      w: 6.1,
      h: 3.22,
      rectRadius: 0.08,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    s.addText('SÍNTESIS EJECUTIVA', {
      x: 0.62,
      y: 3.88,
      w: 5.75,
      h: 0.22,
      fontFace: FONT,
      fontSize: 8.5,
      bold: true,
      color: C.CORAL,
    })
    const summaryText = report.aiInsights.resumenEjecutivo
      .map(p => trunc(p, 460))
      .join('\n\n')
    s.addText(summaryText, {
      x: 0.62,
      y: 4.12,
      w: 5.76,
      h: 1.72,
      fontFace: FONT,
      fontSize: 8.8,
      color: C.SLATE_700,
      valign: 'top',
    })

    s.addShape(pptx.ShapeType.line, {
      x: 0.62,
      y: 5.9,
      w: 5.76,
      h: 0,
      line: { color: C.SLATE_200, width: 0.75 },
    })
    s.addText('POSICIONAMIENTO COMPETITIVO', {
      x: 0.62,
      y: 5.98,
      w: 5.75,
      h: 0.2,
      fontFace: FONT,
      fontSize: 8,
      bold: true,
      color: C.NAVY,
    })
    s.addText(trunc(report.aiInsights.posicionamientoCompetitivo, 340), {
      x: 0.62,
      y: 6.2,
      w: 5.76,
      h: 0.72,
      fontFace: FONT,
      fontSize: 8.3,
      color: C.SLATE_700,
      valign: 'top',
    })

    // Right Column: Strengths + White-Space Opportunities + Next Quarter Roadmap
    // Strengths card
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.72,
      y: 3.78,
      w: 6.163,
      h: 1.24,
      rectRadius: 0.08,
      fill: { color: C.EMERALD_BG },
      line: { color: C.EMERALD_BORDER, width: 0.75 },
    })
    s.addText('FORTALEZAS COMPETITIVAS COMPROBADAS', {
      x: 6.88,
      y: 3.85,
      w: 5.85,
      h: 0.2,
      fontFace: FONT,
      fontSize: 8,
      bold: true,
      color: C.EMERALD,
    })
    s.addText(
      report.aiInsights.fortalezasCompetitivas.slice(0, 3).map(t => `• ${trunc(t, 128)}`).join('\n'),
      {
        x: 6.88,
        y: 4.07,
        w: 5.85,
        h: 0.9,
        fontFace: FONT,
        fontSize: 8,
        color: C.SLATE_900,
        valign: 'top',
      }
    )

    // Opportunities card
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.72,
      y: 5.1,
      w: 6.163,
      h: 1.22,
      rectRadius: 0.08,
      fill: { color: C.GOLD_BG },
      line: { color: C.GOLD_BORDER, width: 0.75 },
    })
    s.addText('OPORTUNIDADES COMERCIALES (WHITE-SPACE BD)', {
      x: 6.88,
      y: 5.17,
      w: 5.85,
      h: 0.2,
      fontFace: FONT,
      fontSize: 8,
      bold: true,
      color: C.GOLD,
    })
    s.addText(
      report.aiInsights.oportunidadesComerciales.slice(0, 3).map(t => `• ${trunc(t, 128)}`).join('\n'),
      {
        x: 6.88,
        y: 5.39,
        w: 5.85,
        h: 0.88,
        fontFace: FONT,
        fontSize: 8,
        color: C.SLATE_900,
        valign: 'top',
      }
    )

    // Next Quarter Roadmap strip
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.72,
      y: 6.4,
      w: 6.163,
      h: 0.6,
      rectRadius: 0.06,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    s.addText(`HOJA DE RUTA PRÓXIMO TRIMESTRE: ${trunc(report.aiInsights.perspectivaProximoTrimestre, 210)}`, {
      x: 6.86,
      y: 6.44,
      w: 5.9,
      h: 0.52,
      fontFace: FONT,
      fontSize: 7.8,
      color: C.SLATE_700,
      valign: 'middle',
    })
  }

  // ============================================================================
  // SLIDE 3 — EVOLUCIÓN TEMPORAL 6M · 4 SEMESTRES · 3 AÑOS (NATIVE CHARTS)
  // ============================================================================
  if (sections.evolution) {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '02 · Evolución Temporal Multi-Horizonte (6M · 4 Semestres · 3 Años)',
      `Dinámica Temporal: ${trunc(displayFirmName, 34)} vs. Mercado y Prime vs. Otras`,
      'Gráficas nativas editables en volumen y monto divulgado (USD millones) junto al detalle numérico de los últimos 6 meses.'
    )

    const m6 = report.timeSeries.monthly6m
    const s4 = report.timeSeries.semesters4
    const y3 = report.timeSeries.years3

    // Chart 1 (Top-Left): 6M Ops (Mercado vs Firma)
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.45,
      y: 1.08,
      w: 6.1,
      h: 2.86,
      rectRadius: 0.08,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    if (m6.length > 0) {
      s.addChart(
        pptx.ChartType.bar,
        [
          { name: 'Mercado (Ops)', labels: m6.map(p => p.label), values: m6.map(p => p.marketDeals) },
          { name: trunc(displayFirmName, 20), labels: m6.map(p => p.label), values: m6.map(p => p.firmDeals) },
        ],
        {
          x: 0.55,
          y: 1.15,
          w: 5.9,
          h: 2.72,
          barDir: 'col',
          barGrouping: 'clustered',
          chartColors: [C.BLUE_SOFT, C.CORAL],
          showTitle: true,
          title: '1. Evolución Mensual — Últimos 6 Meses (N° Ops)',
          titleFontFace: FONT,
          titleFontSize: 10,
          titleColor: C.SLATE_900,
          showLegend: true,
          legendPos: 't',
          legendFontSize: 7.5,
          catAxisLabelFontSize: 7.5,
          valAxisLabelFontSize: 7.5,
          showValue: true,
          dataLabelFontSize: 7,
          dataLabelColor: C.SLATE_700,
          valGridLine: { color: C.SLATE_200, size: 0.5 },
          catGridLine: { style: 'none' },
        }
      )
    }

    // Chart 2 (Top-Right): 4 Semesters Ops (Prime vs Otras vs Firma)
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.78,
      y: 1.08,
      w: 6.1,
      h: 2.86,
      rectRadius: 0.08,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    if (s4.length > 0) {
      s.addChart(
        pptx.ChartType.bar,
        [
          { name: 'Prime (Top 10)', labels: s4.map(p => p.label), values: s4.map(p => p.primeDeals) },
          { name: 'Otras Firmas', labels: s4.map(p => p.label), values: s4.map(p => p.otherDeals) },
          { name: trunc(displayFirmName, 18), labels: s4.map(p => p.label), values: s4.map(p => p.firmDeals) },
        ],
        {
          x: 6.88,
          y: 1.15,
          w: 5.9,
          h: 2.72,
          barDir: 'col',
          barGrouping: 'clustered',
          chartColors: [C.NAVY, C.SLATE_300, C.CORAL],
          showTitle: true,
          title: '2. Últimos 4 Semestres — Prime vs. Otras vs. Firma (Ops)',
          titleFontFace: FONT,
          titleFontSize: 10,
          titleColor: C.SLATE_900,
          showLegend: true,
          legendPos: 't',
          legendFontSize: 7.5,
          catAxisLabelFontSize: 7.5,
          valAxisLabelFontSize: 7.5,
          showValue: true,
          dataLabelFontSize: 7,
          dataLabelColor: C.SLATE_700,
          valGridLine: { color: C.SLATE_200, size: 0.5 },
          catGridLine: { style: 'none' },
        }
      )
    }

    // Chart 3 (Bottom-Left): 3-Year Amount (USD M) Prime vs Otras vs Firma
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.45,
      y: 4.06,
      w: 6.1,
      h: 2.94,
      rectRadius: 0.08,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    if (y3.length > 0) {
      s.addChart(
        pptx.ChartType.bar,
        [
          { name: 'Prime Top 10 (USD M)', labels: y3.map(p => p.label), values: y3.map(p => Math.round(p.primeValue / 1e6)) },
          { name: 'Otras Firmas (USD M)', labels: y3.map(p => p.label), values: y3.map(p => Math.round(p.otherValue / 1e6)) },
          { name: 'Firma (USD M)', labels: y3.map(p => p.label), values: y3.map(p => Math.round(p.firmValue / 1e6)) },
        ],
        {
          x: 0.55,
          y: 4.13,
          w: 5.9,
          h: 2.8,
          barDir: 'col',
          barGrouping: 'clustered',
          chartColors: [C.NAVY, C.SLATE_300, C.CORAL],
          showTitle: true,
          title: `3. Evolución Trienal (${y2}–${y0}) — Monto Divulgado (USD M)`,
          titleFontFace: FONT,
          titleFontSize: 10,
          titleColor: C.SLATE_900,
          showLegend: true,
          legendPos: 't',
          legendFontSize: 7.5,
          catAxisLabelFontSize: 8,
          valAxisLabelFontSize: 7.5,
          showValue: true,
          dataLabelFontSize: 7,
          dataLabelColor: C.SLATE_700,
          valGridLine: { color: C.SLATE_200, size: 0.5 },
          catGridLine: { style: 'none' },
        }
      )
    }

    // Table (Bottom-Right): Numeric 6-Month Summary
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.78,
      y: 4.06,
      w: 6.1,
      h: 2.94,
      rectRadius: 0.08,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    s.addText('4. Detalle Numérico — Últimos 6 Meses (Mercado · Prime · Firma)', {
      x: 6.92,
      y: 4.14,
      w: 5.8,
      h: 0.26,
      fontFace: FONT,
      fontSize: 9.5,
      bold: true,
      color: C.SLATE_900,
    })

    const m6Rows: TableRow[] = [
      [
        headerCell('Mes', 'left'),
        headerCell('Mkt Ops', 'right'),
        headerCell('Mkt USD', 'right'),
        headerCell('Prime', 'right'),
        headerCell('Otras', 'right'),
        headerCell('Firma', 'right'),
        headerCell('Cuota', 'right'),
      ],
      ...m6.map((p, idx) => {
        const bg = idx % 2 === 1 ? C.BG_LIGHT : C.WHITE
        return [
          bodyCell(p.label, 'left', { bold: true, fill: { color: bg } }),
          bodyCell(String(p.marketDeals), 'right', { fill: { color: bg } }),
          bodyCell(fmtUsd(p.marketValue), 'right', { fill: { color: bg } }),
          bodyCell(String(p.primeDeals), 'right', { fill: { color: bg } }),
          bodyCell(String(p.otherDeals), 'right', { fill: { color: bg } }),
          bodyCell(String(p.firmDeals), 'right', { bold: true, color: C.CORAL, fill: { color: bg } }),
          bodyCell(`${p.shareDealsPct}%`, 'right', { bold: true, fill: { color: bg } }),
        ]
      }),
      [
        bodyCell('Total 6M', 'left', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(String(m6.reduce((a, p) => a + p.marketDeals, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(fmtUsd(m6.reduce((a, p) => a + p.marketValue, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(String(m6.reduce((a, p) => a + p.primeDeals, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(String(m6.reduce((a, p) => a + p.otherDeals, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(String(m6.reduce((a, p) => a + p.firmDeals, 0)), 'right', { bold: true, color: C.CORAL, fill: { color: C.SLATE_200 } }),
        bodyCell('—', 'right', { bold: true, fill: { color: C.SLATE_200 } }),
      ],
    ]

    s.addTable(m6Rows, {
      x: 6.9,
      y: 4.46,
      w: 5.86,
      colW: [0.95, 0.72, 1.15, 0.72, 0.72, 0.75, 0.85],
      rowH: 0.3,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 4, 2, 4],
    })
  }

  // ============================================================================
  // SLIDE 4 — MATRIZ KPI (4 PARES) & TOP 10 FIRMAS PRIME MULTI-AÑO
  // ============================================================================
  if (sections.primeMatrix) {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '03 · Concentración de Mercado & Ranking Top 10 Firmas Prime',
      `Matriz KPI (Prime vs. Otras · 4 Pares) y Top 10 en ${report.meta.jurisdiction}`,
      `Participación del segmento Prime en el mercado total y con Entidades Financieras, más evolución trienal (${y0} · ${y1} · ${y2}).`
    )

    // 4-Pair KPI Matrix Table
    const kpiTableRows: TableRow[] = [
      [
        headerCell('Área Transaccional', 'left'),
        headerCell('Mkt Prime Ops', 'right'),
        headerCell('Mkt Prime USD', 'right'),
        headerCell('Mkt Otras Ops', 'right'),
        headerCell('Mkt Otras USD', 'right'),
        headerCell('Ent.Fin Prime Ops', 'right'),
        headerCell('Ent.Fin Prime USD', 'right'),
        headerCell('Ent.Fin Otras Ops', 'right'),
        headerCell('Ent.Fin Otras USD', 'right'),
        headerCell('Conc. Prime', 'right'),
      ],
      ...report.kpiMatrix.map((k, i) => {
        const isAgg = i === 0
        const bg = isAgg ? C.CORAL_LIGHT : i % 2 === 0 ? C.BG_LIGHT : C.WHITE
        return [
          bodyCell(trunc(k.segment, 28), 'left', { bold: isAgg, fill: { color: bg } }),
          bodyCell(String(k.primeDeals), 'right', { bold: isAgg, fill: { color: bg } }),
          bodyCell(fmtUsd(k.primeValue), 'right', { bold: isAgg, fill: { color: bg } }),
          bodyCell(String(k.otherDeals), 'right', { fill: { color: bg } }),
          bodyCell(fmtUsd(k.otherValue), 'right', { fill: { color: bg } }),
          bodyCell(String(k.finPrimeDeals), 'right', { fill: { color: bg } }),
          bodyCell(fmtUsd(k.finPrimeValue), 'right', { fill: { color: bg } }),
          bodyCell(String(k.finOtherDeals), 'right', { fill: { color: bg } }),
          bodyCell(fmtUsd(k.finOtherValue), 'right', { fill: { color: bg } }),
          bodyCell(`${k.primeConcentrationPct}%`, 'right', { bold: true, color: C.CORAL, fill: { color: bg } }),
        ]
      }),
    ]

    s.addTable(kpiTableRows, {
      x: 0.45,
      y: 1.08,
      w: 12.433,
      colW: [2.25, 0.95, 1.25, 0.95, 1.25, 1.02, 1.25, 1.02, 1.25, 1.243],
      rowH: 0.28,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 3, 2, 3],
    })

    // Top 10 Prime Firms Table
    s.addText(
      `Ranking Top 10 Firmas Prime (${report.meta.rankSortBy === 'value' ? 'Ordenado por Monto Divulgado' : 'Ordenado por Volumen'}) — ${y0} · ${y1} · ${y2}`,
      {
        x: 0.45,
        y: 2.66,
        w: 12.4,
        h: 0.28,
        fontFace: FONT,
        fontSize: 10.5,
        bold: true,
        color: C.SLATE_900,
      }
    )

    const primeRowsList: MultiYearRankRow[] = report.targetFirmRowIfOutsideTop10
      ? [...report.topPrimeFirms, report.targetFirmRowIfOutsideTop10]
      : report.topPrimeFirms

    const top10Rows: TableRow[] = [
      [
        headerCell('Pos.', 'center'),
        headerCell('Firma Legal', 'left'),
        headerCell(`Ops ${y0}`, 'right'),
        headerCell(`Monto ${y0}`, 'right'),
        headerCell(`Monto ${y1}`, 'right'),
        headerCell(`Rank ${y1}`, 'center'),
        headerCell(`Monto ${y2}`, 'right'),
        headerCell(`Rank ${y2}`, 'center'),
        headerCell('YoY Ops', 'right'),
      ],
      ...primeRowsList.map((r, idx) => {
        const bg = r.isTargetFirm ? C.CORAL_LIGHT : idx % 2 === 1 ? C.BG_LIGHT : C.WHITE
        const deltaColor = r.growthDealsPct === null ? C.SLATE_500 : r.growthDealsPct >= 0 ? C.EMERALD : C.CORAL
        return [
          bodyCell(`#${r.rankCurrent}`, 'center', { bold: true, color: r.isTargetFirm ? C.CORAL : C.SLATE_900, fill: { color: bg } }),
          bodyCell(`${trunc(r.name, 46)}${r.isTargetFirm ? '  ★ CLIENTE' : ''}`, 'left', { bold: !!r.isTargetFirm, color: r.isTargetFirm ? C.CORAL : C.SLATE_900, fill: { color: bg } }),
          bodyCell(String(r.dealsCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(r.valueCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(r.valuePrev1), 'right', { color: C.SLATE_700, fill: { color: bg } }),
          bodyCell(fmtRank(r.rankPrev1), 'center', { color: C.SLATE_500, fill: { color: bg } }),
          bodyCell(fmtUsd(r.valuePrev2), 'right', { color: C.SLATE_700, fill: { color: bg } }),
          bodyCell(fmtRank(r.rankPrev2), 'center', { color: C.SLATE_500, fill: { color: bg } }),
          bodyCell(fmtDelta(r.growthDealsPct), 'right', { bold: true, color: deltaColor, fill: { color: bg } }),
        ]
      }),
      [
        bodyCell('—', 'center', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(`Totales Top ${report.topPrimeFirms.length}`, 'left', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(String(report.topPrimeFirms.reduce((a, r) => a + r.dealsCurrent, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(fmtUsd(report.topPrimeFirms.reduce((a, r) => a + r.valueCurrent, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(fmtUsd(report.topPrimeFirms.reduce((a, r) => a + r.valuePrev1, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell('—', 'center', { fill: { color: C.SLATE_200 } }),
        bodyCell(fmtUsd(report.topPrimeFirms.reduce((a, r) => a + r.valuePrev2, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell('—', 'center', { fill: { color: C.SLATE_200 } }),
        bodyCell('—', 'right', { fill: { color: C.SLATE_200 } }),
      ],
    ]

    s.addTable(top10Rows, {
      x: 0.45,
      y: 2.98,
      w: 12.433,
      colW: [0.65, 3.883, 0.9, 1.35, 1.35, 0.85, 1.35, 0.85, 1.25],
      rowH: primeRowsList.length > 10 ? 0.28 : 0.31,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 4, 2, 4],
    })
  }

  // ============================================================================
  // SLIDE 5 — DESGLOSE POR ÁREA, SEDES & FIRMAS EMERGENTES (#11–#20)
  // ============================================================================
  if (sections.serviceAndSedes) {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '04 · Mix de Áreas Transaccionales, Sedes & Firmas Emergentes',
      'Desempeño por Área, Oficinas y Mapa de Firmas Desafiantes (#11–#20)',
      'Comparativa de cartera de servicios, ticket promedio, distribución por sede y firmas con mayor tracción fuera del Top 10.'
    )

    // Top-Left: Service Mix Table
    s.addText('Desglose por Área Transaccional (Firma vs. Mercado)', {
      x: 0.45,
      y: 1.08,
      w: 7.7,
      h: 0.24,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.SLATE_900,
    })

    const svcRows: TableRow[] = [
      [
        headerCell('Área', 'left'),
        headerCell('Ops', 'right'),
        headerCell('Monto Firma', 'right'),
        headerCell('Ticket Firma', 'right'),
        headerCell('Ticket Mkt', 'right'),
        headerCell('Cuota', 'right'),
        headerCell('Rank Vol / Val', 'center'),
      ],
      ...report.serviceMix.map((sm, i) => {
        const bg = i % 2 === 1 ? C.BG_LIGHT : C.WHITE
        return [
          bodyCell(sm.service, 'left', { bold: true, fill: { color: bg } }),
          bodyCell(String(sm.firmDeals), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(sm.firmValue), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(sm.firmAvgTicket), 'right', { fill: { color: bg } }),
          bodyCell(fmtUsd(sm.marketAvgTicket), 'right', { color: C.SLATE_500, fill: { color: bg } }),
          bodyCell(`${sm.firmMarketShareDealsPct}%`, 'right', { bold: true, color: C.CORAL, fill: { color: bg } }),
          bodyCell(`${fmtRank(sm.firmRankByDeals)} / ${fmtRank(sm.firmRankByValue)}`, 'center', { bold: true, fill: { color: bg } }),
        ]
      }),
    ]
    s.addTable(svcRows, {
      x: 0.45,
      y: 1.36,
      w: 7.75,
      colW: [1.45, 0.65, 1.25, 1.15, 1.15, 0.85, 1.25],
      rowH: 0.38,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 4, 2, 4],
    })

    // Top-Right: Sede Performance
    s.addText(`Desempeño por Sede (${report.sedeBreakdown.length})`, {
      x: 8.4,
      y: 1.08,
      w: 4.48,
      h: 0.24,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.SLATE_900,
    })

    const sedeRows: TableRow[] = [
      [
        headerCell('Sede / Oficina', 'left'),
        headerCell('Ops', 'right'),
        headerCell('Monto', 'right'),
        headerCell('Área Líder', 'left'),
      ],
      ...report.sedeBreakdown.slice(0, 4).map((sd, i) => {
        const bg = i % 2 === 1 ? C.BG_LIGHT : C.WHITE
        return [
          bodyCell(trunc(sd.sede, 22), 'left', { bold: true, fill: { color: bg } }),
          bodyCell(String(sd.deals), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(sd.value), 'right', { fill: { color: bg } }),
          bodyCell(trunc(sd.topService, 14), 'left', { color: C.CORAL, fill: { color: bg } }),
        ]
      }),
    ]
    s.addTable(sedeRows, {
      x: 8.4,
      y: 1.36,
      w: 4.483,
      colW: [1.55, 0.58, 1.15, 1.203],
      rowH: 0.34,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 3, 2, 3],
    })

    // Bottom: Emerging Firms (#11-#20)
    s.addText(`Firmas Emergentes y Desafiantes (#11–#20 en ${report.meta.jurisdiction})`, {
      x: 0.45,
      y: 3.16,
      w: 12.4,
      h: 0.26,
      fontFace: FONT,
      fontSize: 10.5,
      bold: true,
      color: C.SLATE_900,
    })

    const emergList = report.emergingFirms.slice(0, 10)
    if (emergList.length > 0) {
      const emergRows: TableRow[] = [
        [
          headerCell('Pos.', 'center'),
          headerCell('Firma Emergente', 'left'),
          headerCell(`Ops ${y0}`, 'right'),
          headerCell(`Monto ${y0}`, 'right'),
          headerCell(`Monto ${y1}`, 'right'),
          headerCell(`Rank ${y1}`, 'center'),
          headerCell(`Monto ${y2}`, 'right'),
          headerCell('YoY Ops', 'right'),
        ],
        ...emergList.map((r, i) => {
          const bg = r.isTargetFirm ? C.CORAL_LIGHT : i % 2 === 1 ? C.BG_LIGHT : C.WHITE
          const deltaColor = r.growthDealsPct === null ? C.SLATE_500 : r.growthDealsPct >= 0 ? C.EMERALD : C.CORAL
          return [
            bodyCell(`#${r.rankCurrent}`, 'center', { bold: true, fill: { color: bg } }),
            bodyCell(`${trunc(r.name, 46)}${r.isTargetFirm ? '  ★ CLIENTE' : ''}`, 'left', { bold: !!r.isTargetFirm, color: r.isTargetFirm ? C.CORAL : C.SLATE_900, fill: { color: bg } }),
            bodyCell(String(r.dealsCurrent), 'right', { bold: true, fill: { color: bg } }),
            bodyCell(fmtUsd(r.valueCurrent), 'right', { bold: true, fill: { color: bg } }),
            bodyCell(fmtUsd(r.valuePrev1), 'right', { fill: { color: bg } }),
            bodyCell(fmtRank(r.rankPrev1), 'center', { color: C.SLATE_500, fill: { color: bg } }),
            bodyCell(fmtUsd(r.valuePrev2), 'right', { fill: { color: bg } }),
            bodyCell(fmtDelta(r.growthDealsPct), 'right', { bold: true, color: deltaColor, fill: { color: bg } }),
          ]
        }),
      ]
      s.addTable(emergRows, {
        x: 0.45,
        y: 3.46,
        w: 12.433,
        colW: [0.65, 4.383, 0.95, 1.4, 1.4, 0.9, 1.4, 1.35],
        rowH: 0.31,
        border: { pt: 0.5, color: C.SLATE_200 },
        margin: [2, 4, 2, 4],
      })
    } else {
      s.addText('Sin firmas registradas en el segmento #11–#20 para los filtros seleccionados.', {
        x: 0.45,
        y: 3.6,
        w: 12,
        h: 0.4,
        fontFace: FONT,
        fontSize: 9.5,
        color: C.SLATE_500,
      })
    }
  }

  // ============================================================================
  // SLIDE 6 — TOP 10 INDUSTRIAS & RADAR WHITE-SPACE COMERCIAL
  // ============================================================================
  if (sections.industries) {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '05 · Panorama Sectorial & Radar White-Space BD',
      `Top 10 Industrias en ${report.meta.jurisdiction} y Sectores sin Cobertura`,
      `Tracción sectorial multi-año (incluyendo 1er Semestre ${y0}), cuota capturada por la firma y oportunidades comerciales inmediatas.`
    )

    // Left: Top 10 Industries Table
    const indList = report.topIndustries.slice(0, 10)
    const indRows: TableRow[] = [
      [
        headerCell('#', 'center'),
        headerCell('Industria', 'left'),
        headerCell(`Ops ${y0}`, 'right'),
        headerCell(`1er Sem ${y0}`, 'right'),
        headerCell(`Monto ${y0}`, 'right'),
        headerCell(`Monto ${y1}`, 'right'),
        headerCell('Firma', 'right'),
        headerCell('Cuota', 'right'),
      ],
      ...indList.map((ind, i) => {
        const isWS = (ind.firmDealsInItem || 0) === 0
        const bg = isWS ? C.GOLD_BG : i % 2 === 1 ? C.BG_LIGHT : C.WHITE
        return [
          bodyCell(`#${ind.rankCurrent}`, 'center', { bold: true, fill: { color: bg } }),
          bodyCell(trunc(ind.name, 28), 'left', { bold: true, fill: { color: bg } }),
          bodyCell(String(ind.dealsCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(ind.currentH1Value), 'right', { color: C.SLATE_700, fill: { color: bg } }),
          bodyCell(fmtUsd(ind.valueCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(ind.valuePrev1), 'right', { color: C.SLATE_500, fill: { color: bg } }),
          bodyCell(String(ind.firmDealsInItem || 0), 'right', { bold: true, color: isWS ? C.GOLD : C.EMERALD, fill: { color: bg } }),
          bodyCell(`${ind.firmSharePct || 0}%`, 'right', { bold: true, color: isWS ? C.GOLD : C.SLATE_900, fill: { color: bg } }),
        ]
      }),
      [
        bodyCell('—', 'center', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(`Totales Top ${indList.length}`, 'left', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(String(indList.reduce((a, r) => a + r.dealsCurrent, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(fmtUsd(indList.reduce((a, r) => a + (r.currentH1Value || 0), 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(fmtUsd(indList.reduce((a, r) => a + r.valueCurrent, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(fmtUsd(indList.reduce((a, r) => a + r.valuePrev1, 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell(String(indList.reduce((a, r) => a + (r.firmDealsInItem || 0), 0)), 'right', { bold: true, fill: { color: C.SLATE_200 } }),
        bodyCell('—', 'right', { fill: { color: C.SLATE_200 } }),
      ],
    ]

    s.addTable(indRows, {
      x: 0.45,
      y: 1.12,
      w: 7.95,
      colW: [0.45, 2.25, 0.72, 1.05, 1.12, 1.05, 0.63, 0.68],
      rowH: 0.44,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 3, 2, 3],
    })

    // Right-Top: Native Horizontal Bar Chart (Top 6 Industries by Disclosed Value)
    s.addShape(pptx.ShapeType.roundRect, {
      x: 8.58,
      y: 1.12,
      w: 4.3,
      h: 3.15,
      rectRadius: 0.08,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    const top6Ind = indList.slice(0, 6).filter(i => i.valueCurrent > 0)
    if (top6Ind.length > 0) {
      s.addChart(
        pptx.ChartType.bar,
        [
          {
            name: 'Monto Divulgado (USD M)',
            labels: top6Ind.map(i => trunc(i.name, 18)),
            values: top6Ind.map(i => Math.round(i.valueCurrent / 1e6)),
          },
        ],
        {
          x: 8.66,
          y: 1.18,
          w: 4.14,
          h: 3.02,
          barDir: 'bar',
          chartColors: [C.NAVY],
          showTitle: true,
          title: 'Top Industrias por Monto (USD M)',
          titleFontFace: FONT,
          titleFontSize: 9.5,
          titleColor: C.SLATE_900,
          showLegend: false,
          catAxisLabelFontSize: 7.5,
          valAxisLabelFontSize: 7,
          showValue: true,
          dataLabelFontSize: 7,
          dataLabelColor: C.SLATE_700,
          valGridLine: { color: C.SLATE_200, size: 0.5 },
          catGridLine: { style: 'none' },
        }
      )
    }

    // Right-Bottom: White-Space BD Card
    s.addShape(pptx.ShapeType.roundRect, {
      x: 8.58,
      y: 4.4,
      w: 4.3,
      h: 2.58,
      rectRadius: 0.08,
      fill: { color: C.GOLD_BG },
      line: { color: C.GOLD_BORDER, width: 1 },
    })
    s.addText('RADAR WHITE-SPACE (SECTORES SIN COBERTURA)', {
      x: 8.74,
      y: 4.5,
      w: 4.0,
      h: 0.24,
      fontFace: FONT,
      fontSize: 8.5,
      bold: true,
      color: C.GOLD,
    })
    const wsItems = report.whiteSpaceIndustries.slice(0, 5)
    if (wsItems.length > 0) {
      s.addText(
        wsItems
          .map((w, i) => `${i + 1}. ${trunc(w.name, 26)} — ${w.dealsCurrent} ops · ${fmtUsd(w.valueCurrent)}`)
          .join('\n'),
        {
          x: 8.74,
          y: 4.8,
          w: 3.98,
          h: 1.68,
          fontFace: FONT,
          fontSize: 8.5,
          color: C.SLATE_900,
          valign: 'top',
          paraSpaceAfter: 5,
        }
      )
    } else {
      s.addText('La firma mantiene presencia activa en todas las industrias líderes del periodo.', {
        x: 8.74,
        y: 4.86,
        w: 3.98,
        h: 0.8,
        fontFace: FONT,
        fontSize: 8.5,
        color: C.SLATE_700,
      })
    }
    s.addText('Sectores con alta liquidez en el periodo y 0 operaciones asesoradas por la firma.', {
      x: 8.74,
      y: 6.56,
      w: 3.98,
      h: 0.34,
      fontFace: FONT,
      fontSize: 7.5,
      italic: true,
      color: C.GOLD,
    })
  }

  // ============================================================================
  // SLIDE 7 — ENTIDADES FINANCIERAS & CORPORATIVOS LÍDERES
  // ============================================================================
  if (sections.entities) {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '06 · Banca, Entidades Financieras & Corporativos Líderes',
      `Mapa de Actores Clave y Prospectos BD en ${report.meta.jurisdiction}`,
      'Identificación directa de bancos, fondos y corporativos emisores donde la firma ya asesora frente a objetivos comerciales sin cobertura.'
    )

    // Left: Top 10 Financial Entities Table
    s.addText('Top 10 Entidades Financieras (Bancos / Estructuradores)', {
      x: 0.45,
      y: 1.08,
      w: 6.1,
      h: 0.26,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.SLATE_900,
    })

    const finList = report.topFinancialEntities.slice(0, 10)
    const finRows: TableRow[] = [
      [
        headerCell('#', 'center'),
        headerCell('Entidad Financiera', 'left'),
        headerCell('Ops', 'right'),
        headerCell(`Monto ${y0}`, 'right'),
        headerCell('Estado BD', 'center'),
      ],
      ...finList.map((f, i) => {
        const bg = f.workedWithFirm ? C.EMERALD_BG : i % 2 === 1 ? C.BG_LIGHT : C.WHITE
        return [
          bodyCell(`#${f.rankCurrent}`, 'center', { bold: true, fill: { color: bg } }),
          bodyCell(trunc(f.name, 30), 'left', { bold: true, fill: { color: bg } }),
          bodyCell(String(f.dealsCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(f.valueCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(
            f.workedWithFirm ? `✓ Cliente (${f.firmDealsInItem})` : 'Objetivo BD',
            'center',
            { bold: true, color: f.workedWithFirm ? C.EMERALD : C.GOLD, fill: { color: bg } }
          ),
        ]
      }),
    ]
    s.addTable(finRows, {
      x: 0.45,
      y: 1.38,
      w: 6.08,
      colW: [0.45, 2.58, 0.58, 1.15, 1.32],
      rowH: 0.48,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 3, 2, 3],
    })

    // Right-Top: Horizontal Bar Chart Top 6 Corporates by Value
    s.addShape(pptx.ShapeType.roundRect, {
      x: 6.75,
      y: 1.08,
      w: 6.133,
      h: 2.66,
      rectRadius: 0.08,
      fill: { color: C.WHITE },
      line: { color: C.SLATE_200, width: 0.75 },
    })
    const topCorpsChart = report.topCompanies.slice(0, 6).filter(c => c.valueCurrent > 0)
    if (topCorpsChart.length > 0) {
      s.addChart(
        pptx.ChartType.bar,
        [
          {
            name: 'Monto Divulgado (USD M)',
            labels: topCorpsChart.map(c => trunc(c.name, 22)),
            values: topCorpsChart.map(c => Math.round(c.valueCurrent / 1e6)),
          },
        ],
        {
          x: 6.84,
          y: 1.14,
          w: 5.95,
          h: 2.54,
          barDir: 'bar',
          chartColors: [C.CORAL],
          showTitle: true,
          title: 'Top Corporativos / Empresas por Monto (USD M)',
          titleFontFace: FONT,
          titleFontSize: 9.5,
          titleColor: C.SLATE_900,
          showLegend: false,
          catAxisLabelFontSize: 7.5,
          valAxisLabelFontSize: 7,
          showValue: true,
          dataLabelFontSize: 7,
          dataLabelColor: C.SLATE_700,
          valGridLine: { color: C.SLATE_200, size: 0.5 },
          catGridLine: { style: 'none' },
        }
      )
    }

    // Right-Bottom: Top 8 Corporates Table
    s.addText('Principales Empresas / Emisores Activos', {
      x: 6.75,
      y: 3.84,
      w: 6.1,
      h: 0.24,
      fontFace: FONT,
      fontSize: 9.5,
      bold: true,
      color: C.SLATE_900,
    })
    const corpList = report.topCompanies.slice(0, 8)
    const corpRows: TableRow[] = [
      [
        headerCell('#', 'center'),
        headerCell('Empresa / Corporativo', 'left'),
        headerCell('Ops', 'right'),
        headerCell(`Monto ${y0}`, 'right'),
        headerCell('Estado BD', 'center'),
      ],
      ...corpList.map((c, i) => {
        const bg = c.workedWithFirm ? C.EMERALD_BG : i % 2 === 1 ? C.BG_LIGHT : C.WHITE
        return [
          bodyCell(`#${c.rankCurrent}`, 'center', { bold: true, fill: { color: bg } }),
          bodyCell(trunc(c.name, 30), 'left', { bold: true, fill: { color: bg } }),
          bodyCell(String(c.dealsCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(fmtUsd(c.valueCurrent), 'right', { bold: true, fill: { color: bg } }),
          bodyCell(
            c.workedWithFirm ? `✓ Cliente (${c.firmDealsInItem})` : 'Prospecto BD',
            'center',
            { bold: true, color: c.workedWithFirm ? C.EMERALD : C.GOLD, fill: { color: bg } }
          ),
        ]
      }),
    ]
    s.addTable(corpRows, {
      x: 6.75,
      y: 4.12,
      w: 6.133,
      colW: [0.45, 2.633, 0.58, 1.15, 1.32],
      rowH: 0.31,
      border: { pt: 0.5, color: C.SLATE_200 },
      margin: [2, 3, 2, 3],
    })
  }

  // ============================================================================
  // SLIDE 8 — INTELIGENCIA INTERNA 360°: SOCIOS, CORREDORES & CO-ASESORES
  // ============================================================================
  if (sections.talentAndDeals) {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '07 · Inteligencia Interna 360° — Talento, Corredores & Ecosistema',
      `Socios Dealmakers, Corredores Cross-Border y Contrapartes de ${trunc(displayFirmName, 30)}`,
      'Visión interna de la huella transaccional: socios más activos, jurisdicciones conectadas y firmas con mayor interacción.'
    )

    // Col 1: Top Lawyers
    s.addText('Top Abogados / Socios Líderes', {
      x: 0.45,
      y: 1.08,
      w: 4.8,
      h: 0.26,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.SLATE_900,
    })
    const lawList = report.topLawyers.slice(0, 10)
    if (lawList.length > 0) {
      const lawRows: TableRow[] = [
        [
          headerCell('#', 'center'),
          headerCell('Abogado / Socio', 'left'),
          headerCell('Ops', 'right'),
          headerCell('Monto', 'right'),
          headerCell('Área', 'left'),
        ],
        ...lawList.map((l, i) => {
          const bg = i % 2 === 1 ? C.BG_LIGHT : C.WHITE
          return [
            bodyCell(`#${i + 1}`, 'center', { bold: true, color: i < 3 ? C.CORAL : C.SLATE_700, fill: { color: bg } }),
            bodyCell(trunc(l.name, 26), 'left', { bold: true, fill: { color: bg } }),
            bodyCell(String(l.deals), 'right', { bold: true, fill: { color: bg } }),
            bodyCell(fmtUsd(l.value), 'right', { fill: { color: bg } }),
            bodyCell(trunc(l.topService, 12), 'left', { color: C.SLATE_500, fill: { color: bg } }),
          ]
        }),
      ]
      s.addTable(lawRows, {
        x: 0.45,
        y: 1.38,
        w: 4.85,
        colW: [0.42, 2.05, 0.52, 0.96, 0.9],
        rowH: 0.48,
        border: { pt: 0.5, color: C.SLATE_200 },
        margin: [2, 3, 2, 3],
      })
    } else {
      s.addText('Sin abogados registrados en las operaciones filtradas.', {
        x: 0.45,
        y: 1.5,
        w: 4.8,
        h: 0.4,
        fontFace: FONT,
        fontSize: 9,
        color: C.SLATE_500,
      })
    }

    // Col 2: Cross-Border Corridors
    s.addText('Corredores Cross-Border', {
      x: 5.5,
      y: 1.08,
      w: 3.6,
      h: 0.26,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.SLATE_900,
    })
    const corrList = report.crossBorderCorridors.slice(0, 8)
    if (corrList.length > 0) {
      s.addShape(pptx.ShapeType.roundRect, {
        x: 5.5,
        y: 1.38,
        w: 3.6,
        h: 2.55,
        rectRadius: 0.08,
        fill: { color: C.WHITE },
        line: { color: C.SLATE_200, width: 0.75 },
      })
      s.addChart(
        pptx.ChartType.bar,
        [
          {
            name: 'Operaciones',
            labels: corrList.slice(0, 6).map(c => trunc(c.country, 14)),
            values: corrList.slice(0, 6).map(c => c.deals),
          },
        ],
        {
          x: 5.56,
          y: 1.44,
          w: 3.48,
          h: 2.42,
          barDir: 'bar',
          chartColors: [C.CORAL],
          showTitle: false,
          showLegend: false,
          catAxisLabelFontSize: 7.5,
          valAxisLabelFontSize: 7,
          showValue: true,
          dataLabelFontSize: 7.5,
          valGridLine: { color: C.SLATE_200, size: 0.5 },
          catGridLine: { style: 'none' },
        }
      )

      const corrRows: TableRow[] = [
        [
          headerCell('País Socio', 'left'),
          headerCell('Ops', 'right'),
          headerCell('Monto', 'right'),
          headerCell('%', 'right'),
        ],
        ...corrList.slice(0, 7).map((c, i) => {
          const bg = i % 2 === 1 ? C.BG_LIGHT : C.WHITE
          return [
            bodyCell(trunc(c.country, 18), 'left', { bold: true, fill: { color: bg } }),
            bodyCell(String(c.deals), 'right', { bold: true, fill: { color: bg } }),
            bodyCell(fmtUsd(c.value), 'right', { fill: { color: bg } }),
            bodyCell(`${c.pct}%`, 'right', { color: C.CORAL, bold: true, fill: { color: bg } }),
          ]
        }),
      ]
      s.addTable(corrRows, {
        x: 5.5,
        y: 4.05,
        w: 3.6,
        colW: [1.4, 0.55, 1.0, 0.65],
        rowH: 0.34,
        border: { pt: 0.5, color: C.SLATE_200 },
        margin: [2, 3, 2, 3],
      })
    } else {
      s.addText('Sin corredores cross-border en el periodo.', {
        x: 5.5,
        y: 1.5,
        w: 3.6,
        h: 0.4,
        fontFace: FONT,
        fontSize: 9,
        color: C.SLATE_500,
      })
    }

    // Col 3: Frequent Counterparts / Co-Advisors
    s.addText('Firmas Co-Asesoras / Contrapartes', {
      x: 9.3,
      y: 1.08,
      w: 3.58,
      h: 0.26,
      fontFace: FONT,
      fontSize: 10,
      bold: true,
      color: C.SLATE_900,
    })
    const cpList = report.frequentCounterparts.slice(0, 8)
    if (cpList.length > 0) {
      const cpRows: TableRow[] = [
        [
          headerCell('Firma Contraparte', 'left'),
          headerCell('Ops', 'right'),
          headerCell('Monto', 'right'),
        ],
        ...cpList.map((cp, i) => {
          const bg = i % 2 === 1 ? C.BG_LIGHT : C.WHITE
          return [
            bodyCell(trunc(cp.name, 26), 'left', { bold: true, fill: { color: bg } }),
            bodyCell(String(cp.sharedDeals), 'right', { bold: true, color: C.CORAL, fill: { color: bg } }),
            bodyCell(fmtUsd(cp.sharedValue), 'right', { fill: { color: bg } }),
          ]
        }),
      ]
      s.addTable(cpRows, {
        x: 9.3,
        y: 1.38,
        w: 3.583,
        colW: [2.033, 0.55, 1.0],
        rowH: 0.54,
        border: { pt: 0.5, color: C.SLATE_200 },
        margin: [2, 3, 2, 3],
      })
    } else {
      s.addText('Sin firmas contraparte registradas en el periodo.', {
        x: 9.3,
        y: 1.5,
        w: 3.58,
        h: 0.4,
        fontFace: FONT,
        fontSize: 9,
        color: C.SLATE_500,
      })
    }
  }

  // ============================================================================
  // SLIDE 9 — CASOS EMBLEMÁTICOS DEL PERIODO (3 PILARES)
  // ============================================================================
  if (sections.talentAndDeals) {
    const s = pptx.addSlide()
    addStandardChrome(
      s,
      '08 · Casos Emblemáticos — Los 3 Pilares del Mercado',
      'Operaciones Referenciales: Firma, Mercado General y Entidades Financieras',
      'Selección de las transacciones de mayor relevancia e impacto estratégico documentadas y verificadas en Ágora LexLatin.'
    )

    const columns = [
      {
        title: `TOP OPERACIONES — ${trunc(displayFirmName.toUpperCase(), 20)}`,
        accent: C.CORAL,
        deals: report.emblematicFirmDeals.slice(0, 4),
        x: 0.45,
      },
      {
        title: `TOP OPERACIONES — MERCADO (${report.meta.jurisdiction.toUpperCase()})`,
        accent: C.NAVY,
        deals: report.emblematicMarketDeals.slice(0, 4),
        x: 4.66,
      },
      {
        title: 'TOP CON ENTIDADES FINANCIERAS',
        accent: C.GOLD,
        deals: report.emblematicFinancialDeals.slice(0, 3),
        x: 8.87,
      },
    ]

    columns.forEach(col => {
      s.addShape(pptx.ShapeType.roundRect, {
        x: col.x,
        y: 1.08,
        w: 4.01,
        h: 0.34,
        rectRadius: 0.05,
        fill: { color: col.accent },
        line: { type: 'none' },
      })
      s.addText(col.title, {
        x: col.x + 0.1,
        y: 1.08,
        w: 3.81,
        h: 0.34,
        fontFace: FONT,
        fontSize: 8,
        bold: true,
        color: C.WHITE,
        valign: 'middle',
      })

      if (col.deals.length === 0) {
        s.addShape(pptx.ShapeType.roundRect, {
          x: col.x,
          y: 1.52,
          w: 4.01,
          h: 1.0,
          rectRadius: 0.06,
          fill: { color: C.WHITE },
          line: { color: C.SLATE_200, width: 0.75 },
        })
        s.addText('Sin operaciones emblemáticas registradas en este pilar para el periodo.', {
          x: col.x + 0.14,
          y: 1.62,
          w: 3.73,
          h: 0.8,
          fontFace: FONT,
          fontSize: 8.5,
          color: C.SLATE_500,
          valign: 'middle',
        })
      } else {
        const cardH = col.deals.length >= 4 ? 1.28 : 1.52
        const gap = 0.11
        col.deals.forEach((d, idx) => {
          const y = 1.52 + idx * (cardH + gap)
          s.addShape(pptx.ShapeType.roundRect, {
            x: col.x,
            y,
            w: 4.01,
            h: cardH,
            rectRadius: 0.06,
            fill: { color: C.WHITE },
            line: { color: d.isFirmDeal ? C.CORAL : C.SLATE_200, width: d.isFirmDeal ? 1 : 0.75 },
          })

          // Meta top row: Type + Date + Value
          s.addText(`${d.type} · ${d.date}`, {
            x: col.x + 0.1,
            y: y + 0.06,
            w: 2.25,
            h: 0.2,
            fontFace: FONT,
            fontSize: 7,
            bold: true,
            color: C.SLATE_500,
          })
          s.addText(trunc(d.valueString, 22), {
            x: col.x + 2.35,
            y: y + 0.06,
            w: 1.56,
            h: 0.2,
            fontFace: FONT,
            fontSize: 7.5,
            bold: true,
            color: C.CORAL,
            align: 'right',
          })

          // Deal Title
          s.addText(trunc(d.title, 84), {
            x: col.x + 0.1,
            y: y + 0.27,
            w: 3.81,
            h: 0.44,
            fontFace: FONT,
            fontSize: 8.3,
            bold: true,
            color: C.SLATE_900,
            valign: 'top',
          })

          // Firms / Companies / Excerpt
          const detailLine = d.companies && d.companies !== 'N/D'
            ? `Empresas: ${trunc(d.companies, 64)}`
            : `Firmas: ${trunc(d.firms, 64)}`
          const extraLine = d.excerpt
            ? trunc(d.excerpt, col.deals.length >= 4 ? 76 : 115)
            : `Industria: ${trunc(d.industries, 50)}`

          s.addText(`${detailLine}\n${extraLine}`, {
            x: col.x + 0.1,
            y: y + 0.72,
            w: 3.81,
            h: cardH - 0.78,
            fontFace: FONT,
            fontSize: 7.2,
            color: C.SLATE_700,
            valign: 'top',
          })
        })
      }
    })

    // Closing methodology box at bottom of Column 3
    s.addShape(pptx.ShapeType.roundRect, {
      x: 8.87,
      y: 6.38,
      w: 4.01,
      h: 0.62,
      rectRadius: 0.06,
      fill: { color: C.NAVY },
      line: { type: 'none' },
    })
    s.addText(
      'Metodología Ágora LexLatin: operaciones verificadas editorialmente. Los montos corresponden a valores públicamente divulgados en USD.',
      {
        x: 8.99,
        y: 6.43,
        w: 3.77,
        h: 0.52,
        fontFace: FONT,
        fontSize: 7.3,
        color: C.SLATE_300,
        valign: 'middle',
      }
    )
  }

  const out = await pptx.write({ outputType: 'nodebuffer' })
  return Buffer.isBuffer(out) ? out : Buffer.from(out as Uint8Array)
}
