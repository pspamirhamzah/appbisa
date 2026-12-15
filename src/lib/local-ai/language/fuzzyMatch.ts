import { DOMAIN_VOCABULARY } from '../constants'
import type { TypoCorrection } from '../types'

// Kata umum Indonesia yang tidak boleh dikoreksi menjadi istilah domain (mis. bukan->bulan, sini->lini, lalu->kalau)
export const NON_TYPO_COMMON_WORDS = new Set([
  'bukan', 'untuk', 'dalam', 'bulan', 'tahun', 'kalau', 'tidak', 'belum',
  'sudah', 'karena', 'antara', 'semua', 'setiap', 'lainnya', 'punya', 'serta',
  'harus', 'boleh', 'dapat', 'mampu', 'lebih', 'kurang', 'tinggi', 'rendah',
  'besar', 'kecil', 'cepat', 'lambat', 'hasil', 'masuk', 'keluar', 'pakai',
  'ambil', 'lihat', 'tanya', 'jawab', 'bantu', 'mohon', 'terima', 'kasih',
  'selamat', 'pagi', 'siang', 'malam', 'hanya', 'masih', 'sedang', 'telah',
  'perlu', 'wajib', 'sini', 'kini', 'situ', 'area', 'beli', 'kali', 'lalu',
  'rata', 'cara', 'data', 'info', 'saat', 'hari', 'minggu',
])

/**
 * Mengecek apakah dua kata memiliki jarak edit (Levenshtein + transposisi berdekatan) <= 1.
 * Kata dengan panjang < 5 harus cocok persis untuk menghindari false positive pada kata umum 4 huruf.
 */
export function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false

  let i = 0
  let j = 0
  let diffs = 0

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
    } else if (a.length === b.length && i + 1 < a.length && a[i] === b[j + 1] && a[i + 1] === b[j]) {
      diffs++
      if (diffs > 1) return false
      i += 2
      j += 2
    } else {
      diffs++
      if (diffs > 1) return false
      if (a.length > b.length) i++
      else if (b.length > a.length) j++
      else {
        i++
        j++
      }
    }
  }

  return diffs + (a.length - i) + (b.length - j) <= 1
}

/**
 * Mengoreksi salah ketik ringan (edit distance <= 1) pada token berdasarkan kosakata domain APP Bisa.
 */
export function correctDomainTypos(
  tokens: string[],
  extraVocabulary: string[] = [],
): { correctedTokens: string[]; corrections: TypoCorrection[] } {
  const vocab = extraVocabulary.length > 0
    ? [...new Set([...DOMAIN_VOCABULARY, ...extraVocabulary])]
    : DOMAIN_VOCABULARY
  const vocabSet = new Set(vocab)
  const corrections: TypoCorrection[] = []

  const correctedTokens = tokens.map((tk) => {
    if (tk.length < 5 || /^\d+$/.test(tk) || vocabSet.has(tk) || NON_TYPO_COMMON_WORDS.has(tk)) return tk
    const match = vocab.find((target) => editDistanceAtMostOne(tk, target))
    if (match && match !== tk) {
      corrections.push({ from: tk, to: match })
      return match
    }
    return tk
  })

  return { correctedTokens, corrections }
}