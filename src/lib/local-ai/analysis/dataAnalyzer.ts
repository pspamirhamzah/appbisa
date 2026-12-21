import type { DataRecord, RegionTransitionRule } from '../../api'
import { normalizeAiText } from '../language/normalize'
import type { EntityRef, ParsedPeriod } from '../types'
import { ymOf } from '../understanding/periodParser'

function txt(v: unknown): string {
  return String(v ?? '').trim()
}

function num(v: unknown): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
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

export interface StockSnapshotResult {
  matchedRows: number
  aktual: number
  safety: number
  rasio: number
  latestYm: string
  byProv: Map<string, { id: string; name: string; aktual: number; safety: number; latestYm: string }>
  criticalProvs: Array<{ id: string; name: string; aktual: number; safety: number }>
}

/**
 * Menghitung posisi stok menggunakan SNAPSHOT BULAN TERAKHIR per (SEKTOR_ID, WILAYAH_ID, PRODUK_ID)
 * ketika tidak ada bulan tunggal yang diminta, agar stok tidak membengkak akibat penjumlahan Jan..Des.
 */
export function analyzeStockSnapshot(
  stockData: DataRecord[],
  opts: {
    period: ParsedPeriod
    matchedRegionIds: Set<string>
    matchedProductIds: Set<string>
    matchedSectorId?: string
    matchedSectorIds?: Set<string>
    regionName: (id: unknown) => string
  },
): StockSnapshotResult {
  const { period, matchedRegionIds, matchedProductIds, matchedSectorId, matchedSectorIds, regionName } = opts

  const filtered = stockData.filter((r) => {
    if (!period.matchesPeriod(r.PERIODE)) return false
    if (matchedRegionIds.size > 0 && !matchedRegionIds.has(txt(r.WILAYAH_ID))) return false
    if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
    if (matchedSectorIds && matchedSectorIds.size > 0) {
      if (!matchedSectorIds.has(txt(r.SEKTOR_ID))) return false
    } else if (matchedSectorId && txt(r.SEKTOR_ID) !== matchedSectorId) {
      return false
    }
    return true
  })

  const byKeyMonth = new Map<
    string,
    { wid: string; secId: string; pid: string; name: string; ym: string; aktual: number; safety: number }
  >()
  let latestYm = ''

  for (const r of filtered) {
    const wid = txt(r.WILAYAH_ID)
    const secId = txt(r.SEKTOR_ID) || 'SEC001'
    const pid = txt(r.PRODUK_ID) || 'PRD001'
    const ym = ymOf(r.PERIODE)
    if (!ym) continue
    if (ym > latestYm) latestYm = ym

    const k = `${secId}|${wid}|${pid}|${ym}`
    const cur = byKeyMonth.get(k) || {
      wid,
      secId,
      pid,
      name: regionName(wid),
      ym,
      aktual: 0,
      safety: 0,
    }
    if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') cur.safety += num(r.TONASE)
    else cur.aktual += num(r.TONASE)
    byKeyMonth.set(k, cur)
  }

  // Ambil snapshot bulan terakhir untuk setiap kombinasi (sektor, wilayah, produk)
  const latestPerKey = new Map<
    string,
    { wid: string; secId: string; pid: string; name: string; ym: string; aktual: number; safety: number }
  >()
  for (const entry of byKeyMonth.values()) {
    const key = `${entry.secId}|${entry.wid}|${entry.pid}`
    const prev = latestPerKey.get(key)
    if (!prev || entry.ym > prev.ym) latestPerKey.set(key, entry)
  }

  let aktual = 0
  let safety = 0
  const byProv = new Map<string, { id: string; name: string; aktual: number; safety: number; latestYm: string }>()

  for (const entry of latestPerKey.values()) {
    aktual += entry.aktual
    safety += entry.safety
    const pCur = byProv.get(entry.wid) || {
      id: entry.wid,
      name: entry.name,
      aktual: 0,
      safety: 0,
      latestYm: entry.ym,
    }
    pCur.aktual += entry.aktual
    pCur.safety += entry.safety
    if (entry.ym > pCur.latestYm) pCur.latestYm = entry.ym
    byProv.set(entry.wid, pCur)
  }

  const criticalProvs = [...byProv.values()].filter((v) => v.safety > 0 && v.aktual < v.safety)
  const rasio = safety > 0 ? (aktual / safety) * 100 : 0

  return {
    matchedRows: filtered.length,
    aktual,
    safety,
    rasio,
    latestYm,
    byProv,
    criticalProvs,
  }
}

/**
 * Memfilter aturan Re-Rayon agar hanya menampilkan aturan yang relevan dengan tahun, wilayah, dan sektor yang ditanya.
 */
export function filterRelevantTransitions(
  regionTransitions: RegionTransitionRule[],
  yearsToCheck: string[],
  matchedRegions: EntityRef[],
  matchedSector: EntityRef | null,
): string[] {
  if (!regionTransitions.length) return []
  if (matchedSector) {
    const msId = normalizeAiText(matchedSector.id)
    const msNm = normalizeAiText(matchedSector.name)
    const isSub = msId === 'sec001' || (msNm.includes('subsidi') && !msNm.includes('non'))
    if (!isSub) return []
  }
  const yrs = new Set(yearsToCheck.filter(Boolean))

  const matched = regionTransitions.filter((r) => {
    if (yrs.size > 0) {
      const effY = txt(r.effective_month).slice(0, 4)
      const endY = txt(r.transition_end_month).slice(0, 4) || effY
      const yearOk = [...yrs].some(
        (y) => (y >= effY && y <= endY) || y === effY || (Number(y) > Number(effY) && yrs.has(effY)),
      )
      if (!yearOk) return false
    }

    if (r.sectors && r.sectors.length > 0) {
      const ruleHasSub = r.sectors.some((rs) => {
        const n = normalizeAiText(rs)
        return n === 'sec001' || (n.includes('subsidi') && !n.includes('non'))
      })
      if (!ruleHasSub) return false
    }

    if (matchedRegions.length > 0) {
      const allRuleRegs = [...(r.outgoing_regions || []), ...(r.incoming_regions || [])].map((x) =>
        normalizeAiText(x),
      )
      const regOk = matchedRegions.some((mr) => {
        const mrName = normalizeAiText(mr.name)
        const mrId = normalizeAiText(mr.id)
        return allRuleRegs.includes(mrName) || allRuleRegs.includes(mrId)
      })
      if (!regOk) return false
    }

    return true
  })

  const fmtYmShort = (ym: string): string => {
    const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(ym || '').trim())
    if (!m) return String(ym || '').trim()
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    return `${months[Number(m[2]) - 1]} ${m[1]}`
  }

  return matched.flatMap((r) => {
    const outStr = (r.outgoing_regions || []).map(toTitle).join(', ')
    const inStr = (r.incoming_regions || []).map(toTitle).join(', ')
    const endStr = r.transition_end_month ? ` (sisa alokasi s.d. ${fmtYmShort(r.transition_end_month)})` : ''
    const lines: string[] = [`**Re-Rayon (TMT ${fmtYmShort(r.effective_month)}):**`]
    if (outStr) lines.push(`  - Keluar: ${outStr}${endStr}`)
    if (inStr) lines.push(`  - Masuk: ${inStr}`)
    if (r.note && String(r.note).trim()) lines.push(`  - Catatan: ${String(r.note).trim()}`)
    return lines
  })
}