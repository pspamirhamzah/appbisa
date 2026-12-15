import type { QueryPlan } from '../types'

export type ConfidenceLevel = 'tinggi' | 'sedang' | 'rendah'

export interface ConfidenceResult {
  score: number
  level: ConfidenceLevel
  reasons: string[]
}

/**
 * Menghitung tingkat keyakinan jawaban berdasarkan kecukupan data dan kejelasan entitas/periode pertanyaan.
 */
export function evaluateConfidence(
  plan: QueryPlan,
  stats: { matchedRows: number; hasNotes?: boolean; validRows?: number },
): ConfidenceResult {
  let score = 0.5
  const reasons: string[] = []
  const hasMatchedRows = stats.matchedRows > 0
  // Baris bisa ditemukan tetapi nilai metriknya kosong/tidak valid (mis. 0 ton atau NaN).
  const hasInvalidMetricRows =
    hasMatchedRows && stats.validRows !== undefined && stats.validRows <= 0

  if (hasMatchedRows && hasInvalidMetricRows) {
    score -= 0.2
    reasons.push('Baris data ditemukan, tetapi nilai metriknya kosong atau tidak valid.')
  } else if (hasMatchedRows) {
    score += 0.3
  } else if (stats.hasNotes) {
    reasons.push('Hanya ditemukan catatan informasi tanpa baris angka transaksi.')
  } else {
    score -= 0.3
    reasons.push('Tidak ada baris data yang cocok untuk filter periode/entitas ini.')
  }

  if (plan.entities.regions.length > 0) score += 0.08
  if (plan.entities.products.length > 0) score += 0.06
  if (plan.entities.sector) score += 0.06
  if (plan.period.yearsMentioned.length > 0 || plan.period.months !== null || plan.period.ymRange !== null) {
    score += 0.05
  }

  if (plan.intent.primary === 'fallback') {
    score -= 0.2
    reasons.push('Pertanyaan belum menyebutkan indikator atau entitas spesifik.')
  }

  const maxScore = stats.matchedRows === 0 ? 0.25 : hasInvalidMetricRows ? 0.5 : 1
  const clamped = Math.max(0.1, Math.min(maxScore, Number(score.toFixed(2))))
  const level: ConfidenceLevel = clamped >= 0.8 ? 'tinggi' : clamped >= 0.55 ? 'sedang' : 'rendah'

  return { score: clamped, level, reasons }
}