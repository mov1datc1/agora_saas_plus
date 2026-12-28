import type { CardTheme } from '@/types/dealmakers'
import { fmtUsdShort } from '@/lib/dealmakerCardGenerator'

export interface FirmCardRow {
  rankingPosition: number
  firma: string
  pais: string
  numeroOperaciones: number
  operacionesPublicas: number
  operacionesConfidenciales: number
  montoAcumulado: number
}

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

const PALETTES: Record<CardTheme, {
  bg1: string; bg2: string; bg3: string; cardBg: string; cardBorder: string;
  rowBg: string; rowAlt: string; rowBorder: string; textMain: string;
  textSub: string; textMuted: string; accent: string; badgeBg: string; badgeText: string;
}> = {
  navy: {
    bg1: '#070D19', bg2: '#0F1B33', bg3: '#18142B',
    cardBg: 'rgba(255,255,255,0.06)', cardBorder: 'rgba(255,255,255,0.14)',
    rowBg: 'rgba(255,255,255,0.05)', rowAlt: 'rgba(255,255,255,0.02)', rowBorder: 'rgba(255,255,255,0.09)',
    textMain: '#FFFFFF', textSub: '#CBD5E1', textMuted: '#94A3B8',
    accent: '#E05C50', badgeBg: 'rgba(224,92,80,0.18)', badgeText: '#FCA5A5',
  },
  coral: {
    bg1: '#1A0B12', bg2: '#33111E', bg3: '#151829',
    cardBg: 'rgba(255,255,255,0.07)', cardBorder: 'rgba(252,165,165,0.24)',
    rowBg: 'rgba(255,255,255,0.055)', rowAlt: 'rgba(255,255,255,0.025)', rowBorder: 'rgba(255,255,255,0.10)',
    textMain: '#FFFFFF', textSub: '#F1D4D9', textMuted: '#CBA4AC',
    accent: '#F26457', badgeBg: 'rgba(255,255,255,0.14)', badgeText: '#FFE4E6',
  },
  light: {
    bg1: '#FFFFFF', bg2: '#F8FAFC', bg3: '#F1F5F9',
    cardBg: '#FFFFFF', cardBorder: '#E2E8F0',
    rowBg: '#FFFFFF', rowAlt: '#F8FAFC', rowBorder: '#E2E8F0',
    textMain: '#0F172A', textSub: '#334155', textMuted: '#64748B',
    accent: '#E05C50', badgeBg: '#FFF1F0', badgeText: '#C53030',
  },
}

