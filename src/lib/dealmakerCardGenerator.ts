import type { DealmakerRow, CardTheme, CardLayout } from '@/types/dealmakers'

function esc(str: string | number | null | undefined): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function trunc(str: string, max: number): string {
  const s = (str || '').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

export function fmtUsdMillions(val: number | null | undefined): string {
  if (!val || val <= 0) return 'Confidencial'
  const m = val / 1e6
  if (m >= 1000) {
    return `USD ${m.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}M`
  }
  return `USD ${m.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M`
}

export function fmtUsdShort(val: number | null | undefined): string {
  if (!val || val <= 0) return '—'
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`
  if (val >= 1e3) return `$${(val / 1e3).toFixed(0)}K`
  return `$${Math.round(val).toLocaleString('en-US')}`
}

interface ThemePalette {
  bg1: string
  bg2: string
  bg3: string
  cardBg: string
  cardBorder: string
  rowBg: string
  rowAltBg: string
  rowBorder: string
  textMain: string
  textSub: string
  textMuted: string
  accent: string
  accentSoft: string
  gold: string
  silver: string
  bronze: string
  badgeBg: string
  badgeText: string
}

const THEMES: Record<CardTheme, ThemePalette> = {
  navy: {
    bg1: '#070D19',
    bg2: '#0F1B33',
    bg3: '#18142B',
    cardBg: 'rgba(255,255,255,0.06)',
    cardBorder: 'rgba(255,255,255,0.14)',
    rowBg: 'rgba(255,255,255,0.045)',
    rowAltBg: 'rgba(255,255,255,0.02)',
    rowBorder: 'rgba(255,255,255,0.09)',
    textMain: '#FFFFFF',
    textSub: '#CBD5E1',
    textMuted: '#94A3B8',
    accent: '#E05C50',
    accentSoft: 'rgba(224,92,80,0.22)',
    gold: '#F59E0B',
    silver: '#CBD5E1',
    bronze: '#D97706',
    badgeBg: 'rgba(224,92,80,0.18)',
    badgeText: '#FCA5A5',
  },
  coral: {
    bg1: '#1A0B12',
    bg2: '#33111E',
    bg3: '#151829',
    cardBg: 'rgba(255,255,255,0.07)',
    cardBorder: 'rgba(252,165,165,0.24)',
    rowBg: 'rgba(255,255,255,0.055)',
    rowAltBg: 'rgba(255,255,255,0.025)',
    rowBorder: 'rgba(255,255,255,0.10)',
    textMain: '#FFFFFF',
    textSub: '#F1D4D9',
    textMuted: '#CBA4AC',
    accent: '#F26457',
    accentSoft: 'rgba(242,100,87,0.25)',
    gold: '#FBBF24',
    silver: '#E2E8F0',
    bronze: '#FB923C',
    badgeBg: 'rgba(255,255,255,0.14)',
    badgeText: '#FFE4E6',
  },
  light: {
    bg1: '#FFFFFF',
    bg2: '#F8FAFC',
    bg3: '#F1F5F9',
    cardBg: '#FFFFFF',
    cardBorder: '#E2E8F0',
    rowBg: '#FFFFFF',
    rowAltBg: '#F8FAFC',
    rowBorder: '#E2E8F0',
    textMain: '#0F172A',
    textSub: '#334155',
    textMuted: '#64748B',
    accent: '#E05C50',
    accentSoft: 'rgba(224,92,80,0.12)',
    gold: '#D97706',
    silver: '#64748B',
    bronze: '#B45309',
    badgeBg: '#FFF1F0',
    badgeText: '#C53030',
  },
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'AG'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export interface LeaderboardCardOptions {
  country: string
  areaLabel: string
  periodLabel: string
  subtitleOverride?: string
  layout: CardLayout
  theme: CardTheme
  topByDeals: DealmakerRow[]
  topByValue: DealmakerRow[]
  totalTransactions: number
  firmFilter?: string
}

export function buildLeaderboardCardSvg(opts: LeaderboardCardOptions): { svg: string; width: number; height: number } {
  const W = 1200
  const H = 1500
  const p = THEMES[opts.theme]
  const isLight = opts.theme === 'light'
  const font = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

  const subtitle = opts.subtitleOverride?.trim()
    || `${opts.country} · ${opts.areaLabel} · ${opts.periodLabel}`
  const firmTag = opts.firmFilter && opts.firmFilter !== 'Todas' ? ` · ${opts.firmFilter}` : ''

  const podiumSource = opts.layout === 'value' ? opts.topByValue.slice(0, 3) : opts.topByDeals.slice(0, 3)
  const podiumTitle = opts.layout === 'value'
    ? 'PODIO TOP 3 · POR MONTO DIVULGADO (USD)'
    : opts.layout === 'deals'
      ? 'PODIO TOP 3 · POR NÚMERO DE TRANSACCIONES'
      : 'PODIO TOP 3 · LÍDERES POR VOLUMEN DE OPERACIONES'

  const medalColors = [p.gold, p.silver, p.bronze]

  // Top 3 Spotlight Cards (y = 330..565)
  const podiumCards = podiumSource.map((d, i) => {
    const cardW = 342
    const gap = 24
    const x = 63 + i * (cardW + gap)
    const y = 342
    const valMain = opts.layout === 'value'
      ? fmtUsdShort(d.montoAcumulado)
      : `${d.numeroOperaciones} ops`
    const valSub = opts.layout === 'value'
      ? `${d.numeroOperaciones} operaciones · ${d.topArea}`
      : (d.montoAcumulado > 0 ? `${fmtUsdShort(d.montoAcumulado)} · ${d.topArea}` : `Valor confidencial · ${d.topArea}`)
    const medal = medalColors[i] || p.accent

    return `
      <g>
        <rect x="${x}" y="${y}" width="${cardW}" height="218" rx="20" fill="${p.cardBg}" stroke="${i === 0 ? p.accent : p.cardBorder}" stroke-width="${i === 0 ? 2.5 : 1.5}"/>
        <rect x="${x}" y="${y}" width="${cardW}" height="6" rx="3" fill="${medal}"/>
        <circle cx="${x + 42}" cy="${y + 48}" r="22" fill="${medal}" opacity="${isLight ? '0.16' : '0.22'}"/>
        <text x="${x + 42}" y="${y + 55}" text-anchor="middle" font-family="${font}" font-size="20" font-weight="900" fill="${medal}">#${i + 1}</text>
        <circle cx="${x + cardW - 44}" cy="${y + 48}" r="22" fill="${p.accentSoft}"/>
        <text x="${x + cardW - 44}" y="${y + 54}" text-anchor="middle" font-family="${font}" font-size="15" font-weight="800" fill="${p.accent}">${esc(getInitials(d.abogado))}</text>
        <text x="${x + 22}" y="${y + 104}" font-family="${font}" font-size="21" font-weight="800" fill="${p.textMain}">${esc(trunc(d.abogado, 24))}</text>
        <text x="${x + 22}" y="${y + 129}" font-family="${font}" font-size="14.5" font-weight="500" fill="${p.textSub}">${esc(trunc(d.firmaBase, 32))}</text>
        <line x1="${x + 22}" y1="${y + 148}" x2="${x + cardW - 22}" y2="${y + 148}" stroke="${p.rowBorder}" stroke-width="1"/>
        <text x="${x + 22}" y="${y + 183}" font-family="${font}" font-size="28" font-weight="900" fill="${i === 0 ? p.accent : p.textMain}">${esc(valMain)}</text>
        <text x="${x + 22}" y="${y + 203}" font-family="${font}" font-size="13" font-weight="600" fill="${p.textMuted}">${esc(valSub)}</text>
      </g>
    `
  }).join('')

  // Main Ranking Body (y = 602..1355)
  let bodySvg = ''

  if (opts.layout === 'dual') {
    // Dual Side-by-Side Top 7 Tables (Left: Volume | Right: Disclosed Value)
    const leftDeals = opts.topByDeals.slice(0, 7)
    const rightVals = opts.topByValue.slice(0, 7)
    const colW = 524
    const rowH = 92
    const startY = 664

    const renderDualCol = (rows: DealmakerRow[], x: number, mode: 'deals' | 'value') => {
      const headerTxt = mode === 'deals' ? 'TOP 7 · NÚMERO DE TRANSACCIONES' : 'TOP 7 · MONTO DIVULGADO (USD)'
      const headerAccent = mode === 'deals' ? p.accent : p.gold

      const items = rows.map((r, idx) => {
        const ry = startY + idx * rowH
        const metricTxt = mode === 'deals' ? `${r.numeroOperaciones}` : fmtUsdShort(r.montoAcumulado)
        const metricSub = mode === 'deals' ? (r.numeroOperaciones === 1 ? 'operación' : 'operaciones') : `${r.numeroOperaciones} ops`
        return `
          <g>
            <rect x="${x}" y="${ry}" width="${colW}" height="80" rx="14" fill="${idx % 2 === 0 ? p.rowBg : p.rowAltBg}" stroke="${idx === 0 ? headerAccent : p.rowBorder}" stroke-width="${idx === 0 ? 1.8 : 1}"/>
            <rect x="${x + 12}" y="${ry + 18}" width="44" height="44" rx="11" fill="${idx < 3 ? medalColors[idx] : p.cardBg}" opacity="${idx < 3 ? '0.92' : '1'}"/>
            <text x="${x + 34}" y="${ry + 47}" text-anchor="middle" font-family="${font}" font-size="19" font-weight="900" fill="${idx < 3 ? '#0B1220' : p.textMain}">${idx + 1}</text>
            <text x="${x + 70}" y="${ry + 36}" font-family="${font}" font-size="18.5" font-weight="800" fill="${p.textMain}">${esc(trunc(r.abogado, 26))}</text>
            <text x="${x + 70}" y="${ry + 60}" font-family="${font}" font-size="13.5" font-weight="500" fill="${p.textMuted}">${esc(trunc(r.firmaBase, 34))}</text>
            <text x="${x + colW - 18}" y="${ry + 40}" text-anchor="end" font-family="${font}" font-size="22" font-weight="900" fill="${idx === 0 ? headerAccent : p.textMain}">${esc(metricTxt)}</text>
            <text x="${x + colW - 18}" y="${ry + 60}" text-anchor="end" font-family="${font}" font-size="12" font-weight="600" fill="${p.textMuted}">${esc(metricSub)}</text>
          </g>
        `
      }).join('')

      return `
        <g>
          <rect x="${x}" y="608" width="${colW}" height="42" rx="10" fill="${p.cardBg}" stroke="${p.cardBorder}" stroke-width="1"/>
          <rect x="${x}" y="608" width="6" height="42" rx="3" fill="${headerAccent}"/>
          <text x="${x + 20}" y="635" font-family="${font}" font-size="14.5" font-weight="800" letter-spacing="1.2" fill="${p.textMain}">${headerTxt}</text>
          ${items || `<text x="${x + 20}" y="${startY + 40}" font-family="${font}" font-size="15" fill="${p.textMuted}">Sin registros en este filtro.</text>`}
        </g>
      `
    }

    bodySvg = `
      ${renderDualCol(leftDeals, 63, 'deals')}
      ${renderDualCol(rightVals, 613, 'value')}
    `
  } else {
    // Full-width Top 10 Table
    const rows = (opts.layout === 'value' ? opts.topByValue : opts.topByDeals).slice(0, 10)
    const tableX = 63
    const tableW = 1074
    const startY = 656
    const rowH = 68
    const headerTxt = opts.layout === 'value'
      ? 'RANKING COMPLETO TOP 10 · POR MONTO DIVULGADO (USD)'
      : 'RANKING COMPLETO TOP 10 · POR NÚMERO DE TRANSACCIONES'

    const items = rows.map((r, idx) => {
      const ry = startY + idx * rowH
      return `
        <g>
          <rect x="${tableX}" y="${ry}" width="${tableW}" height="58" rx="12" fill="${idx % 2 === 0 ? p.rowBg : p.rowAltBg}" stroke="${idx === 0 ? p.accent : p.rowBorder}" stroke-width="${idx === 0 ? 1.8 : 1}"/>
          <rect x="${tableX + 12}" y="${ry + 11}" width="38" height="36" rx="9" fill="${idx < 3 ? medalColors[idx] : p.cardBg}"/>
          <text x="${tableX + 31}" y="${ry + 35}" text-anchor="middle" font-family="${font}" font-size="16" font-weight="900" fill="${idx < 3 ? '#0B1220' : p.textMain}">${idx + 1}</text>
          <text x="${tableX + 66}" y="${ry + 27}" font-family="${font}" font-size="18" font-weight="800" fill="${p.textMain}">${esc(trunc(r.abogado, 36))}</text>
          <text x="${tableX + 66}" y="${ry + 46}" font-family="${font}" font-size="13.5" font-weight="500" fill="${p.textMuted}">${esc(trunc(r.firmaBase, 52))}</text>
          <rect x="${tableX + 665}" y="${ry + 16}" width="128" height="26" rx="13" fill="${p.badgeBg}"/>
          <text x="${tableX + 729}" y="${ry + 33}" text-anchor="middle" font-family="${font}" font-size="12" font-weight="700" fill="${p.badgeText}">${esc(r.topArea)}</text>
          <text x="${tableX + 890}" y="${ry + 35}" text-anchor="end" font-family="${font}" font-size="18" font-weight="800" fill="${opts.layout === 'deals' ? p.accent : p.textSub}">${r.numeroOperaciones} ops</text>
          <text x="${tableX + tableW - 22}" y="${ry + 35}" text-anchor="end" font-family="${font}" font-size="19" font-weight="900" fill="${opts.layout === 'value' ? p.accent : p.textMain}">${esc(fmtUsdShort(r.montoAcumulado))}</text>
        </g>
      `
    }).join('')

    bodySvg = `
      <g>
        <rect x="${tableX}" y="602" width="${tableW}" height="42" rx="10" fill="${p.cardBg}" stroke="${p.cardBorder}" stroke-width="1"/>
        <rect x="${tableX}" y="602" width="6" height="42" rx="3" fill="${p.accent}"/>
        <text x="${tableX + 20}" y="629" font-family="${font}" font-size="14.5" font-weight="800" letter-spacing="1.2" fill="${p.textMain}">${headerTxt}</text>
        <text x="${tableX + 890}" y="629" text-anchor="end" font-family="${font}" font-size="12" font-weight="700" fill="${p.textMuted}">VOLUMEN</text>
        <text x="${tableX + tableW - 22}" y="629" text-anchor="end" font-family="${font}" font-size="12" font-weight="700" fill="${p.textMuted}">MONTO DIV.</text>
        ${items}
      </g>
    `
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${p.bg1}"/>
        <stop offset="58%" stop-color="${p.bg2}"/>
        <stop offset="100%" stop-color="${p.bg3}"/>
      </linearGradient>
      <radialGradient id="glow1" cx="0.88" cy="0.08" r="0.45">
        <stop offset="0%" stop-color="${p.accent}" stop-opacity="${isLight ? '0.09' : '0.24'}"/>
        <stop offset="100%" stop-color="${p.accent}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glow2" cx="0.12" cy="0.92" r="0.4">
        <stop offset="0%" stop-color="#38BDF8" stop-opacity="${isLight ? '0.06' : '0.12'}"/>
        <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <!-- Background -->
    <rect width="${W}" height="${H}" fill="url(#bgGrad)"/>
    <rect width="${W}" height="${H}" fill="url(#glow1)"/>
    <rect width="${W}" height="${H}" fill="url(#glow2)"/>

    <!-- Top Editorial Brand Bar -->
    <rect x="63" y="52" width="1074" height="2" fill="${p.rowBorder}"/>
    <text x="63" y="102" font-family="${font}" font-size="34" font-weight="900" letter-spacing="3" fill="${p.textMain}">ÁGORA<tspan fill="${p.accent}">·</tspan>LEXLATIN</text>
    <rect x="822" y="68" width="315" height="38" rx="19" fill="${p.badgeBg}" stroke="${p.accent}" stroke-opacity="0.45" stroke-width="1.2"/>
    <text x="979" y="92" text-anchor="middle" font-family="${font}" font-size="13.5" font-weight="800" letter-spacing="1.6" fill="${p.badgeText}">RANKING DE DEALMAKERS</text>

    <!-- Hero Title Block -->
    <text x="63" y="172" font-family="${font}" font-size="16" font-weight="800" letter-spacing="2.6" fill="${p.accent}">INTELIGENCIA TRANSACCIONAL LEGAL · LATINOAMÉRICA</text>
    <text x="63" y="226" font-family="${font}" font-size="46" font-weight="900" fill="${p.textMain}">Top Dealmakers · ${esc(trunc(opts.country, 22))}</text>
    <text x="63" y="268" font-family="${font}" font-size="21" font-weight="500" fill="${p.textSub}">${esc(trunc(`${subtitle}${firmTag}`, 74))}</text>

    <!-- Podium Eyebrow -->
    <text x="63" y="324" font-family="${font}" font-size="13.5" font-weight="800" letter-spacing="1.8" fill="${p.textMuted}">${podiumTitle}</text>
    ${podiumCards}

    <!-- Main Leaderboard -->
    ${bodySvg}

    <!-- Editorial Footer -->
    <line x1="63" y1="1384" x2="1137" y2="1384" stroke="${p.rowBorder}" stroke-width="1.5"/>
    <text x="63" y="1424" font-family="${font}" font-size="15.5" font-weight="700" fill="${p.textMain}">Fuente: Base Transaccional Verificada de Ágora Plus (${opts.totalTransactions} operaciones analizadas)</text>
    <text x="63" y="1452" font-family="${font}" font-size="14" font-weight="500" fill="${p.textMuted}">M&amp;A · Financiamientos · Emisiones · www.agora-lexlatin.com</text>
    <rect x="935" y="1406" width="202" height="46" rx="12" fill="${p.accent}"/>
    <text x="1036" y="1435" text-anchor="middle" font-family="${font}" font-size="15" font-weight="800" fill="#FFFFFF">agora-lexlatin.com</text>
  </svg>`

  return { svg, width: W, height: H }
}

export interface SpotlightCardOptions {
  dealmaker: DealmakerRow
  country: string
  areaLabel: string
  periodLabel: string
  theme: CardTheme
  highlightMetric: 'deals' | 'value'
  subtitleOverride?: string
}

export function buildSpotlightCardSvg(opts: SpotlightCardOptions): { svg: string; width: number; height: number } {
  const W = 1200
  const H = 1200
  const p = THEMES[opts.theme]
  const isLight = opts.theme === 'light'
  const font = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
  const d = opts.dealmaker

  const mainRank = opts.highlightMetric === 'value' && d.rankByValue ? d.rankByValue : d.rankByDeals
  const rankBadgeLabel = opts.highlightMetric === 'value' && d.rankByValue
    ? `#${d.rankByValue} EN MONTO DIVULGADO · ${opts.country.toUpperCase()}`
    : `#${d.rankByDeals} EN VOLUMEN DE OPERACIONES · ${opts.country.toUpperCase()}`

  const subtitle = opts.subtitleOverride?.trim() || `${opts.country} · ${opts.areaLabel} · ${opts.periodLabel}`
  const topDeal = d.transacciones[0]

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <linearGradient id="spBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${p.bg1}"/>
        <stop offset="60%" stop-color="${p.bg2}"/>
        <stop offset="100%" stop-color="${p.bg3}"/>
      </linearGradient>
      <radialGradient id="spGlow" cx="0.82" cy="0.18" r="0.55">
        <stop offset="0%" stop-color="${p.accent}" stop-opacity="${isLight ? '0.11' : '0.28'}"/>
        <stop offset="100%" stop-color="${p.accent}" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <rect width="${W}" height="${H}" fill="url(#spBg)"/>
    <rect width="${W}" height="${H}" fill="url(#spGlow)"/>
    <rect x="44" y="44" width="${W - 88}" height="${H - 88}" rx="28" fill="none" stroke="${p.cardBorder}" stroke-width="2"/>

    <!-- Top Brand -->
    <text x="86" y="122" font-family="${font}" font-size="32" font-weight="900" letter-spacing="3" fill="${p.textMain}">ÁGORA<tspan fill="${p.accent}">·</tspan>LEXLATIN</text>
    <rect x="780" y="90" width="334" height="40" rx="20" fill="${p.badgeBg}" stroke="${p.accent}" stroke-opacity="0.5" stroke-width="1.2"/>
    <text x="947" y="115" text-anchor="middle" font-family="${font}" font-size="13.5" font-weight="800" letter-spacing="1.6" fill="${p.badgeText}">DEALMAKER DESTACADO</text>

    <!-- Big Medal + Lawyer Identity -->
    <rect x="86" y="182" width="1028" height="340" rx="24" fill="${p.cardBg}" stroke="${p.accent}" stroke-opacity="0.55" stroke-width="2"/>
    <rect x="86" y="182" width="10" height="340" rx="5" fill="${p.accent}"/>

    <rect x="128" y="216" width="520" height="40" rx="20" fill="${p.accent}"/>
    <text x="150" y="242" font-family="${font}" font-size="15" font-weight="800" letter-spacing="1.5" fill="#FFFFFF">${esc(trunc(rankBadgeLabel, 48))}</text>

    <!-- Monogram Seal -->
    <circle cx="998" cy="316" r="76" fill="${p.accentSoft}" stroke="${p.accent}" stroke-width="3"/>
    <text x="998" y="306" text-anchor="middle" font-family="${font}" font-size="44" font-weight="900" fill="${p.accent}">#${mainRank}</text>
    <text x="998" y="340" text-anchor="middle" font-family="${font}" font-size="15" font-weight="800" letter-spacing="1.5" fill="${p.textMain}">RANKING</text>

    <text x="128" y="330" font-family="${font}" font-size="48" font-weight="900" fill="${p.textMain}">${esc(trunc(d.abogado, 28))}</text>
    <text x="128" y="380" font-family="${font}" font-size="25" font-weight="600" fill="${p.textSub}">${esc(trunc(d.firma, 44))}</text>
    <text x="128" y="426" font-family="${font}" font-size="18" font-weight="500" fill="${p.textMuted}">${esc(trunc(subtitle, 64))}</text>

    <!-- Area Breakdown Pills -->
    <rect x="128" y="454" width="160" height="38" rx="10" fill="${p.rowBg}" stroke="${p.rowBorder}"/>
    <text x="208" y="478" text-anchor="middle" font-family="${font}" font-size="15" font-weight="700" fill="${p.textMain}">M&amp;A: ${d.breakdown.ma}</text>

    <rect x="302" y="454" width="230" height="38" rx="10" fill="${p.rowBg}" stroke="${p.rowBorder}"/>
    <text x="417" y="478" text-anchor="middle" font-family="${font}" font-size="15" font-weight="700" fill="${p.textMain}">Financiamientos: ${d.breakdown.financiamientos}</text>

    <rect x="546" y="454" width="190" height="38" rx="10" fill="${p.rowBg}" stroke="${p.rowBorder}"/>
    <text x="641" y="478" text-anchor="middle" font-family="${font}" font-size="15" font-weight="700" fill="${p.textMain}">Emisiones: ${d.breakdown.emisiones}</text>

    <!-- 3 KPI Metric Tiles -->
    <rect x="86" y="556" width="324" height="176" rx="20" fill="${p.cardBg}" stroke="${p.cardBorder}" stroke-width="1.5"/>
    <text x="114" y="600" font-family="${font}" font-size="14" font-weight="700" letter-spacing="1.4" fill="${p.textMuted}">OPERACIONES</text>
    <text x="114" y="668" font-family="${font}" font-size="54" font-weight="900" fill="${p.accent}">${d.numeroOperaciones}</text>
    <text x="114" y="704" font-family="${font}" font-size="15" font-weight="600" fill="${p.textSub}">Posición #${d.rankByDeals} en volumen</text>

    <rect x="438" y="556" width="324" height="176" rx="20" fill="${p.cardBg}" stroke="${p.cardBorder}" stroke-width="1.5"/>
    <text x="466" y="600" font-family="${font}" font-size="14" font-weight="700" letter-spacing="1.4" fill="${p.textMuted}">MONTO DIVULGADO</text>
    <text x="466" y="668" font-family="${font}" font-size="44" font-weight="900" fill="${p.textMain}">${esc(fmtUsdShort(d.montoAcumulado))}</text>
    <text x="466" y="704" font-family="${font}" font-size="15" font-weight="600" fill="${p.textSub}">${d.rankByValue ? `Posición #${d.rankByValue} en valor` : 'Montos confidenciales'}</text>

    <rect x="790" y="556" width="324" height="176" rx="20" fill="${p.cardBg}" stroke="${p.cardBorder}" stroke-width="1.5"/>
    <text x="818" y="600" font-family="${font}" font-size="14" font-weight="700" letter-spacing="1.4" fill="${p.textMuted}">TICKET PROMEDIO</text>
    <text x="818" y="668" font-family="${font}" font-size="44" font-weight="900" fill="${p.textMain}">${esc(fmtUsdShort(d.ticketPromedio))}</text>
    <text x="818" y="704" font-family="${font}" font-size="15" font-weight="600" fill="${p.textSub}">Área líder: ${esc(d.topArea)}</text>

    <!-- Top Emblematic Transaction Box -->
    <rect x="86" y="766" width="1028" height="218" rx="20" fill="${p.rowBg}" stroke="${p.cardBorder}" stroke-width="1.5"/>
    <text x="118" y="810" font-family="${font}" font-size="14" font-weight="800" letter-spacing="1.8" fill="${p.accent}">OPERACIÓN EMBLEMÁTICA VERIFICADA EN ÁGORA</text>
    <text x="118" y="860" font-family="${font}" font-size="25" font-weight="800" fill="${p.textMain}">${esc(trunc(topDeal?.title || 'Operaciones asesoradas verificadas en Ágora Plus', 58))}</text>
    <text x="118" y="896" font-family="${font}" font-size="21" font-weight="600" fill="${p.textSub}">${esc(topDeal && topDeal.title.length > 58 ? trunc(topDeal.title.slice(58), 66) : (topDeal ? `${topDeal.type} · ${topDeal.montoString} · ${topDeal.pais}` : ''))}</text>
    <text x="118" y="948" font-family="${font}" font-size="16" font-weight="600" fill="${p.textMuted}">${esc(topDeal ? `${topDeal.type} · ${topDeal.montoString} · ${topDeal.industria}` : 'Base de datos verificada por LexLatin')}</text>

    <!-- Footer -->
    <line x1="86" y1="1032" x2="1114" y2="1032" stroke="${p.rowBorder}" stroke-width="1.5"/>
    <text x="86" y="1080" font-family="${font}" font-size="17" font-weight="700" fill="${p.textMain}">Ágora Plus · Inteligencia Transaccional de LexLatin</text>
    <text x="86" y="1108" font-family="${font}" font-size="14.5" fill="${p.textMuted}">Datos verificados editorialmente · M&amp;A, Financiamientos y Emisiones</text>
    <rect x="910" y="1058" width="204" height="48" rx="12" fill="${p.accent}"/>
    <text x="1012" y="1088" text-anchor="middle" font-family="${font}" font-size="15.5" font-weight="800" fill="#FFFFFF">agora-lexlatin.com</text>
  </svg>`

  return { svg, width: W, height: H }
}

export async function downloadSvgAsPng(svgString: string, width: number, height: number, filename: string): Promise<void> {
  const scale = 2 // 2x Retina HD for razor-sharp LinkedIn upload
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)

  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = width * scale
        canvas.height = height * scale
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas 2D no disponible')
        ctx.scale(scale, scale)
        ctx.drawImage(img, 0, 0, width, height)
        URL.revokeObjectURL(url)

        canvas.toBlob(pngBlob => {
          if (!pngBlob) {
            reject(new Error('Error al exportar PNG'))
            return
          }
          const pngUrl = URL.createObjectURL(pngBlob)
          const a = document.createElement('a')
          a.href = pngUrl
          a.download = filename.endsWith('.png') ? filename : `${filename}.png`
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
          setTimeout(() => URL.revokeObjectURL(pngUrl), 1500)
          resolve()
        }, 'image/png', 1.0)
      } catch (e) {
        URL.revokeObjectURL(url)
        reject(e)
      }
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

export function downloadSvgFile(svgString: string, filename: string) {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function buildLinkedInPostCopy(opts: {
  mode: 'ranking' | 'spotlight'
  country: string
  areaLabel: string
  periodLabel: string
  topByDeals: DealmakerRow[]
  topByValue: DealmakerRow[]
  spotlightDealmaker?: DealmakerRow | null
}): string {
  const countryHash = opts.country.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '')

  if (opts.mode === 'spotlight' && opts.spotlightDealmaker) {
    const d = opts.spotlightDealmaker
    return `🏆 Reconocimiento Ágora LexLatin | Ranking de Dealmakers (${opts.country})

Felicitamos a ${d.abogado} (${d.firmaBase}), quien se posiciona en el #${d.rankByDeals} por volumen de operaciones${d.rankByValue ? ` y #${d.rankByValue} por monto divulgado` : ''} en ${opts.country} (${opts.areaLabel} · ${opts.periodLabel}).

📊 Cifras verificadas en Ágora Plus:
▪ Operaciones asesoradas: ${d.numeroOperaciones} (${d.breakdown.ma} M&A · ${d.breakdown.financiamientos} Financiamientos · ${d.breakdown.emisiones} Emisiones)
▪ Monto acumulado divulgado: ${fmtUsdMillions(d.montoAcumulado)}
${d.transacciones[0] ? `▪ Operación destacada: ${d.transacciones[0].title}` : ''}

Explora el ranking completo de firmas y dealmakers en Latinoamérica en Ágora Plus:
🔗 https://www.agora-lexlatin.com

#ÁgoraLexLatin #LexLatin #Dealmakers #${countryHash} #MercadoLegal #MA #DerechoCorporativo`
  }

  const dealsLines = opts.topByDeals.slice(0, 3).map(
    d => `▪ ${d.abogado} (${d.firmaBase}): ${d.numeroOperaciones} ${d.numeroOperaciones === 1 ? 'transacción' : 'transacciones'}`
  ).join('\n')

  const valLines = opts.topByValue.slice(0, 3).map(
    d => `▪ ${d.abogado} (${d.firmaBase}): ${fmtUsdMillions(d.montoAcumulado)}`
  ).join('\n')

  return `📊 Los abogados que marcan el ritmo del mercado transaccional en ${opts.country} (${opts.periodLabel}).

El Ranking Legal de Dealmakers de Ágora Plus (LexLatin) reúne a los profesionales con mayor actividad verificada en ${opts.areaLabel}.

💰 Por monto divulgado de operaciones:
${valLines || '▪ Consultar montos divulgados en la plataforma'}

⚡ Por número de transacciones:
${dealsLines || '▪ Consultar operaciones en la plataforma'}

¡Felicitaciones a todos los profesionales y firmas que integran el ranking!

🔎 Consulta el Ranking completo de Dealmakers, firmas y reportes inteligentes 360° en Ágora Plus:
https://www.agora-lexlatin.com

#ÁgoraLexLatin #LexLatin #Dealmakers #${countryHash} #MA #Financiamientos #MercadoDeCapitales #LegalIntelligence`
}

