import type { DataRecord } from '../../api'
import { MONTHS } from '../constants'
import { monthOf, yearOf, ymOf } from '../understanding/periodParser'

function txt(v: unknown): string {
  return String(v ?? '').trim()
}

function num(v: unknown): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

const SECTOR_ORDER = ['subsidi', 'ritel', 'korporasi']
function sectorRank(name: string): number {
  const idx = SECTOR_ORDER.indexOf(name.trim().toLowerCase())
  return idx >= 0 ? idx : 99
}

export interface SectorTrendItem {
  name: string
  alok: number
  real: number
  pct: number
  momDeltaTon: number | null
  momDeltaPct: number | null
  yoyDeltaTon: number | null
  yoyDeltaPct: number | null
}

export interface TrendAndSectorDiagnostics {
  momDeltaTon: number | null
  momDeltaPct: number | null
  isConsecutiveMom: boolean
  momGapMonths: number
  latestYm: string
  prevYm: string
  yoyDeltaTon: number | null
  yoyDeltaPct: number | null
  yoyPrevYear: string
  activeMonths: number[]
  laggingSectors: Array<{ name: string; alok: number; real: number; pct: number }>
  orderedSectors: SectorTrendItem[]
  worstSectorName: string | null
  hasSubsidiDominant: boolean
}

/**
 * Menganalisis tren MoM (bulan terakhir vs bulan sebelumnya), YoY (vs tahun lalu),
 * serta kontribusi per sektor (urut Subsidi -> Ritel -> Korporasi) untuk menjelaskan penyebab penurunan/ketertinggalan capaian.
 */
