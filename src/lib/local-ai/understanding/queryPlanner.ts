import { resolveConversationContext } from '../conversation/conversationMemory'
import { normalizeAiText } from '../language/normalize'
import { tokenizeQuery } from '../language/tokenizer'
import type { DataRecord } from '../../api'
import type { ComparisonPlan, LocalAiContext, QueryPlan } from '../types'
import { resolveEntities } from './entityResolver'
import { classifyIntent } from './intentEngine'
import { parsePeriod, yearOf } from './periodParser'

function txt(v: unknown): string {
  return String(v ?? '').trim()
}

function toTitle(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => {
      if (['dki', 'di', 'ntb', 'ntt', 'npk'].includes(w)) return w.toUpperCase()
      return w.charAt(0).toUpperCase() + w.slice(1)
    })
    .join(' ')
}

/**
 * Menyusun rencana analisis (QueryPlan) secara berurutan:
 * Language Engine -> Period Parser -> Entity Resolver -> Conversation Memory -> Intent & Comparison Plan.
 */
const vocabCache = new WeakMap<DataRecord[], string[]>()
const yearSetCache = new WeakMap<DataRecord[], Set<string>>()

function extractVocabWords(rows: DataRecord[], field: string): string[] {
  const cached = vocabCache.get(rows)
  if (cached) return cached
  const words = rows
    .map((r) => normalizeAiText(txt(r[field])))
    .flatMap((s) => s.split(' '))
    .filter((w) => w.length >= 4)
  vocabCache.set(rows, words)
  return words
}

function getYearSet(rows: DataRecord[]): Set<string> {
  const cached = yearSetCache.get(rows)
  if (cached) return cached
  const set = new Set<string>()
  for (const r of rows) {
    const y = yearOf(r.PERIODE)
    if (y) set.add(y)
  }
  yearSetCache.set(rows, set)
  return set
}