export function buildFirmHookCardSvg(opts: {
  tier: 'prime' | 'emerging'
  metric: 'deals' | 'value'
  country: string
  areaLabel: string
  periodLabel: string
  theme: CardTheme
  firms: FirmCardRow[]
  totalDealsInCountry: number
}): { svg: string; width: number; height: number } {
  const W = 1200, H = 1500
  const p = PALETTES[opts.theme]
  const isLight = opts.theme === 'light'
  const font = "-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

  const sorted = [...opts.firms].sort((a, b) =>
    opts.metric === 'value'
      ? (b.montoAcumulado - a.montoAcumulado || b.numeroOperaciones - a.numeroOperaciones)
      : (b.numeroOperaciones - a.numeroOperaciones || b.montoAcumulado - a.montoAcumulado)
  )

  const slice = opts.tier === 'emerging' ? sorted.slice(10, 20) : sorted.slice(0, 10)
  const startRank = opts.tier === 'emerging' ? 11 : 1
  const headline = opts.tier === 'emerging'
    ? `Firmas Emergentes (#11–#20) · ${opts.country}`
    : `Top 10 Firmas Prime · ${opts.country}`
  const badgeTxt = opts.tier === 'emerging' ? 'FIRMAS EMERGENTES' : 'RANKING FIRMAS PRIME'
  const metricLabel = opts.metric === 'value' ? 'Por Monto Divulgado (USD)' : 'Por Número de Operaciones'
  const maxVal = Math.max(...slice.map(r => (opts.metric === 'value' ? r.montoAcumulado : r.numeroOperaciones)), 1)
  const medals = ['#F59E0B', '#CBD5E1', '#D97706']

  const rowsSvg = slice.map((f, idx) => {
    const rank = startRank + idx
    const y = 345 + idx * 96
    const val = opts.metric === 'value' ? f.montoAcumulado : f.numeroOperaciones
    const barW = Math.max((val / maxVal) * 440, 14)
    const isTop3 = opts.tier === 'prime' && idx < 3

    return `
      <g>
        <rect x="63" y="${y}" width="1074" height="84" rx="14" fill="${idx % 2 === 0 ? p.rowBg : p.rowAlt}" stroke="${idx === 0 ? p.accent : p.rowBorder}" stroke-width="${idx === 0 ? 2 : 1}"/>
        <rect x="78" y="${y + 18}" width="50" height="48" rx="11" fill="${isTop3 ? medals[idx] : p.cardBg}"/>
        <text x="103" y="${y + 49}" text-anchor="middle" font-family="${font}" font-size="19" font-weight="900" fill="${isTop3 ? '#0B1220' : p.textMain}">#${rank}</text>
        <text x="146" y="${y + 38}" font-family="${font}" font-size="21" font-weight="800" fill="${p.textMain}">${esc(trunc(f.firma, 38))}</text>
        <rect x="146" y="${y + 52}" width="440" height="10" rx="5" fill="${isLight ? '#E2E8F0' : 'rgba(255,255,255,0.09)'}"/>
        <rect x="146" y="${y + 52}" width="${barW.toFixed(1)}" height="10" rx="5" fill="${idx === 0 ? p.accent : '#38BDF8'}"/>
        <text x="920" y="${y + 40}" text-anchor="end" font-family="${font}" font-size="23" font-weight="900" fill="${opts.metric === 'deals' ? p.accent : p.textMain}">${f.numeroOperaciones} ops</text>
        <text x="920" y="${y + 62}" text-anchor="end" font-family="${font}" font-size="13" font-weight="600" fill="${p.textMuted}">${f.operacionesPublicas} div · ${f.operacionesConfidenciales} conf</text>
        <text x="1114" y="${y + 40}" text-anchor="end" font-family="${font}" font-size="23" font-weight="900" fill="${opts.metric === 'value' ? p.accent : p.textMain}">${esc(fmtUsdShort(f.montoAcumulado))}</text>
        <text x="1114" y="${y + 62}" text-anchor="end" font-family="${font}" font-size="13" font-weight="600" fill="${p.textMuted}">Monto divulgado</text>
      </g>
    `
  }).join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>
      <linearGradient id="fBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${p.bg1}"/><stop offset="60%" stop-color="${p.bg2}"/><stop offset="100%" stop-color="${p.bg3}"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#fBg)"/>
    <rect x="63" y="52" width="1074" height="2" fill="${p.rowBorder}"/>
    <text x="63" y="102" font-family="${font}" font-size="34" font-weight="900" letter-spacing="3" fill="${p.textMain}">ÁGORA<tspan fill="${p.accent}">·</tspan>LEXLATIN</text>
    <rect x="830" y="68" width="307" height="38" rx="19" fill="${p.badgeBg}" stroke="${p.accent}" stroke-opacity="0.45"/>
    <text x="983" y="92" text-anchor="middle" font-family="${font}" font-size="13.5" font-weight="800" letter-spacing="1.6" fill="${p.badgeText}">${badgeTxt}</text>
    <text x="63" y="170" font-family="${font}" font-size="15.5" font-weight="800" letter-spacing="2.4" fill="${p.accent}">INTELIGENCIA DEL MERCADO LEGAL · KPI GANCHO</text>
    <text x="63" y="226" font-family="${font}" font-size="44" font-weight="900" fill="${p.textMain}">${esc(trunc(headline, 36))}</text>
    <text x="63" y="268" font-family="${font}" font-size="20" font-weight="500" fill="${p.textSub}">${esc(`${opts.areaLabel} · ${metricLabel} · ${opts.periodLabel}`)}</text>
    <text x="63" y="324" font-family="${font}" font-size="13" font-weight="800" letter-spacing="1.5" fill="${p.textMuted}">POSICIÓN · FIRMA LEGAL</text>
    <text x="920" y="324" text-anchor="end" font-family="${font}" font-size="13" font-weight="800" letter-spacing="1.5" fill="${p.textMuted}">VOLUMEN</text>
    <text x="1114" y="324" text-anchor="end" font-family="${font}" font-size="13" font-weight="800" letter-spacing="1.5" fill="${p.textMuted}">MONTO DIV.</text>
    ${rowsSvg || `<text x="63" y="420" font-family="${font}" font-size="20" fill="${p.textMuted}">Sin firmas suficientes en este segmento.</text>`}
    <line x1="63" y1="1384" x2="1137" y2="1384" stroke="${p.rowBorder}" stroke-width="1.5"/>
    <text x="63" y="1424" font-family="${font}" font-size="15.5" font-weight="700" fill="${p.textMain}">Fuente: Ágora Plus · ${opts.totalDealsInCountry.toLocaleString('es-ES')} operaciones verificadas en ${esc(opts.country)}</text>
    <text x="63" y="1452" font-family="${font}" font-size="14" fill="${p.textMuted}">¿Quieres el Reporte Inteligente 360° de tu firma? · www.agora-lexlatin.com</text>
    <rect x="935" y="1406" width="202" height="46" rx="12" fill="${p.accent}"/>
    <text x="1036" y="1435" text-anchor="middle" font-family="${font}" font-size="15" font-weight="800" fill="#FFFFFF">agora-lexlatin.com</text>
  </svg>`

  return { svg, width: W, height: H }
}

export function buildFirmHookEmailHtml(opts: {
  country: string
  areaLabel: string
  periodLabel: string
  firms: FirmCardRow[]
  tier: 'prime' | 'emerging'
}): { subject: string; html: string } {
  const list = opts.tier === 'emerging' ? opts.firms.slice(10, 20) : opts.firms.slice(0, 10)
  const startRank = opts.tier === 'emerging' ? 11 : 1
  const label = opts.tier === 'emerging' ? 'Firmas Emergentes (#11–#20)' : 'Top 10 Firmas Prime'
  const subject = `📊 ${label} en ${opts.country} (${opts.periodLabel}) — Ranking Ágora LexLatin`

  const rowsHtml = list.map((f, i) => `
    <tr style="background:${i % 2 === 0 ? '#FFFFFF' : '#F8FAFC'};">
      <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-weight:800;color:${i === 0 ? '#E05C50' : '#0F172A'};">#${startRank + i}</td>
      <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-weight:700;color:#0F172A;font-size:13.5px;">${esc(f.firma)}</td>
      <td align="right" style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-weight:800;color:#0F172A;">${f.numeroOperaciones} ops</td>
      <td align="right" style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-weight:700;color:#475569;">${esc(fmtUsdShort(f.montoAcumulado))}</td>
    </tr>
  `).join('')

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <table width="100%" cellspacing="0" cellpadding="0" style="background:#F1F5F9;padding:28px 14px;">
    <tr><td align="center">
      <table width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
        <tr>
          <td style="background:linear-gradient(135deg,#0B1220 0%,#162238 100%);padding:28px 32px;border-bottom:4px solid #E05C50;">
            <div style="font-size:21px;font-weight:900;letter-spacing:2px;color:#FFFFFF;">ÁGORA<span style="color:#E05C50;">·</span>LEXLATIN</div>
            <h1 style="margin:14px 0 6px 0;font-size:23px;color:#FFFFFF;font-weight:800;">${esc(label)} · ${esc(opts.country)}</h1>
            <p style="margin:0;font-size:13.5px;color:#CBD5E1;">${esc(opts.areaLabel)} · ${esc(opts.periodLabel)}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:26px 32px;">
            <p style="margin:0 0 18px 0;font-size:14.5px;line-height:1.6;color:#334155;">
              Compartimos el corte actualizado de <strong>${esc(label)}</strong> en <strong>${esc(opts.country)}</strong> según la base transaccional verificada de <strong>Ágora Plus</strong> (M&amp;A, Financiamientos y Emisiones).
            </p>
            <table width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;margin-bottom:22px;">
              ${rowsHtml}
            </table>
            <table width="100%" cellspacing="0" cellpadding="0" style="background:#FFF5F4;border:1px solid #FECACA;border-radius:10px;margin-bottom:22px;">
              <tr><td style="padding:15px 18px;font-size:13px;line-height:1.5;color:#475569;">
                <strong style="color:#991B1B;">¿Deseas conocer la cuota exacta de tu firma y dónde está perdiendo oportunidades?</strong><br/>
                Solicita un <strong>Reporte Inteligente 360°</strong> personalizado con desglose por área, Radar White-Space sectorial y prospección de bancos/corporativos activos.
              </td></tr>
            </table>
            <table cellspacing="0" cellpadding="0" align="center"><tr><td style="background:#E05C50;border-radius:10px;">
              <a href="https://www.agora-lexlatin.com" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:800;color:#FFFFFF;text-decoration:none;">Solicitar Demo / Reporte 360° →</a>
            </td></tr></table>
          </td>
        </tr>
        <tr><td style="background:#F8FAFC;padding:16px 32px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;text-align:center;">
          <strong>Ágora Plus · LexLatin Intelligence</strong> · www.agora-lexlatin.com
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`

  return { subject, html }
}
