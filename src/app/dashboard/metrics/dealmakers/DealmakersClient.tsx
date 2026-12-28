'use client'

import { useState, useMemo, useEffect } from 'react'
import {
  Award,
  Users,
  Briefcase,
  TrendingUp,
  Search,
  Download,
  Share2,
  Sparkles,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
  Building2,
  Globe,
  ShieldCheck,
  Filter,
  Mail,
} from 'lucide-react'
import useSWR from 'swr'
import { checkTrialRestrictions, checkCanDownload } from '../../actions'
import PaywallModal from '@/components/ui/PaywallModal'
import SearchableSelect from '@/components/ui/SearchableSelect'
import ProDateRangePicker from '@/components/ui/ProDateRangePicker'
import { exportToExcelMultiSheet, cleanExcerpt } from '@/lib/exportUtils'
import { fmtUsdShort } from '@/lib/dealmakerCardGenerator'
import type { DealmakerRow, DealmakerTransaction, DealmakersApiResponse, CardMode } from '@/types/dealmakers'
import DealmakerCardStudioModal from './DealmakerCardStudioModal'

const fetcher = (url: string) => fetch(url).then(res => res.json())

function useDebounce<T>(value: T, delay: number): T {
  const [dv, setDv] = useState<T>(value)
  useEffect(() => {
    const h = setTimeout(() => setDv(value), delay)
    return () => clearTimeout(h)
  }, [value, delay])
  return dv
}

const AREA_TABS = ['Todas', 'M&A', 'Financiamientos', 'Emisiones'] as const

