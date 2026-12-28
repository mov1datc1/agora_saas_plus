export interface FirmSedeOption {
  id: string
  name: string
  sede: string
  country: string
  dealsCount: number
}

export interface FirmGroupOption {
  baseName: string
  totalDeals: number
  countries: string[]
  primaryCountry: string
  sedes: FirmSedeOption[]
}

export type ReportPeriodPreset = '3m' | '6m' | '4s' | '3y' | 'ytd' | 'custom'
export type ReportServiceFilter = 'Todas' | 'M&A' | 'Financiamientos' | 'Emisiones'

export interface IntelligenceReportRequest {
  firmBaseName: string
  selectedFirmIds: string[]
  jurisdiction: string
  coCountryFilter?: string
  industryFilter?: string
  periodPreset: ReportPeriodPreset
  dateStart?: string
  dateEnd?: string
  serviceFilter: ReportServiceFilter
  rankSortBy?: 'deals' | 'value'
  reportFormat?: 'full' | 'brief'
  includeAiInsights: boolean
  customClientLabel?: string
}

export interface TimeSeriesPoint {
  label: string
  firmDeals: number
  firmValue: number
  marketDeals: number
  marketValue: number
  primeDeals: number
  primeValue: number
  otherDeals: number
  otherValue: number
  shareDealsPct: number
  shareValuePct: number
}

export interface KpiMatrixRow {
  segment: string
  primeDeals: number
  primeValue: number
  otherDeals: number
  otherValue: number
  finPrimeDeals: number
  finPrimeValue: number
  finOtherDeals: number
  finOtherValue: number
  primeConcentrationPct: number
}

export interface MultiYearRankRow {
  name: string
  country?: string
  dealsCurrent: number
  publicDealsCurrent: number
  confidentialDealsCurrent: number
  valueCurrent: number
  rankCurrent: number
  dealsPrev1: number
  valuePrev1: number
  rankPrev1: number | null
  dealsPrev2: number
  valuePrev2: number
  rankPrev2: number | null
  growthDealsPct: number | null
  growthValuePct: number | null
  currentH1Value?: number
  isTargetFirm?: boolean
  firmDealsInItem?: number
  firmSharePct?: number
  workedWithFirm?: boolean
  isWhiteSpace?: boolean
}

export interface ServiceMixRow {
  service: 'M&A' | 'Financiamientos' | 'Emisiones'
  firmDeals: number
  firmPublicDeals: number
  firmConfidentialDeals: number
  firmValue: number
  firmAvgTicket: number
  firmMixPct: number
  marketDeals: number
  marketPublicDeals: number
  marketValue: number
  marketAvgTicket: number
  marketMixPct: number
  firmMarketShareDealsPct: number
  firmMarketShareValuePct: number
  firmRankByDeals: number | null
  firmRankByValue: number | null
  activeFirmsInService: number
  topCompetitors: Array<{ name: string; deals: number; value: number; isTarget: boolean }>
}

export interface SedePerformanceRow {
  id: string
  name: string
  sede: string
  country: string
  deals: number
  publicDeals: number
  confidentialDeals: number
  value: number
  avgTicket: number
  topService: string
  topIndustry: string
}

export interface LawyerRankRow {
  name: string
  deals: number
  value: number
  topService: string
}

export interface CorridorRow {
  country: string
  deals: number
  value: number
  pct: number
}

export interface CounterpartFirmRow {
  name: string
  sharedDeals: number
  sharedValue: number
}

export interface EmblematicDealRow {
  id: string
  title: string
  type: string
  value: number | null
  valueString: string
  date: string
  country: string
  industries: string
  firms: string
  companies: string
  lawyers: string
  excerpt: string
  isFirmDeal: boolean
}

export interface AiUsageTelemetry {
  model: string
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
  reasoningTokens: number
  textTokens: number
  totalTokens: number
  inputCostUsd: number
  outputCostUsd: number
  estimatedCostUsd: number
  durationMs: number
  ratesLabel: string
}

export interface AiExecutiveInsights {
  source: 'openai' | 'deterministic'
  modelUsed?: string
  telemetry?: AiUsageTelemetry
  headline: string
  resumenEjecutivo: string[]
  fortalezasCompetitivas: string[]
  oportunidadesComerciales: string[]
  posicionamientoCompetitivo: string
  perspectivaProximoTrimestre: string
}

export interface IntelligenceReportData {
  meta: {
    generatedAt: string
    reportId: string
    firmBaseName: string
    selectedSedesLabels: string[]
    allSedesIncluded: boolean
    jurisdiction: string
    coCountryFilter: string
    industryFilter: string
    periodLabel: string
    periodPreset: ReportPeriodPreset
    dateStart: string
    dateEnd: string
    serviceFilter: ReportServiceFilter
    rankSortBy: 'deals' | 'value'
    reportFormat: 'full' | 'brief'
    customClientLabel: string
    yearsLabel: [number, number, number] // [Y, Y-1, Y-2] e.g. [2026, 2025, 2024]
  }
  scorecard: {
    firmDeals: number
    firmPublicDeals: number
    firmConfidentialDeals: number
    firmValue: number
    firmAvgTicket: number
    firmCrossBorderDeals: number
    firmCrossBorderPct: number
    marketDeals: number
    marketPublicDeals: number
    marketValue: number
    marketAvgTicket: number
    marketActiveFirms: number
    marketShareDealsPct: number
    marketShareValuePct: number
    rankByDeals: number | null
    rankByValue: number | null
    tierLabel: 'Firma Prime (Top 10)' | 'Firma Emergente (#11–#25)' | 'Firma Especializada / Boutique' | 'Sin Actividad en Periodo'
    yoyDealsDeltaPct: number | null
    yoyValueDeltaPct: number | null
    totalHistoricalFirmDeals: number
    historicalStartYear: number | null
    historicalEndYear: number | null
  }
  aiInsights: AiExecutiveInsights
  timeSeries: {
    monthly6m: TimeSeriesPoint[]
    semesters4: TimeSeriesPoint[]
    years3: TimeSeriesPoint[]
  }
  kpiMatrix: KpiMatrixRow[]
  topPrimeFirms: MultiYearRankRow[]
  targetFirmRowIfOutsideTop10: MultiYearRankRow | null
  emergingFirms: MultiYearRankRow[]
  serviceMix: ServiceMixRow[]
  sedeBreakdown: SedePerformanceRow[]
  topIndustries: MultiYearRankRow[]
  whiteSpaceIndustries: MultiYearRankRow[]
  topFinancialEntities: MultiYearRankRow[]
  topCompanies: MultiYearRankRow[]
  topLawyers: LawyerRankRow[]
  crossBorderCorridors: CorridorRow[]
  frequentCounterparts: CounterpartFirmRow[]
  emblematicFirmDeals: EmblematicDealRow[]
  emblematicMarketDeals: EmblematicDealRow[]
  emblematicFinancialDeals: EmblematicDealRow[]
}
