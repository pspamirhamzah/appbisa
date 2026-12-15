import type { QueryPlan } from '../types'
import { normalizeAiText } from '../language/normalize'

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
 * Menghasilkan saran klarifikasi singkat saat pertanyaan masih umum atau data kosong.
 */
export function buildClarificationFollowUps(
  plan: QueryPlan,
  available: { years: string[]; sectorNames: string[]; productNames: string[] },
): { followUps: string[]; hintBullet?: string } {
  const regText = plan.entities.primaryRegion ? toTitle(plan.entities.primaryRegion.name) : ''
  const secText = plan.entities.sector ? toTitle(plan.entities.sector.name) : ''
  const cleanQ = (parts: string[]) => parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
  const secNorm = plan.entities.sector ? normalizeAiText(plan.entities.sector.name) : ''
  const isSubsidiSector = !secNorm || (secNorm.includes('subsidi') && !secNorm.includes('non'))
  // Istilah klarifikasi mengikuti konteks pertanyaan, bukan selalu "Alokasi".
  const metricTerm = plan.intent.isCompare
    ? 'Perbandingan'
    : plan.intent.isHarga
      ? 'Harga'
      : plan.intent.isStock && plan.intent.isSalesOrQuota
        ? 'Stok & Realisasi'
        : plan.intent.isStock
          ? 'Stok'
          : plan.intent.isDist
            ? 'Distribusi'
            : plan.intent.isLini1
              ? 'Produksi'
              : plan.entities.sector && !isSubsidiSector
                ? 'RKAP'
                : 'Alokasi'

  const followUps: string[] = []
  const missingSector = !plan.entities.sector && available.sectorNames.length > 1
  const missingProduct = plan.entities.products.length === 0 && available.productNames.length > 1
  const missingYear = plan.period.yearsMentioned.length === 0 && available.years.length > 1

  if (missingSector) {
    for (const s of available.sectorNames.slice(0, 3)) {
      followUps.push(cleanQ([metricTerm, toTitle(s), regText, plan.period.year]))
    }
  }
  if (missingProduct) {
    const pNames = available.productNames.map(toTitle)
    for (const pName of pNames.slice(0, 2)) {
      followUps.push(cleanQ([metricTerm, secText, regText, pName, plan.period.year]))
    }
    if (pNames.length >= 2) {
      followUps.push(cleanQ([metricTerm, secText, regText, `${pNames[0]} dan ${pNames[1]}`, plan.period.year]))
    }
  }
  if (missingYear) {
    for (const yr of available.years.filter((y) => y !== plan.period.year).slice(0, 2)) {
      followUps.push(cleanQ([metricTerm, secText, regText, yr]))
    }
  }

  const missingDims = [
    ...(missingYear ? ['tahun'] : []),
    ...(missingSector ? ['sektor'] : []),
    ...(missingProduct ? [`produk (${available.productNames.slice(0, 3).map(toTitle).join(' / ')})`] : []),
  ]

  const hintBullet =
    missingDims.length > 0
      ? `**Persempit Jawaban:** Pertanyaan masih bersifat umum — pilih ${missingDims.join(', ')} di tombol bawah jika ingin data lebih spesifik.`
      : undefined

  return { followUps: [...new Set(followUps)], hintBullet }
}