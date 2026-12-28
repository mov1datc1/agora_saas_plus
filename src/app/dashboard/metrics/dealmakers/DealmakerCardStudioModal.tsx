'use client'

import { useState, useMemo, useEffect } from 'react'
import {
  X,
  Download,
  Copy,
  Check,
  Image as ImageIcon,
  Mail,
  FileText,
  Sparkles,
  Award,
  UserCheck,
  Code2,
  Loader2,
} from 'lucide-react'
import type { DealmakerRow, CardTheme, CardLayout, CardMode } from '@/types/dealmakers'
import {
  buildLeaderboardCardSvg,
  buildSpotlightCardSvg,
  downloadSvgAsPng,
  downloadSvgFile,
  buildLinkedInPostCopy,
  buildDealmakerEmailHtml,
} from '@/lib/dealmakerCardGenerator'

interface DealmakerCardStudioModalProps {
  isOpen: boolean
  onClose: () => void
  initialMode?: CardMode
  initialTab?: 'card' | 'copy' | 'email'
  initialDealmaker?: DealmakerRow | null
  country: string
  areaLabel: string
  periodLabel: string
  firmFilter: string
  totalTransactions: number
  topByDeals: DealmakerRow[]
  topByValue: DealmakerRow[]
  allVisibleDealmakers: DealmakerRow[]
}

