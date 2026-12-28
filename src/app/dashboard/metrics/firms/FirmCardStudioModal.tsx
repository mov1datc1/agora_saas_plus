'use client'

import { useState, useMemo } from 'react'
import { X, Download, Copy, Check, Sparkles, Image as ImageIcon, Mail, Loader2, Code2 } from 'lucide-react'
import type { CardTheme } from '@/types/dealmakers'
import { downloadSvgAsPng, downloadSvgFile } from '@/lib/dealmakerCardGenerator'
import { buildFirmHookCardSvg, buildFirmHookEmailHtml, type FirmCardRow } from '@/lib/firmCardGenerator'

interface FirmCardStudioModalProps {
  isOpen: boolean
  onClose: () => void
  country: string
  areaLabel: string
  periodLabel: string
  firms: FirmCardRow[]
  totalDealsInCountry: number
}

export default function FirmCardStudioModal({
  isOpen,
  onClose,
  country,
  areaLabel,
  periodLabel,
  firms,
  totalDealsInCountry,
}: FirmCardStudioModalProps) {
  const [tab, setTab] = useState<'card' | 'email'>('card')
  const [tier, setTier] = useState<'prime' | 'emerging'>('prime')
  const [metric, setMetric] = useState<'deals' | 'value'>('deals')
  const [theme, setTheme] = useState<CardTheme>('navy')
  const [isDownloading, setIsDownloading] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)

  const cardArtifact = useMemo(() => buildFirmHookCardSvg({
    tier,
    metric,
    country,
    areaLabel,
    periodLabel,
    theme,
    firms,
    totalDealsInCountry,
  }), [tier, metric, country, areaLabel, periodLabel, theme, firms, totalDealsInCountry])

  const emailArtifact = useMemo(() => buildFirmHookEmailHtml({
    country,
    areaLabel,
    periodLabel,
    firms,
    tier,
  }), [country, areaLabel, periodLabel, firms, tier])

  if (!isOpen) return null

  const slug = `${country}_${tier}_${metric}`.toLowerCase().replace(/[^a-z0-9]+/g, '_')

  const handlePng = async () => {
    setIsDownloading(true)
    try {
      await downloadSvgAsPng(cardArtifact.svg, cardArtifact.width, cardArtifact.height, `agora_firmas_${slug}.png`)
    } finally {
      setIsDownloading(false)
    }
  }

  const copyStr = async (txt: string, key: string) => {
    await navigator.clipboard.writeText(txt)
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-6">
      <div className="flex flex-col w-full max-w-5xl max-h-[92vh] rounded-2xl bg-surface border border-border shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#0B1220] via-[#152238] to-[#1E293B] text-white">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FCA5A5]">
              <Sparkles className="w-3.5 h-3.5" />
              KPIs Gancho para Atraer Firmas · Admin Marketing Studio
            </div>
            <h2 className="text-lg font-extrabold mt-0.5">Tarjetas LinkedIn HD &amp; Email de Clasificación de Firmas</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-300 hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between px-6 py-3 bg-muted/40 border-b border-border">
          <div className="inline-flex rounded-xl bg-background border border-border p-1">
            <button type="button" onClick={() => setTab('card')} className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${tab === 'card' ? 'bg-[#0F172A] text-white' : 'text-muted-foreground'}`}>
              <ImageIcon className="w-3.5 h-3.5" /> Tarjeta LinkedIn (PNG HD)
            </button>
            <button type="button" onClick={() => setTab('email')} className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${tab === 'email' ? 'bg-[#0F172A] text-white' : 'text-muted-foreground'}`}>
              <Mail className="w-3.5 h-3.5" /> Email Prospección (HTML)
            </button>
          </div>
          <span className="text-xs text-muted-foreground font-medium">{country} · {areaLabel}</span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'card' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-xl border border-border bg-background p-4 space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-muted-foreground mb-2">Segmento Gancho</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setTier('prime')} className={`rounded-xl py-2.5 text-xs font-bold border cursor-pointer ${tier === 'prime' ? 'bg-brand text-white border-brand' : 'bg-surface border-border'}`}>
                        Top 10 Prime
                      </button>
                      <button type="button" onClick={() => setTier('emerging')} className={`rounded-xl py-2.5 text-xs font-bold border cursor-pointer ${tier === 'emerging' ? 'bg-brand text-white border-brand' : 'bg-surface border-border'}`}>
                        Emergentes (#11–#20)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-muted-foreground mb-2">Ordenar Por</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setMetric('deals')} className={`rounded-xl py-2 text-xs font-bold border cursor-pointer ${metric === 'deals' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-surface border-border'}`}>
                        Volumen (Ops)
                      </button>
                      <button type="button" onClick={() => setMetric('value')} className={`rounded-xl py-2 text-xs font-bold border cursor-pointer ${metric === 'value' ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-surface border-border'}`}>
                        Monto Divulgado
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-muted-foreground mb-2">Tema Visual</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['navy', 'coral', 'light'] as const).map(t => (
                        <button key={t} type="button" onClick={() => setTheme(t)} className={`rounded-xl py-2 text-xs font-bold border cursor-pointer capitalize ${theme === t ? 'border-brand ring-2 ring-brand/25 bg-brand/5' : 'border-border bg-surface'}`}>
                          {t === 'navy' ? 'Navy' : t === 'coral' ? 'Coral' : 'Claro'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button type="button" onClick={handlePng} disabled={isDownloading} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand hover:bg-brand-hover text-white py-3 text-sm font-bold shadow-md cursor-pointer disabled:opacity-50">
                  {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Descargar PNG HD (2400×3000 px)
                </button>
                <button type="button" onClick={() => downloadSvgFile(cardArtifact.svg, `agora_firmas_${slug}.svg`)} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-surface hover:bg-muted border border-border py-2.5 text-xs font-bold cursor-pointer">
                  <Code2 className="w-4 h-4 text-brand" /> Descargar SVG Vectorial
                </button>
              </div>

              <div className="lg:col-span-7 flex flex-col items-center rounded-2xl bg-muted/50 border border-border p-4">
                <div className="w-full max-w-[440px] rounded-xl overflow-hidden shadow-2xl bg-[#0B1220]">
                  <div className="w-full [&>svg]:w-full [&>svg]:h-auto [&>svg]:block" dangerouslySetInnerHTML={{ __html: cardArtifact.svg }} />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 space-y-3">
                <div className="rounded-xl border border-border bg-background p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setTier('prime')} className={`rounded-lg py-2 text-xs font-bold border cursor-pointer ${tier === 'prime' ? 'bg-[#0F172A] text-white' : 'bg-surface border-border'}`}>Top 10 Prime</button>
                    <button type="button" onClick={() => setTier('emerging')} className={`rounded-lg py-2 text-xs font-bold border cursor-pointer ${tier === 'emerging' ? 'bg-[#0F172A] text-white' : 'bg-surface border-border'}`}>Emergentes</button>
                  </div>
                  <div className="rounded-lg bg-muted/60 border border-border p-2.5 text-xs font-semibold">{emailArtifact.subject}</div>
                </div>
                <button type="button" onClick={() => copyStr(emailArtifact.html, 'html')} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand text-white py-3 text-sm font-bold cursor-pointer">
                  {copied === 'html' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied === 'html' ? '¡HTML Copiado!' : 'Copiar HTML Email Marketing'}
                </button>
                <button type="button" onClick={() => copyStr(emailArtifact.subject, 'subj')} className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface py-2.5 text-xs font-bold cursor-pointer">
                  {copied === 'subj' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied === 'subj' ? 'Asunto Copiado' : 'Copiar Asunto'}
                </button>
              </div>
              <div className="lg:col-span-8 rounded-2xl border border-border overflow-hidden bg-[#F1F5F9]">
                <iframe title="Email Firmas Preview" srcDoc={emailArtifact.html} className="w-full h-[540px] border-0" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
