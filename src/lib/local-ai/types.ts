import type { DataRecord, RegionTransitionRule } from '../api'

export interface LocalAiLastContext {
  regionId?: string
  productId?: string
  sectorId?: string
  year?: string
  lastIntent?: PrimaryIntent
  lastDocId?: string
}

export interface LocalAiDebugInfo {
  intent: PrimaryIntent
  isRanking: boolean
  isLowest: boolean
  matchedSector?: string
  matchedProducts?: string[]
  matchedRegions?: string[]
  year: string
  monthLabel?: string
  typoCorrections?: TypoCorrection[]
  synonymMatches?: SynonymMatch[]
}

export interface LocalAiReply {
  headline: string
  metrics?: Array<{ label: string; value: string; sub?: string }>
  productGroups?: Array<{ title: string; metrics: Array<{ label: string; value: string; sub?: string }> }>
  sectorCards?: Array<{
    sector: string
    products: Array<{ name: string; metrics: Array<{ label: string; value: string; sub?: string }> }>
  }>
  bullets?: string[]
  semulaMenjadiTable?: {
    title: string
    rows: Array<{ label: string; semula: string; menjadi: string; selisihText: string; selisih: number }>
  }
  notes?: Array<{ kategori: string; periode: string; text: string; meta: string }>
  documents?: Array<{ id: string; title: string; file_name: string; mime_type?: string }>
  otherDocuments?: Array<{ id: string; title: string; file_name: string; mime_type?: string }>
  sources: string[]
  followUps: string[]
  resolvedContext?: LocalAiLastContext
  confidence?: {
    score: number
    level: 'tinggi' | 'sedang' | 'rendah'
    reasons: string[]
  }
  debug?: LocalAiDebugInfo
}

export interface LocalAiMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  reply?: LocalAiReply
  timestamp?: string
  auditId?: string
  feedback?: 'up' | 'down'
}

export interface LocalAiContext {
  salesData: DataRecord[]
  stockData: DataRecord[]
  korporasiData: DataRecord[]
  distribusiData: DataRecord[]
  lini1Data: DataRecord[]
  hargaGlobalData: DataRecord[]
  infoAiData: DataRecord[]
  sectors: DataRecord[]
  products: DataRecord[]
  regions: DataRecord[]
  activeYear: string
  regionTransitions?: RegionTransitionRule[]
  lastContext?: LocalAiLastContext
  documents?: Array<{
    id: string
    title: string
    category: string
    doc_number?: string
    periode?: string
    keywords?: string
    summary_text?: string
    extracted_text?: string
    extract_status?: string
    ocr_doc_ok?: number | boolean
    extracted_chars?: number
    extracted_at?: string
    extract_error?: string
    file_name: string
    mime_type?: string
  }>
}

export interface TypoCorrection {
  from: string
  to: string
}

export interface SynonymMatch {
  term: string
  canonical: string
}

export interface TokenizationResult {
  raw: string
  normalized: string
  canonicalText: string
  rawTokens: string[]
  correctedTokens: string[]
  meaningfulTokens: string[]
  contentTokens: string[]
  canonicalTokens: string[]
  typoCorrections: TypoCorrection[]
  synonymMatches: SynonymMatch[]
  hasAny: (keywords: string[]) => boolean
}

export interface EntityRef {
  id: string
  name: string
}

export interface ResolvedEntities {
  regions: EntityRef[]
  primaryRegion: EntityRef | null
  products: EntityRef[]
  primaryProduct: EntityRef | null
  sector: EntityRef | null
  sectors?: EntityRef[]
  isNonSubsidiGroup?: boolean
}

export interface ParsedPeriod {
  yearsMentioned: string[]
  year: string
  months: number[] | null
  singleMonthIdx: number | null
  monthLabel: string
  ymRange: { startYm: string; endYm: string } | null
  matchesPeriod: (periode: unknown, yearOverride?: string) => boolean
  matchesMonthOnly: (periode: unknown) => boolean
}

export type PrimaryIntent =
  | 'audit'
  | 'executive'
  | 'compare'
  | 'cause'
  | 'advice'
  | 'stock_sales'
  | 'stock'
  | 'distribution'
  | 'lini1'
  | 'harga'
  | 'sales'
  | 'notes'
  | 'period_summary'
  | 'fallback'

export interface IntentClassification {
  primary: PrimaryIntent
  isStock: boolean
  isDist: boolean
  isLini1: boolean
  isHarga: boolean
  isRanking: boolean
  isLowest: boolean
  isSalesOrQuota: boolean
  isCausal: boolean
  isAdvice: boolean
  isCompare: boolean
  isExecutive: boolean
  isAudit: boolean
  isFollowUpCue: boolean
}

export interface ComparisonPlan {
  mode: 'regions' | 'years' | 'sectors'
  regionA?: EntityRef
  regionB?: EntityRef
  sectorA?: EntityRef
  sectorB?: EntityRef
  yearA?: string
  yearB?: string
}

export interface QueryPlan {
  lang: TokenizationResult
  period: ParsedPeriod
  entities: ResolvedEntities
  intent: IntentClassification
  comparisonPlan: ComparisonPlan | null
  isFollowUpApplied: boolean
  resolvedContext: LocalAiLastContext
  scopeLabel: string
}

export interface LocalAiAuditEntry {
  id: string
  timestamp: string
  username: string
  userRole?: string
  page: string
  activeYear?: string
  question: string
  reply: LocalAiReply
  feedback?: 'up' | 'down'
}