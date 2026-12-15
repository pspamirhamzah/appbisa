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

  // Jika pengguna meminta ringkasan eksekutif atau audit global tanpa menyebut wilayah/produk, reset konteks lama
  const isGlobalTopicReset =
    !intent.isFollowUpCue &&
    (intent.isExecutive ||
      intent.isAudit ||
      (intent.isRanking && entities.regions.length === 0) ||
      (intent.isStock && lang.hasAny(['safety', 'kritis']) && entities.regions.length === 0)) &&
    entities.regions.length === 0 &&
    entities.products.length === 0 &&
    !entities.sector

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
      if (lastContext.sectorId === 'NON_SUBSIDI') {
        const nonSubSectors = master.sectors
          .filter((s) => {
            const nm = txt(s.NAMA_SEKTOR).toLowerCase()
            return nm.includes('ritel') || nm.includes('retail') || nm.includes('korporasi') || (nm.includes('non') && nm.includes('subsidi'))
          })
          .map((s) => ({ id: txt(s.SEKTOR_ID), name: txt(s.NAMA_SEKTOR) }))
        entities.sector = { id: 'NON_SUBSIDI', name: 'Non Subsidi' }
        entities.sectors = nonSubSectors
        entities.isNonSubsidiGroup = true
        isFollowUpApplied = true
      } else {
        const sFound = master.sectors.find((s) => txt(s.SEKTOR_ID) === lastContext.sectorId)
        if (sFound) {
          entities.sector = { id: txt(sFound.SEKTOR_ID), name: txt(sFound.NAMA_SEKTOR) }
          entities.sectors = [entities.sector]
          entities.isNonSubsidiGroup = false
          isFollowUpApplied = true
        }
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
    : isNonDataShortQuery && lastContext
      ? { ...lastContext }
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