export default function DealmakerCardStudioModal({
  isOpen,
  onClose,
  initialMode = 'ranking',
  initialTab = 'card',
  initialDealmaker = null,
  country,
  areaLabel,
  periodLabel,
  firmFilter,
  totalTransactions,
  topByDeals,
  topByValue,
  allVisibleDealmakers,
}: DealmakerCardStudioModalProps) {
  const [activeTab, setActiveTab] = useState<'card' | 'copy' | 'email'>('card')
  const [cardMode, setCardMode] = useState<CardMode>(initialMode)
  const [layout, setLayout] = useState<CardLayout>('dual')
  const [theme, setTheme] = useState<CardTheme>('navy')
  const [highlightMetric, setHighlightMetric] = useState<'deals' | 'value'>('deals')
  const [subtitleOverride, setSubtitleOverride] = useState('')
  const [selectedLawyerId, setSelectedLawyerId] = useState<string>(initialDealmaker?.id || topByDeals[0]?.id || '')
  const [emailTemplateType, setEmailTemplateType] = useState<'congrats' | 'newsletter'>(
    initialMode === 'spotlight' ? 'congrats' : 'newsletter'
  )
  const [ctaUrl, setCtaUrl] = useState('https://www.agora-lexlatin.com/dashboard/metrics/dealmakers')

  const [isDownloadingPng, setIsDownloadingPng] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [editableCopy, setEditableCopy] = useState('')

  // Deduplicated lawyer pool for spotlight dropdown
  const lawyerPool = useMemo(() => {
    const map = new Map<string, DealmakerRow>()
    for (const d of [initialDealmaker, ...topByDeals, ...topByValue, ...allVisibleDealmakers]) {
      if (d && !map.has(d.id)) map.set(d.id, d)
    }
    return Array.from(map.values())
  }, [initialDealmaker, topByDeals, topByValue, allVisibleDealmakers])

  useEffect(() => {
    if (isOpen) {
      setCardMode(initialMode)
      setEmailTemplateType(initialMode === 'spotlight' ? 'congrats' : 'newsletter')
      if (initialDealmaker) {
        setSelectedLawyerId(initialDealmaker.id)
      } else if (topByDeals[0]) {
        setSelectedLawyerId(topByDeals[0].id)
      }
      setActiveTab(initialTab)
    }
  }, [isOpen, initialMode, initialTab, initialDealmaker, topByDeals])

  const activeSpotlight = useMemo(() => {
    return lawyerPool.find(d => d.id === selectedLawyerId) || initialDealmaker || topByDeals[0] || null
  }, [lawyerPool, selectedLawyerId, initialDealmaker, topByDeals])

  const cardArtifact = useMemo(() => {
    if (cardMode === 'spotlight' && activeSpotlight) {
      return buildSpotlightCardSvg({
        dealmaker: activeSpotlight,
        country,
        areaLabel,
        periodLabel,
        theme,
        highlightMetric,
        subtitleOverride,
      })
    }
    return buildLeaderboardCardSvg({
      country,
      areaLabel,
      periodLabel,
      subtitleOverride,
      layout,
      theme,
      topByDeals,
      topByValue,
      totalTransactions,
      firmFilter,
    })
  }, [cardMode, activeSpotlight, country, areaLabel, periodLabel, theme, highlightMetric, subtitleOverride, layout, topByDeals, topByValue, totalTransactions, firmFilter])

  const generatedCopy = useMemo(() => {
    return buildLinkedInPostCopy({
      mode: cardMode,
      country,
      areaLabel,
      periodLabel,
      topByDeals,
      topByValue,
      spotlightDealmaker: activeSpotlight,
    })
  }, [cardMode, country, areaLabel, periodLabel, topByDeals, topByValue, activeSpotlight])

  useEffect(() => {
    setEditableCopy(generatedCopy)
  }, [generatedCopy])

  const emailArtifact = useMemo(() => {
    return buildDealmakerEmailHtml({
      templateType: emailTemplateType,
      country,
      areaLabel,
      periodLabel,
      topByDeals,
      topByValue,
      spotlightDealmaker: activeSpotlight,
      ctaUrl,
    })
  }, [emailTemplateType, country, areaLabel, periodLabel, topByDeals, topByValue, activeSpotlight, ctaUrl])

  if (!isOpen) return null

  const slugify = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

  const baseFileName = cardMode === 'spotlight' && activeSpotlight
    ? `agora_dealmaker_${slugify(activeSpotlight.abogado)}_${slugify(country)}`
    : `agora_ranking_dealmakers_${slugify(country)}_${layout}`

  const handleDownloadPng = async () => {
    setIsDownloadingPng(true)
    try {
      await downloadSvgAsPng(cardArtifact.svg, cardArtifact.width, cardArtifact.height, `${baseFileName}.png`)
    } finally {
      setIsDownloadingPng(false)
    }
  }

  const handleDownloadEmailHtml = () => {
    const blob = new Blob([emailArtifact.html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `agora_email_dealmakers_${slugify(country)}_${emailTemplateType}.html`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  }

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2200)
    } catch {
      // Fallback
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-6">
      <div className="relative flex flex-col w-full max-w-6xl max-h-[92vh] rounded-2xl bg-surface border border-border shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-gradient-to-r from-[#0B1220] via-[#152238] to-[#1E293B] text-white border-b border-white/10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FCA5A5]">
              <Sparkles className="w-3.5 h-3.5" />
              Estudio Editorial Ágora · LinkedIn &amp; Email Marketing
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight mt-0.5">
              Generador de Tarjetas Ejecutivas de Dealmakers
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Studio Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-muted/40 border-b border-border">
          <div className="inline-flex rounded-xl bg-background border border-border p-1">
            {[
              { id: 'card', label: '1. Tarjeta LinkedIn (PNG HD)', icon: ImageIcon },
              { id: 'copy', label: '2. Post LinkedIn (Copy)', icon: FileText },
              { id: 'email', label: '3. Email Marketing Firmas (HTML)', icon: Mail },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-muted-foreground font-medium">
            {country} · {areaLabel} · {periodLabel}
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* TAB 1: LINKEDIN EXECUTIVE CARD */}
          {activeTab === 'card' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Controls */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-xl border border-border bg-background p-4 space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Formato de Pieza
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCardMode('ranking')}
                        className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold border transition-all cursor-pointer ${
                          cardMode === 'ranking'
                            ? 'bg-brand text-white border-brand shadow-sm'
                            : 'bg-surface text-foreground border-border hover:border-brand/50'
                        }`}
                      >
                        <Award className="w-4 h-4" />
                        Ranking del País (4:5)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCardMode('spotlight')}
                        disabled={!activeSpotlight}
                        className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold border transition-all cursor-pointer disabled:opacity-40 ${
                          cardMode === 'spotlight'
                            ? 'bg-brand text-white border-brand shadow-sm'
                            : 'bg-surface text-foreground border-border hover:border-brand/50'
                        }`}
                      >
                        <UserCheck className="w-4 h-4" />
                        Tarjeta Individual (1:1)
                      </button>
                    </div>
                  </div>

                  {cardMode === 'ranking' ? (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                        Estructura del Ranking
                      </label>
                      <div className="space-y-1.5">
                        {[
                          { id: 'dual', title: 'Doble Ranking (Top 7 Volumen + Top 7 Monto)', desc: 'Ideal para LinkedIn: combina ambos podios en una sola pieza' },
                          { id: 'deals', title: 'Top 10 por Número de Transacciones', desc: 'Podio Top 3 + tabla detallada con área y monto' },
                          { id: 'value', title: 'Top 10 por Monto Divulgado (USD)', desc: 'Destaca a los dealmakers con mayor valor asesorado' },
                        ].map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setLayout(opt.id as CardLayout)}
                            className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-all cursor-pointer ${
                              layout === opt.id
                                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                : 'bg-surface text-foreground border-border hover:border-brand/50'
                            }`}
                          >
                            <div className="text-xs font-bold">{opt.title}</div>
                            <div className={`text-[11px] mt-0.5 ${layout === opt.id ? 'text-slate-300' : 'text-muted-foreground'}`}>
                              {opt.desc}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Abogado / Dealmaker Destacado
                        </label>
                        <select
                          value={activeSpotlight?.id || ''}
                          onChange={(e) => setSelectedLawyerId(e.target.value)}
                          className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand/40"
                        >
                          {lawyerPool.map(lw => (
                            <option key={lw.id} value={lw.id}>
                              #{lw.rankByDeals} {lw.abogado} ({lw.firmaBase}) — {lw.numeroOperaciones} ops
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Sello Principal en Tarjeta
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setHighlightMetric('deals')}
                            className={`rounded-lg px-3 py-2 text-xs font-bold border cursor-pointer ${
                              highlightMetric === 'deals' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-surface border-border'
                            }`}
                          >
                            Posición por Volumen
                          </button>
                          <button
                            type="button"
                            onClick={() => setHighlightMetric('value')}
                            className={`rounded-lg px-3 py-2 text-xs font-bold border cursor-pointer ${
                              highlightMetric === 'value' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-surface border-border'
                            }`}
                          >
                            Posición por Monto
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Theme Selector */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Estilo Visual Editorial
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'navy', label: 'Dark Navy', swatch: 'bg-[#0B1220]' },
                        { id: 'coral', label: 'Ágora Coral', swatch: 'bg-[#33111E]' },
                        { id: 'light', label: 'Prensa Claro', swatch: 'bg-white border border-slate-300' },
                      ].map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTheme(t.id as CardTheme)}
                          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold border transition-all cursor-pointer ${
                            theme === t.id
                              ? 'border-brand ring-2 ring-brand/25 bg-brand/5 text-foreground'
                              : 'border-border bg-surface text-foreground/80 hover:border-brand/40'
                          }`}
                        >
                          <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${t.swatch}`} />
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Optional Subtitle Override */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Subtítulo Personalizado (Opcional)
                    </label>
                    <input
                      type="text"
                      value={subtitleOverride}
                      onChange={(e) => setSubtitleOverride(e.target.value)}
                      placeholder={`${country} · ${areaLabel} · ${periodLabel}`}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
                    />
                  </div>
                </div>

                {/* Download Actions */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={isDownloadingPng}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand hover:bg-brand-hover text-white px-5 py-3 text-sm font-bold shadow-lg shadow-brand/25 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {isDownloadingPng ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    Descargar PNG HD ({cardArtifact.width * 2}×{cardArtifact.height * 2} px)
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSvgFile(cardArtifact.svg, `${baseFileName}.svg`)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-surface hover:bg-muted border border-border text-foreground px-4 py-2.5 text-xs font-bold transition-all cursor-pointer"
                  >
                    <Code2 className="w-4 h-4 text-brand" />
                    Descargar SVG Vectorial (Editable en Figma / Illustrator)
                  </button>
                </div>
              </div>

              {/* Live Card Preview */}
              <div className="lg:col-span-7 flex flex-col items-center justify-center rounded-2xl bg-muted/50 border border-border p-4 sm:p-6">
                <div className="w-full max-w-[460px] rounded-xl overflow-hidden shadow-2xl border border-border/80 bg-[#0B1220]">
                  <div
                    className="w-full [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
                    dangerouslySetInnerHTML={{ __html: cardArtifact.svg }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-3 text-center">
                  Vista previa exacta ({cardArtifact.width}×{cardArtifact.height} px · se exporta a 2x Retina HD lista para LinkedIn y adjunto en correo).
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: LINKEDIN POST COPY */}
          {activeTab === 'copy' && (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-foreground">Texto Editorial Listo para Publicar en LinkedIn</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Cambia entre publicación de Ranking General o Felicitación Individual a un Socio y edita libremente antes de copiar.
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-muted p-1">
                  <button
                    type="button"
                    onClick={() => setCardMode('ranking')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      cardMode === 'ranking' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                    }`}
                  >
                    Post Ranking País
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardMode('spotlight')}
                    disabled={!activeSpotlight}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40 ${
                      cardMode === 'spotlight' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                    }`}
                  >
                    Post Felicitación Socio
                  </button>
                </div>
              </div>

              {cardMode === 'spotlight' && (
                <select
                  value={activeSpotlight?.id || ''}
                  onChange={(e) => setSelectedLawyerId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-medium"
                >
                  {lawyerPool.map(lw => (
                    <option key={lw.id} value={lw.id}>
                      #{lw.rankByDeals} {lw.abogado} ({lw.firmaBase}) — {lw.numeroOperaciones} ops
                    </option>
                  ))}
                </select>
              )}

              <textarea
                rows={15}
                value={editableCopy}
                onChange={(e) => setEditableCopy(e.target.value)}
                className="w-full rounded-xl border border-border bg-background p-4 text-sm font-sans leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-brand/40"
              />

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditableCopy(generatedCopy)}
                  className="rounded-xl border border-border px-4 py-2.5 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Restaurar Texto Sugerido
                </button>
                <button
                  type="button"
                  onClick={() => copyText(editableCopy, 'linkedin')}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand hover:bg-brand-hover text-white px-5 py-2.5 text-sm font-bold shadow-md cursor-pointer"
                >
                  {copiedKey === 'linkedin' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedKey === 'linkedin' ? '¡Copiado al Portapapeles!' : 'Copiar Post para LinkedIn'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: EMAIL MARKETING HTML FOR LAW FIRMS */}
          {activeTab === 'email' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-xl border border-border bg-background p-4 space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                      Tipo de Campaña Email
                    </label>
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setEmailTemplateType('congrats')}
                        disabled={!activeSpotlight}
                        className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-all cursor-pointer ${
                          emailTemplateType === 'congrats'
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-surface border-border hover:border-brand/50'
                        }`}
                      >
                        <div className="text-xs font-bold">🏆 Felicitación Directa a Firma / Socio</div>
                        <div className={`text-[11px] mt-0.5 ${emailTemplateType === 'congrats' ? 'text-slate-300' : 'text-muted-foreground'}`}>
                          Incluye tarjeta del socio + gancho comercial para Reporte 360°
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailTemplateType('newsletter')}
                        className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-all cursor-pointer ${
                          emailTemplateType === 'newsletter'
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-surface border-border hover:border-brand/50'
                        }`}
                      >
                        <div className="text-xs font-bold">📊 Newsletter Ranking del País</div>
                        <div className={`text-[11px] mt-0.5 ${emailTemplateType === 'newsletter' ? 'text-slate-300' : 'text-muted-foreground'}`}>
                          Top 5 por Volumen + Top 5 por Monto para envío masivo a firmas
                        </div>
                      </button>
                    </div>
                  </div>

                  {emailTemplateType === 'congrats' && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                        Socio / Firma Destinataria
                      </label>
                      <select
                        value={activeSpotlight?.id || ''}
                        onChange={(e) => setSelectedLawyerId(e.target.value)}
                        className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium"
                      >
                        {lawyerPool.map(lw => (
                          <option key={lw.id} value={lw.id}>
                            #{lw.rankByDeals} {lw.abogado} — {lw.firmaBase}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                      URL del Botón CTA
                    </label>
                    <input
                      type="text"
                      value={ctaUrl}
                      onChange={(e) => setCtaUrl(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand/40"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                      Asunto Sugerido (Subject)
                    </label>
                    <div className="rounded-lg bg-muted/60 border border-border p-2.5 text-xs font-semibold text-foreground">
                      {emailArtifact.subject}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => copyText(emailArtifact.html, 'email-html')}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand hover:bg-brand-hover text-white px-4 py-3 text-sm font-bold shadow-md cursor-pointer"
                  >
                    {copiedKey === 'email-html' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedKey === 'email-html' ? '¡HTML Copiado!' : 'Copiar HTML (Mailchimp / HubSpot / Brevo)'}
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(emailArtifact.subject, 'email-subj')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface hover:bg-muted border border-border px-3 py-2 text-xs font-bold cursor-pointer"
                    >
                      {copiedKey === 'email-subj' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'email-subj' ? 'Copiado' : 'Copiar Asunto'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadEmailHtml}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-surface hover:bg-muted border border-border px-3 py-2 text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-brand" />
                      Descargar .html
                    </button>
                  </div>
                </div>
              </div>

              {/* Live HTML Email Preview */}
              <div className="lg:col-span-8 rounded-2xl border border-border bg-[#F1F5F9] overflow-hidden shadow-inner">
                <div className="bg-surface border-b border-border px-4 py-2 text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
                  <span>Vista Previa del Correo (Responsive · Compatible Outlook / Gmail / Mailchimp)</span>
                  <span className="text-brand font-bold">Inline CSS</span>
                </div>
                <iframe
                  title="Email Marketing Preview"
                  srcDoc={emailArtifact.html}
                  className="w-full h-[560px] border-0 bg-[#F1F5F9]"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
