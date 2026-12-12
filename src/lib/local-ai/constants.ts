export const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
]

export const REGION_ALIASES: Record<string, string[]> = {
  sumbar: ['sumatera barat', 'sumbar'],
  sumsel: ['sumatera selatan', 'sumsel'],
  sumut: ['sumatera utara', 'sumut'],
  jateng: ['jawa tengah', 'jateng'],
  jatim: ['jawa timur', 'jatim'],
  jabar: ['jawa barat', 'jabar'],
  babel: ['bangka belitung', 'babel'],
  sulsel: ['sulawesi selatan', 'sulsel'],
  sulut: ['sulawesi utara', 'sulut'],
  sulteng: ['sulawesi tengah', 'sulteng'],
  sultra: ['sulawesi tenggara', 'sultra'],
  kaltim: ['kalimantan timur', 'kaltim'],
  kalbar: ['kalimantan barat', 'kalbar'],
  kalsel: ['kalimantan selatan', 'kalsel'],
  kalteng: ['kalimantan tengah', 'kalteng'],
  diy: ['yogyakarta', 'diy', 'jogja'],
  dki: ['jakarta', 'dki'],
  ntb: ['nusa tenggara barat', 'ntb'],
  ntt: ['nusa tenggara timur', 'ntt'],
  kepri: ['kepulauan riau', 'kepri'],
}

// Stopwords gramatikal murni yang aman dibuang saat pencocokan konten
export const STOPWORDS = new Set([
  'tolong', 'dong', 'coba', 'ya', 'yang', 'di', 'ke', 'untuk', 'dari',
  'dan', 'atau', 'apa', 'ada', 'ini', 'itu', 'saja', 'aja', 'nya',
  'kira', 'saat', 'sekarang', 'nih', 'sih', 'kah', 'deh', 'lur',
])

// Kata tanya/konteks yang tetap bermakna untuk intent & follow-up (dipisah dari STOPWORDS)
export const MEANINGFUL_QUERY_WORDS = new Set([
  'berapa', 'brp', 'cek', 'bagaimana', 'gimana', 'mengapa', 'kenapa',
  'tahun', 'bulan', 'info', 'informasi', 'data', 'jumlah', 'total',
  'kalau', 'bandingkan', 'ringkasan', 'status', 'update',
])

// Backward-compatible alias untuk legacy callers
export const FILLER_WORDS = new Set([
  ...STOPWORDS,
  'berapa', 'brp', 'cek', 'bagaimana', 'gimana', 'tahun', 'bulan',
  'info', 'informasi', 'data', 'jumlah', 'total',
])

export const MONTH_KEYWORDS: Array<{ idx: number; keys: string[] }> = [
  { idx: 0, keys: ['januari', 'jan'] },
  { idx: 1, keys: ['februari', 'feb', 'pebruari'] },
  { idx: 2, keys: ['maret', 'mar'] },
  { idx: 3, keys: ['april', 'apr'] },
  { idx: 4, keys: ['mei', 'may'] },
  { idx: 5, keys: ['juni', 'jun'] },
  { idx: 6, keys: ['juli', 'jul'] },
  { idx: 7, keys: ['agustus', 'agu', 'agt', 'aug'] },
  { idx: 8, keys: ['september', 'sep', 'sept'] },
  { idx: 9, keys: ['oktober', 'okt', 'oct'] },
  { idx: 10, keys: ['november', 'nov', 'nop'] },
  { idx: 11, keys: ['desember', 'des', 'dec'] },
]

// Kosakata domain pupuk & APP Bisa V2 untuk koreksi salah ketik (fuzzy match)
export const DOMAIN_VOCABULARY: string[] = [
  'realisasi', 'alokasi', 'kuota', 'jatah', 'pagu', 'target', 'rkap',
  'penjualan', 'penyaluran', 'capaian', 'pencapaian', 'penyerapan', 'serapan',
  'terjual', 'volume', 'tonase', 'subsidi', 'nonsubsidi', 'korporasi', 'ritel',
  'stok', 'persediaan', 'gudang', 'safety', 'kritis', 'tipis', 'buffer',
  'distribusi', 'kirim', 'pengiriman', 'truk', 'kapal', 'inbag', 'curah',
  'kantong', 'armada', 'angkutan', 'moda', 'pengangkutan',
  'lini', 'produksi', 'pabrik', 'harga', 'global', 'ekspor',
  'ringkasan', 'eksekutif', 'briefing', 'overview', 'keseluruhan',
  'bandingkan', 'perbandingan', 'komparasi', 'dibanding', 'versus', 'selisih',
  'saran', 'solusi', 'strategi', 'kebijakan', 'rekomendasi', 'percepatan',
  'akselerasi', 'tercapai', 'mengapa', 'kenapa', 'penyebab', 'hambatan', 'kendala',
  'tertinggi', 'terbesar', 'terbanyak', 'terbaik', 'teratas',
  'terendah', 'terkecil', 'terbawah', 'tertinggal', 'lambat',
  'belum', 'kosong', 'diinput', 'lengkap', 'kelengkapan',
  'sumatera', 'kalimantan', 'sulawesi', 'jawa', 'lampung', 'palembang',
  'bengkulu', 'jambi', 'riau', 'aceh', 'banten', 'bali', 'papua', 'maluku',
  'urea', 'npk', 'phonska', 'organik', 'petroganik',
  ...MONTH_KEYWORDS.flatMap((m) => m.keys),
]