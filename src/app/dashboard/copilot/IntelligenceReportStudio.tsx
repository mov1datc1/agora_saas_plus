'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import {
  Sparkles,
  FileText,
  Download,
  FileSpreadsheet,
  Building2,
  Globe,
  Calendar,
  TrendingUp,
  Award,
  Target,
  Briefcase,
  Landmark,
  Users,
  Search,
  Check,
  ChevronDown,
  Loader2,
  AlertCircle,
  Layers,
  ArrowUpRight,
  Compass,
  ShieldCheck,
  Cpu,
  DollarSign,
  Clock,
  History,
  ChevronUp,
  EyeOff,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import type {
  FirmGroupOption,
  IntelligenceReportData,
  ReportPeriodPreset,
  ReportServiceFilter,
  MultiYearRankRow,
} from '@/types/intelligenceReport'
import {
  printExecutiveReportPdf,
  exportIntelligenceReportToExcel,
  DEFAULT_FULL_SECTIONS,
  DEFAULT_BRIEF_SECTIONS,
  type ReportSectionsConfig,
} from '@/lib/reportPdfGenerator'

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

function fmtCostUsd(val: number | null | undefined): string {
  if (!val || val <= 0) return '$0.0000 USD'
  if (val < 0.01) return `$${val.toFixed(4)} USD`
  if (val < 1) return `$${val.toFixed(3)} USD`
  return `$${val.toFixed(2)} USD`
}

function fmtInt(val: number | null | undefined): string {
  return (val || 0).toLocaleString('es-ES')
}

interface ReportUsageSummary {
  month: {
    reportsCount: number
    inputTokens: number
    outputTokens: number
    totalTokens: number
    estimatedCostUsd: number
  }
  allTime: {
    reportsCount: number
    inputTokens: number
    outputTokens: number
    totalTokens: number
    estimatedCostUsd: number
  }
  recent: Array<{
    id: string
    reportId: string
    userEmail: string | null
    firmName: string
    jurisdiction: string
    periodLabel: string
    model: string
    inputTokens: number
    cachedInputTokens: number
    outputTokens: number
    reasoningTokens: number
    totalTokens: number
    estimatedCostUsd: number
    durationMs: number
    createdAt: string
  }>
}

const PERIOD_OPTIONS: Array<{ id: ReportPeriodPreset; label: string; sub: string }> = [
  { id: '3m', label: 'Trimestral (3M)', sub: 'Últimos 3 meses' },
  { id: '6m', label: 'Semestral (6M)', sub: 'Últimos 6 meses' },
  { id: 'ytd', label: 'Año Actual (YTD)', sub: 'Enero a hoy' },
  { id: '4s', label: '4 Semestres', sub: '24 meses' },
  { id: '3y', label: 'Trienal (3 Años)', sub: 'Histórico 3 años' },
  { id: 'custom', label: 'Personalizado', sub: 'Fechas exactas' },
]

const SERVICE_OPTIONS: ReportServiceFilter[] = ['Todas', 'M&A', 'Financiamientos', 'Emisiones']