export function analyzeSalesTrendAndCauses(
  sourceSales: DataRecord[],
  opts: {
    qYear: string
    months?: number[] | null
    ymRange?: { startYm: string; endYm: string } | null
    matchedRegionIds: Set<string>
    matchedProductIds: Set<string>
    matchedSectorId?: string
    isKorporasi: boolean
    sectorName: (id: unknown) => string
  },
): TrendAndSectorDiagnostics {
  const { qYear, months, ymRange, matchedRegionIds, matchedProductIds, matchedSectorId, isKorporasi, sectorName } = opts

  const matchesCurrentPeriod = (periode: unknown): boolean => {
    if (ymRange) {
      const ym = ymOf(periode)
      return Boolean(ym && ym >= ymRange.startYm && ym <= ymRange.endYm)
    }
    if (qYear && yearOf(periode) !== qYear) return false
    if (months && months.length > 0 && !months.includes(monthOf(periode))) return false
    return true
  }

  const matchesEntity = (r: DataRecord) => {
    const wid = txt(r.WILAYAH_ID)
    if (matchedRegionIds.size > 0 && !matchedRegionIds.has(wid)) return false
    if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
    if (!isKorporasi && matchedSectorId && txt(r.SEKTOR_ID) !== matchedSectorId) return false
    return true
  }

  const byYm = new Map<string, number>()
  const bySector = new Map<
    string,
    { name: string; alok: number; real: number; byYm: Map<string, number>; prevReal: number }
  >()
  let curYearReal = 0

  for (const r of sourceSales) {
    if (!matchesEntity(r)) continue
    if (!matchesCurrentPeriod(r.PERIODE)) continue
    const j = txt(r.JENIS_DATA).toUpperCase()
    const v = num(r.TONASE)
    const ym = ymOf(r.PERIODE)

    const wid = txt(r.WILAYAH_ID)
    const isKorpRow = isKorporasi || (!wid && Boolean(txt(r.PASAR)))
    const sid = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID) || 'UMUM'
    const sName = isKorpRow ? 'Korporasi' : sectorName(sid)

    const secCur = bySector.get(sid) || {
      name: sName,
      alok: 0,
      real: 0,
      byYm: new Map<string, number>(),
      prevReal: 0,
    }

    if (j === 'ALOKASI') {
      secCur.alok += v
    } else if (j === 'REALISASI') {
      curYearReal += v
      secCur.real += v
      if (ym) {
        byYm.set(ym, (byYm.get(ym) || 0) + v)
        secCur.byYm.set(ym, (secCur.byYm.get(ym) || 0) + v)
      }
    }
    bySector.set(sid, secCur)
  }

  const sortedYms = [...byYm.keys()].sort()
  let momDeltaTon: number | null = null
  let momDeltaPct: number | null = null
  let isConsecutiveMom = false
  let momGapMonths = 0
  let latestYmRaw = ''
  let prevYmRaw = ''
  if (sortedYms.length >= 2) {
    latestYmRaw = sortedYms[sortedYms.length - 1]
    prevYmRaw = sortedYms[sortedYms.length - 2]
    const latestIdx = Number(latestYmRaw.slice(0, 4)) * 12 + monthOf(latestYmRaw)
    const prevIdx = Number(prevYmRaw.slice(0, 4)) * 12 + monthOf(prevYmRaw)
    momGapMonths = Number.isFinite(latestIdx - prevIdx) ? latestIdx - prevIdx : 0
    isConsecutiveMom = momGapMonths === 1
    const vLatest = byYm.get(latestYmRaw) || 0
    const vPrev = byYm.get(prevYmRaw) || 0
    momDeltaTon = vLatest - vPrev
    momDeltaPct = vPrev > 0 ? (momDeltaTon / vPrev) * 100 : null
  }

  const prevYear = qYear ? String(Number(qYear) - 1) : ''
  const activeMonths = new Set(sortedYms.map((ym) => monthOf(ym)).filter((m) => m >= 0))
  let prevYearReal = 0
  if (prevYear) {
    for (const r of sourceSales) {
      if (!matchesEntity(r)) continue
      if (yearOf(r.PERIODE) !== prevYear) continue
      if (activeMonths.size > 0 && !activeMonths.has(monthOf(r.PERIODE))) continue
      if (txt(r.JENIS_DATA).toUpperCase() === 'REALISASI') {
        const v = num(r.TONASE)
        prevYearReal += v
        const wid = txt(r.WILAYAH_ID)
        const isKorpRow = isKorporasi || (!wid && Boolean(txt(r.PASAR)))
        const sid = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID) || 'UMUM'
        const secCur = bySector.get(sid)
        if (secCur) secCur.prevReal += v
      }
    }
  }

  const yoyDeltaTon = prevYear && prevYearReal > 0 ? curYearReal - prevYearReal : null
  const yoyDeltaPct = yoyDeltaTon !== null && prevYearReal > 0 ? (yoyDeltaTon / prevYearReal) * 100 : null

  const laggingSectors = [...bySector.values()]
    .filter((s) => s.alok > 0)
    .map((s) => ({ name: s.name, alok: s.alok, real: s.real, pct: (s.real / s.alok) * 100 }))
    .sort((a, b) => a.pct - b.pct)

  const orderedSectors: SectorTrendItem[] = [...bySector.values()]
    .filter((s) => s.alok > 0 || s.real > 0)
    .map((s) => {
      const pct = s.alok > 0 ? (s.real / s.alok) * 100 : 0
      let sMomTon: number | null = null
      let sMomPct: number | null = null
      if (latestYmRaw && prevYmRaw) {
        const vLat = s.byYm.get(latestYmRaw) || 0
        const vPrv = s.byYm.get(prevYmRaw) || 0
        if (vLat > 0 || vPrv > 0) {
          sMomTon = vLat - vPrv
          sMomPct = vPrv > 0 ? (sMomTon / vPrv) * 100 : null
        }
      }
      const sYoyTon = s.prevReal > 0 ? s.real - s.prevReal : null
      const sYoyPct = sYoyTon !== null && s.prevReal > 0 ? (sYoyTon / s.prevReal) * 100 : null
      return {
        name: s.name,
        alok: s.alok,
        real: s.real,
        pct,
        momDeltaTon: sMomTon,
        momDeltaPct: sMomPct,
        yoyDeltaTon: sYoyTon,
        yoyDeltaPct: sYoyPct,
      }
    })
    .sort((a, b) => sectorRank(a.name) - sectorRank(b.name) || a.name.localeCompare(b.name))

  const worstSectorName = laggingSectors[0]?.name ?? null
  const subsidiSec = laggingSectors.find((s) => s.name.toLowerCase().includes('subsidi') && !s.name.toLowerCase().includes('non'))
  const totalAlok = laggingSectors.reduce((acc, s) => acc + s.alok, 0)
  const hasSubsidiDominant = Boolean(subsidiSec && totalAlok > 0 && subsidiSec.alok / totalAlok >= 0.5)

  return {
    momDeltaTon,
    momDeltaPct,
    isConsecutiveMom,
    momGapMonths,
    latestYm: latestYmRaw ? `${MONTHS[monthOf(latestYmRaw)] ?? ''} ${latestYmRaw.slice(0, 4)}`.trim() : '',
    prevYm: prevYmRaw ? `${MONTHS[monthOf(prevYmRaw)] ?? ''} ${prevYmRaw.slice(0, 4)}`.trim() : '',
    yoyDeltaTon,
    yoyDeltaPct,
    yoyPrevYear: prevYear,
    activeMonths: [...activeMonths].sort((a, b) => a - b),
    laggingSectors,
    orderedSectors,
    worstSectorName,
    hasSubsidiDominant,
  }
}