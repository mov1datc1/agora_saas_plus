import type { IntelligenceReportData, MultiYearRankRow, TimeSeriesPoint } from '@/types/intelligenceReport'
import { exportToExcelMultiSheet } from '@/lib/exportUtils'

export interface ReportSectionsConfig {
  evolution: boolean
  primeMatrix: boolean
  serviceAndSedes: boolean
  industries: boolean
  entities: boolean
  talentAndDeals: boolean
}

export const DEFAULT_FULL_SECTIONS: ReportSectionsConfig = {
  evolution: true,
  primeMatrix: true,
  serviceAndSedes: true,
  industries: true,
  entities: true,
  talentAndDeals: true,
}

export const DEFAULT_BRIEF_SECTIONS: ReportSectionsConfig = {
  evolution: false,
  primeMatrix: true,
  serviceAndSedes: false,
  industries: true,
  entities: false,
  talentAndDeals: true,
}

function esc(str: string | number | null | undefined): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function fmtUsd(val: number | null | undefined): string {
  if (!val || val <= 0) return '—'
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`
  if (val >= 1e3) return `$${(val / 1e3).toFixed(0)}K`
  return `$${Math.round(val).toLocaleString('en-US')}`
}

function fmtRank(r: number | null | undefined): string {
  return r ? `#${r}` : '—'
}

function fmtDelta(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  const sign = v > 0 ? '+' : ''
  return `${sign}${v.toFixed(1)}%`
}

function renderDualBarChartSvg(points: TimeSeriesPoint[], title: string, width = 520, height = 168): string {
  const padL = 36, padR = 14, padT = 36, padB = 26
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const maxMarket = Math.max(...points.map(p => p.marketDeals), 1)
  const step = innerW / Math.max(points.length, 1)
  const barW = Math.min(20, step * 0.34)

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
    const y = padT + innerH - ratio * innerH
    const val = Math.round(maxMarket * ratio)
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-dasharray="2,2" stroke-width="0.8"/>
      <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="#64748B">${val}</text>
    `
  }).join('')

  const bars = points.map((p, i) => {
    const cx = padL + step * i + step / 2
    const mH = (p.marketDeals / maxMarket) * innerH
    const fH = (p.firmDeals / maxMarket) * innerH
    const mY = padT + innerH - mH
    const fY = padT + innerH - fH
    return `
      <rect x="${(cx - barW - 1.5).toFixed(1)}" y="${mY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(mH, 1).toFixed(1)}" rx="2.5" fill="#CBD5E1"/>
      <rect x="${(cx + 1.5).toFixed(1)}" y="${fY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(fH, p.firmDeals > 0 ? 2 : 0).toFixed(1)}" rx="2.5" fill="#E05C50"/>
      <text x="${(cx - barW / 2 - 1.5).toFixed(1)}" y="${(mY - 3).toFixed(1)}" text-anchor="middle" font-size="7.5" fill="#475569" font-weight="600">${p.marketDeals}</text>
      <text x="${(cx + barW / 2 + 1.5).toFixed(1)}" y="${(fY - 3).toFixed(1)}" text-anchor="middle" font-size="7.5" fill="#E05C50" font-weight="700">${p.firmDeals}</text>
      <text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="8" fill="#334155" font-weight="600">${esc(p.label)}</text>
    `
  }).join('')

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <text x="${padL}" y="12" font-size="9.2" font-weight="700" fill="#0F172A">${esc(title)}</text>
      <rect x="${padL}" y="18" width="7.5" height="7.5" rx="1.5" fill="#CBD5E1"/>
      <text x="${padL + 11}" y="24.5" font-size="7.5" fill="#475569">Mercado Total</text>
      <rect x="${padL + 78}" y="18" width="7.5" height="7.5" rx="1.5" fill="#E05C50"/>
      <text x="${padL + 89}" y="24.5" font-size="7.5" fill="#0F172A" font-weight="600">Firma Evaluada</text>
      ${gridLines}
      ${bars}
    </svg>
  `
}

function renderTop5YoYGroupedChartSvg(firms: MultiYearRankRow[], years: [number, number, number], width = 680, height = 175): string {
  const top5 = firms.slice(0, 5)
  if (top5.length === 0) return ''
  const padL = 46, padR = 14, padT = 28, padB = 34
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const maxVal = Math.max(...top5.flatMap(f => [f.valueCurrent, f.valuePrev1, f.valuePrev2]), 1)
  const groupW = innerW / top5.length
  const barW = Math.min(20, groupW * 0.22)

  const grid = [0, 0.5, 1].map(r => {
    const y = padT + innerH - r * innerH
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-dasharray="2,2" stroke-width="0.8"/>
      <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="#64748B">${fmtUsd(maxVal * r)}</text>
    `
  }).join('')

  const groups = top5.map((f, i) => {
    const cx = padL + groupW * i + groupW / 2
    const vals = [f.valuePrev2, f.valuePrev1, f.valueCurrent]
    const colors = ['#94A3B8', '#1E3A5F', f.isTargetFirm ? '#E05C50' : '#0EA5E9']
    const barsHtml = vals.map((v, j) => {
      const h = (v / maxVal) * innerH
      const x = cx + (j - 1.5) * (barW + 2)
      const y = padT + innerH - h
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(h, v > 0 ? 2 : 0).toFixed(1)}" rx="2" fill="${colors[j]}"/>`
    }).join('')
    const shortName = f.name.length > 20 ? `${f.name.slice(0, 18)}…` : f.name
    return `
      ${barsHtml}
      <text x="${cx.toFixed(1)}" y="${height - 16}" text-anchor="middle" font-size="8" fill="${f.isTargetFirm ? '#E05C50' : '#0F172A'}" font-weight="${f.isTargetFirm ? '700' : '600'}">${esc(shortName)}</text>
      <text x="${cx.toFixed(1)}" y="${height - 5}" text-anchor="middle" font-size="7.5" fill="#64748B">${fmtUsd(f.valueCurrent)} (${f.dealsCurrent} ops)</text>
    `
  }).join('')

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <text x="${padL}" y="14" font-size="9.5" font-weight="700" fill="#0F172A">Montos Transados Top 5 Firmas Prime (${years[2]} · ${years[1]} · ${years[0]})</text>
      <rect x="${width - 175}" y="6" width="8" height="8" rx="1.5" fill="#94A3B8"/><text x="${width - 163}" y="13" font-size="8" fill="#475569">${years[2]}</text>
      <rect x="${width - 122}" y="6" width="8" height="8" rx="1.5" fill="#1E3A5F"/><text x="${width - 110}" y="13" font-size="8" fill="#475569">${years[1]}</text>
      <rect x="${width - 68}" y="6" width="8" height="8" rx="1.5" fill="#0EA5E9"/><text x="${width - 56}" y="13" font-size="8" fill="#0F172A" font-weight="600">${years[0]}</text>
      ${grid}
      ${groups}
    </svg>
  `
}

function renderHorizontalBarsSvg(
  items: Array<{ label: string; value: number; secondary?: number; highlight?: boolean; rightText: string }>,
  title: string,
  primaryColor = '#1E3A5F',
  secondaryColor = '#E05C50',
  width = 680
): string {
  const slice = items.slice(0, 8)
  if (slice.length === 0) return ''
  const rowH = 22
  const padT = 26, padL = 165, padR = 88
  const height = padT + slice.length * rowH + 8
  const maxV = Math.max(...slice.map(s => s.value), 1)
  const barAreaW = width - padL - padR

  const rows = slice.map((item, i) => {
    const y = padT + i * rowH
    const w = (item.value / maxV) * barAreaW
    const sw = item.secondary ? (item.secondary / maxV) * barAreaW : 0
    const lbl = item.label.length > 28 ? `${item.label.slice(0, 26)}…` : item.label
    return `
      <text x="${padL - 8}" y="${y + 13}" text-anchor="end" font-size="8.5" fill="${item.highlight ? '#E05C50' : '#1E293B'}" font-weight="${item.highlight ? '700' : '500'}">${esc(lbl)}</text>
      <rect x="${padL}" y="${y + 3}" width="${barAreaW}" height="12" rx="3" fill="#F1F5F9"/>
      <rect x="${padL}" y="${y + 3}" width="${Math.max(w, 2).toFixed(1)}" height="12" rx="3" fill="${item.highlight ? '#E05C50' : primaryColor}"/>
      ${sw > 0 ? `<rect x="${padL}" y="${y + 3}" width="${Math.max(sw, 3).toFixed(1)}" height="12" rx="3" fill="${secondaryColor}"/>` : ''}
      <text x="${padL + barAreaW + 8}" y="${y + 12.5}" font-size="8" fill="#334155" font-weight="600">${esc(item.rightText)}</text>
    `
  }).join('')

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <text x="0" y="14" font-size="9.5" font-weight="700" fill="#0F172A">${esc(title)}</text>
      ${rows}
    </svg>
  `
}

