import type { DataRecord } from '../../api'
import type {
  IntentClassification,
  LocalAiLastContext,
  ParsedPeriod,
  ResolvedEntities,
  TokenizationResult,
} from '../types'

function txt(v: unknown): string {
  return String(v ?? '').trim()
}

export interface ContextResolutionOutput {
  isFollowUpApplied: boolean
  resolvedContext: LocalAiLastContext
}

/**
 * Mengelola memori percakapan multi-turn:
 * - Membawa konteks (wilayah, produk, sektor, tahun) saat pertanyaan bersifat lanjutan ("stoknya", "wilayah itu", "tahun sebelumnya")
 * - Mereset konteks yang tidak relevan saat pengguna berpindah ke pertanyaan eksekutif/audit global atau mengganti topik.
 */
export function resolveConversationContext(
  lang: TokenizationResult,
  entities: ResolvedEntities,
  period: ParsedPeriod,
  intent: IntentClassification,
  lastContext: LocalAiLastContext | undefined,
  master: { regions: DataRecord[]; products: DataRecord[]; sectors: DataRecord[] },
): ContextResolutionOutput {
  let isFollowUpApplied = false

  const isGlobalSafetyCheck =
    intent.isStock &&
    entities.regions.length === 0 &&
    !intent.isFollowUpCue &&
    lang.hasAny(['safety', 'kritis', 'stok kritis', 'di bawah safety'])

  const isGlobalRanking =
    intent.isRanking &&
    entities.regions.length === 0 &&
    !intent.isFollowUpCue

  // Jika pengguna meminta ringkasan eksekutif, audit global, cek stok kritis global, atau ranking provinsi tanpa menyebut wilayah, reset konteks lama
  const isGlobalTopicReset =
    ((intent.isExecutive || intent.isAudit) &&
      entities.regions.length === 0 &&
      entities.products.length === 0 &&
      !entities.sector) ||
    isGlobalSafetyCheck ||
    isGlobalRanking

  const hasExplicitNewEntity =
    entities.regions.length > 0 || entities.products.length > 0 || Boolean(entities.sector)

  const asksPreviousYearFromCtx =
    Boolean(lastContext?.year) &&
    period.yearsMentioned.length === 0 &&
    lang.hasAny(['tahun sebelumnya', 'tahun kemarin', 'tahun lalu'])

  const isNonDataShortQuery =
    intent.primary === 'fallback' && !intent.isFollowUpCue && !asksPreviousYearFromCtx

  const shouldCarryContext =
    Boolean(lastContext) &&
    !isGlobalTopicReset &&
    !isNonDataShortQuery &&
    (intent.isFollowUpCue || lang.contentTokens.length <= 3 || asksPreviousYearFromCtx)

  if (shouldCarryContext && lastContext) {
    if (!entities.primaryRegion && lastContext.regionId && !lang.hasAny(['nasional', 'semua wilayah', 'seluruh wilayah'])) {
      const rFound = master.regions.find((r) => txt(r.WILAYAH_ID) === lastContext.regionId)
      if (rFound) {
        const ref = { id: txt(rFound.WILAYAH_ID), name: txt(rFound.NAMA_WILAYAH) }
        entities.regions.push(ref)
        entities.primaryRegion = ref
        isFollowUpApplied = true
      }
    }

    // Jika user ganti wilayah secara eksplisit tapi bertanya metrik lanjutan ("kalau lampung bagaimana stoknya?"), produk/sektor tetap bisa dibawa jika relevan
    if (entities.products.length === 0 && lastContext.productId && (!hasExplicitNewEntity || intent.isFollowUpCue)) {
      const pFound = master.products.find((pr) => txt(pr.PRODUK_ID) === lastContext.productId)
      if (pFound) {
        const ref = { id: txt(pFound.PRODUK_ID), name: txt(pFound.NAMA_PRODUK) }
        entities.products.push(ref)
        entities.primaryProduct = ref
        isFollowUpApplied = true
      }
    }

    if (!entities.sector && lastContext.sectorId && (!hasExplicitNewEntity || intent.isFollowUpCue)) {
      const sFound = master.sectors.find((s) => txt(s.SEKTOR_ID) === lastContext.sectorId)
      if (sFound) {
        entities.sector = { id: txt(sFound.SEKTOR_ID), name: txt(sFound.NAMA_SEKTOR) }
        isFollowUpApplied = true
      }
    }

    if (period.yearsMentioned.length === 0 && !period.ymRange && lastContext.year) {
      if (asksPreviousYearFromCtx) {
        period.year = String(Number(lastContext.year) - 1)
      } else {
        period.year = lastContext.year
      }
      isFollowUpApplied = true
    }
  }

  const resolvedContext: LocalAiLastContext = isGlobalTopicReset
    ? { year: period.year }
    : {
        regionId: entities.primaryRegion?.id,
        productId: entities.primaryProduct?.id,
        sectorId: entities.sector?.id,
        year: period.year,
      }

  return {
    isFollowUpApplied,
    resolvedContext,
  }
}