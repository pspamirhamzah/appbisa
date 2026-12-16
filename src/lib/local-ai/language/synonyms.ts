import type { SynonymMatch } from '../types'

export const PHRASE_SYNONYMS: Array<{ patterns: string[]; canonical: string }> = [
  { patterns: ['di bawah safety', 'dibawah safety', 'kurang dari safety', 'stok tipis', 'stok menipis'], canonical: 'stok kritis' },
  { patterns: ['penyerapan pupuk', 'serapan pupuk', 'serapan alokasi'], canonical: 'realisasi' },
  { patterns: ['nonsubsidi', 'komersil', 'komersial'], canonical: 'non subsidi' },
  { patterns: ['retail'], canonical: 'ritel' },
  { patterns: ['paling lambat', 'paling rendah', 'paling kecil', 'paling sedikit', 'paling kurang'], canonical: 'terendah' },
  { patterns: ['paling tinggi', 'paling besar', 'paling banyak', 'paling cepat'], canonical: 'tertinggi' },
  { patterns: ['tahun sebelumnya', 'tahun kemarin', 'thn lalu'], canonical: 'tahun lalu' },
  { patterns: ['bulan sebelumnya', 'bulan kemarin', 'bln lalu'], canonical: 'bulan lalu' },
  { patterns: ['tidak ada data', 'belum ada data', 'belum masuk', 'belum terisi'], canonical: 'belum diinput' },
]

export const TOKEN_SYNONYMS: Record<string, string> = {
  serapan: 'realisasi',
  penyerapan: 'realisasi',
  terserap: 'realisasi',
  penyaluran: 'realisasi',
  kuota: 'alokasi',
  jatah: 'alokasi',
  pagu: 'alokasi',
  rkap: 'alokasi',
  stock: 'stok',
  stocks: 'stok',
  persediaan: 'stok',
  gudang: 'stok',
  buffer: 'stok',
  tipis: 'kritis',
  menipis: 'kritis',
  pso: 'subsidi',
  ekspor: 'korporasi',
  angkutan: 'distribusi',
  armada: 'distribusi',
  moda: 'distribusi',
  pengangkutan: 'distribusi',
  pengiriman: 'distribusi',
  kantong: 'inbag',
  kebijakan: 'strategi',
  komparasi: 'bandingkan',
  retail: 'ritel',
}

/**
 * Memperluas sinonim frasa dan istilah pupuk/APP Bisa tanpa menghilangkan kata asli.
 */
export function expandSynonyms(
  normalizedText: string,
  tokens: string[],
): { canonicalText: string; canonicalTokens: string[]; synonymMatches: SynonymMatch[] } {
  const synonymMatches: SynonymMatch[] = []
  let canonicalText = normalizedText

  for (const group of PHRASE_SYNONYMS) {
    for (const pat of group.patterns) {
      if (` ${canonicalText} `.includes(` ${pat} `)) {
        synonymMatches.push({ term: pat, canonical: group.canonical })
        if (!` ${canonicalText} `.includes(` ${group.canonical} `)) {
          canonicalText = `${canonicalText} ${group.canonical}`.trim()
        }
      }
    }
  }

  const canonicalSet = new Set<string>(tokens)
  for (const tk of tokens) {
    const mapped = TOKEN_SYNONYMS[tk]
    if (mapped) {
      synonymMatches.push({ term: tk, canonical: mapped })
      canonicalSet.add(mapped)
      if (!` ${canonicalText} `.includes(` ${mapped} `)) {
        canonicalText = `${canonicalText} ${mapped}`.trim()
      }
    }
  }

  return {
    canonicalText,
    canonicalTokens: [...canonicalSet],
    synonymMatches,
  }
}