export function buildQueryPlan(rawQuestion: string, ctx: LocalAiContext, nowDate: Date = new Date()): QueryPlan {
  const {
    salesData,
    stockData,
    korporasiData,
    distribusiData,
    lini1Data,
    hargaGlobalData,
    sectors,
    products,
    regions,
    activeYear,
    lastContext,
  } = ctx

  const dynamicVocab = [
    ...extractVocabWords(regions, 'NAMA_WILAYAH'),
    ...extractVocabWords(products, 'NAMA_PRODUK'),
    ...extractVocabWords(sectors, 'NAMA_SEKTOR'),
  ]

  const lang = tokenizeQuery(rawQuestion, dynamicVocab)

  const currentCalendarYear = String(nowDate.getFullYear())
  const hasCurrentYearData = [
    salesData,
    stockData,
    korporasiData,
    distribusiData,
    lini1Data,
    hargaGlobalData,
  ].some((rows) => getYearSet(rows).has(currentCalendarYear))
  const defaultYear = activeYear || (hasCurrentYearData ? currentCalendarYear : '')

  const period = parsePeriod(lang, defaultYear, nowDate)
  const entities = resolveEntities(lang, { regions, products, sectors })
  const preliminaryIntent = classifyIntent(lang, entities, period)

  // Fase 3: Conversation Memory (multi-turn context + reset topik otomatis) sebelum analisis
  const { isFollowUpApplied, resolvedContext } = resolveConversationContext(
    lang,
    entities,
    period,
    preliminaryIntent,
    lastContext,
    { regions, products, sectors },
  )

  const intent = classifyIntent(lang, entities, period)

  // Bawa metrik topik sebelumnya untuk follow-up singkat berentitas seperti "Kalau Lampung?" setelah cek stok/distribusi/harga.
  const hasExplicitMetric =
    intent.isStock ||
    intent.isDist ||
    intent.isLini1 ||
    intent.isHarga ||
    intent.isSalesOrQuota ||
    intent.isCompare ||
    intent.isAudit ||
    intent.isExecutive ||
    intent.isRanking ||
    intent.isCausal ||
    intent.isAdvice
  const hasEntityOrPeriod =
    entities.regions.length > 0 ||
    entities.products.length > 0 ||
    Boolean(entities.sector) ||
    period.yearsMentioned.length > 0 ||
    period.months !== null
  const isTopicRankingFollowUp =
    Boolean(lastContext?.lastIntent && ['harga', 'stock', 'distribution', 'lini1', 'stock_sales'].includes(lastContext.lastIntent)) &&
    intent.isRanking &&
    !intent.isSalesOrQuota &&
    !intent.isStock &&
    !intent.isDist &&
    !intent.isLini1 &&
    !intent.isAudit &&
    !intent.isExecutive &&
    !intent.isCompare &&
    !entities.sector &&
    entities.regions.length === 0

  if (isTopicRankingFollowUp && lastContext?.productId && entities.products.length === 0) {
    const pFound = products.find((pr) => txt(pr.PRODUK_ID) === lastContext.productId)
    if (pFound) {
      const ref = { id: txt(pFound.PRODUK_ID), name: txt(pFound.NAMA_PRODUK) }
      entities.products.push(ref)
      entities.primaryProduct = ref
      resolvedContext.productId = ref.id
    }
  }

  if (
    lastContext?.lastIntent &&
    ((!hasExplicitMetric && hasEntityOrPeriod && (intent.isFollowUpCue || lang.contentTokens.length <= 3)) ||
      isTopicRankingFollowUp)
  ) {
    if (lastContext.lastIntent === 'stock') {
      intent.isStock = true
      intent.primary = 'stock'
    } else if (lastContext.lastIntent === 'distribution') {
      intent.isDist = true
      intent.primary = 'distribution'
    } else if (lastContext.lastIntent === 'lini1') {
      intent.isLini1 = true
      intent.primary = 'lini1'
    } else if (lastContext.lastIntent === 'harga') {
      intent.isHarga = true
      intent.primary = 'harga'
    } else if (lastContext.lastIntent === 'stock_sales') {
      intent.isStock = true
      intent.isSalesOrQuota = true
      intent.primary = 'stock_sales'
    }
  }
  resolvedContext.lastIntent = intent.primary

  let comparisonPlan: ComparisonPlan | null = null
  if (intent.isCompare) {
    const qNormCmp = lang.normalized
    const hasNonSubCmp = lang.hasAny(['non subsidi', 'nonsubsidi', 'komersil', 'komersial'])
    const qNoNonSub = qNormCmp.replace(/\bnon\s+subsidi\b|\bnonsubsidi\b/g, ' ')
    const hasSubCmp = /\b(subsidi|pso)\b/.test(qNoNonSub)
    const hasRitelCmp = /\b(ritel|retail)\b/.test(qNormCmp)
    const hasKorpCmp = /\b(korporasi|ekspor)\b/.test(qNormCmp)

    const findSec = (kw: string, excludeKw?: string) => {
      const f = sectors.find((s) => {
        const nm = String(s.NAMA_SEKTOR || '').toLowerCase()
        return nm.includes(kw) && (!excludeKw || !nm.includes(excludeKw))
      })
      return f ? { id: String(f.SEKTOR_ID || ''), name: String(f.NAMA_SEKTOR || '') } : null
    }

    const cmpSectors: Array<{ id: string; name: string }> = []
    if (hasSubCmp) {
      const s = findSec('subsidi', 'non')
      if (s) cmpSectors.push(s)
    }
    if (hasNonSubCmp && !hasRitelCmp && !hasKorpCmp) {
      cmpSectors.push({ id: 'NON_SUBSIDI', name: 'Non Subsidi' })
    } else {
      if (hasRitelCmp) {
        const s = findSec('ritel') || findSec('non')
        if (s) cmpSectors.push(s)
      }
      if (hasKorpCmp) {
        const s = findSec('korporasi')
        if (s) cmpSectors.push(s)
      }
    }

    if (entities.regions.length >= 2) {
      comparisonPlan = {
        mode: 'regions',
        regionA: entities.regions[0],
        regionB: entities.regions[1],
      }
    } else if (cmpSectors.length >= 2) {
      comparisonPlan = {
        mode: 'sectors',
        sectorA: cmpSectors[0],
        sectorB: cmpSectors[1],
      }
    } else if (period.yearsMentioned.length >= 2) {
      comparisonPlan = {
        mode: 'years',
        yearA: period.yearsMentioned[0],
        yearB: period.yearsMentioned[1],
      }
    } else if (
      period.yearsMentioned.length === 0 &&
      lang.hasAny(['tahun ini', 'thn ini']) &&
      lang.hasAny(['tahun lalu', 'tahun kemarin', 'thn lalu'])
    ) {
      const yB = defaultYear || currentCalendarYear
      comparisonPlan = {
        mode: 'years',
        yearA: String(Number(yB) - 1),
        yearB: yB,
      }
    } else if (period.yearsMentioned.length === 1 || lang.hasAny(['tahun lalu', 'tahun kemarin', 'yoy'])) {
      const yB = period.year
      const yA = String(Number(yB) - 1)
      comparisonPlan = {
        mode: 'years',
        yearA: yA,
        yearB: yB,
      }
    }
  }

  const scopeLabel = [
    entities.sector?.name ? toTitle(entities.sector.name) : '',
    entities.products.length > 0 ? entities.products.map((mp) => toTitle(mp.name)).join(' & ') : '',
    entities.regions.length > 0 ? entities.regions.map((mr) => toTitle(mr.name)).join(' & ') : '',
    period.monthLabel,
    period.ymRange ? '' : period.year,
  ]
    .filter(Boolean)
    .join(' · ')

  return {
    lang,
    period,
    entities,
    intent,
    comparisonPlan,
    isFollowUpApplied,
    resolvedContext,
    scopeLabel,
  }
}