import type { LocalAiReply, QueryPlan } from '../types'
import { evaluateConfidence } from './confidenceEngine'

/**
 * Response & Quality Control Engine (Fase 5):
 * - Memastikan resolvedContext terpasang konsisten
 * - Menjaga sumber & followUps bebas duplikasi
 * - Memastikan batasan data disampaikan secara transparan jika data kosong atau keyakinan rendah.
 */
export function finalizeReply(
  reply: LocalAiReply,
  plan: QueryPlan,
  stats: { matchedRows: number; validRows?: number; isStaticKnowledge?: boolean },
): LocalAiReply {
  const hasNotes = Boolean(reply.notes && reply.notes.length > 0)
  const matchedRows = stats.matchedRows

  const confidence = stats.isStaticKnowledge
    ? { score: 0.9, level: 'tinggi' as const, reasons: [] }
    : evaluateConfidence(plan, {
      matchedRows,
      hasNotes,
      validRows: stats.validRows,
    })
  const bullets = [...(reply.bullets || [])]

  if (
    !stats.isStaticKnowledge &&
    confidence.level === 'rendah' &&
    matchedRows === 0 &&
    !bullets.some((b) => b.includes('Catatan Data'))
  ) {
    bullets.push(
      '**Catatan Data:** Data untuk kombinasi filter ini belum tersedia di memori dashboard; pastikan periode/wilayah sudah diinput atau pilih saran di bawah.',
    )
  }

  return {
    ...reply,
    bullets: bullets.length > 0 ? bullets : undefined,
    sources: [...new Set(reply.sources.filter(Boolean))],
    followUps: [...new Set(reply.followUps.filter(Boolean))].slice(0, 6),
    resolvedContext: reply.resolvedContext ?? plan.resolvedContext,
    confidence,
  }
}