export default function DealmakersClient() {
  const currentYear = new Date().getFullYear()
  const todayStr = new Date().toISOString().slice(0, 10)

  const [selectedCountry, setSelectedCountry] = useState('México')
  const [filterType, setFilterType] = useState<string>('Todas')
  const [selectedFirm, setSelectedFirm] = useState('Todas')
  const [firmScope, setFirmScope] = useState<'local' | 'all'>('local')
  const [excludeGlobalMega, setExcludeGlobalMega] = useState(false)
  const [dateRange, setDateRange] = useState({ start: `${currentYear}-01-01`, end: todayStr })
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebounce(searchQuery, 350)

  const [sortBy, setSortBy] = useState<'deals' | 'value' | 'name'>('deals')
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc')
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 50

  const [selectedRow, setSelectedRow] = useState<DealmakerRow | null>(null)
  const [selectedTxModal, setSelectedTxModal] = useState<DealmakerTransaction | null>(null)

  // Card Studio Modal
  const [isStudioOpen, setIsStudioOpen] = useState(false)
  const [studioInitialMode, setStudioInitialMode] = useState<CardMode>('ranking')
  const [studioInitialTab, setStudioInitialTab] = useState<'card' | 'copy' | 'email'>('card')
  const [studioSpotlight, setStudioSpotlight] = useState<DealmakerRow | null>(null)

  // Paywall
  const [showPaywall, setShowPaywall] = useState(false)
  const [paywallTitle, setPaywallTitle] = useState('')
  const [paywallMessage, setPaywallMessage] = useState('')
  const [isDataAllowed, setIsDataAllowed] = useState(true)

  useEffect(() => {
    const checkLimits = async () => {
      const usageCheck = await checkTrialRestrictions()
      if (!usageCheck.allowed) {
        setIsDataAllowed(false)
        setPaywallTitle('Límite Diario Alcanzado')
        setPaywallMessage(usageCheck.message || 'Has llegado al máximo de consultas diarias.')
        setShowPaywall(true)
      }
    }
    checkLimits()
  }, [])

  const apiUrl = useMemo(() => {
    const p = new URLSearchParams()
    p.set('page', String(currentPage))
    p.set('limit', String(itemsPerPage))
    p.set('country', selectedCountry)
    if (filterType !== 'Todas') p.set('type', filterType)
    if (selectedFirm && selectedFirm !== 'Todas') p.set('firm', selectedFirm)
    p.set('scope', selectedCountry === 'Todos' ? 'all' : firmScope)
    if (excludeGlobalMega) p.set('excludeGlobalMega', 'true')
    if (dateRange.start) p.set('dateStart', dateRange.start)
    if (dateRange.end) p.set('dateEnd', dateRange.end)
    if (debouncedSearch.trim()) p.set('search', debouncedSearch.trim())
    p.set('sortBy', sortBy)
    p.set('sortOrder', sortOrder)
    return `/api/metrics/dealmakers?${p.toString()}`
  }, [currentPage, selectedCountry, filterType, selectedFirm, firmScope, excludeGlobalMega, dateRange, debouncedSearch, sortBy, sortOrder])

  const { data: apiData, isLoading: isSwrLoading } = useSWR<DealmakersApiResponse>(
    isDataAllowed ? apiUrl : null,
    fetcher,
    { keepPreviousData: true }
  )

  const tableData = apiData?.data || []
  const topByDeals = apiData?.topByDeals || []
  const topByValue = apiData?.topByValue || []
  const stats = apiData?.stats
  const countries = apiData?.countries || ['Todos', 'México', 'Brasil', 'Chile', 'Colombia', 'Perú', 'Argentina']
  const firms = apiData?.firms || ['Todas']
  const totalCount = apiData?.metadata?.totalCount || 0
  const totalPages = apiData?.metadata?.totalPages || 1
  const isLoading = isSwrLoading && !apiData

  useEffect(() => {
    setCurrentPage(1)
    setSelectedRow(null)
  }, [selectedCountry, filterType, selectedFirm, firmScope, excludeGlobalMega, dateRange, debouncedSearch, sortBy, sortOrder])

  useEffect(() => {
    setSelectedFirm('Todas')
  }, [selectedCountry])

  useEffect(() => {
    if (tableData.length > 0) {
      if (!selectedRow) {
        setSelectedRow(tableData[0])
      } else {
        const fresh = tableData.find(r => r.id === selectedRow.id)
        setSelectedRow(fresh || tableData[0])
      }
    } else {
      setSelectedRow(null)
    }
  }, [tableData])

  const periodLabel = useMemo(() => {
    if (!dateRange.start && !dateRange.end) return 'Histórico Completo'
    if (dateRange.start === `${currentYear}-01-01` && dateRange.end === todayStr) return `Año ${currentYear} (YTD)`
    if (dateRange.start === `${currentYear}-01-01` && dateRange.end === `${currentYear}-11-30`) return `Ene–Nov ${currentYear}`
    if (dateRange.start === `${currentYear - 1}-01-01` && dateRange.end === `${currentYear - 1}-12-31`) return `Año ${currentYear - 1}`
    return `${dateRange.start || 'Inicio'} a ${dateRange.end || 'Hoy'}`
  }, [dateRange, currentYear, todayStr])

  const areaLabel = filterType === 'Todas'
    ? '3 Áreas Transaccionales (M&A · Fin · Emi)'
    : `Área: ${filterType}`

  const countryDisplay = selectedCountry === 'Todos' ? 'Toda Latinoamérica' : selectedCountry

  const handleSort = (col: 'deals' | 'value' | 'name') => {
    if (sortBy === col) {
      setSortOrder(prev => (prev === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(col)
      setSortOrder(col === 'name' ? 'asc' : 'desc')
    }
    setCurrentPage(1)
  }

  const openCardStudio = (mode: CardMode, dealmaker?: DealmakerRow | null, tab: 'card' | 'copy' | 'email' = 'card') => {
    setStudioInitialMode(mode)
    setStudioInitialTab(tab)
    setStudioSpotlight(dealmaker || selectedRow || topByDeals[0] || null)
    setIsStudioOpen(true)
  }

  const handleDownloadExcel = async () => {
    const downloadCheck = await checkCanDownload()
    if (!downloadCheck.allowed) {
      setPaywallTitle('Descarga Bloqueada')
      setPaywallMessage(downloadCheck.message || 'Solo puedes descargar datos con una suscripción activa.')
      setShowPaywall(true)
      return
    }

    const rankingSheet = tableData.map(row => ({
      'Posición': row.rankingPosition,
      'Rank Volumen': row.rankByDeals,
      'Rank Monto': row.rankByValue ?? '—',
      'Abogado / Dealmaker': row.abogado,
      'Firma': row.firma,
      'País Firma': row.paisFirma,
      'Total Operaciones': row.numeroOperaciones,
      'Con Monto Divulgado': row.operacionesPublicas,
      'Confidenciales': row.operacionesConfidenciales,
      'M&A': row.breakdown.ma,
      'Financiamientos': row.breakdown.financiamientos,
      'Emisiones': row.breakdown.emisiones,
      'Monto Acumulado (USD)': row.montoAcumulado,
      'Ticket Promedio (USD)': Math.round(row.ticketPromedio),
      'Resumen de Operaciones': (row.transacciones || [])
        .map((tx, i) => `${i + 1}) ${tx.title} [${tx.type} · ${tx.montoString}]`)
        .join('\n'),
    }))

    const opsSheet: any[] = []
    tableData.forEach(row => {
      row.transacciones?.forEach(tx => {
        opsSheet.push({
          'Dealmaker': row.abogado,
          'Firma': row.firmaBase,
          'Posición': row.rankingPosition,
          'Título': tx.title,
          'Área': tx.type,
          'Monto': tx.montoString,
          'Fecha': tx.fecha ? tx.fecha.slice(0, 10) : '',
          'País(es)': tx.pais,
          'Industria(s)': tx.industria,
          'Empresas': tx.empresas,
          'Firmas': tx.firmas,
          'Extracto / Resumen': cleanExcerpt(tx.excerpt),
        })
      })
    })

    const slug = countryDisplay.toLowerCase().replace(/[^a-z0-9]+/g, '_')
    exportToExcelMultiSheet(
      [
        { name: 'Ranking Dealmakers', data: rankingSheet },
        { name: 'Operaciones Detalladas', data: opsSheet },
      ],
      `ranking_dealmakers_${slug}_${filterType.toLowerCase()}`
    )
  }

  const SortIcon = ({ col }: { col: 'deals' | 'value' | 'name' }) => {
    if (sortBy !== col) return <ArrowUpDown className="w-3.5 h-3.5 opacity-45" />
    return sortOrder === 'desc' ? <ArrowDown className="w-3.5 h-3.5 text-brand" /> : <ArrowUp className="w-3.5 h-3.5 text-brand" />
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0B1220] via-[#152238] to-[#1E293B] text-white p-6 shadow-md border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E05C50]/20 border border-[#E05C50]/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FCA5A5] mb-2">
              <Award className="w-3.5 h-3.5" />
              Rankings Analíticos · Inteligencia Legal Ágora
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Ranking de Dealmakers (Abogados) — {countryDisplay}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              Identifica a los socios y abogados más activos en M&amp;A, Financiamientos y Emisiones, y genera en 1 clic <strong>tarjetas ejecutivas HD para LinkedIn</strong> y <strong>plantillas HTML de Email Marketing</strong> para enviar a las firmas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openCardStudio('ranking')}
              disabled={topByDeals.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#E05C50] hover:bg-[#c94b40] disabled:opacity-40 text-white px-4 py-2.5 text-sm font-bold shadow-lg shadow-[#E05C50]/25 transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Crear Tarjetas LinkedIn &amp; Email
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={tableData.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/20 text-white px-3.5 py-2.5 text-sm font-semibold transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Excel (2 hojas)
            </button>
          </div>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-surface border border-border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Operaciones Analizadas</span>
            <Briefcase className="w-4 h-4 text-brand" />
          </div>
          <div className="text-2xl font-extrabold text-foreground mt-1.5">
            {(stats?.totalTransactions ?? 0).toLocaleString('es-ES')}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Monto divulgado: <strong className="text-foreground">{fmtUsdShort(stats?.totalDisclosedValue)}</strong>
          </div>
        </div>

        <div className="rounded-2xl bg-surface border border-border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Dealmakers Activos</span>
            <Users className="w-4 h-4 text-brand" />
          </div>
          <div className="text-2xl font-extrabold text-foreground mt-1.5">
            {(stats?.totalDealmakers ?? 0).toLocaleString('es-ES')}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            Distribuidos en <strong className="text-foreground">{stats?.totalFirms ?? 0}</strong> firmas ({firmScope === 'local' && selectedCountry !== 'Todos' ? `locales de ${selectedCountry}` : 'locales e internacionales'})
          </div>
        </div>

        <div className="rounded-2xl bg-surface border border-brand/30 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-brand">
            <span>#1 Líder por Volumen</span>
            <Award className="w-4 h-4 text-brand" />
          </div>
          <div className="text-lg font-extrabold text-foreground mt-1.5 truncate" title={stats?.leaderByDeals?.name}>
            {stats?.leaderByDeals?.name || '—'}
          </div>
          <div className="text-xs text-muted-foreground mt-1 truncate">
            {stats?.leaderByDeals
              ? `${stats.leaderByDeals.firm} · ${stats.leaderByDeals.deals} ops`
              : 'Sin registros en filtro'}
          </div>
        </div>

        <div className="rounded-2xl bg-surface border border-border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <span>#1 Líder por Monto</span>
            <TrendingUp className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-lg font-extrabold text-foreground mt-1.5 truncate" title={stats?.leaderByValue?.name}>
            {stats?.leaderByValue?.name || '—'}
          </div>
          <div className="text-xs text-muted-foreground mt-1 truncate">
            {stats?.leaderByValue
              ? `${stats.leaderByValue.firm} · ${fmtUsdShort(stats.leaderByValue.value)}`
              : 'Sin montos divulgados'}
          </div>
        </div>
      </div>

      {/* Filters Card */}
      <div className="rounded-2xl bg-surface border border-border p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Transactional Area Tabs */}
          <div className="inline-flex flex-wrap rounded-xl bg-muted p-1 gap-1">
            {AREA_TABS.map(tab => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterType(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filterType === tab
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-foreground/70 hover:text-foreground'
                }`}
              >
                {tab === 'Todas' ? 'Todas las Áreas (3)' : tab}
              </button>
            ))}
          </div>

          {/* Quick Period Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: `${currentYear} YTD`, start: `${currentYear}-01-01`, end: todayStr },
              { label: `Ene–Nov ${currentYear}`, start: `${currentYear}-01-01`, end: `${currentYear}-11-30` },
              { label: `${currentYear - 1}`, start: `${currentYear - 1}-01-01`, end: `${currentYear - 1}-12-31` },
              { label: 'Histórico', start: '', end: '' },
            ].map(preset => {
              const active = dateRange.start === preset.start && dateRange.end === preset.end
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDateRange({ start: preset.start, end: preset.end })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-background text-muted-foreground border-border hover:border-brand/40 hover:text-foreground'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Main Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3">
            <SearchableSelect
              label="Jurisdicción"
              options={countries}
              value={selectedCountry}
              onChange={(val) => setSelectedCountry(val)}
              placeholder="Seleccionar país..."
            />
          </div>

          <div className="lg:col-span-3">
            <SearchableSelect
              label="Filtrar por Firma Legal"
              options={firms}
              value={selectedFirm}
              onChange={(val) => setSelectedFirm(val)}
              placeholder="Todas las firmas"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-foreground/70 mb-1">Rango de Fechas</label>
            <ProDateRangePicker value={dateRange} onChange={setDateRange} />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-foreground/70 mb-1">Buscar Abogado o Firma</label>
            <div className="relative">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ej. Edgar Ancona, Mijares..."
                className="w-full rounded-lg border border-border bg-background pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
            </div>
          </div>
        </div>

        {/* Methodology Toggles Row (Local Firms + TTR Global Megadeal Filter) */}
        {selectedCountry !== 'Todos' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 text-muted-foreground font-semibold">
                <Filter className="w-3.5 h-3.5 text-brand" />
                Alcance de Abogados:
              </div>
              <div className="inline-flex rounded-lg bg-muted p-0.5">
                <button
                  type="button"
                  onClick={() => setFirmScope('local')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    firmScope === 'local' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  Solo Firmas de {selectedCountry}
                </button>
                <button
                  type="button"
                  onClick={() => setFirmScope('all')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    firmScope === 'all' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  Incl. Firmas Internacionales
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-foreground/85 bg-muted/40 border border-border rounded-lg px-3 py-1.5">
              <input
                type="checkbox"
                checked={excludeGlobalMega}
                onChange={(e) => setExcludeGlobalMega(e.target.checked)}
                className="rounded border-border text-brand focus:ring-brand"
              />
              <span>Excluir megadeals globales (&gt; $8B multi-país)</span>
              {excludeGlobalMega && (stats?.excludedGlobalMegas ?? 0) > 0 && (
                <span className="rounded-full bg-amber-500/15 text-amber-700 px-2 py-0.5 text-[10px] font-bold">
                  {stats?.excludedGlobalMegas} excluidos
                </span>
              )}
            </label>
          </div>
        )}
      </div>

      {/* Master-Detail Ranking Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Main Ranking Table */}
        <div className="xl:col-span-8 rounded-2xl bg-surface border border-border shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-border bg-muted/20">
            <div className="text-sm font-bold text-foreground">
              Listado de Dealmakers ({totalCount.toLocaleString('es-ES')})
            </div>
            <div className="text-xs text-muted-foreground">
              Haz clic en cualquier abogado para ver sus operaciones o generar su tarjeta individual.
            </div>
          </div>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground text-sm">
              <Loader2 className="w-7 h-7 animate-spin text-brand" />
              Calculando Ranking de Dealmakers en {countryDisplay}...
            </div>
          ) : tableData.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No se encontraron abogados con los filtros seleccionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <th className="py-3 px-3 text-left font-bold w-14">#</th>
                    <th className="py-3 px-3 text-left font-bold">
                      <button type="button" onClick={() => handleSort('name')} className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer">
                        Abogado / Firma <SortIcon col="name" />
                      </button>
                    </th>
                    <th className="py-3 px-3 text-right font-bold">
                      <button type="button" onClick={() => handleSort('deals')} className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer">
                        Ops <SortIcon col="deals" />
                      </button>
                    </th>
                    <th className="py-3 px-3 text-center font-bold hidden md:table-cell">Áreas</th>
                    <th className="py-3 px-3 text-right font-bold">
                      <button type="button" onClick={() => handleSort('value')} className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer">
                        Monto Divulgado <SortIcon col="value" />
                      </button>
                    </th>
                    <th className="py-3 px-3 text-center font-bold w-24">Tarjeta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {tableData.map(row => {
                    const isSelected = selectedRow?.id === row.id
                    const pos = row.rankingPosition
                    const medalClass =
                      pos === 1 ? 'bg-amber-400 text-[#0B1220]'
                      : pos === 2 ? 'bg-slate-300 text-[#0B1220]'
                      : pos === 3 ? 'bg-amber-700 text-white'
                      : 'bg-muted text-foreground'

                    return (
                      <tr
                        key={row.id}
                        onClick={() => setSelectedRow(row)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-brand/10' : 'hover:bg-muted/30'
                        }`}
                      >
                        <td className="py-3 px-3">
                          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-extrabold ${medalClass}`}>
                            #{pos}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-foreground">{row.abogado}</div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                            <Building2 className="w-3 h-3 shrink-0 text-brand/70" />
                            <span className="truncate max-w-[260px]">{row.firma}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="font-extrabold text-foreground">{row.numeroOperaciones}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {row.operacionesPublicas} div · {row.operacionesConfidenciales} conf
                          </div>
                        </td>
                        <td className="py-3 px-3 hidden md:table-cell">
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            {row.breakdown.ma > 0 && (
                              <span className="rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 text-[10px] font-bold">
                                M&amp;A {row.breakdown.ma}
                              </span>
                            )}
                            {row.breakdown.financiamientos > 0 && (
                              <span className="rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 text-[10px] font-bold">
                                Fin {row.breakdown.financiamientos}
                              </span>
                            )}
                            {row.breakdown.emisiones > 0 && (
                              <span className="rounded bg-purple-500/10 text-purple-700 dark:text-purple-300 px-1.5 py-0.5 text-[10px] font-bold">
                                Emi {row.breakdown.emisiones}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="font-bold text-foreground">{fmtUsdShort(row.montoAcumulado)}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {row.rankByValue ? `Rank Val #${row.rankByValue}` : 'Confidencial'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => openCardStudio('spotlight', row)}
                            title="Generar Tarjeta LinkedIn / Email de este abogado"
                            className="inline-flex items-center gap-1 rounded-lg bg-brand/10 hover:bg-brand text-brand hover:text-white px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            Crear
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-border bg-muted/20 text-xs">
              <span className="text-muted-foreground">
                Página <strong>{currentPage}</strong> de <strong>{totalPages}</strong> ({totalCount} abogados)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Siguiente <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Dealmaker Executive Inspector Card */}
        <div className="xl:col-span-4 xl:sticky xl:top-6 space-y-4">
          {selectedRow ? (
            <div className="rounded-2xl bg-gradient-to-br from-[#0B1220] via-[#132036] to-[#1E293B] text-white border border-slate-800 shadow-lg overflow-hidden">
              <div className="p-5 border-b border-white/10">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E05C50]/20 border border-[#E05C50]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#FCA5A5]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    #{selectedRow.rankByDeals} Vol · {selectedRow.rankByValue ? `#${selectedRow.rankByValue} Monto` : 'Sin monto div.'}
                  </span>
                  <span className="text-[11px] text-slate-300 flex items-center gap-1">
                    <Globe className="w-3 h-3" /> {selectedRow.paisFirma}
                  </span>
                </div>

                <h3 className="text-xl font-extrabold tracking-tight">{selectedRow.abogado}</h3>
                <p className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#E05C50] shrink-0" />
                  {selectedRow.firma}
                </p>

                <div className="grid grid-cols-3 gap-2 mt-4">
                  <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400 font-bold">Operaciones</div>
                    <div className="text-lg font-extrabold text-[#E05C50] mt-0.5">{selectedRow.numeroOperaciones}</div>
                  </div>
                  <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400 font-bold">Monto Div.</div>
                    <div className="text-base font-extrabold text-white mt-0.5">{fmtUsdShort(selectedRow.montoAcumulado)}</div>
                  </div>
                  <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400 font-bold">Ticket Prom.</div>
                    <div className="text-base font-extrabold text-white mt-0.5">{fmtUsdShort(selectedRow.ticketPromedio)}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => openCardStudio('spotlight', selectedRow)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E05C50] hover:bg-[#c94b40] text-white px-3 py-2 text-xs font-bold shadow-md transition-all cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Tarjeta LinkedIn
                  </button>
                  <button
                    type="button"
                    onClick={() => openCardStudio('spotlight', selectedRow, 'email')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white px-3 py-2 text-xs font-bold transition-all cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Email a Firma
                  </button>
                </div>
              </div>

              {/* Deals List */}
              <div className="p-4 max-h-[440px] overflow-y-auto space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Operaciones Verificadas ({selectedRow.transacciones.length})
                </div>
                {selectedRow.transacciones.map(tx => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setSelectedTxModal(tx)}
                    className="w-full text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 p-3 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-white line-clamp-2">{tx.title}</span>
                      <span className="shrink-0 rounded bg-[#E05C50]/20 text-[#FCA5A5] px-1.5 py-0.5 text-[10px] font-bold">
                        {tx.montoString}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {tx.type} · {tx.fecha ? tx.fecha.slice(0, 10) : 'N/D'} · {tx.industria}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-surface border border-border p-8 text-center text-sm text-muted-foreground">
              Selecciona un abogado del ranking para inspeccionar su track record y generar su tarjeta ejecutiva.
            </div>
          )}
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {selectedTxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-surface border border-border shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#0B1220] text-white">
              <div>
                <span className="inline-block rounded-full bg-[#E05C50]/20 text-[#FCA5A5] px-2.5 py-0.5 text-[11px] font-bold mb-1.5">
                  {selectedTxModal.type} · {selectedTxModal.montoString}
                </span>
                <h3 className="text-base font-bold leading-snug">{selectedTxModal.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTxModal(null)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-sm max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 text-xs bg-muted/40 rounded-xl p-3 border border-border">
                <div><span className="text-muted-foreground">Fecha:</span> <strong className="text-foreground">{selectedTxModal.fecha?.slice(0, 10) || 'N/D'}</strong></div>
                <div><span className="text-muted-foreground">Países:</span> <strong className="text-foreground">{selectedTxModal.pais}</strong></div>
                <div><span className="text-muted-foreground">Industria:</span> <strong className="text-foreground">{selectedTxModal.industria}</strong></div>
                <div><span className="text-muted-foreground">Empresas:</span> <strong className="text-foreground">{selectedTxModal.empresas}</strong></div>
              </div>
              <div>
                <div className="text-xs font-bold uppercase text-muted-foreground mb-1">Firmas Involucradas</div>
                <p className="text-xs text-foreground/85">{selectedTxModal.firmas}</p>
              </div>
              {selectedTxModal.excerpt && (
                <div>
                  <div className="text-xs font-bold uppercase text-muted-foreground mb-1">Resumen / Extracto</div>
                  <p className="text-xs text-foreground/85 leading-relaxed whitespace-pre-line">
                    {cleanExcerpt(selectedTxModal.excerpt)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LinkedIn & Email Marketing Studio Modal */}
      <DealmakerCardStudioModal
        isOpen={isStudioOpen}
        onClose={() => setIsStudioOpen(false)}
        initialMode={studioInitialMode}
        initialTab={studioInitialTab}
        initialDealmaker={studioSpotlight}
        country={countryDisplay}
        areaLabel={areaLabel}
        periodLabel={periodLabel}
        firmFilter={selectedFirm}
        totalTransactions={stats?.totalTransactions || 0}
        topByDeals={topByDeals}
        topByValue={topByValue}
        allVisibleDealmakers={tableData}
      />

      <PaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        title={paywallTitle}
        message={paywallMessage}
      />
    </div>
  )
}
