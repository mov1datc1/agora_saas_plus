export interface DealmakerTransaction {
  id: string
  title: string
  type: string
  monto: number | null
  montoString: string
  pais: string
  fecha: string | null
  industria: string
  firmas: string
  empresas: string
  excerpt?: string
}

export interface DealmakerRow {
  id: string
  rankingPosition: number
  rankByDeals: number
  rankByValue: number | null
  abogado: string
  firma: string
  firmaBase: string
  paisFirma: string
  numeroOperaciones: number
  operacionesPublicas: number
  operacionesConfidenciales: number
  montoAcumulado: number
  ticketPromedio: number
  breakdown: {
    ma: number
    financiamientos: number
    emisiones: number
  }
  topArea: string
  transacciones: DealmakerTransaction[]
}

export interface DealmakersApiResponse {
  data: DealmakerRow[]
  topByDeals: DealmakerRow[]
  topByValue: DealmakerRow[]
  stats: {
    totalTransactions: number
    totalDisclosedValue: number
    totalDealmakers: number
    totalFirms: number
    excludedGlobalMegas: number
    leaderByDeals: { name: string; firm: string; deals: number; value: number } | null
    leaderByValue: { name: string; firm: string; deals: number; value: number } | null
  }
  countries: string[]
  firms: string[]
  metadata: {
    totalCount: number
    page: number
    limit: number
    totalPages: number
    country: string
    type: string
    scope: 'local' | 'all'
    excludeGlobalMega: boolean
    dateStart: string
    dateEnd: string
  }
}

export type CardTheme = 'navy' | 'coral' | 'light'
export type CardLayout = 'dual' | 'deals' | 'value'
export type CardMode = 'ranking' | 'spotlight'