export function buildDealmakerEmailHtml(opts: {
  templateType: 'newsletter' | 'congrats'
  country: string
  areaLabel: string
  periodLabel: string
  topByDeals: DealmakerRow[]
  topByValue: DealmakerRow[]
  spotlightDealmaker?: DealmakerRow | null
  ctaUrl?: string
}): { subject: string; html: string } {
  const ctaUrl = opts.ctaUrl?.trim() || 'https://www.agora-lexlatin.com/dashboard/metrics/dealmakers'
  const d = opts.spotlightDealmaker || opts.topByDeals[0]

  if (opts.templateType === 'congrats' && d) {
    const subject = `🏆 ¡Felicitaciones! ${d.abogado} (${d.firmaBase}) destaca en el Ranking de Dealmakers Ágora — ${opts.country}`
    const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F1F5F9;padding:28px 14px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#0B1220 0%,#162238 100%);padding:28px 32px;border-bottom:4px solid #E05C50;">
            <table width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td style="font-size:22px;font-weight:900;letter-spacing:2px;color:#FFFFFF;">ÁGORA<span style="color:#E05C50;">·</span>LEXLATIN</td>
                <td align="right" style="font-size:11px;font-weight:700;letter-spacing:1.2px;color:#FCA5A5;text-transform:uppercase;">Ranking de Dealmakers</td>
              </tr>
            </table>
            <h1 style="margin:18px 0 6px 0;font-size:24px;line-height:1.25;color:#FFFFFF;font-weight:800;">¡Felicitaciones por su liderazgo en ${esc(opts.country)}!</h1>
            <p style="margin:0;font-size:14px;color:#CBD5E1;">${esc(opts.areaLabel)} · ${esc(opts.periodLabel)}</p>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:28px 32px;">
            <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
              Estimado equipo de <strong>${esc(d.firmaBase)}</strong>,
            </p>
            <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#334155;">
              Nos complace informarles que <strong>${esc(d.abogado)}</strong> figura en los primeros lugares del <strong>Ranking de Dealmakers de Ágora Plus (LexLatin)</strong> en <strong>${esc(opts.country)}</strong>, consolidando el posicionamiento transaccional de la firma en la región.
            </p>

            <!-- Highlight Scorecard -->
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0F172A;border-radius:12px;margin-bottom:22px;">
              <tr>
                <td style="padding:20px 24px;">
                  <div style="font-size:11px;font-weight:700;color:#FCA5A5;text-transform:uppercase;letter-spacing:1.2px;margin-bottom:6px;">Posición Verificada en Ágora</div>
                  <div style="font-size:20px;font-weight:800;color:#FFFFFF;">${esc(d.abogado)}</div>
                  <div style="font-size:13px;color:#94A3B8;margin-bottom:16px;">${esc(d.firma)}</div>
                  <table width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                      <td width="33%" style="background:rgba(255,255,255,0.08);border-radius:8px;padding:10px 12px;">
                        <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;font-weight:700;">Ranking Vol.</div>
                        <div style="font-size:22px;font-weight:900;color:#E05C50;margin-top:2px;">#${d.rankByDeals}</div>
                        <div style="font-size:11px;color:#CBD5E1;">${d.numeroOperaciones} operaciones</div>
                      </td>
                      <td width="4%"></td>
                      <td width="33%" style="background:rgba(255,255,255,0.08);border-radius:8px;padding:10px 12px;">
                        <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;font-weight:700;">Monto Div.</div>
                        <div style="font-size:20px;font-weight:900;color:#FFFFFF;margin-top:2px;">${esc(fmtUsdShort(d.montoAcumulado))}</div>
                        <div style="font-size:11px;color:#CBD5E1;">${d.rankByValue ? `Posición #${d.rankByValue}` : 'Confidencial'}</div>
                      </td>
                      <td width="4%"></td>
                      <td width="26%" style="background:rgba(255,255,255,0.08);border-radius:8px;padding:10px 12px;">
                        <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;font-weight:700;">Área Líder</div>
                        <div style="font-size:16px;font-weight:800;color:#FFFFFF;margin-top:4px;">${esc(d.topArea)}</div>
                        <div style="font-size:11px;color:#CBD5E1;">${d.breakdown.ma} M&amp;A · ${d.breakdown.financiamientos} Fin</div>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <!-- Upsell Value Box -->
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FFF5F4;border:1px solid #FECACA;border-radius:10px;margin-bottom:24px;">
              <tr>
                <td style="padding:16px 18px;">
                  <div style="font-size:13px;font-weight:800;color:#991B1B;margin-bottom:4px;">📊 ¿Quieren el Reporte Inteligente 360° de ${esc(d.firmaBase)}?</div>
                  <div style="font-size:13px;line-height:1.5;color:#475569;">
                    Adjuntamos la tarjeta ejecutiva oficial lista para compartir en LinkedIn. Si desean recibir el <strong>Informe 360° de Inteligencia Competitiva</strong> de su firma (cuota por área, evolución 3 años, bancos y sectores White-Space), respondan a este correo o accedan directamente a Ágora Plus.
                  </div>
                </td>
              </tr>
            </table>

            <table role="presentation" cellspacing="0" cellpadding="0" align="center">
              <tr>
                <td style="background:#E05C50;border-radius:10px;">
                  <a href="${esc(ctaUrl)}" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:800;color:#FFFFFF;text-decoration:none;">Ver Ranking Completo en Ágora Plus →</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="background:#F8FAFC;padding:18px 32px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;text-align:center;">
            <strong>Ágora Plus · LexLatin Intelligence</strong><br/>
            Base Transaccional Verificada · M&amp;A, Financiamientos y Emisiones en Latinoamérica
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
    return { subject, html }
  }

  // Market Newsletter Email Template (Top 5 Volume + Top 5 Value)
  const subject = `📊 Ranking de Dealmakers ${opts.country} (${opts.periodLabel}) — Los abogados líderes en Ágora LexLatin`
  const renderRows = (rows: DealmakerRow[], metric: 'deals' | 'value') =>
    rows.slice(0, 5).map((r, i) => `
      <tr style="background:${i % 2 === 0 ? '#FFFFFF' : '#F8FAFC'};">
        <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-weight:800;color:${i === 0 ? '#E05C50' : '#0F172A'};">#${i + 1}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;">
          <div style="font-weight:700;color:#0F172A;font-size:13.5px;">${esc(r.abogado)}</div>
          <div style="color:#64748B;font-size:12px;">${esc(r.firmaBase)}</div>
        </td>
        <td align="right" style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-weight:800;color:#0F172A;font-size:13.5px;">
          ${metric === 'deals' ? `${r.numeroOperaciones} ops` : esc(fmtUsdShort(r.montoAcumulado))}
        </td>
      </tr>
    `).join('')

  const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F1F5F9;padding:28px 14px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
        <tr>
          <td style="background:linear-gradient(135deg,#0B1220 0%,#162238 100%);padding:28px 32px;border-bottom:4px solid #E05C50;">
            <div style="font-size:22px;font-weight:900;letter-spacing:2px;color:#FFFFFF;">ÁGORA<span style="color:#E05C50;">·</span>LEXLATIN</div>
            <h1 style="margin:14px 0 6px 0;font-size:23px;line-height:1.25;color:#FFFFFF;font-weight:800;">Ranking de Dealmakers · ${esc(opts.country)}</h1>
            <p style="margin:0;font-size:13.5px;color:#CBD5E1;">${esc(opts.areaLabel)} · ${esc(opts.periodLabel)}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:26px 32px;">
            <p style="margin:0 0 18px 0;font-size:14.5px;line-height:1.6;color:#334155;">
              Conoce a los abogados y socios que lideran la actividad transaccional verificada en <strong>${esc(opts.country)}</strong> según los registros oficiales de <strong>Ágora Plus</strong>.
            </p>

            <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#E05C50;margin-bottom:8px;">⚡ Top 5 por Número de Operaciones</div>
            <table width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;margin-bottom:22px;">
              ${renderRows(opts.topByDeals, 'deals')}
            </table>

            <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:#0F172A;margin-bottom:8px;">💰 Top 5 por Monto Divulgado (USD)</div>
            <table width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;margin-bottom:24px;">
              ${renderRows(opts.topByValue, 'value')}
            </table>

            <table role="presentation" cellspacing="0" cellpadding="0" align="center">
              <tr>
                <td style="background:#E05C50;border-radius:10px;">
                  <a href="${esc(ctaUrl)}" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:800;color:#FFFFFF;text-decoration:none;">Explorar Ranking y Reportes 360° en Ágora →</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background:#F8FAFC;padding:18px 32px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;text-align:center;">
            <strong>Ágora Plus · LexLatin Intelligence</strong><br/>
            M&amp;A · Financiamientos · Emisiones · <a href="https://www.agora-lexlatin.com" style="color:#E05C50;text-decoration:none;">www.agora-lexlatin.com</a>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
  return { subject, html }
}
