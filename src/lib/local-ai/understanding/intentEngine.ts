import type { IntentClassification, ParsedPeriod, PrimaryIntent, ResolvedEntities, TokenizationResult } from '../types'

/**
 * Mengklasifikasikan tujuan pertanyaan (intent) dengan memisahkan analisis penyebab vs rekomendasi/saran.
 */
export function classifyIntent(
  lang: TokenizationResult,
  entities: ResolvedEntities,
  period: ParsedPeriod,
): IntentClassification {
  const norm = lang.correctedTokens.join(' ')

  const isStock = lang.hasAny(['stok', 'persediaan', 'gudang', 'safety', 'kritis', 'tipis', 'buffer'])
  const isDist = lang.hasAny([
    'distribusi', 'kirim', 'pengiriman', 'truk', 'kapal', 'inbag',
    'curah', 'kantong', 'armada', 'angkutan', 'moda', 'pengangkutan',
  ])
  const isLini1 = lang.hasAny(['lini', 'produksi', 'pabrik'])
  const isHarga = lang.hasAny(['harga', 'global', 'fob', 'usd'])
  const isRanking = lang.hasAny([
    'tertinggi', 'terbesar', 'terbanyak', 'top', 'terbaik', 'teratas', 'juara',
    'terendah', 'terkecil', 'terbawah', 'paling', 'lambat', 'tertinggal',
  ])
  const isLowest = lang.hasAny([
    'terendah', 'terkecil', 'terbawah', 'minim', 'kurang',
    'sedikit', 'lambat', 'tertinggal', 'buruk',
  ])
  const isSalesOrQuota = lang.hasAny([
    'kuota', 'alokasi', 'jatah', 'pagu', 'target', 'rkap', 'realisasi',
    'penjualan', 'penyaluran', 'capaian', 'pencapaian', 'penyerapan', 'serapan',
    'persen', 'persentase', 'terjual', 'volume', 'tonase', 'subsidi', 'korporasi',
  ])

  const isCausal = lang.hasAny(['mengapa', 'kenapa', 'penyebab', 'hambatan', 'kendala', 'menurun', 'turun'])
  const isAdvice = lang.hasAny([
    'saran', 'solusi', 'strategi', 'rekomendasi', 'tips', 'cara', 'upaya',
    'kejar', 'percepat', 'percepatan', 'akselerasi', 'tercapai', 'genjot',
    'evaluasi', 'tindakan',
  ])

  const isCompare =
    lang.hasAny(['bandingkan', 'banding', 'perbandingan', 'komparasi', 'dibanding', 'versus', 'selisih', 'perbedaan', 'yoy']) ||
    /\bvs\b/.test(norm)

  const isExecutive =
    lang.hasAny(['eksekutif', 'perhatian', 'briefing', 'keseluruhan', 'overview']) ||
    (lang.hasAny(['ringkasan']) &&
      !isStock &&
      !isDist &&
      !isLini1 &&
      !isHarga &&
      !isSalesOrQuota &&
      !entities.primaryRegion &&
      !entities.primaryProduct)

  const isAudit = lang.hasAny(['belum', 'kosong', 'diinput', 'input', 'lengkap', 'kelengkapan', 'hilang', 'absen'])

  const isFollowUpCue = lang.hasAny([
    'kalau', 'bagaimana', 'gimana', 'stoknya', 'kuotanya', 'realisasinya',
    'distribusinya', 'sarannya', 'harganya', 'itu', 'tersebut',
  ])

  let primary: PrimaryIntent = 'fallback'
  if (isAudit) {
    primary = 'audit'
  } else if (isExecutive) {
    primary = 'executive'
  } else if (isCompare && (period.yearsMentioned.length >= 1 || entities.regions.length >= 2)) {
    primary = 'compare'
  } else if (isCausal && (!isStock && !isDist && !isLini1 && !isHarga || isSalesOrQuota)) {
    primary = 'cause'
  } else if (isAdvice && (!isStock && !isDist && !isLini1 && !isHarga || isSalesOrQuota)) {
    primary = 'advice'
  } else if (isStock && isSalesOrQuota) {
    primary = 'stock_sales'
  } else if (isStock) {
    primary = 'stock'
  } else if (isDist) {
    primary = 'distribution'
  } else if (isLini1) {
    primary = 'lini1'
  } else if (isHarga) {
    primary = 'harga'
  } else if (isSalesOrQuota || isRanking || entities.primaryRegion || entities.primaryProduct || entities.sector) {
    primary = 'sales'
  }

  return {
    primary,
    isStock,
    isDist,
    isLini1,
    isHarga,
    isRanking,
    isLowest,
    isSalesOrQuota,
    isCausal,
    isAdvice,
    isCompare,
    isExecutive,
    isAudit,
    isFollowUpCue,
  }
}