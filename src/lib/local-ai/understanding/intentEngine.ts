import { MONTH_KEYWORDS } from '../constants'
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

  const isStock = lang.hasAny(['stok', 'stock', 'persediaan', 'gudang', 'safety', 'kritis', 'tipis', 'buffer'])
  // Konteks produksi vs distribusi: kata kemasan (curah/inbag/kantong) tidak
  // otomatis berarti distribusi bila pertanyaan jelas tentang produksi/pabrik.
  const hasProductionContext = lang.hasAny(['lini', 'produksi', 'pabrik'])
  const hasDistributionAction = lang.hasAny([
    'distribusi', 'kirim', 'pengiriman', 'truk', 'kapal', 'armada',
    'angkutan', 'moda', 'pengangkutan',
  ])
  const hasPackagingContext = lang.hasAny(['inbag', 'curah', 'kantong'])
  const isLini1 = hasProductionContext
  const isDist = hasDistributionAction || (hasPackagingContext && !hasProductionContext)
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
    lang.hasAny(['bandingkan', 'banding', 'perbandingan', 'komparasi', 'dibanding', 'versus', 'selisih', 'perbedaan', 'beda', 'bedanya', 'yoy']) ||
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

  // Audit kelengkapan hanya dianggap audit bila ada konteks data yang eksplisit.
  // Kata "belum"/"input"/"lengkap" tunggal tidak cukup, dan pertanyaan "cara input"
  // adalah panduan penggunaan, bukan audit data.
  const asksHowToInput =
    lang.hasAny(['cara', 'bagaimana', 'gimana', 'tutorial', 'panduan']) &&
    lang.hasAny(['input', 'isi', 'unggah', 'upload', 'entry', 'entri'])
  const hasCompletenessWord = lang.hasAny([
    'belum', 'kosong', 'diinput', 'input', 'hilang', 'absen', 'lengkap', 'kelengkapan',
  ])
  const hasDataEntryContext = lang.hasAny([
    'data', 'diisi', 'diinput', 'entry', 'entri', 'unggah', 'upload', 'modul',
  ])
  const isAudit =
    !asksHowToInput &&
    (lang.hasAny([
      'audit', 'kelengkapan data', 'kelengkapan input', 'belum diinput', 'belum diisi',
      'belum lengkap', 'belum masuk', 'tidak lengkap', 'data kosong', 'data hilang',
    ]) ||
      (hasCompletenessWord && hasDataEntryContext))

  const isFollowUpCue =
    lang.hasAny([
      'kalau', 'bagaimana', 'gimana', 'stoknya', 'kuotanya', 'realisasinya',
      'distribusinya', 'sarannya', 'harganya', 'itu', 'tersebut',
      'tertingginya', 'terendahnya', 'terbesarnya', 'terkecilnya', 'terbanyaknya',
    ]) ||
    (isRanking && /\b(tertinggi|terendah|terbesar|terkecil|terbanyak)\s*nya\b/.test(lang.raw.toLowerCase()))

  const mentionedMonthCount = MONTH_KEYWORDS.filter((m) =>
    m.keys.some((k) => ` ${norm} `.includes(` ${k} `)),
  ).length
  const hasComparePeriodTarget =
    period.yearsMentioned.length >= 1 ||
    entities.regions.length >= 2 ||
    mentionedMonthCount >= 2 ||
    lang.hasAny(['tahun lalu', 'tahun kemarin', 'thn lalu', 'yoy'])

  let primary: PrimaryIntent = 'fallback'
  if (isAudit) {
    primary = 'audit'
  } else if (isExecutive) {
    primary = 'executive'
  } else if (isCompare && hasComparePeriodTarget) {
    primary = 'compare'
  } else if (isCausal && (!isStock && !isDist && !isLini1 && !isHarga || isSalesOrQuota)) {
    primary = 'cause'
  } else if (isAdvice && (!isStock && !isDist && !isLini1 && !isHarga || isSalesOrQuota)) {
    primary = 'advice'
  } else if (isLini1) {
    primary = 'lini1'
  } else if (isStock && isRanking) {
    primary = 'stock'
  } else if (isStock && isSalesOrQuota) {
    primary = 'stock_sales'
  } else if (isStock) {
    primary = 'stock'
  } else if (isDist) {
    primary = 'distribution'
  } else if (isHarga) {
    primary = 'harga'
  } else if (isSalesOrQuota || isRanking || entities.primaryRegion || entities.primaryProduct || entities.sector) {
    primary = 'sales'
  } else if (period.months !== null || period.yearsMentioned.length > 0 || period.ymRange !== null) {
    primary = 'period_summary'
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