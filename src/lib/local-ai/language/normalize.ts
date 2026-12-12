const SLANG_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bbrp\b/g, 'berapa'],
  [/\bgmn\b/g, 'gimana'],
  [/\bgmna\b/g, 'gimana'],
  [/\bthn\b/g, 'tahun'],
  [/\bbln\b/g, 'bulan'],
  [/\byg\b/g, 'yang'],
  [/\butk\b/g, 'untuk'],
  [/\bdg\b/g, 'dengan'],
  [/\bdgn\b/g, 'dengan'],
  [/\bsdh\b/g, 'sudah'],
  [/\budh\b/g, 'sudah'],
  [/\bblm\b/g, 'belum'],
  [/\bkrn\b/g, 'karena'],
  [/\bsampai\s+dengan\b/g, 'sampai'],
  [/\bs\s+d\b/g, 'sampai'],
  [/\bsd\b/g, 'sampai'],
]

/**
 * Normalisasi dasar teks pertanyaan agar konsisten untuk pencocokan entitas dan kata kunci.
 */
export function normalizeAiText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/([a-z0-9])[-/]([a-z0-9])/g, '$1 $2')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\bsumatra\b/g, 'sumatera')
    .replace(/\blini\s+(satu|i)\b/g, 'lini 1')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Normalisasi lanjutan dengan perluasan singkatan/bahasa informal umum Indonesia.
 */
export function normalizeInformalText(raw: string): string {
  let text = normalizeAiText(raw)
  for (const [pattern, replacement] of SLANG_REPLACEMENTS) {
    text = text.replace(pattern, replacement)
  }
  return text.replace(/\s+/g, ' ').trim()
}