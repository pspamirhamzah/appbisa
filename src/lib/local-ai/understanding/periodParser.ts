import { MONTH_KEYWORDS, MONTHS } from '../constants'
import type { ParsedPeriod, TokenizationResult } from '../types'

function txt(v: unknown): string {
  return String(v ?? '').trim()
}

export function yearOf(p: unknown): string {
  const s = txt(p)
  return s.length >= 4 ? s.slice(0, 4) : ''
}

export function monthOf(p: unknown): number {
  const s = txt(p)
  const m = Number(s.slice(5, 7))
  return Number.isFinite(m) && m >= 1 && m <= 12 ? m - 1 : -1
}

export function ymOf(p: unknown): string {
  const y = yearOf(p)
  const m = monthOf(p)
  if (!y || m < 0) return ''
  return `${y}-${String(m + 1).padStart(2, '0')}`
}

/**
 * Mengurai tahun (dinamis 20xx), bulan, triwulan, semester, serta rentang bulan lintas tahun (YYYY-MM).
 */
export function parsePeriod(
  lang: TokenizationResult,
  defaultYear: string,
  nowDate: Date = new Date(),
): ParsedPeriod {
  const norm = lang.correctedTokens.join(' ')
  const currentCalendarYear = String(nowDate.getFullYear())
  const yearsMentioned = [...new Set(norm.match(/\b(20\d{2})\b/g) || [])]

  let qYear = yearsMentioned[0] || defaultYear
  if (yearsMentioned.length === 0) {
    if (lang.hasAny(['tahun lalu', 'tahun kemarin', 'thn lalu'])) {
      qYear = String(Number(defaultYear || nowDate.getFullYear()) - 1)
    } else if (lang.hasAny(['tahun ini', 'thn ini'])) {
      qYear = defaultYear || currentCalendarYear
    }
  }

  let qMonths: number[] | null = null
  let periodCustomLabel = ''
  let ymRange: { startYm: string; endYm: string } | null = null

  // 1. Triwulan / Kuartal / Semester
  const twMatch = norm.match(/\b(?:triwulan|kuartal|tw|q)\s*(1|2|3|4)\b/)
  const smMatch = norm.match(/\b(?:semester|sem|sm)\s*(1|2)\b/)
  if (twMatch) {
    const q = Number(twMatch[1])
    qMonths = [(q - 1) * 3, (q - 1) * 3 + 1, (q - 1) * 3 + 2]
    periodCustomLabel = `TW ${q}`
  } else if (smMatch) {
    const sm = Number(smMatch[1])
    qMonths = sm === 1 ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11]
    periodCustomLabel = `Semester ${sm}`
  }

  // 2. Nama bulan (termasuk rentang dalam tahun yang sama & lintas tahun)
  if (!qMonths) {
    const foundMonths: Array<{ idx: number; pos: number }> = []
    const pad = ` ${norm} `
    for (const m of MONTH_KEYWORDS) {
      let bestPos = -1
      for (const k of m.keys) {
        const pos = pad.indexOf(` ${k} `)
        if (pos >= 0 && (bestPos < 0 || pos < bestPos)) bestPos = pos
      }
      if (bestPos >= 0) foundMonths.push({ idx: m.idx, pos: bestPos })
    }
    foundMonths.sort((a, b) => a.pos - b.pos)

    const hasDashRangeBetweenMonths =
      foundMonths.length === 2 &&
      /[-\u2013\u2014]/.test(lang.raw) &&
      !/\b(bandingkan|banding|perbandingan|komparasi|dibanding|versus|vs|selisih|perbedaan)\b/.test(norm)

    if (foundMonths.length >= 2 && (/\b(sampai|hingga|ke)\b/.test(norm) || hasDashRangeBetweenMonths)) {
      const mStart = foundMonths[0].idx
      const mEnd = foundMonths[foundMonths.length - 1].idx
      if (yearsMentioned.length >= 2) {
        const yStart = yearsMentioned[0]
        const yEnd = yearsMentioned[yearsMentioned.length - 1]
        const startYm = `${yStart}-${String(mStart + 1).padStart(2, '0')}`
        const endYm = `${yEnd}-${String(mEnd + 1).padStart(2, '0')}`
        ymRange = startYm <= endYm ? { startYm, endYm } : { startYm: endYm, endYm: startYm }
        periodCustomLabel = `${MONTHS[mStart]} ${yStart}–${MONTHS[mEnd]} ${yEnd}`
      } else if (mStart <= mEnd) {
        qMonths = Array.from({ length: mEnd - mStart + 1 }, (_, k) => mStart + k)
        periodCustomLabel = `${MONTHS[mStart]}–${MONTHS[mEnd]}`
      } else {
        // Misal "november sampai februari 2026" tanpa menyebut tahun awal
        const endYearNum = Number(qYear || currentCalendarYear)
        const startYear = String(endYearNum - 1)
        const endYear = String(endYearNum)
        ymRange = {
          startYm: `${startYear}-${String(mStart + 1).padStart(2, '0')}`,
          endYm: `${endYear}-${String(mEnd + 1).padStart(2, '0')}`,
        }
        periodCustomLabel = `${MONTHS[mStart]} ${startYear}–${MONTHS[mEnd]} ${endYear}`
      }
    } else if (foundMonths.length >= 1) {
      qMonths = [foundMonths[0].idx]
    }
  }

  // 3. Angka bulan ("bulan 7", "bln 07", "bulan ke 7", "2026 07", "07 2026")
  if (!qMonths && !ymRange) {
    const numMonthMatch =
      norm.match(/\b(?:bulan|bln)\s*(?:ke\s*)?(1[0-2]|0?[1-9])\b/) ||
      norm.match(/\b20\d{2}\s+(1[0-2]|0?[1-9])\b/) ||
      norm.match(/\b(1[0-2]|0?[1-9])\s+20\d{2}\b/)
    if (numMonthMatch) {
      const mNum = Number(numMonthMatch[1])
      if (mNum >= 1 && mNum <= 12) qMonths = [mNum - 1]
    }
  }

  // 4. Bulan relatif ("bulan ini", "bulan lalu")
  if (!qMonths && !ymRange) {
    if (/\b(?:bulan|bln)\s+(?:ini|sekarang)\b/.test(norm)) {
      qMonths = [nowDate.getMonth()]
    } else if (/\b(?:bulan|bln)\s+(?:lalu|kemarin|sebelumnya)\b/.test(norm)) {
      const prevM = nowDate.getMonth() - 1
      if (prevM < 0) {
        qMonths = [11]
        if (yearsMentioned.length === 0) qYear = String(nowDate.getFullYear() - 1)
      } else {
        qMonths = [prevM]
      }
    }
  }

  const singleMonthIdx = qMonths && qMonths.length === 1 ? qMonths[0] : null
  const monthLabel = periodCustomLabel || (singleMonthIdx !== null ? MONTHS[singleMonthIdx] : '')

  const matchesMonthOnly = (periode: unknown): boolean => {
    if (ymRange) {
      const ym = ymOf(periode)
      return Boolean(ym && ym >= ymRange.startYm && ym <= ymRange.endYm)
    }
    return qMonths === null || qMonths.includes(monthOf(periode))
  }

  const periodObj: ParsedPeriod = {
    yearsMentioned,
    year: qYear,
    months: qMonths,
    singleMonthIdx,
    monthLabel,
    ymRange,
    matchesPeriod: (periode: unknown, yearOverride?: string): boolean => {
      if (ymRange && !yearOverride) {
        const ym = ymOf(periode)
        return Boolean(ym && ym >= ymRange.startYm && ym <= ymRange.endYm)
      }
      const targetYear = yearOverride ?? periodObj.year
      if (targetYear && yearOf(periode) !== targetYear) return false
      return qMonths === null || qMonths.includes(monthOf(periode))
    },
    matchesMonthOnly,
  }

  return periodObj
}