export default function IntelligenceReportStudio() {
  const [firmGroups, setFirmGroups] = useState<FirmGroupOption[]>([])
  const [jurisdictions, setJurisdictions] = useState<string[]>([])
  const [industries, setIndustries] = useState<string[]>(['Todas'])
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true)

  // Form state
  const [firmSearch, setFirmSearch] = useState('')
  const [isFirmDropdownOpen, setIsFirmDropdownOpen] = useState(false)
  const [selectedFirm, setSelectedFirm] = useState<FirmGroupOption | null>(null)
  const [selectedSedeIds, setSelectedSedeIds] = useState<string[]>([]) // empty = all sedes
  const [jurisdiction, setJurisdiction] = useState('México')
  const [coCountryFilter, setCoCountryFilter] = useState('Todos')
  const [industryFilter, setIndustryFilter] = useState('Todas')
  const [periodPreset, setPeriodPreset] = useState<ReportPeriodPreset>('ytd')
  const [customStart, setCustomStart] = useState('2026-01-01')
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10))
  const [serviceFilter, setServiceFilter] = useState<ReportServiceFilter>('Todas')
  const [rankSortBy, setRankSortBy] = useState<'deals' | 'value'>('deals')
  const [reportFormat, setReportFormat] = useState<'full' | 'brief'>('full')
  const [pdfSections, setPdfSections] = useState<ReportSectionsConfig>(DEFAULT_FULL_SECTIONS)
  const [includeAiInsights, setIncludeAiInsights] = useState(true)
  const [customClientLabel, setCustomClientLabel] = useState('')

  // Report state
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<IntelligenceReportData | null>(null)
  const [activeChartHorizon, setActiveChartHorizon] = useState<'6m' | '4s' | '3y'>('6m')
  const [chartComparison, setChartComparison] = useState<'firmVsMarket' | 'primeVsOther'>('firmVsMarket')
  const [chartMetric, setChartMetric] = useState<'deals' | 'value'>('deals')
  const [activeEntityTab, setActiveEntityTab] = useState<'banks' | 'companies'>('banks')
  const [usageSummary, setUsageSummary] = useState<ReportUsageSummary | null>(null)
  const [showUsageHistory, setShowUsageHistory] = useState(false)

  const dropdownRef = useRef<HTMLDivElement>(null)

  const loadUsageSummary = async () => {
    try {
      const res = await fetch('/api/reports/usage')
      if (!res.ok) return
      const data = await res.json()
      setUsageSummary(data)
    } catch {
      // Non-critical admin telemetry
    }
  }

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsFirmDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    let active = true
    async function loadCatalog() {
      try {
        const res = await fetch('/api/reports/firms')
        if (!res.ok) throw new Error('No se pudo cargar el catálogo de firmas.')
        const data = await res.json()
        if (!active) return
        const groups: FirmGroupOption[] = data.firmGroups || []
        setFirmGroups(groups)
        setJurisdictions(data.jurisdictions || ['Toda Latinoamérica', 'México', 'Brasil', 'Chile', 'Colombia', 'Perú', 'Argentina'])
        if (Array.isArray(data.industries) && data.industries.length > 0) {
          setIndustries(data.industries)
        }

        // Pre-select a flagship multi-office firm (e.g. Cuatrecasas or DLA Piper or top multi-sede firm)
        const preferred =
          groups.find(g => g.baseName.toLowerCase().includes('cuatrecasas') && g.sedes.length >= 2) ||
          groups.find(g => g.baseName.toLowerCase().includes('dla piper') && g.sedes.length >= 2) ||
          groups.find(g => g.sedes.length >= 2 && g.totalDeals >= 30) ||
          groups[0] ||
          null

        if (preferred) {
          setSelectedFirm(preferred)
          setSelectedSedeIds([])
          setJurisdiction(preferred.primaryCountry || 'México')
        }
      } catch (err: any) {
        if (active) setError(err.message)
      } finally {
        if (active) setIsLoadingCatalog(false)
      }
    }
    loadCatalog()
    loadUsageSummary()
    return () => { active = false }
  }, [])

  const filteredFirms = useMemo(() => {
    const q = firmSearch.trim().toLowerCase()
    if (!q) return firmGroups.slice(0, 40)
    return firmGroups
      .filter(f =>
        f.baseName.toLowerCase().includes(q) ||
        f.sedes.some(s => s.name.toLowerCase().includes(q) || s.country.toLowerCase().includes(q))
      )
      .slice(0, 40)
  }, [firmGroups, firmSearch])

  const findMatchingJurisdiction = (country: string | null | undefined): string | null => {
    if (!country) return null
    const target = country.trim().toLowerCase()
    const exact = jurisdictions.find(j => j.toLowerCase() === target)
    return exact || null
  }

  const handleSelectFirm = (group: FirmGroupOption) => {
    setSelectedFirm(group)
    setSelectedSedeIds([]) // reset to all sedes consolidated
    setJurisdiction(findMatchingJurisdiction(group.primaryCountry) || group.primaryCountry || 'Toda Latinoamérica')
    setFirmSearch('')
    setIsFirmDropdownOpen(false)
  }

  const selectAllSedes = () => {
    setSelectedSedeIds([])
    if (selectedFirm) {
      const match = findMatchingJurisdiction(selectedFirm.primaryCountry)
      if (match) setJurisdiction(match)
    }
  }

  const toggleSede = (sedeId: string) => {
    const nextIds = selectedSedeIds.includes(sedeId)
      ? selectedSedeIds.filter(id => id !== sedeId)
      : [...selectedSedeIds, sedeId]
    setSelectedSedeIds(nextIds)

    if (selectedFirm) {
      if (nextIds.length === 1) {
        const sedeObj = selectedFirm.sedes.find(s => s.id === nextIds[0])
        const match = findMatchingJurisdiction(sedeObj?.country)
        if (match) setJurisdiction(match)
      } else if (nextIds.length === 0) {
        const match = findMatchingJurisdiction(selectedFirm.primaryCountry)
        if (match) setJurisdiction(match)
      }
    }
  }

  const sedeJurisdictionMismatch = useMemo(() => {
    if (!selectedFirm || selectedSedeIds.length === 0 || jurisdiction === 'Toda Latinoamérica') return null
    const chosenSedes = selectedFirm.sedes.filter(s => selectedSedeIds.includes(s.id))
    if (chosenSedes.length === 0) return null
    const anyMatches = chosenSedes.some(s => s.country.toLowerCase() === jurisdiction.toLowerCase())
    if (anyMatches) return null
    const primarySedeCountry = findMatchingJurisdiction(chosenSedes[0].country)
    return {
      sedeNames: chosenSedes.map(s => s.name).join(', '),
      sedeCountry: chosenSedes[0].country,
      suggestedJurisdiction: primarySedeCountry,
    }
  }, [selectedFirm, selectedSedeIds, jurisdiction, jurisdictions])

  const handleFormatChange = (fmt: 'full' | 'brief') => {
    setReportFormat(fmt)
    setPdfSections(fmt === 'brief' ? DEFAULT_BRIEF_SECTIONS : DEFAULT_FULL_SECTIONS)
  }

  const activePdfPageCount = 2 + Object.values(pdfSections).filter(Boolean).length

  const handleGenerateReport = async () => {
    if (!selectedFirm) return
    setIsGenerating(true)
    setError(null)
    try {
      const res = await fetch('/api/reports/intelligence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firmBaseName: selectedFirm.baseName,
          selectedFirmIds: selectedSedeIds,
          jurisdiction,
          coCountryFilter,
          industryFilter,
          periodPreset,
          dateStart: periodPreset === 'custom' ? customStart : undefined,
          dateEnd: periodPreset === 'custom' ? customEnd : undefined,
          serviceFilter,
          rankSortBy,
          reportFormat,
          includeAiInsights,
          customClientLabel,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al generar el reporte.')
      setReport(data)
      loadUsageSummary()
    } catch (err: any) {
      setError(err.message || 'Ocurrió un error al generar el reporte.')
    } finally {
      setIsGenerating(false)
    }
  }

  const activeTimeSeries = useMemo(() => {
    if (!report) return []
    const raw = activeChartHorizon === '6m'
      ? report.timeSeries.monthly6m
      : activeChartHorizon === '4s'
        ? report.timeSeries.semesters4
        : report.timeSeries.years3
    return raw.map(p => ({
      ...p,
      firmValM: Number((p.firmValue / 1e6).toFixed(1)),
      marketValM: Number((p.marketValue / 1e6).toFixed(1)),
      primeValM: Number((p.primeValue / 1e6).toFixed(1)),
      otherValM: Number((p.otherValue / 1e6).toFixed(1)),
    }))
  }, [report, activeChartHorizon])

  const top5ChartData = useMemo(() => {
    if (!report) return []
    const [y0, y1, y2] = report.meta.yearsLabel
    return report.topPrimeFirms.slice(0, 5).map(f => ({
      name: f.name.length > 18 ? `${f.name.slice(0, 16)}…` : f.name,
      [String(y2)]: Number((f.valuePrev2 / 1e6).toFixed(1)),
      [String(y1)]: Number((f.valuePrev1 / 1e6).toFixed(1)),
      [String(y0)]: Number((f.valueCurrent / 1e6).toFixed(1)),
    }))
  }, [report])

  const renderRankingTable = (rows: MultiYearRankRow[], extraRow?: MultiYearRankRow | null) => {
    if (!report) return null
    const [y0, y1, y2] = report.meta.yearsLabel
    const list = extraRow ? [...rows, extraRow] : rows
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <th className="py-2.5 px-3 text-left font-semibold">#</th>
              <th className="py-2.5 px-3 text-left font-semibold">Firma Legal</th>
              <th className="py-2.5 px-3 text-right font-semibold">Ops {y0}</th>
              <th className="py-2.5 px-3 text-right font-semibold">Monto {y0}</th>
              <th className="py-2.5 px-3 text-right font-semibold">Monto {y1}</th>
              <th className="py-2.5 px-3 text-right font-semibold">Rank {y1}</th>
              <th className="py-2.5 px-3 text-right font-semibold">Monto {y2}</th>
              <th className="py-2.5 px-3 text-right font-semibold">Rank {y2}</th>
              <th className="py-2.5 px-3 text-right font-semibold">YoY Ops</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {list.map((r, idx) => (
              <tr
                key={`${r.name}-${idx}`}
                className={`${
                  r.isTargetFirm
                    ? 'bg-brand/10 font-semibold text-foreground'
                    : 'hover:bg-muted/30'
                } ${extraRow && idx === rows.length ? 'border-t-2 border-dashed border-brand/50' : ''}`}
              >
                <td className="py-2.5 px-3 font-bold text-foreground">#{r.rankCurrent}</td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-2">
                    <span className={r.isTargetFirm ? 'font-bold text-brand' : 'font-medium text-foreground'}>
                      {r.name}
                    </span>
                    {r.isTargetFirm && (
                      <span className="inline-flex items-center rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                        CLIENTE
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-bold">{r.dealsCurrent}</td>
                <td className="py-2.5 px-3 text-right font-semibold">{fmtUsd(r.valueCurrent)}</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(r.valuePrev1)}</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">{r.rankPrev1 ? `#${r.rankPrev1}` : '—'}</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(r.valuePrev2)}</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">{r.rankPrev2 ? `#${r.rankPrev2}` : '—'}</td>
                <td className={`py-2.5 px-3 text-right font-semibold ${
                  r.growthDealsPct === null ? 'text-muted-foreground'
                  : r.growthDealsPct >= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}>
                  {fmtDelta(r.growthDealsPct)}
                </td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr className="bg-muted/50 font-extrabold border-t-2 border-border text-foreground">
                <td className="py-2.5 px-3">—</td>
                <td className="py-2.5 px-3">Totales Top {rows.length}</td>
                <td className="py-2.5 px-3 text-right">{rows.reduce((s, r) => s + r.dealsCurrent, 0)}</td>
                <td className="py-2.5 px-3 text-right">{fmtUsd(rows.reduce((s, r) => s + r.valueCurrent, 0))}</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(rows.reduce((s, r) => s + r.valuePrev1, 0))}</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">—</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(rows.reduce((s, r) => s + r.valuePrev2, 0))}</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">—</td>
                <td className="py-2.5 px-3 text-right text-muted-foreground">—</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Studio Configurator Card */}
      <div className="rounded-2xl bg-surface border border-border shadow-sm overflow-visible">
        <div className="bg-gradient-to-r from-[#0B1220] via-[#162238] to-[#1E293B] text-white p-5 sm:p-6 rounded-t-2xl">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#E05C50]/20 border border-[#E05C50]/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FCA5A5] mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                Ágora BI Studio · Reportes Vendibles a Firmas
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                Generador de Reportes Inteligentes 360° (PDF Ejecutivo)
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                Selecciona cualquier firma y sus sedes para generar un informe ejecutivo de 8 páginas con evolución 6M/4S/3A, matriz Prime vs. Emergentes, entidades financieras, radar White-Space y diagnóstico estratégico con IA.
              </p>
            </div>
            {report && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  onClick={() => printExecutiveReportPdf(report, pdfSections)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E05C50] hover:bg-[#c94b40] text-white px-4 py-2.5 text-sm font-bold shadow-lg shadow-[#E05C50]/25 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Descargar PDF Ejecutivo ({activePdfPageCount} págs)
                </button>
                <button
                  onClick={() => exportIntelligenceReportToExcel(report)}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white px-3.5 py-2.5 text-sm font-semibold transition-all cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Excel BI (10 hojas)
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {isLoadingCatalog ? (
            <div className="flex items-center justify-center py-8 gap-3 text-muted-foreground text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-brand" />
              Cargando catálogo de firmas y sedes desde Ágora...
            </div>
          ) : (
            <>
              {/* Row 1: Firm selector + Jurisdiction + Service */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Searchable Firm Selector */}
                <div className="md:col-span-5 relative" ref={dropdownRef}>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    1. Firma Legal Objetivo
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsFirmDropdownOpen(o => !o)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-left text-sm hover:border-brand/50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Building2 className="w-4 h-4 text-brand shrink-0" />
                      <div className="truncate">
                        <span className="font-semibold text-foreground">
                          {selectedFirm ? selectedFirm.baseName : 'Seleccionar firma...'}
                        </span>
                        {selectedFirm && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            ({selectedFirm.totalDeals} ops · {selectedFirm.sedes.length} {selectedFirm.sedes.length === 1 ? 'sede' : 'sedes'})
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                  </button>

                  {isFirmDropdownOpen && (
                    <div className="absolute z-40 mt-1.5 w-full rounded-xl bg-surface border border-border shadow-xl overflow-hidden">
                      <div className="p-2 border-b border-border bg-muted/30">
                        <div className="relative">
                          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={firmSearch}
                            onChange={(e) => setFirmSearch(e.target.value)}
                            placeholder="Buscar firma (ej. Cuatrecasas, Ritch Mueller, DLA...)"
                            autoFocus
                            className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
                          />
                        </div>
                      </div>
                      <div className="max-h-64 overflow-y-auto divide-y divide-border/40">
                        {filteredFirms.map(group => {
                          const isSelected = selectedFirm?.baseName === group.baseName
                          return (
                            <button
                              key={group.baseName}
                              type="button"
                              onClick={() => handleSelectFirm(group)}
                              className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-brand/5 transition-colors ${
                                isSelected ? 'bg-brand/10' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-foreground truncate">{group.baseName}</div>
                                <div className="text-xs text-muted-foreground truncate">
                                  {group.primaryCountry} · {group.sedes.length} {group.sedes.length === 1 ? 'sede' : 'sedes'}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                                  {group.totalDeals} ops
                                </span>
                                {isSelected && <Check className="w-4 h-4 text-brand" />}
                              </div>
                            </button>
                          )
                        })}
                        {filteredFirms.length === 0 && (
                          <div className="p-4 text-center text-xs text-muted-foreground">
                            No se encontraron firmas con &quot;{firmSearch}&quot;
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Benchmark Jurisdiction */}
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    2. Mercado / Jurisdicción Benchmark
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-brand absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={jurisdiction}
                      onChange={(e) => setJurisdiction(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background pl-10 pr-4 py-2.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand/40"
                    >
                      {jurisdictions.map(j => (
                        <option key={j} value={j}>{j}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Transactional Area Filter */}
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    3. Área Transaccional
                  </label>
                  <div className="relative">
                    <Layers className="w-4 h-4 text-brand absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={serviceFilter}
                      onChange={(e) => setServiceFilter(e.target.value as ReportServiceFilter)}
                      className="w-full rounded-xl border border-border bg-background pl-10 pr-4 py-2.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand/40"
                    >
                      {SERVICE_OPTIONS.map(s => (
                        <option key={s} value={s}>{s === 'Todas' ? 'Consolidado (3 Áreas Transaccionales)' : s}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Multi-Sede Selector (when firm has multiple offices) */}
              {selectedFirm && selectedFirm.sedes.length > 1 && (
                <div className="rounded-xl bg-muted/30 border border-border/80 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-brand" />
                      Sedes de {selectedFirm.baseName} ({selectedSedeIds.length === 0 ? 'Todas consolidadas' : `${selectedSedeIds.length} seleccionada(s)`})
                    </span>
                    {selectedSedeIds.length > 0 && (
                      <button
                        type="button"
                        onClick={selectAllSedes}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Seleccionar todas (Consolidado)
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={selectAllSedes}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                        selectedSedeIds.length === 0
                          ? 'bg-brand text-white border-brand shadow-sm'
                          : 'bg-background text-foreground/80 border-border hover:border-brand/50'
                      }`}
                    >
                      Todas las sedes ({selectedFirm.totalDeals})
                    </button>
                    {selectedFirm.sedes.map(s => {
                      const active = selectedSedeIds.includes(s.id)
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleSede(s.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${
                            active
                              ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-sm'
                              : 'bg-background text-foreground/80 border-border hover:border-brand/50'
                          }`}
                        >
                          {s.sede} <span className="opacity-70">({s.dealsCount})</span>
                        </button>
                      )
                    })}
                  </div>
                  {sedeJurisdictionMismatch && (
                    <div className="mt-3 rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Seleccionaste <strong>{sedeJurisdictionMismatch.sedeNames}</strong> ({sedeJurisdictionMismatch.sedeCountry}), pero el mercado benchmark es <strong>{jurisdiction}</strong>. Solo se contabilizarán operaciones cross-border de esa sede en {jurisdiction}.
                        </span>
                      </div>
                      {sedeJurisdictionMismatch.suggestedJurisdiction && (
                        <button
                          type="button"
                          onClick={() => setJurisdiction(sedeJurisdictionMismatch.suggestedJurisdiction!)}
                          className="shrink-0 rounded-md bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 font-semibold transition-colors cursor-pointer"
                        >
                          Ajustar mercado a {sedeJurisdictionMismatch.suggestedJurisdiction}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Row 1.5: Customización BI (Industria, Corredor Co-Jurisdicción, Orden y Cadencia — GRSoluciones) */}
              <div className="rounded-xl bg-muted/25 border border-border/80 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                      Industria (Opcional)
                    </label>
                    <select
                      value={industryFilter}
                      onChange={(e) => setIndustryFilter(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand/40"
                    >
                      {industries.map(ind => (
                        <option key={ind} value={ind}>{ind === 'Todas' ? 'Todas las Industrias' : ind}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                      Corredor / País Origen (Opcional)
                    </label>
                    <select
                      value={coCountryFilter}
                      onChange={(e) => setCoCountryFilter(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-brand/40"
                    >
                      <option value="Todos">Todos los corredores</option>
                      {jurisdictions.filter(j => j !== 'Toda Latinoamérica' && j !== jurisdiction).map(j => (
                        <option key={j} value={j}>{j} ↔ {jurisdiction}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                      Ordenar Rankings por
                    </label>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-0.5">
                      <button
                        type="button"
                        onClick={() => setRankSortBy('deals')}
                        className={`py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                          rankSortBy === 'deals' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                        }`}
                      >
                        Volumen (Ops)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRankSortBy('value')}
                        className={`py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                          rankSortBy === 'value' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                        }`}
                      >
                        Monto (USD)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                      Formato de Entrega (Cadencia)
                    </label>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-0.5">
                      <button
                        type="button"
                        onClick={() => handleFormatChange('full')}
                        className={`py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                          reportFormat === 'full' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-muted-foreground'
                        }`}
                      >
                        Semestral / Anual
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFormatChange('brief')}
                        className={`py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                          reportFormat === 'brief' ? 'bg-[#0F172A] text-white shadow-sm' : 'text-muted-foreground'
                        }`}
                      >
                        Mensual / Trim.
                      </button>
                    </div>
                  </div>
                </div>

                {/* Customizar Secciones del PDF */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-border/60 text-xs">
                  <span className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">
                    Customizar Secciones PDF ({activePdfPageCount} págs):
                  </span>
                  {([
                    { key: 'evolution', label: 'Evolución 6M/4S/3A' },
                    { key: 'primeMatrix', label: 'Matriz Prime & Top 10' },
                    { key: 'serviceAndSedes', label: 'Mix Área, Sedes & Emergentes' },
                    { key: 'industries', label: 'Industrias & White-Space' },
                    { key: 'entities', label: 'Bancos & Empresas' },
                    { key: 'talentAndDeals', label: 'Socios & Casos Emblemáticos' },
                  ] as const).map(sec => (
                    <label key={sec.key} className="inline-flex items-center gap-1.5 cursor-pointer select-none text-foreground/85 font-medium">
                      <input
                        type="checkbox"
                        checked={pdfSections[sec.key]}
                        onChange={(e) => setPdfSections(prev => ({ ...prev, [sec.key]: e.target.checked }))}
                        className="rounded border-border text-brand focus:ring-brand"
                      />
                      {sec.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Row 2: Period Presets + Custom label + AI toggle + Generate CTA */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                <div className="lg:col-span-6">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    4. Horizonte de Reporte
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PERIOD_OPTIONS.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPeriodPreset(p.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                          periodPreset === p.id
                            ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-sm'
                            : 'bg-background text-foreground/80 border-border hover:border-brand/50'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  {periodPreset === 'custom' && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground shrink-0" />
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                      <span className="text-xs text-muted-foreground">a</span>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="lg:col-span-3">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Destinatario Portada (Opcional)
                  </label>
                  <input
                    type="text"
                    value={customClientLabel}
                    onChange={(e) => setCustomClientLabel(e.target.value)}
                    placeholder="Ej. Comité de Socios Q4"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/40"
                  />
                </div>

                <div className="lg:col-span-3 flex flex-col gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeAiInsights}
                      onChange={(e) => setIncludeAiInsights(e.target.checked)}
                      className="rounded border-border text-brand focus:ring-brand"
                    />
                    Incluir Narrativa Estratégica IA
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateReport}
                    disabled={isGenerating || !selectedFirm}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand hover:bg-brand-hover disabled:opacity-50 text-white px-5 py-2.5 text-sm font-bold shadow-md transition-all cursor-pointer"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Analizando 360°...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Generar Reporte 360°
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-700 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Admin-Only AI Token & Cost Observability Bar */}
          {usageSummary && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/40 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    <Cpu className="w-3 h-3 text-[#FCA5A5]" />
                    Consumo IA · Solo Admin
                  </span>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <span>Mes actual:</span>
                    <strong className="text-foreground">{usageSummary.month.reportsCount}</strong>
                    <span>{usageSummary.month.reportsCount === 1 ? 'reporte' : 'reportes'}</span>
                    <span className="text-border">·</span>
                    <strong className="text-foreground">{fmtInt(usageSummary.month.totalTokens)}</strong>
                    <span>tokens</span>
                    <span className="text-border">·</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">{fmtCostUsd(usageSummary.month.estimatedCostUsd)}</strong>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 text-muted-foreground border-l border-border pl-4">
                    <span>Histórico:</span>
                    <strong className="text-foreground">{usageSummary.allTime.reportsCount}</strong>
                    <span>rep.</span>
                    <span className="text-border">·</span>
                    <strong className="text-foreground">{fmtInt(usageSummary.allTime.totalTokens)}</strong>
                    <span>tokens</span>
                    <span className="text-border">·</span>
                    <strong className="text-foreground">{fmtCostUsd(usageSummary.allTime.estimatedCostUsd)}</strong>
                  </div>
                </div>
                {usageSummary.recent.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowUsageHistory(v => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    {showUsageHistory ? 'Ocultar historial' : `Ver últimos ${usageSummary.recent.length} reportes`}
                    {showUsageHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                )}
              </div>

              {showUsageHistory && usageSummary.recent.length > 0 && (
                <div className="mt-3 pt-3 border-t border-border/70 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                        <th className="py-1.5 pr-3 text-left font-semibold">Fecha</th>
                        <th className="py-1.5 px-2 text-left font-semibold">Firma / Mercado</th>
                        <th className="py-1.5 px-2 text-left font-semibold">Modelo</th>
                        <th className="py-1.5 px-2 text-right font-semibold">Entrada</th>
                        <th className="py-1.5 px-2 text-right font-semibold">Salida</th>
                        <th className="py-1.5 px-2 text-right font-semibold">Total Tokens</th>
                        <th className="py-1.5 px-2 text-right font-semibold">Costo Est.</th>
                        <th className="py-1.5 px-2 text-right font-semibold">Tiempo</th>
                        <th className="py-1.5 pl-2 text-left font-semibold">Generado por</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {usageSummary.recent.map(log => (
                        <tr key={log.id} className="hover:bg-muted/30">
                          <td className="py-1.5 pr-3 whitespace-nowrap text-muted-foreground">
                            {new Date(log.createdAt).toLocaleString('es-ES', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-1.5 px-2">
                            <span className="font-semibold text-foreground">{log.firmName}</span>
                            <span className="text-muted-foreground"> · {log.jurisdiction}</span>
                          </td>
                          <td className="py-1.5 px-2 font-mono text-[11px] text-foreground">{log.model}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-muted-foreground">{fmtInt(log.inputTokens)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-muted-foreground">{fmtInt(log.outputTokens)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums font-semibold text-foreground">{fmtInt(log.totalTokens)}</td>
                          <td className="py-1.5 px-2 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                            {fmtCostUsd(log.estimatedCostUsd)}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums text-muted-foreground">
                            {log.durationMs > 0 ? `${(log.durationMs / 1000).toFixed(1)}s` : '—'}
                          </td>
                          <td className="py-1.5 pl-2 text-muted-foreground truncate max-w-[160px]" title={log.userEmail || ''}>
                            {log.userEmail || 'Admin'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Empty state before generation */}
      {!report && !isGenerating && (
        <div className="rounded-2xl border border-dashed border-border bg-surface/60 p-10 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-brand/10 flex items-center justify-center text-brand mb-4">
            <FileText className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-foreground">
            Listo para generar tu propuesta de Reporte Inteligente 360°
          </h3>
          <p className="text-sm text-muted-foreground max-w-xl mx-auto mt-1.5">
            Selecciona una firma arriba (ya preseleccionamos <strong className="text-foreground">{selectedFirm?.baseName || 'una firma líder'}</strong> para demostración) y haz clic en <strong className="text-brand">Generar Reporte 360°</strong> para visualizar el dashboard completo y descargarlo en PDF ejecutivo de 8 páginas o Excel BI de 9 hojas.
          </p>
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-3xl mx-auto text-left">
            {[
              { icon: Award, title: 'Prime vs. Emergentes', desc: 'Matriz KPI Top 10 y ranking multi-año' },
              { icon: TrendingUp, title: '6M · 4 Semestres · 3A', desc: 'Evolución gráfica y numérica completa' },
              { icon: Target, title: 'Radar White-Space', desc: 'Sectores y bancos donde aún no participan' },
              { icon: Compass, title: '360° Interno', desc: 'Socios líderes, corredores y co-asesores' },
            ].map((item, i) => (
              <div key={i} className="rounded-xl bg-background border border-border p-3">
                <item.icon className="w-4 h-4 text-brand mb-1.5" />
                <div className="text-xs font-bold text-foreground">{item.title}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LIVE 360° EXECUTIVE REPORT PREVIEW */}
      {report && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-500">
          {/* 1. Executive Hero Scorecard Banner */}
          <div className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#132036] to-[#1E293B] text-white p-6 sm:p-8 shadow-lg border border-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="rounded-full bg-[#E05C50] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                    {report.scorecard.tierLabel}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                    {report.meta.jurisdiction} · {report.meta.periodLabel}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-200">
                    {report.meta.serviceFilter === 'Todas' ? '3 Áreas: M&A · Financiamientos · Emisiones' : `Área: ${report.meta.serviceFilter}`}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-mono text-slate-300">
                    {report.meta.reportId}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {report.meta.allSedesIncluded
                    ? report.meta.firmBaseName
                    : (report.meta.selectedSedesLabels.length === 1
                      ? report.meta.selectedSedesLabels[0]
                      : `${report.meta.firmBaseName} (${report.meta.selectedSedesLabels.length} sedes)`)}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  Sedes: {report.meta.allSedesIncluded ? `Todas consolidadas (${report.meta.selectedSedesLabels.length})` : report.meta.selectedSedesLabels.join(' · ')}
                  {' · '}Destinatario: {report.meta.customClientLabel}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => printExecutiveReportPdf(report, pdfSections)}
                  className="inline-flex items-center gap-2 rounded-xl bg-white text-[#0B1220] hover:bg-slate-100 px-4 py-2 text-xs font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#E05C50]" />
                  Exportar PDF ({activePdfPageCount} págs)
                </button>
              </div>
            </div>

            {/* 6 KPI Tiles */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-5">
              {[
                { lbl: `Ops (${report.meta.serviceFilter === 'Todas' ? '3 Áreas' : report.meta.serviceFilter})`, val: String(report.scorecard.firmDeals), sub: `Cuota ${report.scorecard.marketShareDealsPct}% (Mkt: ${report.scorecard.marketDeals})`, accent: true },
                { lbl: 'Monto Divulgado', val: fmtUsd(report.scorecard.firmValue), sub: `${report.scorecard.marketShareValuePct}% de ${fmtUsd(report.scorecard.marketValue)}` },
                { lbl: 'Ranking Consolidado', val: report.scorecard.rankByDeals ? `#${report.scorecard.rankByDeals}` : '—', sub: `Monto: ${report.scorecard.rankByValue ? `#${report.scorecard.rankByValue}` : '—'} · YoY ${fmtDelta(report.scorecard.yoyDealsDeltaPct)}` },
                { lbl: 'Ticket Promedio', val: fmtUsd(report.scorecard.firmAvgTicket), sub: `Mercado: ${fmtUsd(report.scorecard.marketAvgTicket)}` },
                { lbl: 'Cross-Border', val: `${report.scorecard.firmCrossBorderPct}%`, sub: `${report.scorecard.firmCrossBorderDeals} ops multijurisdicción` },
                {
                  lbl: `Histórico ${report.scorecard.historicalStartYear && report.scorecard.historicalEndYear ? `${report.scorecard.historicalStartYear}–${report.scorecard.historicalEndYear}` : 'Ágora'}`,
                  val: `${report.scorecard.totalHistoricalFirmDeals}`,
                  sub: `${report.scorecard.firmPublicDeals} div. · ${report.scorecard.firmConfidentialDeals} conf.`,
                },
              ].map((k, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-3.5 border ${
                    k.accent
                      ? 'bg-[#E05C50]/20 border-[#E05C50]/50'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">{k.lbl}</div>
                  <div className="text-xl font-extrabold text-white mt-1">{k.val}</div>
                  <div className="text-[11px] text-slate-300 mt-0.5 truncate">{k.sub}</div>
                </div>
              ))}
            </div>

            {/* Per-Area Breakdown Strip: Monto Acumulado · Posición Ranking · Ticket Promedio */}
            <div className="mt-5 pt-4 border-t border-white/10">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2.5">
                Desglose por Área Transaccional — Monto Acumulado · Posición en Ranking · Ticket Promedio
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {report.serviceMix.map(s => (
                  <div key={s.service} className="rounded-xl bg-white/[0.06] border border-white/10 border-t-2 border-t-[#E05C50] p-3.5">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-sm font-bold text-white">{s.service}</span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                        {s.firmDeals} ops ({s.firmMarketShareDealsPct}%)
                      </span>
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">Monto Acumulado</span>
                        <span className="font-bold text-white">{fmtUsd(s.firmValue)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">Posición en Área</span>
                        <span className="font-bold text-[#FCA5A5]">
                          {s.firmRankByDeals ? `#${s.firmRankByDeals} Vol` : '—'} · {s.firmRankByValue ? `#${s.firmRankByValue} Val` : '—'}
                          <span className="font-normal text-slate-400"> (de {s.activeFirmsInService})</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-300">Ticket Promedio</span>
                        <span className="font-semibold text-white">
                          {fmtUsd(s.firmAvgTicket)} <span className="text-slate-400 font-normal">(Mkt {fmtUsd(s.marketAvgTicket)})</span>
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 pt-0.5">
                        {s.firmPublicDeals} con monto divulgado · {s.firmConfidentialDeals} confidenciales
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 2. AI Strategic Executive Advisory Brief */}
          <div className="rounded-2xl bg-surface border border-border shadow-sm p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-brand" />
                Diagnóstico Estratégico &amp; Recomendaciones de Business Development
              </h3>
              <span className="rounded-full bg-brand/10 text-brand px-2.5 py-0.5 text-[11px] font-bold">
                {report.aiInsights.source === 'openai'
                  ? `Generado por Ágora IA (${report.aiInsights.modelUsed || 'GPT-6'})`
                  : 'Síntesis Determinística BI'}
              </span>
            </div>

            {/* Admin-Only Per-Report AI Token & Cost Telemetry Card */}
            {report.aiInsights.telemetry && (
              <div className="rounded-xl bg-[#0F172A] text-slate-100 border border-slate-700/80 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/10">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Cpu className="w-3.5 h-3.5 text-[#FCA5A5]" />
                    <span>Telemetría IA de Este Reporte</span>
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] text-slate-200">
                      {report.aiInsights.telemetry.model}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                    <EyeOff className="w-3 h-3" />
                    Solo visible para equipo Admin · No aparece en el PDF ni Excel del cliente
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Tokens Entrada</div>
                    <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                      {fmtInt(report.aiInsights.telemetry.inputTokens)}
                    </div>
                    {report.aiInsights.telemetry.cachedInputTokens > 0 && (
                      <div className="text-[10px] text-sky-300">
                        {fmtInt(report.aiInsights.telemetry.cachedInputTokens)} en caché
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Tokens Salida</div>
                    <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                      {fmtInt(report.aiInsights.telemetry.outputTokens)}
                    </div>
                    {report.aiInsights.telemetry.reasoningTokens > 0 && (
                      <div className="text-[10px] text-slate-400">
                        {fmtInt(report.aiInsights.telemetry.reasoningTokens)} raz. · {fmtInt(report.aiInsights.telemetry.textTokens)} txt
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Total Tokens</div>
                    <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                      {fmtInt(report.aiInsights.telemetry.totalTokens)}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate" title={report.aiInsights.telemetry.ratesLabel}>
                      {report.aiInsights.telemetry.ratesLabel}
                    </div>
                  </div>
                  <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                      <DollarSign className="w-3 h-3" /> Costo Estimado
                    </div>
                    <div className="text-sm font-extrabold text-emerald-300 tabular-nums mt-0.5">
                      {fmtCostUsd(report.aiInsights.telemetry.estimatedCostUsd)}
                    </div>
                    <div className="text-[10px] text-emerald-200/75">
                      In ${report.aiInsights.telemetry.inputCostUsd.toFixed(4)} · Out ${report.aiInsights.telemetry.outputCostUsd.toFixed(4)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/5 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Tiempo IA
                    </div>
                    <div className="text-sm font-bold text-white tabular-nums mt-0.5">
                      {report.aiInsights.telemetry.durationMs > 0
                        ? `${(report.aiInsights.telemetry.durationMs / 1000).toFixed(2)}s`
                        : '0.00s'}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {report.aiInsights.source === 'openai' ? 'OpenAI API' : 'Sin llamada LLM'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-muted/40 border-l-4 border-brand px-4 py-3 text-sm font-bold text-foreground">
              {report.aiInsights.headline}
            </div>

            <div className="space-y-2.5 text-sm text-foreground/85 leading-relaxed">
              {report.aiInsights.resumenEjecutivo.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-0.5 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Fortalezas Competitivas Comprobadas
                </h4>
                <p className="text-[11px] text-muted-foreground mb-2.5">Respaldadas por operaciones verificadas de Ágora.</p>
                <ul className="space-y-2 text-sm text-foreground/85 list-disc pl-4">
                  {report.aiInsights.fortalezasCompetitivas.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
              <div className="rounded-xl bg-amber-500/5 border border-amber-500/25 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-0.5 flex items-center gap-1.5">
                  <Target className="w-4 h-4" />
                  Oportunidades Comerciales (White-Space BD)
                </h4>
                <p className="text-[11px] text-muted-foreground mb-2.5">Recomendación estratégica IA basada en huecos de cobertura en {report.meta.serviceFilter === 'Todas' ? 'las 3 áreas transaccionales' : report.meta.serviceFilter}.</p>
                <ul className="space-y-2 text-sm text-foreground/85 list-disc pl-4">
                  {report.aiInsights.oportunidadesComerciales.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-muted/30 border border-border p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Posicionamiento Competitivo</div>
                <div className="text-[11px] text-muted-foreground mb-1.5">Contraste consolidado (3 áreas) y por área específica.</div>
                <p className="text-sm text-foreground/85">{report.aiInsights.posicionamientoCompetitivo}</p>
              </div>
              <div className="rounded-xl bg-muted/30 border border-border p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Hoja de Ruta — Próximo Trimestre</div>
                <div className="text-[11px] text-muted-foreground mb-1.5">Recomendación estratégica IA sugerida para Business Development.</div>
                <p className="text-sm text-foreground/85">{report.aiInsights.perspectivaProximoTrimestre}</p>
              </div>
            </div>
          </div>

          {/* 3. Multi-Horizon Evolution (6M / 4 Semesters / 3 Years — Firma vs Mercado & Prime vs Otras) */}
          <div className="rounded-2xl bg-surface border border-border shadow-sm p-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-5">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-brand" />
                  Evolución Multi-Horizonte ({chartComparison === 'firmVsMarket' ? `Mercado vs. ${report.meta.firmBaseName}` : 'Firmas Prime Top 10 vs. Otras Firmas'})
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Alterna entre 6 Meses, 4 Semestres y 3 Años — en Cantidad de Operaciones o Monto Divulgado (USD Millones).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl bg-muted p-1">
                  <button type="button" onClick={() => setChartComparison('firmVsMarket')} className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${chartComparison === 'firmVsMarket' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
                    Firma vs. Mercado
                  </button>
                  <button type="button" onClick={() => setChartComparison('primeVsOther')} className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${chartComparison === 'primeVsOther' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
                    Prime vs. Otras
                  </button>
                </div>
                <div className="inline-flex rounded-xl bg-muted p-1">
                  <button type="button" onClick={() => setChartMetric('deals')} className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${chartMetric === 'deals' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
                    Ops
                  </button>
                  <button type="button" onClick={() => setChartMetric('value')} className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${chartMetric === 'value' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
                    Monto (USD M)
                  </button>
                </div>
                <div className="inline-flex rounded-xl bg-muted p-1">
                  {([
                    { id: '6m', label: '6 Meses' },
                    { id: '4s', label: '4 Semestres' },
                    { id: '3y', label: '3 Años' },
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveChartHorizon(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        activeChartHorizon === tab.id
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activeTimeSeries} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={chartMetric === 'value' ? (v) => `$${v}M` : undefined} />
                  <Tooltip formatter={chartMetric === 'value' ? (v: any) => `$${Number(v).toLocaleString()}M USD` : undefined} />
                  <Legend />
                  {chartComparison === 'firmVsMarket' ? (
                    <>
                      <Bar dataKey={chartMetric === 'deals' ? 'marketDeals' : 'marketValM'} name={chartMetric === 'deals' ? 'Operaciones Mercado' : 'Monto Mercado (USD M)'} fill="#94A3B8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey={chartMetric === 'deals' ? 'firmDeals' : 'firmValM'} name={chartMetric === 'deals' ? `Operaciones ${report.meta.firmBaseName}` : `Monto ${report.meta.firmBaseName} (USD M)`} fill="#E05C50" radius={[6, 6, 0, 0]} />
                    </>
                  ) : (
                    <>
                      <Bar dataKey={chartMetric === 'deals' ? 'primeDeals' : 'primeValM'} name={chartMetric === 'deals' ? 'Firmas Prime Top 10 (Ops)' : 'Firmas Prime Top 10 (USD M)'} fill="#1E3A5F" radius={[6, 6, 0, 0]} />
                      <Bar dataKey={chartMetric === 'deals' ? 'otherDeals' : 'otherValM'} name={chartMetric === 'deals' ? 'Otras Firmas (Ops)' : 'Otras Firmas (USD M)'} fill="#94A3B8" radius={[6, 6, 0, 0]} />
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4. KPI Matrix (Prime Top 10 vs Otras Firmas) + Top 10 Prime Table & Top 5 YoY Chart */}
          <div className="rounded-2xl bg-surface border border-border shadow-sm p-6 space-y-6">
            <div>
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Award className="w-5 h-5 text-brand" />
                Matriz de KPIs: Firmas Prime (Top 10) vs. Otras Firmas &amp; Entidades Financieras
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Concentración competitiva por área transaccional (M&amp;A, Financiamientos y Emisiones) en {report.meta.jurisdiction}.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#0F172A] text-white text-xs">
                    <th className="py-2.5 px-3 text-left rounded-tl-lg">Área Transaccional</th>
                    <th className="py-2.5 px-3 text-right">Prime Ops</th>
                    <th className="py-2.5 px-3 text-right">Prime Monto</th>
                    <th className="py-2.5 px-3 text-right">Otras Ops</th>
                    <th className="py-2.5 px-3 text-right">Otras Monto</th>
                    <th className="py-2.5 px-3 text-right">Ent. Fin. Prime Ops</th>
                    <th className="py-2.5 px-3 text-right">Ent. Fin. Prime Monto</th>
                    <th className="py-2.5 px-3 text-right">Ent. Fin. Otras Ops</th>
                    <th className="py-2.5 px-3 text-right">Ent. Fin. Otras Monto</th>
                    <th className="py-2.5 px-3 text-right rounded-tr-lg">Conc. Prime</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {report.kpiMatrix.map((row, idx) => (
                    <tr key={row.segment} className={idx === 0 ? 'bg-muted/40 font-bold' : 'hover:bg-muted/20'}>
                      <td className="py-2.5 px-3 font-semibold">{row.segment}</td>
                      <td className="py-2.5 px-3 text-right">{row.primeDeals}</td>
                      <td className="py-2.5 px-3 text-right">{fmtUsd(row.primeValue)}</td>
                      <td className="py-2.5 px-3 text-right">{row.otherDeals}</td>
                      <td className="py-2.5 px-3 text-right">{fmtUsd(row.otherValue)}</td>
                      <td className="py-2.5 px-3 text-right">{row.finPrimeDeals}</td>
                      <td className="py-2.5 px-3 text-right">{fmtUsd(row.finPrimeValue)}</td>
                      <td className="py-2.5 px-3 text-right text-muted-foreground">{row.finOtherDeals}</td>
                      <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(row.finOtherValue)}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-brand">{row.primeConcentrationPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2">
              <h4 className="text-sm font-bold text-foreground mb-0.5">
                Ranking Top 10 Firmas Prime — {report.meta.serviceFilter === 'Todas' ? 'Consolidado (3 Áreas Transaccionales)' : `Área: ${report.meta.serviceFilter}`} ({report.meta.yearsLabel.join(' · ')})
              </h4>
              <p className="text-xs text-muted-foreground mb-3">
                Resume {report.meta.serviceFilter === 'Todas' ? 'las 3 áreas transaccionales combinadas (M&A, Financiamientos y Emisiones)' : `el área de ${report.meta.serviceFilter}`} en {report.meta.jurisdiction}. El desglose individual por área se muestra arriba y en la sección siguiente.
              </p>
              {renderRankingTable(report.topPrimeFirms, report.targetFirmRowIfOutsideTop10)}
            </div>

            {top5ChartData.length > 0 && (
              <div className="pt-2">
                <h4 className="text-sm font-bold text-foreground mb-3">
                  Montos Transados Top 5 Firmas Prime (USD Millones · 3 Años)
                </h4>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top5ChartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}M`} />
                      <Tooltip formatter={(val: any) => `$${Number(val).toLocaleString()}M USD`} />
                      <Legend />
                      <Bar dataKey={String(report.meta.yearsLabel[2])} fill="#94A3B8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey={String(report.meta.yearsLabel[1])} fill="#1E3A5F" radius={[4, 4, 0, 0]} />
                      <Bar dataKey={String(report.meta.yearsLabel[0])} fill="#E05C50" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* 5. Service Mix + Sede Breakdown + Emerging Firms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-surface border border-border shadow-sm p-6">
              <h3 className="text-base font-bold text-foreground mb-4 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-brand" />
                Mix por Área Transaccional (Firma vs. Mercado)
              </h3>
              <div className="space-y-4">
                {report.serviceMix.map(s => (
                  <div key={s.service} className="rounded-xl border border-border p-4 bg-background/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="font-bold text-foreground">{s.service}</span>
                      <span className="text-xs font-bold text-brand">
                        {s.firmDeals} ops ({s.firmPublicDeals} div. / {s.firmConfidentialDeals} conf.) · {fmtUsd(s.firmValue)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-muted-foreground mb-2">
                      <div>
                        Posición: <strong className="text-foreground">{s.firmRankByDeals ? `#${s.firmRankByDeals} Vol` : '—'} / {s.firmRankByValue ? `#${s.firmRankByValue} Val` : '—'}</strong>
                        <span className="text-[11px]"> (de {s.activeFirmsInService})</span>
                      </div>
                      <div>
                        Ticket Firma: <strong className="text-foreground">{fmtUsd(s.firmAvgTicket)}</strong>
                      </div>
                      <div>
                        Ticket Mkt: <strong className="text-foreground">{fmtUsd(s.marketAvgTicket)}</strong>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs text-muted-foreground mb-2">
                      <div>Mix Firma: <strong className="text-foreground">{s.firmMixPct}%</strong></div>
                      <div>Mix Mercado: <strong className="text-foreground">{s.marketMixPct}%</strong> (Cuota Vol: <strong className="text-foreground">{s.firmMarketShareDealsPct}%</strong>)</div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-brand rounded-full" style={{ width: `${Math.min(s.firmMixPct, 100)}%` }} />
                    </div>
                    {s.topCompetitors.length > 0 && (
                      <div className="mt-2 text-[11px] text-muted-foreground">
                        Top rivales: {s.topCompetitors.slice(0, 3).map(c => `${c.name} (${c.deals})`).join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-surface border border-border shadow-sm p-6">
              <h3 className="text-base font-bold text-foreground mb-1 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-brand" />
                Desempeño por Sede / Oficina en {report.meta.jurisdiction}
              </h3>
              <p className="text-xs text-muted-foreground mb-4">
                Operaciones de la(s) sede(s) seleccionada(s) contabilizadas dentro del mercado benchmark de {report.meta.jurisdiction}.
              </p>
              {report.sedeBreakdown.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                        <th className="py-2 text-left">Sede</th>
                        <th className="py-2 text-right">Ops</th>
                        <th className="py-2 text-right">Monto</th>
                        <th className="py-2 text-left pl-3">Área / Sector Líder</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {report.sedeBreakdown.map(s => (
                        <tr key={s.id}>
                          <td className="py-2.5 font-semibold text-foreground">
                            {s.sede}
                            <div className="text-[11px] font-normal text-muted-foreground">{s.country}</div>
                          </td>
                          <td className="py-2.5 text-right font-bold">{s.deals}</td>
                          <td className="py-2.5 text-right font-semibold">{fmtUsd(s.value)}</td>
                          <td className="py-2.5 pl-3 text-xs">
                            <span className="inline-block rounded bg-muted px-1.5 py-0.5 font-semibold mr-1">{s.topService}</span>
                            <span className="text-muted-foreground">{s.topIndustry}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Sin operaciones registradas para las sedes seleccionadas en este periodo.</p>
              )}
            </div>
          </div>

          {/* Emerging Firms Table */}
          {report.emergingFirms.length > 0 && (
            <div className="rounded-2xl bg-surface border border-border shadow-sm p-6">
              <h3 className="text-base font-bold text-foreground mb-3">
                Firmas Emergentes y Desafiantes (#11–#20 en {report.meta.jurisdiction})
              </h3>
              {renderRankingTable(report.emergingFirms)}
            </div>
          )}

          {/* 6. Industries + White-Space Radar */}
          <div className="rounded-2xl bg-surface border border-border shadow-sm p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                <Target className="w-5 h-5 text-brand" />
                Dinamismo Sectorial (Top 10 Industrias) &amp; Radar White-Space
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Compara el volumen de cada industria en {report.meta.jurisdiction} contra la cuota actual de {report.meta.firmBaseName}.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 px-3 text-left">#</th>
                    <th className="py-2.5 px-3 text-left">Industria</th>
                    <th className="py-2.5 px-3 text-right">Ops Mkt</th>
                    <th className="py-2.5 px-3 text-right">Monto {report.meta.yearsLabel[0]}</th>
                    <th className="py-2.5 px-3 text-right">1er Sem. {report.meta.yearsLabel[0]}</th>
                    <th className="py-2.5 px-3 text-right">Monto {report.meta.yearsLabel[1]}</th>
                    <th className="py-2.5 px-3 text-right">Ops Firma</th>
                    <th className="py-2.5 px-3 text-right">Cuota Firma</th>
                    <th className="py-2.5 px-3 text-left">Estatus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {report.topIndustries.map(ind => (
                    <tr key={ind.name} className="hover:bg-muted/20">
                      <td className="py-2.5 px-3 font-bold">#{ind.rankCurrent}</td>
                      <td className="py-2.5 px-3 font-semibold">{ind.name}</td>
                      <td className="py-2.5 px-3 text-right">{ind.dealsCurrent}</td>
                      <td className="py-2.5 px-3 text-right font-semibold">{fmtUsd(ind.valueCurrent)}</td>
                      <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(ind.currentH1Value)}</td>
                      <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(ind.valuePrev1)}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{ind.firmDealsInItem || 0}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{ind.firmSharePct || 0}%</td>
                      <td className="py-2.5 px-3">
                        {(ind.firmDealsInItem || 0) > 0 ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/10 text-emerald-700 px-2 py-0.5 text-xs font-semibold">
                            Presencia Activa
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-amber-500/15 text-amber-800 px-2 py-0.5 text-xs font-semibold">
                            ★ White-Space
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {report.whiteSpaceIndustries.length > 0 && (
              <div className="rounded-xl bg-amber-500/5 border border-amber-500/25 p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-800 mb-3">
                  ★ Sectores White-Space Prioritarios (Alta Actividad · 0% Cobertura Actual de {report.meta.firmBaseName})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {report.whiteSpaceIndustries.map(w => (
                    <div key={w.name} className="rounded-lg bg-background border border-amber-300/60 p-3">
                      <div className="font-bold text-sm text-foreground">{w.name}</div>
                      <div className="text-xs text-muted-foreground mt-1">
                        <strong className="text-amber-700">{w.dealsCurrent} operaciones</strong> · {fmtUsd(w.valueCurrent)} en el periodo
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 7. Financial Entities & Corporate Companies (Commercial Prospecting) */}
          <div className="rounded-2xl bg-surface border border-border shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-brand" />
                  Prospección Comercial: Entidades Financieras &amp; Empresas Corporativas
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Detecta automáticamente qué bancos y corporativos ya trabajaron con la firma y cuáles son prospectos objetivo.
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setActiveEntityTab('banks')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    activeEntityTab === 'banks' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  Entidades Financieras ({report.topFinancialEntities.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEntityTab('companies')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    activeEntityTab === 'companies' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  Empresas Corporativas ({report.topCompanies.length})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 px-3 text-left">#</th>
                    <th className="py-2.5 px-3 text-left">{activeEntityTab === 'banks' ? 'Entidad Financiera' : 'Empresa / Grupo'}</th>
                    <th className="py-2.5 px-3 text-right">Ops {report.meta.yearsLabel[0]}</th>
                    <th className="py-2.5 px-3 text-right">Monto {report.meta.yearsLabel[0]}</th>
                    <th className="py-2.5 px-3 text-right">Monto {report.meta.yearsLabel[1]}</th>
                    <th className="py-2.5 px-3 text-left pl-4">Relación con {report.meta.firmBaseName}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {(activeEntityTab === 'banks' ? report.topFinancialEntities : report.topCompanies).map(item => (
                    <tr key={item.name} className="hover:bg-muted/20">
                      <td className="py-2.5 px-3 font-bold">#{item.rankCurrent}</td>
                      <td className="py-2.5 px-3 font-semibold">{item.name}</td>
                      <td className="py-2.5 px-3 text-right font-bold">{item.dealsCurrent}</td>
                      <td className="py-2.5 px-3 text-right font-semibold">{fmtUsd(item.valueCurrent)}</td>
                      <td className="py-2.5 px-3 text-right text-muted-foreground">{fmtUsd(item.valuePrev1)}</td>
                      <td className="py-2.5 px-3 pl-4">
                        {item.workedWithFirm ? (
                          <span className="inline-flex items-center rounded-full bg-emerald-500/10 text-emerald-700 px-2.5 py-0.5 text-xs font-semibold">
                            ✓ Relación Activa ({item.firmDealsInItem} ops)
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-amber-500/15 text-amber-800 px-2.5 py-0.5 text-xs font-semibold">
                            ★ Prospecto Objetivo
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 8. Internal 360° Intelligence (Lawyers, Corridors, Co-Advisors) & Emblematic Deals */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl bg-surface border border-border shadow-sm p-5">
              <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                <Users className="w-4 h-4 text-brand" />
                Abogados / Socios Líderes
              </h3>
              <div className="space-y-2.5">
                {report.topLawyers.slice(0, 8).map((l, idx) => (
                  <div key={l.name} className="flex items-center justify-between text-xs border-b border-border/40 pb-2 last:border-0">
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-foreground truncate">{idx + 1}. {l.name}</div>
                      <div className="text-[11px] text-muted-foreground">{l.topService}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-foreground">{l.deals} ops</div>
                      <div className="text-[11px] text-muted-foreground">{fmtUsd(l.value)}</div>
                    </div>
                  </div>
                ))}
                {report.topLawyers.length === 0 && <p className="text-xs text-muted-foreground">Sin abogados registrados en el periodo.</p>}
              </div>
            </div>

            <div className="rounded-2xl bg-surface border border-border shadow-sm p-5">
              <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                <Globe className="w-4 h-4 text-brand" />
                Corredores Cross-Border
              </h3>
              <div className="space-y-2.5">
                {report.crossBorderCorridors.map(c => (
                  <div key={c.country} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">{c.country}</span>
                      <span className="text-muted-foreground">{c.deals} ops ({c.pct}%) · {fmtUsd(c.value)}</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-[#1E3A5F] rounded-full" style={{ width: `${Math.min(c.pct, 100)}%` }} />
                    </div>
                  </div>
                ))}
                {report.crossBorderCorridors.length === 0 && <p className="text-xs text-muted-foreground">Sin corredores internacionales en el periodo.</p>}
              </div>
            </div>

            <div className="rounded-2xl bg-surface border border-border shadow-sm p-5">
              <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
                <ArrowUpRight className="w-4 h-4 text-brand" />
                Firmas Co-Asesoras / Contrapartes
              </h3>
              <div className="space-y-2.5">
                {report.frequentCounterparts.map((cp, idx) => (
                  <div key={cp.name} className="flex items-center justify-between text-xs border-b border-border/40 pb-2 last:border-0">
                    <span className="font-semibold text-foreground truncate pr-2">{idx + 1}. {cp.name}</span>
                    <span className="shrink-0 text-muted-foreground font-medium">{cp.sharedDeals} ops · {fmtUsd(cp.sharedValue)}</span>
                  </div>
                ))}
                {report.frequentCounterparts.length === 0 && <p className="text-xs text-muted-foreground">Sin co-asesores frecuentes en el periodo.</p>}
              </div>
            </div>
          </div>

          {/* Emblematic Deals Showcase (3 Pillars: Firm · Market/Industries · Financial Entities) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl bg-surface border border-border shadow-sm p-5">
              <h3 className="text-sm font-bold text-foreground mb-3.5">
                1. Casos Emblemáticos de {report.meta.firmBaseName}
              </h3>
              <div className="space-y-3">
                {report.emblematicFirmDeals.slice(0, 3).map(d => (
                  <div key={d.id} className="rounded-xl border border-border border-l-4 border-l-brand p-3 bg-background/50">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-xs text-foreground">{d.title}</div>
                      <span className="shrink-0 rounded-lg bg-brand/10 text-brand px-2 py-0.5 text-[11px] font-bold">
                        {d.valueString}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      {d.date} · {d.type} · {d.industries}
                    </div>
                    {d.excerpt && (
                      <p className="text-[11px] text-foreground/80 mt-1.5 line-clamp-2">{d.excerpt}</p>
                    )}
                  </div>
                ))}
                {report.emblematicFirmDeals.length === 0 && (
                  <p className="text-xs text-muted-foreground">Sin operaciones de la firma en este periodo.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-surface border border-border shadow-sm p-5">
              <h3 className="text-sm font-bold text-foreground mb-3.5">
                2. Mega-Deals del Mercado / Industrias ({report.meta.jurisdiction})
              </h3>
              <div className="space-y-3">
                {report.emblematicMarketDeals.slice(0, 3).map(d => (
                  <div key={d.id} className="rounded-xl border border-border border-l-4 border-l-[#1E3A5F] p-3 bg-background/50">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-xs text-foreground">
                        {d.title}
                        {d.isFirmDeal && (
                          <span className="ml-1.5 inline-flex items-center rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-bold text-white">
                            FIRMA
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 rounded-lg bg-slate-200 dark:bg-slate-800 text-foreground px-2 py-0.5 text-[11px] font-bold">
                        {d.valueString}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      {d.date} · {d.type} · {d.industries}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-1 truncate">
                      Firmas: {d.firms}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-surface border border-border shadow-sm p-5">
              <h3 className="text-sm font-bold text-foreground mb-3.5">
                3. Casos Emblemáticos con Entidades Financieras
              </h3>
              <div className="space-y-3">
                {(report.emblematicFinancialDeals || []).slice(0, 3).map(d => (
                  <div key={d.id} className="rounded-xl border border-border border-l-4 border-l-amber-500 p-3 bg-background/50">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-xs text-foreground">
                        {d.title}
                        {d.isFirmDeal && (
                          <span className="ml-1.5 inline-flex items-center rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-bold text-white">
                            FIRMA
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 rounded-lg bg-amber-500/15 text-amber-800 px-2 py-0.5 text-[11px] font-bold">
                        {d.valueString}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      {d.date} · {d.type} · {d.industries}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-1 truncate">
                      Entidades/Partes: {d.companies}
                    </div>
                  </div>
                ))}
                {(!report.emblematicFinancialDeals || report.emblematicFinancialDeals.length === 0) && (
                  <p className="text-xs text-muted-foreground">Sin operaciones emblemáticas con entidades financieras en este filtro.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