function renderPrimeVsOtherValueChartSvg(points: TimeSeriesPoint[], title: string, width = 320, height = 152): string {
  const padL = 44, padR = 12, padT = 36, padB = 26
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const maxV = Math.max(...points.flatMap(p => [p.primeValue, p.otherValue]), 1)
  const step = innerW / Math.max(points.length, 1)
  const barW = Math.min(22, step * 0.34)

  const gridLines = [0, 0.5, 1].map(ratio => {
    const y = padT + innerH - ratio * innerH
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#E2E8F0" stroke-dasharray="2,2" stroke-width="0.8"/>
      <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="7.5" fill="#64748B">${fmtUsd(maxV * ratio)}</text>
    `
  }).join('')

  const bars = points.map((p, i) => {
    const cx = padL + step * i + step / 2
    const pH = (p.primeValue / maxV) * innerH
    const oH = (p.otherValue / maxV) * innerH
    const pY = padT + innerH - pH
    const oY = padT + innerH - oH
    return `
      <rect x="${(cx - barW - 1.5).toFixed(1)}" y="${pY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(pH, p.primeValue > 0 ? 2 : 0).toFixed(1)}" rx="2.5" fill="#1E3A5F"/>
      <rect x="${(cx + 1.5).toFixed(1)}" y="${oY.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(oH, p.otherValue > 0 ? 2 : 0).toFixed(1)}" rx="2.5" fill="#94A3B8"/>
      <text x="${(cx - barW / 2 - 1.5).toFixed(1)}" y="${(pY - 3).toFixed(1)}" text-anchor="middle" font-size="6.8" fill="#0F172A" font-weight="700">${fmtUsd(p.primeValue)}</text>
      <text x="${(cx + barW / 2 + 1.5).toFixed(1)}" y="${(oY - 3).toFixed(1)}" text-anchor="middle" font-size="6.8" fill="#64748B" font-weight="600">${fmtUsd(p.otherValue)}</text>
      <text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="8" fill="#334155" font-weight="600">${esc(p.label)}</text>
    `
  }).join('')

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <text x="${padL}" y="12" font-size="9" font-weight="700" fill="#0F172A">${esc(title)}</text>
      <rect x="${padL}" y="18" width="7.5" height="7.5" rx="1.5" fill="#1E3A5F"/>
      <text x="${padL + 11}" y="24.5" font-size="7.3" fill="#0F172A" font-weight="600">Prime (Top 10)</text>
      <rect x="${padL + 84}" y="18" width="7.5" height="7.5" rx="1.5" fill="#94A3B8"/>
      <text x="${padL + 95}" y="24.5" font-size="7.3" fill="#475569">Otras Firmas</text>
      ${gridLines}
      ${bars}
    </svg>
  `
}

export function buildExecutiveReportHtml(data: IntelligenceReportData, sectionsOverride?: ReportSectionsConfig): string {
  const { meta, scorecard, aiInsights, timeSeries, kpiMatrix, topPrimeFirms, targetFirmRowIfOutsideTop10, emergingFirms, serviceMix, sedeBreakdown, topIndustries, whiteSpaceIndustries, topFinancialEntities, topCompanies, topLawyers, crossBorderCorridors, frequentCounterparts, emblematicFirmDeals, emblematicMarketDeals, emblematicFinancialDeals = [] } = data
  const sections: ReportSectionsConfig = sectionsOverride || (meta.reportFormat === 'brief' ? DEFAULT_BRIEF_SECTIONS : DEFAULT_FULL_SECTIONS)
  const [y0, y1, y2] = meta.yearsLabel
  const genDateStr = new Date(meta.generatedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
  const sedesText = meta.allSedesIncluded
    ? `Todas las sedes (${meta.selectedSedesLabels.length})`
    : meta.selectedSedesLabels.join(' · ')
  const firmDisplayLabel = meta.allSedesIncluded
    ? meta.firmBaseName
    : (meta.selectedSedesLabels.length === 1
      ? meta.selectedSedesLabels[0]
      : `${meta.firmBaseName} (${meta.selectedSedesLabels.length} sedes)`)
  const scopeDisplay = meta.serviceFilter === 'Todas'
    ? '3 Áreas Transaccionales (M&A, Financiamientos y Emisiones)'
    : `Área Transaccional: ${meta.serviceFilter}`
  const rankScopeTag = meta.serviceFilter === 'Todas'
    ? 'Consolidado 3 Áreas Transaccionales'
    : `Área: ${meta.serviceFilter}`
  const sortOrderLabel = meta.rankSortBy === 'value' ? 'Ordenado por Monto Divulgado (USD)' : 'Ordenado por Volumen de Operaciones'
  const extraFiltersLine = [
    meta.industryFilter && meta.industryFilter !== 'Todas' ? `Industria: ${meta.industryFilter}` : null,
    meta.coCountryFilter && meta.coCountryFilter !== 'Todos' ? `Corredor con: ${meta.coCountryFilter}` : null,
  ].filter(Boolean).join(' · ')
  const historicalRangeText = scorecard.historicalStartYear && scorecard.historicalEndYear
    ? `${scorecard.historicalStartYear}–${scorecard.historicalEndYear}`
    : 'histórico Ágora'

  const activeOptionalCount = [
    sections.evolution,
    sections.primeMatrix,
    sections.serviceAndSedes,
    sections.industries,
    sections.entities,
    sections.talentAndDeals,
  ].filter(Boolean).length
  const totalPages = 2 + activeOptionalCount
  let pageCursor = 2

  const tocEntries: Array<{ num: string; title: string }> = [
    { num: '01', title: 'Resumen Ejecutivo, Desglose por Área & Diagnóstico IA' },
    ...(sections.evolution ? [{ num: '02', title: 'Evolución 6M · 4 Semestres · 3 Años (Firma y Prime vs. Otras)' }] : []),
    ...(sections.primeMatrix ? [{ num: '03', title: 'Matriz KPI Prime vs. Otras & Top 10 Firmas Prime' }] : []),
    ...(sections.serviceAndSedes ? [{ num: '04', title: 'Mix por Área Transaccional, Sedes & Firmas Emergentes' }] : []),
    ...(sections.industries ? [{ num: '05', title: 'Dinamismo Sectorial (Top 10 Industrias) & Radar White-Space' }] : []),
    ...(sections.entities ? [{ num: '06', title: 'Entidades Financieras & Empresas Corporativas (Gráfica + Tabla)' }] : []),
    ...(sections.talentAndDeals ? [{ num: '07', title: 'Socios Líderes, Corredores & Casos Emblemáticos (3 Pilares)' }] : []),
  ]

  const sumRows = (rows: MultiYearRankRow[]) => ({
    dealsCurrent: rows.reduce((s, r) => s + r.dealsCurrent, 0),
    valueCurrent: rows.reduce((s, r) => s + r.valueCurrent, 0),
    valuePrev1: rows.reduce((s, r) => s + r.valuePrev1, 0),
    valuePrev2: rows.reduce((s, r) => s + r.valuePrev2, 0),
    currentH1Value: rows.reduce((s, r) => s + (r.currentH1Value || 0), 0),
    firmDeals: rows.reduce((s, r) => s + (r.firmDealsInItem || 0), 0),
  })

  const pageHeader = (sectionNum: string, sectionTitle: string) => `
    <div class="page-header">
      <div class="ph-left">
        <span class="ph-brand">ÁGORA</span>
        <span class="ph-sep">·</span>
        <span class="ph-sub">INTELIGENCIA LEGAL · LEXLATIN</span>
      </div>
      <div class="ph-right">
        <span class="ph-sec">${sectionNum} · ${esc(sectionTitle)}</span>
      </div>
    </div>
  `

  const pageFooter = (pageNum: number) => `
    <div class="page-footer">
      <div>Confidencial · Preparado para <strong>${esc(firmDisplayLabel)}</strong> (${esc(meta.jurisdiction)}) · ID ${esc(meta.reportId)}</div>
      <div>Página ${pageNum} de ${totalPages}</div>
    </div>
  `

  const renderPrimeTableRows = (rows: MultiYearRankRow[], extraRow?: MultiYearRankRow | null) => {
    const list = extraRow ? [...rows, extraRow] : rows
    return list.map((r, idx) => `
      <tr class="${r.isTargetFirm ? 'target-row' : ''} ${extraRow && idx === rows.length ? 'separator-row' : ''}">
        <td class="num bold">${fmtRank(r.rankCurrent)}</td>
        <td class="bold">${esc(r.name)} ${r.isTargetFirm ? '<span class="pill-coral">FIRMA</span>' : ''}</td>
        <td class="num bold">${r.dealsCurrent}</td>
        <td class="num bold">${fmtUsd(r.valueCurrent)}</td>
        <td class="num">${fmtUsd(r.valuePrev1)}</td>
        <td class="num muted">${fmtRank(r.rankPrev1)}</td>
        <td class="num">${fmtUsd(r.valuePrev2)}</td>
        <td class="num muted">${fmtRank(r.rankPrev2)}</td>
        <td class="num ${r.growthDealsPct !== null && r.growthDealsPct >= 0 ? 'pos' : 'neg'}">${fmtDelta(r.growthDealsPct)}</td>
      </tr>
    `).join('')
  }

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte Inteligente 360° — ${esc(meta.firmBaseName)} (${esc(meta.jurisdiction)})</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif; color: #0F172A; background: #FFFFFF; font-size: 9.5pt; line-height: 1.4; }
    .page {
      width: 210mm;
      min-height: 296.5mm;
      max-height: 297mm;
      padding: 14mm 15mm 14mm 15mm;
      position: relative;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
      background: #FFFFFF;
      display: flex;
      flex-direction: column;
    }
    .page:last-child { page-break-after: auto; break-after: auto; }

    /* COVER PAGE */
    .cover {
      background: linear-gradient(145deg, #0B1220 0%, #162238 62%, #1F172A 100%) !important;
      color: #FFFFFF;
      padding: 20mm 18mm;
      justify-content: space-between;
    }
    .cover-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.14); padding-bottom: 14px; }
    .cover-logo { font-size: 20pt; font-weight: 900; letter-spacing: 0.08em; color: #FFFFFF; }
    .cover-logo span { color: #E05C50; }
    .cover-badge { background: rgba(224,92,80,0.18); border: 1px solid rgba(224,92,80,0.55); color: #FCA5A5; font-size: 8pt; font-weight: 700; padding: 5px 12px; border-radius: 999px; letter-spacing: 0.08em; text-transform: uppercase; }
    .cover-hero { margin-top: 22px; }
    .cover-eyebrow { color: #E05C50; font-size: 9.5pt; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; margin-bottom: 10px; }
    .cover-title { font-size: 25pt; font-weight: 800; line-height: 1.15; margin: 0 0 12px 0; color: #FFFFFF; }
    .cover-firm { font-size: 19pt; font-weight: 700; color: #F8FAFC; border-left: 4px solid #E05C50; padding-left: 14px; margin: 16px 0 8px 0; }
    .cover-meta-line { font-size: 10pt; color: #CBD5E1; margin: 4px 0; }
    .cover-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 18px 0 12px 0; }
    .cover-kpi { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 11px 12px; }
    .cover-kpi-lbl { font-size: 7.3pt; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 600; }
    .cover-kpi-val { font-size: 16.5pt; font-weight: 800; color: #FFFFFF; margin-top: 3px; }
    .cover-kpi-sub { font-size: 7.3pt; color: #E05C50; margin-top: 2px; font-weight: 600; }
    .cover-areas-wrap { margin-bottom: 16px; }
    .cover-areas-lbl { font-size: 7.3pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #94A3B8; margin-bottom: 6px; }
    .cover-areas { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
    .cover-area-card { background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.12); border-top: 2px solid #E05C50; border-radius: 9px; padding: 9px 11px; }
    .cover-area-top { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 5px; }
    .cover-area-name { font-size: 8.5pt; font-weight: 800; color: #FFFFFF; }
    .cover-area-ops { font-size: 7.2pt; color: #CBD5E1; font-weight: 600; }
    .cover-area-row { display: flex; justify-content: space-between; font-size: 7.3pt; color: #CBD5E1; margin-top: 2.5px; }
    .cover-area-row strong { color: #FFFFFF; font-weight: 700; }
    .cover-area-row .coral { color: #FCA5A5; font-weight: 700; }
    .cover-toc { background: rgba(15,23,42,0.55); border: 1px solid rgba(255,255,255,0.12); border-radius: 12px; padding: 14px 16px; }
    .cover-toc-title { font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #94A3B8; margin-bottom: 10px; }
    .cover-toc-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; font-size: 8.8pt; color: #E2E8F0; }
    .cover-toc-item span { color: #E05C50; font-weight: 700; margin-right: 6px; }
    .cover-footer { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid rgba(255,255,255,0.14); padding-top: 14px; font-size: 8pt; color: #94A3B8; }

    /* RUNNING HEADER & FOOTER */
    .page-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0F172A; padding-bottom: 6px; margin-bottom: 12px; }
    .ph-brand { font-weight: 900; font-size: 10pt; color: #E05C50; letter-spacing: 0.06em; }
    .ph-sep { margin: 0 5px; color: #94A3B8; }
    .ph-sub { font-size: 7.5pt; font-weight: 700; color: #475569; letter-spacing: 0.08em; }
    .ph-sec { font-size: 8.5pt; font-weight: 700; color: #0F172A; text-transform: uppercase; letter-spacing: 0.04em; }
    .page-footer { margin-top: auto; padding-top: 8px; border-top: 1px solid #E2E8F0; display: flex; justify-content: space-between; font-size: 7.5pt; color: #64748B; }

    /* TYPOGRAPHY & CARDS */
    h2.sec-h { font-size: 12.5pt; font-weight: 800; color: #0F172A; margin: 0 0 3px 0; }
    p.sec-sub { font-size: 8pt; color: #64748B; margin: 0 0 8px 0; }
    .kpi-grid-6 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-bottom: 9px; }
    .kpi-card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 7px 10px; }
    .kpi-card.accent { background: #FFF5F4; border-color: #FECACA; }
    .kpi-lbl { font-size: 6.8pt; font-weight: 700; text-transform: uppercase; color: #64748B; letter-spacing: 0.05em; }
    .kpi-val { font-size: 13.5pt; font-weight: 800; color: #0F172A; margin: 1.5px 0; }
    .kpi-card.accent .kpi-val { color: #C53030; }
    .kpi-sub { font-size: 7pt; color: #475569; line-height: 1.28; }

    .area-strip-title { font-size: 7.8pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #0F172A; margin: 0 0 4px 0; }
    table.compact-tbl { font-size: 7.3pt; margin-bottom: 8px; }
    table.compact-tbl th { padding: 4px 5.5px; font-size: 6.8pt; }
    table.compact-tbl td { padding: 3.5px 5.5px; }
    tr.total-row td { background: #F1F5F9 !important; font-weight: 800; border-top: 1.5px solid #0F172A; color: #0F172A; }

    .headline-box { background: #0F172A; color: #FFFFFF; border-radius: 8px; padding: 9px 12px; margin-bottom: 8px; border-left: 4px solid #E05C50; }
    .story-bar { background: #FFF5F4; border: 1px solid #FECACA; border-left: 3.5px solid #E05C50; border-radius: 7px; padding: 6px 10px; margin-bottom: 8px; font-size: 7.7pt; color: #1E293B; line-height: 1.35; }
    .story-bar strong { color: #991B1B; }
    .headline-tag { font-size: 6.8pt; font-weight: 700; color: #FCA5A5; text-transform: uppercase; letter-spacing: 0.08em; }
    .headline-text { font-size: 9.8pt; font-weight: 700; margin-top: 2px; line-height: 1.28; }
    .prose-p { font-size: 8.1pt; color: #334155; margin: 0 0 6px 0; text-align: justify; line-height: 1.36; }

    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
    .box { border: 1px solid #E2E8F0; border-radius: 8px; padding: 8px 10px; background: #FFFFFF; }
    .box-green { background: #F0FDF4; border-color: #BBF7D0; }
    .box-amber { background: #FFFBEB; border-color: #FDE68A; }
    .box-slate { background: #F8FAFC; border-color: #CBD5E1; }
    .box-title { font-size: 7.6pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 2px 0; color: #0F172A; }
    .box-sub { font-size: 6.7pt; color: #64748B; margin: 0 0 5px 0; font-style: italic; }
    .box-green .box-title { color: #166534; }
    .box-amber .box-title { color: #92400E; }
    ul.clean-list { margin: 0; padding-left: 13px; font-size: 7.7pt; color: #1E293B; }
    ul.clean-list li { margin-bottom: 3.5px; line-height: 1.3; }

    /* TABLES */
    table { width: 100%; border-collapse: collapse; font-size: 7.8pt; margin-bottom: 10px; }
    th { background: #0F172A; color: #FFFFFF; font-weight: 700; text-align: left; padding: 5px 6px; font-size: 7.2pt; letter-spacing: 0.02em; }
    th.sub-th { background: #1E3A5F; font-size: 6.9pt; text-align: center; }
    th.num, td.num { text-align: right; }
    td { padding: 4.5px 6px; border-bottom: 1px solid #E2E8F0; color: #1E293B; vertical-align: middle; }
    tr:nth-child(even) td { background: #F8FAFC; }
    tr.target-row td { background: #FFF1F0 !important; color: #991B1B; font-weight: 700; border-top: 1px solid #FCA5A5; border-bottom: 1px solid #FCA5A5; }
    tr.separator-row td { border-top: 2px dashed #E05C50; }
    .bold { font-weight: 700; }
    .muted { color: #64748B; }
    .pos { color: #15803D; font-weight: 700; }
    .neg { color: #B91C1C; font-weight: 700; }
    .pill-coral { display: inline-block; background: #E05C50; color: #FFF; font-size: 6.2pt; font-weight: 800; padding: 1px 5px; border-radius: 99px; margin-left: 4px; vertical-align: middle; }
    .pill-green { display: inline-block; background: #DCFCE7; color: #166534; font-size: 6.6pt; font-weight: 700; padding: 1.5px 6px; border-radius: 99px; }
    .pill-amber { display: inline-block; background: #FEF3C7; color: #92400E; font-size: 6.6pt; font-weight: 700; padding: 1.5px 6px; border-radius: 99px; }
    .pill-navy { display: inline-block; background: #E2E8F0; color: #0F172A; font-size: 6.6pt; font-weight: 700; padding: 1.5px 6px; border-radius: 99px; }

    .chart-box { border: 1px solid #E2E8F0; border-radius: 8px; padding: 8px 10px; background: #FFFFFF; margin-bottom: 9px; }
    .ws-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-top: 6px; }
    .ws-card { background: #FFFBEB; border: 1px solid #FCD34D; border-radius: 7px; padding: 7px 9px; }
    .ws-name { font-size: 8pt; font-weight: 800; color: #92400E; }
    .ws-stat { font-size: 7.4pt; color: #78350F; margin-top: 2px; }

    .deal-card { border: 1px solid #E2E8F0; border-left: 3px solid #E05C50; border-radius: 6px; padding: 7px 9px; margin-bottom: 6px; background: #FFFFFF; }
    .deal-card.mkt { border-left-color: #1E3A5F; }
    .deal-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .deal-title { font-size: 8.2pt; font-weight: 700; color: #0F172A; }
    .deal-amt { font-size: 8pt; font-weight: 800; color: #E05C50; white-space: nowrap; }
    .deal-meta { font-size: 7.1pt; color: #64748B; margin-top: 2px; }
    .deal-exc { font-size: 7.3pt; color: #334155; margin-top: 3px; line-height: 1.3; }
  </style>
</head>
<body>

  <!-- PÁGINA 1: PORTADA -->
  <section class="page cover">
    <div class="cover-top">
      <div class="cover-logo">ÁGORA<span>·</span>BI</div>
      <div class="cover-badge">${meta.reportFormat === 'brief' ? 'Informe Ejecutivo Rápido · Mensual / Trimestral' : 'Reporte Inteligente 360° · Confidencial'}</div>
    </div>

    <div class="cover-hero">
      <div class="cover-eyebrow">LexLatin · Inteligencia Transaccional del Mercado Legal</div>
      <h1 class="cover-title">Informe Ejecutivo de Posicionamiento Competitivo &amp; Oportunidades Comerciales</h1>
      <div class="cover-firm">${esc(firmDisplayLabel)}</div>
      <div class="cover-meta-line"><strong>Preparado para:</strong> ${esc(meta.customClientLabel)}</div>
      <div class="cover-meta-line"><strong>Sedes incluidas:</strong> ${esc(sedesText)}</div>
      <div class="cover-meta-line"><strong>Jurisdicción Benchmark:</strong> ${esc(meta.jurisdiction)} &nbsp;|&nbsp; <strong>Periodo:</strong> ${esc(meta.periodLabel)} &nbsp;|&nbsp; <strong>Alcance:</strong> ${esc(scopeDisplay)}</div>
      ${extraFiltersLine ? `<div class="cover-meta-line" style="color:#FCA5A5;"><strong>Filtros Personalizados:</strong> ${esc(extraFiltersLine)} &nbsp;|&nbsp; ${esc(sortOrderLabel)}</div>` : `<div class="cover-meta-line" style="color:#94A3B8;font-size:8.8pt;"><strong>Criterio de Ranking:</strong> ${esc(sortOrderLabel)}</div>`}

      <div class="cover-kpis">
        <div class="cover-kpi">
          <div class="cover-kpi-lbl">Operaciones (${esc(meta.serviceFilter === 'Todas' ? '3 Áreas' : meta.serviceFilter)})</div>
          <div class="cover-kpi-val">${scorecard.firmDeals}</div>
          <div class="cover-kpi-sub">${scorecard.marketShareDealsPct}% cuota consolidada (${scorecard.marketDeals} mkt)</div>
        </div>
        <div class="cover-kpi">
          <div class="cover-kpi-lbl">Monto Acumulado (Divulgado)</div>
          <div class="cover-kpi-val">${fmtUsd(scorecard.firmValue)}</div>
          <div class="cover-kpi-sub">${scorecard.marketShareValuePct}% del valor (${fmtUsd(scorecard.marketValue)})</div>
        </div>
        <div class="cover-kpi">
          <div class="cover-kpi-lbl">Posición Consolidada</div>
          <div class="cover-kpi-val">${fmtRank(scorecard.rankByDeals)} Vol · ${fmtRank(scorecard.rankByValue)} Val</div>
          <div class="cover-kpi-sub">${esc(scorecard.tierLabel)}</div>
        </div>
        <div class="cover-kpi">
          <div class="cover-kpi-lbl">Ticket Promedio (Divulgado)</div>
          <div class="cover-kpi-val">${fmtUsd(scorecard.firmAvgTicket)}</div>
          <div class="cover-kpi-sub">Mercado: ${fmtUsd(scorecard.marketAvgTicket)}</div>
        </div>
      </div>

      <div class="cover-areas-wrap">
        <div class="cover-areas-lbl">Desglose por Área Transaccional — Monto Acumulado · Posición en Ranking · Ticket Promedio</div>
        <div class="cover-areas">
          ${serviceMix.map(s => `
            <div class="cover-area-card">
              <div class="cover-area-top">
                <span class="cover-area-name">${esc(s.service)}</span>
                <span class="cover-area-ops">${s.firmDeals} ops (${s.firmMarketShareDealsPct}%)</span>
              </div>
              <div class="cover-area-row"><span>Monto Acumulado</span><strong>${fmtUsd(s.firmValue)}</strong></div>
              <div class="cover-area-row"><span>Posición Área</span><span class="coral">${fmtRank(s.firmRankByDeals)} Vol · ${fmtRank(s.firmRankByValue)} Val</span></div>
              <div class="cover-area-row"><span>Ticket Promedio</span><strong>${fmtUsd(s.firmAvgTicket)} <span style="color:#94A3B8;font-weight:500;">(Mkt ${fmtUsd(s.marketAvgTicket)})</span></strong></div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="cover-toc">
        <div class="cover-toc-title">Estructura Personalizada del Informe (${totalPages} páginas)</div>
        <div class="cover-toc-grid">
          ${tocEntries.map(t => `<div class="cover-toc-item"><span>${t.num}</span>${esc(t.title)}</div>`).join('')}
        </div>
      </div>
    </div>

    <div class="cover-footer">
      <div>
        <strong style="color:#FFFFFF;">Ágora Plus · LexLatin Intelligence</strong><br/>
        Fuente: Base Transaccional Verificada de Ágora (M&amp;A, Financiamientos y Emisiones)
      </div>
      <div style="text-align:right;">
        Fecha de emisión: ${esc(genDateStr)}<br/>
        Código de reporte: ${esc(meta.reportId)}
      </div>
    </div>
  </section>

  <!-- PÁGINA 2: RESUMEN EJECUTIVO & DIAGNOSTICO IA -->
  <section class="page">
    ${pageHeader('01', 'Resumen Ejecutivo & Diagnóstico Estratégico')}
    <h2 class="sec-h">Scorecard 360° — ${esc(firmDisplayLabel)} vs. Mercado de ${esc(meta.jurisdiction)}</h2>
    <p class="sec-sub">Alcance: <strong>${esc(scopeDisplay)}</strong> · Periodo: ${esc(meta.dateStart)} al ${esc(meta.dateEnd)} (${esc(meta.periodLabel)}) · Universo: ${scorecard.marketDeals} operaciones y ${scorecard.marketActiveFirms} firmas activas.</p>

    <div class="kpi-grid-6">
      <div class="kpi-card accent">
        <div class="kpi-lbl">Volumen Consolidado (${esc(meta.serviceFilter === 'Todas' ? 'M&A · Fin · Emi' : meta.serviceFilter)})</div>
        <div class="kpi-val">${scorecard.firmDeals} ops</div>
        <div class="kpi-sub">${scorecard.firmPublicDeals} monto divulgado · ${scorecard.firmConfidentialDeals} conf. · Cuota ${scorecard.marketShareDealsPct}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">Monto Acumulado (Divulgado)</div>
        <div class="kpi-val">${fmtUsd(scorecard.firmValue)}</div>
        <div class="kpi-sub">Mercado: ${fmtUsd(scorecard.marketValue)} (${scorecard.marketShareValuePct}% cuota valor)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">Posición Ranking Consolidado</div>
        <div class="kpi-val">${fmtRank(scorecard.rankByDeals)} Vol · ${fmtRank(scorecard.rankByValue)} Val</div>
        <div class="kpi-sub">${esc(scorecard.tierLabel)} · YoY: ${fmtDelta(scorecard.yoyDealsDeltaPct)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">Ticket Promedio (Divulgado)</div>
        <div class="kpi-val">${fmtUsd(scorecard.firmAvgTicket)}</div>
        <div class="kpi-sub">Promedio mercado: ${fmtUsd(scorecard.marketAvgTicket)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">Alcance Cross-Border</div>
        <div class="kpi-val">${scorecard.firmCrossBorderPct}%</div>
        <div class="kpi-sub">${scorecard.firmCrossBorderDeals} operaciones multijurisdiccionales</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-lbl">Track Record Histórico (${esc(historicalRangeText)})</div>
        <div class="kpi-val">${scorecard.totalHistoricalFirmDeals} ops</div>
        <div class="kpi-sub">Operaciones verificadas en histórico Ágora (${esc(historicalRangeText)})</div>
      </div>
    </div>

    <div class="area-strip-title">Desglose por Área Transaccional — Monto Acumulado, Posición en Ranking y Ticket Promedio</div>
    <table class="compact-tbl">
      <thead>
        <tr>
          <th>Área Transaccional</th>
          <th class="num">Ops (Div./Conf.)</th>
          <th class="num">Cuota Vol</th>
          <th class="num">Monto Acumulado</th>
          <th class="num">Posición (Vol / Monto)</th>
          <th class="num">Ticket Prom. Firma</th>
          <th class="num">Ticket Prom. Mkt</th>
        </tr>
      </thead>
      <tbody>
        ${serviceMix.map(s => `
          <tr>
            <td class="bold">${esc(s.service)}</td>
            <td class="num"><strong>${s.firmDeals}</strong> <span class="muted">(${s.firmPublicDeals}/${s.firmConfidentialDeals})</span></td>
            <td class="num bold">${s.firmMarketShareDealsPct}%</td>
            <td class="num bold">${fmtUsd(s.firmValue)}</td>
            <td class="num bold" style="color:${s.firmRankByDeals ? '#C53030' : '#64748B'};">${fmtRank(s.firmRankByDeals)} / ${fmtRank(s.firmRankByValue)} <span class="muted" style="font-weight:400;">(de ${s.activeFirmsInService})</span></td>
            <td class="num bold">${fmtUsd(s.firmAvgTicket)}</td>
            <td class="num muted">${fmtUsd(s.marketAvgTicket)}</td>
          </tr>
        `).join('')}
        <tr class="total-row">
          <td>Consolidado (${esc(meta.serviceFilter === 'Todas' ? '3 Áreas Transaccionales' : meta.serviceFilter)})</td>
          <td class="num">${scorecard.firmDeals} (${scorecard.firmPublicDeals}/${scorecard.firmConfidentialDeals})</td>
          <td class="num">${scorecard.marketShareDealsPct}%</td>
          <td class="num">${fmtUsd(scorecard.firmValue)}</td>
          <td class="num">${fmtRank(scorecard.rankByDeals)} / ${fmtRank(scorecard.rankByValue)} (de ${scorecard.marketActiveFirms})</td>
          <td class="num">${fmtUsd(scorecard.firmAvgTicket)}</td>
          <td class="num">${fmtUsd(scorecard.marketAvgTicket)}</td>
        </tr>
      </tbody>
    </table>

    <div class="headline-box">
      <div class="headline-tag">${aiInsights.source === 'openai' ? `✦ Síntesis Estratégica Ágora IA (${esc(aiInsights.modelUsed || 'GPT-6')})` : '✦ Síntesis Estratégica Ágora BI'}</div>
      <div class="headline-text">${esc(aiInsights.headline)}</div>
    </div>

    ${aiInsights.resumenEjecutivo.map(p => `<p class="prose-p">${esc(p)}</p>`).join('')}

    <div class="two-col" style="margin-top:5px;">
      <div class="box box-green">
        <div class="box-title">▲ Fortalezas Competitivas Comprobadas</div>
        <div class="box-sub">Hallazgos respaldados por datos verificados de Ágora (${esc(meta.periodLabel)}).</div>
        <ul class="clean-list">
          ${aiInsights.fortalezasCompetitivas.map(item => `<li>${esc(item)}</li>`).join('')}
        </ul>
      </div>
      <div class="box box-amber">
        <div class="box-title">★ Oportunidades Comerciales (White-Space BD)</div>
        <div class="box-sub">Recomendación estratégica IA basada en brechas de cobertura en ${esc(meta.serviceFilter === 'Todas' ? 'las 3 áreas transaccionales' : meta.serviceFilter)}.</div>
        <ul class="clean-list">
          ${aiInsights.oportunidadesComerciales.map(item => `<li>${esc(item)}</li>`).join('')}
        </ul>
      </div>
    </div>

    <div class="two-col" style="margin-bottom:0;">
      <div class="box box-slate">
        <div class="box-title">Posicionamiento Frente a Competidores</div>
        <div class="box-sub">Contraste del ranking consolidado (3 áreas) y liderazgo por área específica.</div>
        <p class="prose-p" style="margin:0;">${esc(aiInsights.posicionamientoCompetitivo)}</p>
      </div>
      <div class="box box-slate">
        <div class="box-title">Hoja de Ruta — Próximo Trimestre</div>
        <div class="box-sub">Recomendación estratégica IA sugerida para el equipo de Business Development.</div>
        <p class="prose-p" style="margin:0;">${esc(aiInsights.perspectivaProximoTrimestre)}</p>
      </div>
    </div>
    ${pageFooter(2)}
  </section>

  ${sections.evolution ? `
  <!-- EVOLUCIÓN TEMPORAL MULTI-HORIZONTE (6M · 4 SEMESTRES · 3 AÑOS — FIRMA & PRIME VS OTRAS) -->
  <section class="page">
    ${pageHeader('02', 'Evolución Temporal Multi-Horizonte (6M · 4 Semestres · 3 Años)')}
    <h2 class="sec-h">Dinámica Temporal: ${esc(firmDisplayLabel)} vs. Mercado y Firmas Prime vs. Otras</h2>
    <div class="story-bar">
      <strong>Lectura estratégica (${esc(scopeDisplay)}):</strong> En los últimos 6 meses el mercado de ${esc(meta.jurisdiction)} acumuló <strong>${timeSeries.monthly6m.reduce((s, m) => s + m.marketDeals, 0)} ops (${fmtUsd(timeSeries.monthly6m.reduce((s, m) => s + m.marketValue, 0))})</strong>, con <strong>${timeSeries.monthly6m.reduce((s, m) => s + m.firmDeals, 0)} operaciones</strong> asesoradas por ${esc(firmDisplayLabel)}. Abajo se contrasta tanto la trayectoria de la firma como el dominio histórico en montos de las Firmas Prime (Top 10) frente a otras firmas.
    </div>

    <div class="chart-box" style="margin-bottom:7px;">
      ${renderDualBarChartSvg(timeSeries.monthly6m, '1. Evolución Mensual — Últimos 6 Meses (Volumen: Mercado vs. Firma)', 520, 148)}
    </div>

    <div class="two-col" style="margin-bottom:7px;">
      <div class="chart-box" style="margin-bottom:0;">
        ${renderDualBarChartSvg(timeSeries.semesters4, '2. Últimos 4 Semestres (Volumen)', 320, 142)}
      </div>
      <div class="chart-box" style="margin-bottom:0;">
        ${renderPrimeVsOtherValueChartSvg(timeSeries.years3, `3. Montos Trienales (${y2}–${y0}): Prime vs. Otras`, 320, 142)}
      </div>
    </div>

    <div class="area-strip-title">Detalle Numérico Mensual (Últimos 6 Meses — Firma, Prime Top 10 y Otras Firmas)</div>
    <table class="compact-tbl">
      <thead>
        <tr>
          <th>Mes</th>
          <th class="num">Ops Firma</th>
          <th class="num">Monto Firma</th>
          <th class="num">Prime Top 10 (Ops / Monto)</th>
          <th class="num">Otras Firmas (Ops / Monto)</th>
          <th class="num">Total Mkt</th>
          <th class="num">Cuota Firma</th>
        </tr>
      </thead>
      <tbody>
        ${timeSeries.monthly6m.map(m => `
          <tr>
            <td class="bold">${esc(m.label)}</td>
            <td class="num bold">${m.firmDeals}</td>
            <td class="num">${fmtUsd(m.firmValue)}</td>
            <td class="num">${m.primeDeals} · ${fmtUsd(m.primeValue)}</td>
            <td class="num muted">${m.otherDeals} · ${fmtUsd(m.otherValue)}</td>
            <td class="num bold">${m.marketDeals}</td>
            <td class="num bold">${m.shareDealsPct}%</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <div class="area-strip-title">Detalle Numérico — Últimos 4 Semestres y Evolución Trienal (Cantidad y Monto)</div>
    <table class="compact-tbl" style="margin-bottom:0;">
      <thead>
        <tr>
          <th>Horizonte</th>
          <th class="num">Ops Firma</th>
          <th class="num">Monto Firma</th>
          <th class="num">Prime Top 10 (Ops / Monto)</th>
          <th class="num">Otras Firmas (Ops / Monto)</th>
          <th class="num">Cuota Vol / Val</th>
        </tr>
      </thead>
      <tbody>
        ${timeSeries.semesters4.map(s => `
          <tr>
            <td class="bold">${esc(s.label)}</td>
            <td class="num bold">${s.firmDeals}</td>
            <td class="num">${fmtUsd(s.firmValue)}</td>
            <td class="num">${s.primeDeals} · ${fmtUsd(s.primeValue)}</td>
            <td class="num muted">${s.otherDeals} · ${fmtUsd(s.otherValue)}</td>
            <td class="num bold">${s.shareDealsPct}% / ${s.shareValuePct}%</td>
          </tr>
        `).join('')}
        ${timeSeries.years3.map(y => `
          <tr style="background:#F1F5F9;">
            <td class="bold">Año ${esc(y.label)}</td>
            <td class="num bold">${y.firmDeals}</td>
            <td class="num bold">${fmtUsd(y.firmValue)}</td>
            <td class="num bold">${y.primeDeals} · ${fmtUsd(y.primeValue)}</td>
            <td class="num muted">${y.otherDeals} · ${fmtUsd(y.otherValue)}</td>
            <td class="num bold">${y.shareDealsPct}% / ${y.shareValuePct}%</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    ${pageFooter(++pageCursor)}
  </section>
  ` : ''}

  ${sections.primeMatrix ? `
  <!-- MATRIZ DE KPIs PRIME VS OTRAS & TOP 10 FIRMAS PRIME -->
  <section class="page">
    ${pageHeader('03', 'Matriz de KPIs (Prime vs. Otras) & Ranking Top 10 Prime')}
    <h2 class="sec-h">Matriz de Concentración: Firmas Prime (Top 10) vs. Otras Firmas</h2>
    <div class="story-bar">
      <strong>Clave competitiva:</strong> Las Top 10 Firmas Prime concentran el <strong>${kpiMatrix[0]?.primeConcentrationPct || 0}%</strong> de las transacciones en ${esc(meta.jurisdiction)} (${kpiMatrix[0]?.primeDeals || 0} ops / ${fmtUsd(kpiMatrix[0]?.primeValue)}). En operaciones con <strong>Entidades Financieras</strong>, las firmas Prime lideran con ${kpiMatrix[0]?.finPrimeDeals || 0} ops (${fmtUsd(kpiMatrix[0]?.finPrimeValue)}) frente a ${kpiMatrix[0]?.finOtherDeals || 0} ops de otras firmas.
    </div>

    <table class="compact-tbl">
      <thead>
        <tr>
          <th rowspan="2">Área Transaccional</th>
          <th colspan="2" class="sub-th">Mercado · Prime</th>
          <th colspan="2" class="sub-th">Mercado · Otras</th>
          <th colspan="2" class="sub-th">Ent. Fin. · Prime</th>
          <th colspan="2" class="sub-th">Ent. Fin. · Otras</th>
          <th rowspan="2" class="num">Conc.</th>
        </tr>
        <tr>
          <th class="num">Ops</th><th class="num">Monto</th>
          <th class="num">Ops</th><th class="num">Monto</th>
          <th class="num">Ops</th><th class="num">Monto</th>
          <th class="num">Ops</th><th class="num">Monto</th>
        </tr>
      </thead>
      <tbody>
        ${kpiMatrix.map((row, i) => `
          <tr style="${i === 0 ? 'font-weight:700;background:#F1F5F9;' : ''}">
            <td class="bold">${esc(row.segment)}</td>
            <td class="num">${row.primeDeals}</td>
            <td class="num">${fmtUsd(row.primeValue)}</td>
            <td class="num">${row.otherDeals}</td>
            <td class="num">${fmtUsd(row.otherValue)}</td>
            <td class="num">${row.finPrimeDeals}</td>
            <td class="num">${fmtUsd(row.finPrimeValue)}</td>
            <td class="num muted">${row.finOtherDeals}</td>
            <td class="num muted">${fmtUsd(row.finOtherValue)}</td>
            <td class="num bold">${row.primeConcentrationPct}%</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <h2 class="sec-h" style="margin-top:4px;">Ranking Top 10 Firmas Prime — ${esc(rankScopeTag)} (${y0} · ${y1} · ${y2})</h2>
    <p class="sec-sub" style="margin-bottom:5px;">${esc(sortOrderLabel)} · Resume ${esc(meta.serviceFilter === 'Todas' ? 'las 3 áreas transaccionales combinadas' : `el área de ${meta.serviceFilter}`)} en ${esc(meta.jurisdiction)}. Desglose por área individual en Página 2.</p>
    <table class="compact-tbl">
      <thead>
        <tr>
          <th class="num">Pos.</th>
          <th>Firma Legal</th>
          <th class="num">Ops ${y0}</th>
          <th class="num">Monto ${y0}</th>
          <th class="num">Monto ${y1}</th>
          <th class="num">Rank ${y1}</th>
          <th class="num">Monto ${y2}</th>
          <th class="num">Rank ${y2}</th>
          <th class="num">YoY Ops</th>
        </tr>
      </thead>
      <tbody>
        ${renderPrimeTableRows(topPrimeFirms, targetFirmRowIfOutsideTop10)}
        ${(() => {
          const t = sumRows(topPrimeFirms)
          return `<tr class="total-row">
            <td class="num">—</td>
            <td>Totales Top 10 Firmas Prime</td>
            <td class="num">${t.dealsCurrent}</td>
            <td class="num">${fmtUsd(t.valueCurrent)}</td>
            <td class="num">${fmtUsd(t.valuePrev1)}</td>
            <td class="num">—</td>
            <td class="num">${fmtUsd(t.valuePrev2)}</td>
            <td class="num">—</td>
            <td class="num">—</td>
          </tr>`
        })()}
      </tbody>
    </table>

    <div class="chart-box" style="margin-top:4px;margin-bottom:0;">
      ${renderTop5YoYGroupedChartSvg(topPrimeFirms, meta.yearsLabel, 680, 155)}
    </div>
    ${pageFooter(++pageCursor)}
  </section>
  ` : ''}

  ${sections.serviceAndSedes ? `
  <!-- FIRMAS EMERGENTES, MIX POR ÁREA TRANSACCIONAL & SEDES -->
  <section class="page">
    ${pageHeader('04', 'Firmas Emergentes, Mix por Área Transaccional & Sedes')}
    <h2 class="sec-h">Desglose por Área Transaccional (${esc(firmDisplayLabel)} vs. Mercado)</h2>
    <p class="sec-sub">Monto acumulado divulgado, posición en ranking (volumen y monto), ticket promedio (firma vs. mercado) y líderes directos en cada área transaccional.</p>

    <table class="compact-tbl">
      <thead>
        <tr>
          <th>Área Transaccional</th>
          <th class="num">Ops (Div./Conf.)</th>
          <th class="num">Monto Firma</th>
          <th class="num">Rank Vol / Val</th>
          <th class="num">Ticket Firma</th>
          <th class="num">Ticket Mkt</th>
          <th class="num">Cuota Vol</th>
          <th>Líderes del Área (Top 3)</th>
        </tr>
      </thead>
      <tbody>
        ${serviceMix.map(s => `
          <tr>
            <td class="bold">${esc(s.service)}</td>
            <td class="num"><strong>${s.firmDeals}</strong> <span class="muted">(${s.firmPublicDeals}/${s.firmConfidentialDeals})</span></td>
            <td class="num bold">${fmtUsd(s.firmValue)}</td>
            <td class="num bold">${fmtRank(s.firmRankByDeals)} / ${fmtRank(s.firmRankByValue)}</td>
            <td class="num bold">${fmtUsd(s.firmAvgTicket)}</td>
            <td class="num muted">${fmtUsd(s.marketAvgTicket)}</td>
            <td class="num bold">${s.firmMarketShareDealsPct}%</td>
            <td style="font-size:6.9pt;">${s.topCompetitors.slice(0, 3).map(c => `${esc(c.name)} (${c.deals})`).join(' · ') || '—'}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    ${sedeBreakdown.length > 0 ? `
      <h2 class="sec-h" style="margin-top:5px;">Desempeño por Sede / Oficina en ${esc(meta.jurisdiction)} (${esc(firmDisplayLabel)})</h2>
      <p class="sec-sub" style="margin-bottom:4px;">Contabiliza únicamente operaciones de la(s) sede(s) seleccionada(s) dentro del mercado benchmark de ${esc(meta.jurisdiction)} (${esc(meta.periodLabel)}).</p>
      <table class="compact-tbl">
        <thead>
          <tr>
            <th>Sede / Oficina</th>
            <th>País Sede</th>
            <th class="num">Ops</th>
            <th class="num">Div. / Conf.</th>
            <th class="num">Monto Acumulado</th>
            <th class="num">Ticket Prom.</th>
            <th>Área Líder</th>
            <th>Industria Líder</th>
          </tr>
        </thead>
        <tbody>
          ${sedeBreakdown.slice(0, 6).map(s => `
            <tr>
              <td class="bold">${esc(s.sede)}</td>
              <td>${esc(s.country)}</td>
              <td class="num bold">${s.deals}</td>
              <td class="num muted">${s.publicDeals} / ${s.confidentialDeals}</td>
              <td class="num bold">${fmtUsd(s.value)}</td>
              <td class="num">${fmtUsd(s.avgTicket)}</td>
              <td><span class="pill-navy">${esc(s.topService)}</span></td>
              <td style="font-size:7pt;">${esc(s.topIndustry)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : ''}

    <h2 class="sec-h" style="margin-top:6px;">Firmas Emergentes y Desafiantes (#11–#20 · ${esc(rankScopeTag)} en ${esc(meta.jurisdiction)})</h2>
    <p class="sec-sub" style="margin-bottom:4px;">${esc(sortOrderLabel)} · Competidores en ascenso que presionan por ingresar al segmento Prime.</p>
    <table class="compact-tbl">
      <thead>
        <tr>
          <th class="num">Pos.</th>
          <th>Firma Emergente</th>
          <th class="num">Ops ${y0}</th>
          <th class="num">Monto ${y0}</th>
          <th class="num">Monto ${y1}</th>
          <th class="num">Rank ${y1}</th>
          <th class="num">Monto ${y2}</th>
          <th class="num">Rank ${y2}</th>
          <th class="num">YoY Ops</th>
        </tr>
      </thead>
      <tbody>
        ${emergingFirms.length > 0 ? renderPrimeTableRows(emergingFirms) : '<tr><td colspan="9" class="muted">Sin datos suficientes en este rango.</td></tr>'}
        ${emergingFirms.length > 0 ? (() => {
          const t = sumRows(emergingFirms)
          return `<tr class="total-row">
            <td class="num">—</td>
            <td>Totales Firmas Emergentes (#11–#20)</td>
            <td class="num">${t.dealsCurrent}</td>
            <td class="num">${fmtUsd(t.valueCurrent)}</td>
            <td class="num">${fmtUsd(t.valuePrev1)}</td>
            <td class="num">—</td>
            <td class="num">${fmtUsd(t.valuePrev2)}</td>
            <td class="num">—</td>
            <td class="num">—</td>
          </tr>`
        })() : ''}
      </tbody>
    </table>
    ${pageFooter(++pageCursor)}
  </section>
  ` : ''}

  ${sections.industries ? `
  <!-- DINAMISMO DE INDUSTRIAS & RADAR WHITE-SPACE -->
  <section class="page">
    ${pageHeader('05', 'Dinamismo Sectorial & Oportunidades White-Space')}
    <h2 class="sec-h">Top 10 Industrias en ${esc(meta.jurisdiction)} — Participación de ${esc(firmDisplayLabel)}</h2>
    <div class="story-bar">
      <strong>Oportunidad sectorial:</strong> Las 3 industrias más dinámicas (${topIndustries.slice(0, 3).map(i => esc(i.name)).join(', ')}) lideran el flujo de capital en ${esc(meta.jurisdiction)}. ${whiteSpaceIndustries.length > 0 ? `Se detectaron <strong>${whiteSpaceIndustries.length} sectores White-Space</strong> con fuerte tracción y 0% cobertura actual de la firma.` : 'La firma mantiene cobertura sólida en todos los sectores líderes.'}
    </div>

    <div class="chart-box" style="margin-bottom:7px;">
      ${renderHorizontalBarsSvg(
        topIndustries.map(i => ({
          label: i.name,
          value: meta.rankSortBy === 'value' ? i.valueCurrent : i.dealsCurrent,
          secondary: meta.rankSortBy === 'value' ? 0 : (i.firmDealsInItem || 0),
          rightText: meta.rankSortBy === 'value' ? `${fmtUsd(i.valueCurrent)} (${i.dealsCurrent} ops)` : `${i.dealsCurrent} ops (Firma: ${i.firmDealsInItem || 0})`
        })),
        meta.rankSortBy === 'value'
          ? 'Top Industrias por Monto Divulgado (USD)'
          : 'Industrias Más Activas (Azul: Mercado Total · Coral: Operaciones de la Firma)'
      )}
    </div>

    <table class="compact-tbl">
      <thead>
        <tr>
          <th class="num">#</th>
          <th>Industria / Sector</th>
          <th class="num">Ops</th>
          <th class="num">Monto ${y0}</th>
          <th class="num">1er Sem. ${y0}</th>
          <th class="num">Monto ${y1}</th>
          <th class="num">Monto ${y2}</th>
          <th class="num">Ops Firma</th>
          <th class="num">Cuota</th>
        </tr>
      </thead>
      <tbody>
        ${topIndustries.map(i => `
          <tr>
            <td class="num bold">${i.rankCurrent}</td>
            <td class="bold">${esc(i.name)}</td>
            <td class="num">${i.dealsCurrent}</td>
            <td class="num bold">${fmtUsd(i.valueCurrent)}</td>
            <td class="num">${fmtUsd(i.currentH1Value)}</td>
            <td class="num">${fmtUsd(i.valuePrev1)}</td>
            <td class="num">${fmtUsd(i.valuePrev2)}</td>
            <td class="num bold" style="color:${(i.firmDealsInItem || 0) > 0 ? '#166534' : '#92400E'}">${i.firmDealsInItem || 0}</td>
            <td class="num bold">${i.firmSharePct || 0}%</td>
          </tr>
        `).join('')}
        ${topIndustries.length > 0 ? (() => {
          const t = sumRows(topIndustries)
          return `<tr class="total-row">
            <td class="num">—</td>
            <td>Totales Top 10 Industrias</td>
            <td class="num">${t.dealsCurrent}</td>
            <td class="num">${fmtUsd(t.valueCurrent)}</td>
            <td class="num">${fmtUsd(t.currentH1Value)}</td>
            <td class="num">${fmtUsd(t.valuePrev1)}</td>
            <td class="num">${fmtUsd(t.valuePrev2)}</td>
            <td class="num">${t.firmDeals}</td>
            <td class="num">—</td>
          </tr>`
        })() : ''}
      </tbody>
    </table>

    <div class="box box-amber" style="margin-top:5px;">
      <div class="box-title">★ Radar White-Space — Sectores Dinámicos Sin Cobertura Actual de ${esc(firmDisplayLabel)}</div>
      <div class="ws-grid">
        ${whiteSpaceIndustries.length > 0
          ? whiteSpaceIndustries.map(w => `
              <div class="ws-card">
                <div class="ws-name">${esc(w.name)}</div>
                <div class="ws-stat"><strong>${w.dealsCurrent} operaciones</strong> · ${fmtUsd(w.valueCurrent)} · 0% cuota actual</div>
              </div>
            `).join('')
          : '<div style="font-size:8pt;color:#78350F;grid-column:span 3;">Excelente cobertura: la firma participa en todas las industrias principales del periodo.</div>'
        }
      </div>
    </div>
    ${pageFooter(++pageCursor)}
  </section>
  ` : ''}

  ${sections.entities ? `
  <!-- ENTIDADES FINANCIERAS & EMPRESAS CORPORATIVAS -->
  <section class="page">
    ${pageHeader('06', 'Ranking de Entidades Financieras & Empresas Corporativas')}
    <h2 class="sec-h">Entidades Financieras Más Activas (Bancos, Estructuradores y Prestamistas)</h2>
    <div class="story-bar">
      <strong>Mapa de prospección BD:</strong> De las ${topFinancialEntities.length} entidades financieras líderes en ${esc(meta.jurisdiction)}, ${esc(firmDisplayLabel)} tiene relación activa con <strong>${topFinancialEntities.filter(e => e.workedWithFirm).length}</strong> y <strong>${topFinancialEntities.filter(e => !e.workedWithFirm).length} son prospectos objetivo inmediatos</strong> para Financiamientos y Emisiones.
    </div>

    <table class="compact-tbl">
      <thead>
        <tr>
          <th class="num">#</th>
          <th>Entidad Financiera</th>
          <th class="num">Ops ${y0}</th>
          <th class="num">Monto ${y0}</th>
          <th class="num">Monto ${y1}</th>
          <th class="num">Monto ${y2}</th>
          <th>Relación con ${esc(firmDisplayLabel)}</th>
        </tr>
      </thead>
      <tbody>
        ${topFinancialEntities.length > 0
          ? topFinancialEntities.slice(0, 8).map(e => `
              <tr>
                <td class="num bold">${e.rankCurrent}</td>
                <td class="bold">${esc(e.name)}</td>
                <td class="num bold">${e.dealsCurrent}</td>
                <td class="num bold">${fmtUsd(e.valueCurrent)}</td>
                <td class="num">${fmtUsd(e.valuePrev1)}</td>
                <td class="num">${fmtUsd(e.valuePrev2)}</td>
                <td>${e.workedWithFirm ? `<span class="pill-green">✓ Activa (${e.firmDealsInItem})</span>` : '<span class="pill-amber">★ Prospecto</span>'}</td>
              </tr>
            `).join('')
          : '<tr><td colspan="7" class="muted">No se registraron entidades financieras en este filtro.</td></tr>'
        }
        ${topFinancialEntities.length > 0 ? (() => {
          const t = sumRows(topFinancialEntities.slice(0, 8))
          return `<tr class="total-row">
            <td class="num">—</td>
            <td>Totales Entidades Financieras Mostradas</td>
            <td class="num">${t.dealsCurrent}</td>
            <td class="num">${fmtUsd(t.valueCurrent)}</td>
            <td class="num">${fmtUsd(t.valuePrev1)}</td>
            <td class="num">${fmtUsd(t.valuePrev2)}</td>
            <td>${topFinancialEntities.slice(0, 8).filter(e => e.workedWithFirm).length} activas</td>
          </tr>`
        })() : ''}
      </tbody>
    </table>

    <h2 class="sec-h" style="margin-top:6px;">Top Empresas Corporativas Más Activas (${esc(meta.jurisdiction)})</h2>
    <div class="chart-box" style="margin-bottom:6px;padding:6px 8px;">
      ${renderHorizontalBarsSvg(
        topCompanies.slice(0, 6).map(c => ({
          label: c.name,
          value: meta.rankSortBy === 'value' ? c.valueCurrent : c.dealsCurrent,
          highlight: Boolean(c.workedWithFirm),
          rightText: `${c.dealsCurrent} ops · ${fmtUsd(c.valueCurrent)}`
        })),
        'Top 6 Empresas Corporativas Más Activas (Coral: Relación Activa con la Firma)',
        '#1E3A5F',
        '#E05C50',
        680
      )}
    </div>

    <table class="compact-tbl" style="margin-bottom:0;">
      <thead>
        <tr>
          <th class="num">#</th>
          <th>Empresa / Grupo Corporativo</th>
          <th class="num">Ops ${y0}</th>
          <th class="num">Monto ${y0}</th>
          <th class="num">Monto ${y1}</th>
          <th class="num">Monto ${y2}</th>
          <th>Relación con ${esc(firmDisplayLabel)}</th>
        </tr>
      </thead>
      <tbody>
        ${topCompanies.length > 0
          ? topCompanies.slice(0, 8).map(c => `
              <tr>
                <td class="num bold">${c.rankCurrent}</td>
                <td class="bold">${esc(c.name)}</td>
                <td class="num bold">${c.dealsCurrent}</td>
                <td class="num bold">${fmtUsd(c.valueCurrent)}</td>
                <td class="num">${fmtUsd(c.valuePrev1)}</td>
                <td class="num">${fmtUsd(c.valuePrev2)}</td>
                <td>${c.workedWithFirm ? `<span class="pill-green">✓ Relación (${c.firmDealsInItem})</span>` : '<span class="pill-amber">★ Prospecto</span>'}</td>
              </tr>
            `).join('')
          : '<tr><td colspan="7" class="muted">No se registraron empresas corporativas en este filtro.</td></tr>'
        }
        ${topCompanies.length > 0 ? (() => {
          const t = sumRows(topCompanies.slice(0, 8))
          return `<tr class="total-row">
            <td class="num">—</td>
            <td>Totales Empresas Corporativas Mostradas</td>
            <td class="num">${t.dealsCurrent}</td>
            <td class="num">${fmtUsd(t.valueCurrent)}</td>
            <td class="num">${fmtUsd(t.valuePrev1)}</td>
            <td class="num">${fmtUsd(t.valuePrev2)}</td>
            <td>${topCompanies.slice(0, 8).filter(c => c.workedWithFirm).length} activas</td>
          </tr>`
        })() : ''}
      </tbody>
    </table>
    ${pageFooter(++pageCursor)}
  </section>
  ` : ''}

  ${sections.talentAndDeals ? `
  <!-- INTELIGENCIA INTERNA 360° & CASOS EMBLEMÁTICOS (3 PILARES) -->
  <section class="page">
    ${pageHeader('07', 'Talento, Corredores Cross-Border & Casos Emblemáticos (3 Pilares)')}
    <div class="two-col" style="margin-bottom:6px;">
      <div>
        <h2 class="sec-h" style="font-size:10pt;">Abogados / Socios Más Activos (${esc(firmDisplayLabel)})</h2>
        <table class="compact-tbl" style="margin-bottom:0;">
          <thead><tr><th>Abogado</th><th class="num">Ops</th><th class="num">Monto</th><th>Área</th></tr></thead>
          <tbody>
            ${topLawyers.slice(0, 5).map(l => `
              <tr>
                <td class="bold">${esc(l.name)}</td>
                <td class="num bold">${l.deals}</td>
                <td class="num">${fmtUsd(l.value)}</td>
                <td><span class="pill-navy">${esc(l.topService)}</span></td>
              </tr>
            `).join('') || '<tr><td colspan="4" class="muted">Sin abogados registrados.</td></tr>'}
          </tbody>
        </table>
      </div>
      <div>
        <h2 class="sec-h" style="font-size:10pt;">Corredores Cross-Border &amp; Firmas Co-Asesoras</h2>
        <table class="compact-tbl" style="margin-bottom:0;">
          <thead><tr><th>Jurisdicción Socio</th><th class="num">Ops</th><th class="num">% Cartera</th><th>Co-Asesor Frecuente</th></tr></thead>
          <tbody>
            ${Array.from({ length: Math.max(Math.min(crossBorderCorridors.length, 5), Math.min(frequentCounterparts.length, 5), 1) }).map((_, i) => {
              const c = crossBorderCorridors[i]
              const f = frequentCounterparts[i]
              return `
                <tr>
                  <td class="bold">${c ? esc(c.country) : '—'}</td>
                  <td class="num">${c ? c.deals : '—'}</td>
                  <td class="num">${c ? `${c.pct}%` : '—'}</td>
                  <td style="font-size:6.9pt;">${f ? `${esc(f.name)} (${f.sharedDeals})` : '—'}</td>
                </tr>
              `
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <h2 class="sec-h" style="font-size:9.8pt;margin-top:4px;">1. Casos Emblemáticos de ${esc(firmDisplayLabel)}</h2>
    ${emblematicFirmDeals.slice(0, 2).map(d => `
      <div class="deal-card" style="padding:5px 8px;margin-bottom:4px;">
        <div class="deal-top">
          <div class="deal-title">${esc(d.title)}</div>
          <div class="deal-amt">${esc(d.valueString)} · ${esc(d.type)}</div>
        </div>
        <div class="deal-meta">${esc(d.date)} · ${esc(d.country)} · ${esc(d.industries)} · Partes: ${esc(d.companies.slice(0, 95))}</div>
        ${d.excerpt ? `<div class="deal-exc">${esc(d.excerpt.slice(0, 155))}${d.excerpt.length > 155 ? '…' : ''}</div>` : ''}
      </div>
    `).join('') || '<p class="muted" style="font-size:7.6pt;">Sin operaciones de la firma en el periodo seleccionado.</p>'}

    <h2 class="sec-h" style="font-size:9.8pt;margin-top:5px;">2. Casos Emblemáticos del Mercado / Industrias (${esc(meta.jurisdiction)})</h2>
    ${emblematicMarketDeals.slice(0, 2).map(d => `
      <div class="deal-card mkt" style="padding:5px 8px;margin-bottom:4px;">
        <div class="deal-top">
          <div class="deal-title">${esc(d.title)} ${d.isFirmDeal ? '<span class="pill-coral">FIRMA</span>' : ''}</div>
          <div class="deal-amt" style="color:#1E3A5F;">${esc(d.valueString)} · ${esc(d.type)}</div>
        </div>
        <div class="deal-meta">${esc(d.date)} · ${esc(d.industries)} · Firmas: ${esc(d.firms.slice(0, 110))}</div>
      </div>
    `).join('')}

    <h2 class="sec-h" style="font-size:9.8pt;margin-top:5px;">3. Casos Emblemáticos con Entidades Financieras (${esc(meta.jurisdiction)})</h2>
    ${emblematicFinancialDeals.slice(0, 2).map(d => `
      <div class="deal-card" style="border-left-color:#D97706;padding:5px 8px;margin-bottom:4px;">
        <div class="deal-top">
          <div class="deal-title">${esc(d.title)} ${d.isFirmDeal ? '<span class="pill-coral">FIRMA</span>' : ''}</div>
          <div class="deal-amt" style="color:#B45309;">${esc(d.valueString)} · ${esc(d.type)}</div>
        </div>
        <div class="deal-meta">${esc(d.date)} · ${esc(d.industries)} · Entidades/Partes: ${esc(d.companies.slice(0, 110))}</div>
      </div>
    `).join('') || '<p class="muted" style="font-size:7.6pt;">Sin operaciones emblemáticas con entidades financieras en este filtro.</p>'}

    ${pageFooter(++pageCursor)}
  </section>
  ` : ''}

</body>
</html>`
}

export function printExecutiveReportPdf(data: IntelligenceReportData, sections?: ReportSectionsConfig) {
  const html = buildExecutiveReportHtml(data, sections)
  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (!doc) {
    document.body.removeChild(iframe)
    return
  }

  doc.open()
  doc.write(html)
  doc.close()

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe)
        }
      }, 2000)
    }
  }

  // Allow fonts/layout a brief frame to settle before print dialog
  setTimeout(triggerPrint, 350)
}

export function exportIntelligenceReportToExcel(data: IntelligenceReportData) {
  const { meta, scorecard, serviceMix, timeSeries, kpiMatrix, topPrimeFirms, emergingFirms, topIndustries, topFinancialEntities, topCompanies, emblematicFirmDeals, emblematicMarketDeals, emblematicFinancialDeals = [] } = data
  const [y0, y1, y2] = meta.yearsLabel
  const firmDisplayLabel = meta.allSedesIncluded
    ? meta.firmBaseName
    : (meta.selectedSedesLabels.length === 1
      ? meta.selectedSedesLabels[0]
      : `${meta.firmBaseName} (${meta.selectedSedesLabels.length} sedes)`)
  const slug = firmDisplayLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

  const resumenSheet = [
    { 'Indicador': 'Firma / Sede Evaluada', 'Valor': firmDisplayLabel },
    { 'Indicador': 'Sedes Incluidas', 'Valor': meta.selectedSedesLabels.join(', ') },
    { 'Indicador': 'Jurisdicción Benchmark', 'Valor': meta.jurisdiction },
    { 'Indicador': 'Alcance de Áreas', 'Valor': meta.serviceFilter === 'Todas' ? '3 Áreas Combinadas (M&A, Financiamientos y Emisiones)' : meta.serviceFilter },
    { 'Indicador': 'Periodo', 'Valor': `${meta.periodLabel} (${meta.dateStart} a ${meta.dateEnd})` },
    { 'Indicador': 'Operaciones Consolidadas de la Firma', 'Valor': scorecard.firmDeals },
    { 'Indicador': 'Operaciones con Monto Divulgado / Confidenciales', 'Valor': `${scorecard.firmPublicDeals} / ${scorecard.firmConfidentialDeals}` },
    { 'Indicador': 'Monto Acumulado Divulgado Firma (USD)', 'Valor': scorecard.firmValue },
    { 'Indicador': 'Ticket Promedio Divulgado Firma (USD)', 'Valor': Math.round(scorecard.firmAvgTicket) },
    { 'Indicador': 'Operaciones Totales Mercado', 'Valor': scorecard.marketDeals },
    { 'Indicador': 'Monto Total Divulgado Mercado (USD)', 'Valor': scorecard.marketValue },
    { 'Indicador': 'Ticket Promedio Divulgado Mercado (USD)', 'Valor': Math.round(scorecard.marketAvgTicket) },
    { 'Indicador': 'Cuota de Mercado por Volumen (%)', 'Valor': `${scorecard.marketShareDealsPct}%` },
    { 'Indicador': 'Cuota de Mercado por Valor (%)', 'Valor': `${scorecard.marketShareValuePct}%` },
    { 'Indicador': 'Ranking Consolidado Volumen / Monto', 'Valor': `${fmtRank(scorecard.rankByDeals)} / ${fmtRank(scorecard.rankByValue)}` },
    { 'Indicador': 'Segmento Competitivo', 'Valor': scorecard.tierLabel },
    { 'Indicador': 'Operaciones Cross-Border (%)', 'Valor': `${scorecard.firmCrossBorderPct}%` },
    { 'Indicador': 'Track Record Histórico Ágora', 'Valor': `${scorecard.totalHistoricalFirmDeals} ops (${scorecard.historicalStartYear && scorecard.historicalEndYear ? `${scorecard.historicalStartYear}–${scorecard.historicalEndYear}` : 'N/D'})` },
    ...serviceMix.flatMap(s => ([
      { 'Indicador': `[${s.service}] Operaciones (Div./Conf.) · Cuota Vol`, 'Valor': `${s.firmDeals} (${s.firmPublicDeals}/${s.firmConfidentialDeals}) · ${s.firmMarketShareDealsPct}%` },
      { 'Indicador': `[${s.service}] Monto Acumulado Divulgado Firma (USD)`, 'Valor': s.firmValue },
      { 'Indicador': `[${s.service}] Posición Ranking (Vol / Monto)`, 'Valor': `${fmtRank(s.firmRankByDeals)} / ${fmtRank(s.firmRankByValue)} (de ${s.activeFirmsInService} firmas)` },
      { 'Indicador': `[${s.service}] Ticket Promedio Firma vs Mercado (USD)`, 'Valor': `${Math.round(s.firmAvgTicket)} vs ${Math.round(s.marketAvgTicket)}` },
    ])),
  ]

  const serviceBreakdownSheet = serviceMix.map(s => ({
    'Área Transaccional': s.service,
    'Ops Firma': s.firmDeals,
    'Ops Monto Divulgado': s.firmPublicDeals,
    'Ops Confidenciales': s.firmConfidentialDeals,
    'Monto Acumulado Firma (USD)': s.firmValue,
    'Posición Ranking Volumen': s.firmRankByDeals ? `#${s.firmRankByDeals}` : '—',
    'Posición Ranking Monto': s.firmRankByValue ? `#${s.firmRankByValue}` : '—',
    'Firmas Activas en Área': s.activeFirmsInService,
    'Ticket Promedio Firma (USD)': Math.round(s.firmAvgTicket),
    'Ticket Promedio Mercado (USD)': Math.round(s.marketAvgTicket),
    'Ops Mercado': s.marketDeals,
    'Monto Mercado (USD)': s.marketValue,
    'Cuota Volumen (%)': `${s.firmMarketShareDealsPct}%`,
    'Cuota Valor (%)': `${s.firmMarketShareValuePct}%`,
  }))

  const evolutionSheet = [
    ...timeSeries.monthly6m.map(p => ({ 'Horizonte': 'Mensual (6M)', 'Periodo': p.label, 'Ops Firma': p.firmDeals, 'Monto Firma (USD)': p.firmValue, 'Prime Top 10 Ops': p.primeDeals, 'Prime Top 10 Monto (USD)': p.primeValue, 'Otras Firmas Ops': p.otherDeals, 'Otras Firmas Monto (USD)': p.otherValue, 'Mercado Ops': p.marketDeals, 'Mercado Monto (USD)': p.marketValue, 'Cuota Vol (%)': `${p.shareDealsPct}%` })),
    ...timeSeries.semesters4.map(p => ({ 'Horizonte': 'Semestral (4S)', 'Periodo': p.label, 'Ops Firma': p.firmDeals, 'Monto Firma (USD)': p.firmValue, 'Prime Top 10 Ops': p.primeDeals, 'Prime Top 10 Monto (USD)': p.primeValue, 'Otras Firmas Ops': p.otherDeals, 'Otras Firmas Monto (USD)': p.otherValue, 'Mercado Ops': p.marketDeals, 'Mercado Monto (USD)': p.marketValue, 'Cuota Vol (%)': `${p.shareDealsPct}%` })),
    ...timeSeries.years3.map(p => ({ 'Horizonte': 'Anual (3A)', 'Periodo': p.label, 'Ops Firma': p.firmDeals, 'Monto Firma (USD)': p.firmValue, 'Prime Top 10 Ops': p.primeDeals, 'Prime Top 10 Monto (USD)': p.primeValue, 'Otras Firmas Ops': p.otherDeals, 'Otras Firmas Monto (USD)': p.otherValue, 'Mercado Ops': p.marketDeals, 'Mercado Monto (USD)': p.marketValue, 'Cuota Vol (%)': `${p.shareDealsPct}%` })),
  ]

  const matrixSheet = kpiMatrix.map(r => ({
    'Área Transaccional': r.segment,
    'Prime Ops': r.primeDeals,
    'Prime Monto (USD)': r.primeValue,
    'Otras Firmas Ops': r.otherDeals,
    'Otras Firmas Monto (USD)': r.otherValue,
    'Ent. Financieras Prime Ops': r.finPrimeDeals,
    'Ent. Financieras Prime Monto (USD)': r.finPrimeValue,
    'Ent. Financieras Otras Ops': r.finOtherDeals,
    'Ent. Financieras Otras Monto (USD)': r.finOtherValue,
    'Concentración Prime (%)': `${r.primeConcentrationPct}%`,
  }))

  const mapRank = (rows: MultiYearRankRow[], includeH1 = false) => rows.map(r => ({
    'Ranking': r.rankCurrent,
    'Nombre': r.name,
    [`Casos ${y0}`]: r.dealsCurrent,
    [`Monto ${y0} (USD)`]: r.valueCurrent,
    ...(includeH1 ? { [`Monto 1er Semestre ${y0} (USD)`]: r.currentH1Value || 0 } : {}),
    [`Monto ${y1} (USD)`]: r.valuePrev1,
    [`Ranking ${y1}`]: r.rankPrev1 || '',
    [`Monto ${y2} (USD)`]: r.valuePrev2,
    [`Ranking ${y2}`]: r.rankPrev2 || '',
    'Crecimiento YoY Ops (%)': r.growthDealsPct !== null ? `${r.growthDealsPct}%` : 'N/D',
    'Ops con la Firma': r.firmDealsInItem ?? '',
    'Relación': r.workedWithFirm === undefined ? '' : (r.workedWithFirm ? 'Activa' : 'Prospecto Objetivo'),
  }))

  const dealsSheet = [
    ...emblematicFirmDeals.map(d => ({ 'Categoría': `Emblemática ${firmDisplayLabel}`, 'Título': d.title, 'Tipo': d.type, 'Monto': d.valueString, 'Fecha': d.date, 'Países': d.country, 'Industrias': d.industries, 'Firmas': d.firms, 'Empresas': d.companies, 'Extracto / Resumen': d.excerpt })),
    ...emblematicMarketDeals.map(d => ({ 'Categoría': `Emblemática Mercado (${meta.jurisdiction})`, 'Título': d.title, 'Tipo': d.type, 'Monto': d.valueString, 'Fecha': d.date, 'Países': d.country, 'Industrias': d.industries, 'Firmas': d.firms, 'Empresas': d.companies, 'Extracto / Resumen': d.excerpt })),
    ...emblematicFinancialDeals.map(d => ({ 'Categoría': `Emblemática Ent. Financieras (${meta.jurisdiction})`, 'Título': d.title, 'Tipo': d.type, 'Monto': d.valueString, 'Fecha': d.date, 'Países': d.country, 'Industrias': d.industries, 'Firmas': d.firms, 'Empresas': d.companies, 'Extracto / Resumen': d.excerpt })),
  ]

  exportToExcelMultiSheet([
    { name: 'Resumen Ejecutivo', data: resumenSheet },
    { name: 'Desglose por Área', data: serviceBreakdownSheet },
    { name: 'Evolución 6M 4S 3A', data: evolutionSheet },
    { name: 'Matriz Prime vs Otras', data: matrixSheet },
    { name: 'Top 10 Firmas Prime', data: mapRank(topPrimeFirms) },
    { name: 'Firmas Emergentes', data: mapRank(emergingFirms) },
    { name: 'Industrias y WhiteSpace', data: mapRank(topIndustries, true) },
    { name: 'Entidades Financieras', data: mapRank(topFinancialEntities) },
    { name: 'Empresas Activas', data: mapRank(topCompanies) },
    { name: 'Casos Emblemáticos', data: dealsSheet },
  ], `reporte_inteligente_360_${slug}_${meta.jurisdiction.toLowerCase().replace(/\s+/g, '_')}`)
}
