/**
 * Normalisasi slang, singkatan, typo frasa, dan fuzzy matching (Levenshtein)
 * untuk pertanyaan pengguna BISAin Aja.
 */

type TypoAmbiguity = { token: string; candidates: string[] }

type NormalizeTyposResult = {
    text: string
    changed: boolean
    ambiguous?: TypoAmbiguity
}

const levenshteinDistance = (a: string, b: string): number => {
    if (a === b) return 0
    const m = a.length
    const n = b.length
    if (m === 0) return n
    if (n === 0) return m
    const prev = new Array<number>(n + 1)
    const curr = new Array<number>(n + 1)
    for (let j = 0; j <= n; j++) prev[j] = j
    for (let i = 1; i <= m; i++) {
        curr[0] = i
        const ca = a.charCodeAt(i - 1)
        for (let j = 1; j <= n; j++) {
            const cost = ca === b.charCodeAt(j - 1) ? 0 : 1
            curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost)
        }
        for (let j = 0; j <= n; j++) prev[j] = curr[j]
    }
    return prev[n]
}

const TYPO_PHRASE_MAP: Array<[RegExp, string]> = [
    [/\bd\s+mna\b/g, 'dimana'],
    [/\bjam\s+bi\b/g, 'jambi'],
    [/\bdalm\s+negeri\b/g, 'dalam negeri'],
    [/\bdalam\s+negri\b/g, 'dalam negeri'],
    [/\bsumatra\s+selatan\b/g, 'sumatera selatan'],
    [/\bsumatera\s+selatann\b/g, 'sumatera selatan'],
    [/\bsumatra\s+utara\b/g, 'sumatera utara'],
    [/\bsumatera\s+utarra\b/g, 'sumatera utara'],
    [/\bsumatra\s+barat\b/g, 'sumatera barat'],
    [/\bjawa\s+baratt\b/g, 'jawa barat'],
    [/\bjawa\s+barar\b/g, 'jawa barat'],
    [/\bjawa\s+tengahh\b/g, 'jawa tengah'],
    [/\bjawa\s+tenggah\b/g, 'jawa tengah'],
    [/\bjawa\s+timurr\b/g, 'jawa timur'],
    [/\bjawa\s+timue\b/g, 'jawa timur'],
    [/\bkalimantan\s+timurr\b/g, 'kalimantan timur'],
    [/\bsulawesi\s+utarra\b/g, 'sulawesi utara'],
    [/\bsulawesi\s+utaraa\b/g, 'sulawesi utara'],
    [/\bsulawesi\s+selatann\b/g, 'sulawesi selatan'],
    [/\bsulawesi\s+tenggah\b/g, 'sulawesi tengah'],
    [/\bsulawesi\s+tenggaraa\b/g, 'sulawesi tenggara'],
    [/\bnpk\s+fk\b/g, 'npk formula khusus'],
]

const TYPO_TOKEN_MAP: Record<string, string> = {
  keaman: 'keamanan',
  dokument: 'dokumen',
  // Fitur & arsip dokumen
  fittur: 'fitur',
  fitru: 'fitur',
  fiturr: 'fitur',
  fitur2: 'fitur',
  featur: 'fitur',
  feature: 'fitur',
  features: 'fitur',
  fiturnya: 'fitur',
  apbisa: 'appbisa',
  appbsa: 'appbisa',
  appbissa: 'appbisa',
  arsipp: 'arsip',
  dokumenn: 'dokumen',
  dokumnt: 'dokumen',
    // Slang / singkatan
    bpr: 'bor',
    bro: 'bor',
    brp: 'berapa',
    brapa: 'berapa',
    berpaa: 'berapa',
    beraap: 'berapa',
    gmn: 'gimana',
    gimna: 'gimana',
    knp: 'kenapa',
    kpn: 'kapan',
    dmn: 'dimana',
    yg: 'yang',
    utk: 'untuk',
    dgn: 'dengan',
    dg: 'dengan',
    sm: 'sama',
    blm: 'belum',
    sdh: 'sudah',
    dr: 'dari',
    pd: 'pada',
    skrg: 'sekarang',
    thn: 'tahun',
    tahunn: 'tahun',
    tahum: 'tahun',
    bln: 'bulan',
    // Istilah utama
    alokasii: 'alokasi',
    alokssi: 'alokasi',
    realisai: 'realisasi',
    realisasii: 'realisasi',
    relisasi: 'realisasi',
    penjulan: 'penjualan',
    wilayaah: 'wilayah',
    wilayh: 'wilayah',
    // Wilayah & singkatan provinsi
    bengkullu: 'bengkulu',
    bengukulu: 'bengkulu',
    bengkuluu: 'bengkulu',
    bengklu: 'bengkulu',
    jambii: 'jambi',
    lampungg: 'lampung',
    lampunng: 'lampung',
    riaau: 'riau',
    riauu: 'riau',
    balii: 'bali',
    jatim: 'jawa timur',
    jatimur: 'jawa timur',
    jabar: 'jawa barat',
    jateng: 'jawa tengah',
    sumsel: 'sumatera selatan',
    sumbar: 'sumatera barat',
    sumut: 'sumatera utara',
    kalimantann: 'kalimantan',
    kalimatan: 'kalimantan',
    kaltim: 'kalimantan timur',
    kalbar: 'kalimantan barat',
    kalteng: 'kalimantan tengah',
    kalsel: 'kalimantan selatan',
    kaltara: 'kalimantan utara',
    sulut: 'sulawesi utara',
    sulsel: 'sulawesi selatan',
    sulteng: 'sulawesi tengah',
    sultra: 'sulawesi tenggara',
    sulbar: 'sulawesi barat',
    // Produk & sektor
    urera: 'urea',
    ureaa: 'urea',
    ure: 'urea',
    npkk: 'npk',
    nkp: 'npk',
    organikk: 'organik',
    orgnik: 'organik',
    petroganik: 'organik',
    amonia: 'ammonia',
    ammonnia: 'ammonia',
    amoniak: 'ammonia',
    subsidii: 'subsidi',
    subdisi: 'subsidi',
    subsdi: 'subsidi',
    ritell: 'ritel',
    retail: 'ritel',
    ritil: 'ritel',
    korporasii: 'korporasi',
    korporas: 'korporasi',
    korporsi: 'korporasi',
    eksporr: 'ekspor',
    eksport: 'ekspor',
    rkapp: 'rkap',
    // Arah provinsi
    utarra: 'utara',
    utaraa: 'utara',
    selatann: 'selatan',
    tenggah: 'tengah',
    tenggaraa: 'tenggara',
    timurr: 'timur',
    timue: 'timur',
    baratt: 'barat',
    barar: 'barat',
}

// Kata-kata baku yang tidak boleh diubah oleh fuzzy matching
const TYPO_EXACT_SAFE_WORDS = new Set([
    'ada', 'aja', 'apa', 'arsip', 'aturan', 'atau', 'bagaimana', 'banding', 'bandingkan',
    'berapa', 'berkas', 'bisa', 'bor', 'bulan', 'capaian', 'cari', 'cek', 'daftar', 'dalam',
    'dan', 'dari', 'data', 'dengan', 'detail', 'di', 'dimana', 'distribusi', 'dokumen', 'dong',
    'eksekutif', 'ekspor', 'gimana', 'global', 'harga', 'ini', 'isi', 'itu', 'jabarkan', 'jika',
    'jumlah', 'kalau', 'kapan', 'karena', 'kategori', 'ke', 'kenapa', 'kepmentan', 'korporasi',
    'lebih', 'lengkap', 'lini', 'lur', 'mana', 'masih', 'mengapa', 'negeri', 'nilai', 'nilainya',
    'nomor', 'npk', 'organik', 'pada', 'pasal', 'pasar', 'penjualan', 'per', 'perbandingan',
    'peraturan', 'periode', 'permentan', 'provinsi', 'pupuk', 'rangkum', 'rayon', 'realisasi',
    'regulasi', 'rinci', 'rincian', 'rincikan', 'ringkas', 'ringkasan', 'ritel', 'rkap', 'saat',
    'safety', 'saja', 'sama', 'saran', 'satu', 'saya', 'sektor', 'semua', 'siapa', 'sisa',
    'stok', 'subsidi', 'sudah', 'surat', 'tahun', 'tanpa', 'target', 'tentang', 'terakhir',
    'terbaru', 'terendah', 'terkait', 'tertinggi', 'tidak', 'ton', 'total', 'tren', 'untuk',
    'urea', 'wilayah', 'yang', 'ammonia', 'alokasi', 'relokasi', 'aplikasi', 'lokasi', 'bantuan', 'masuk', 'amir', 'hamzah', 'kecil', 'besar', 'naik', 'turun', 'beda',
    'utara', 'selatan', 'tengah', 'tenggara', 'barat', 'timur', 'formula', 'khusus', 'za',
    'kalimantan', 'sumatera', 'jawa', 'sulawesi', 'aceh', 'banten', 'bengkulu', 'gorontalo',
    'jakarta', 'jambi', 'lampung', 'maluku', 'papua', 'riau', 'bali', 'yogyakarta',
    'pegunungan', 'bangka', 'belitung', 'kepulauan', 'nusa', 'barat', 'timur', 'sumatra',
    're', 'rerayon', 'realokasi', 'bos', 'bosnya', 'atasan', 'atasannya', 'pimpinan', 'pic',
    'apaan', 'gini', 'gitu', 'nih', 'sih', 'kan', 'dong', 'yah', 'ya', 'kalau', 'kalo',
    'bantu', 'coba', 'lihat', 'tampilkan', 'hitung', 'bandingkan', 'analisis', 'sebab', 'penyebab',
    'serapan', 'bawah', 'atas', 'fitur', 'menu', 'tabel', 'grafik', 'laporan', 'moduls', 'modul',
    'januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember',
])

// Daftar kandidat fuzzy tunggal (33 provinsi + 4 pulau + produk/sektor/istilah)
const TYPO_FUZZY_TARGETS: string[] = [
    'banten', 'bengkulu', 'gorontalo', 'lampung', 'maluku', 'yogyakarta',
    'kalimantan', 'sumatera', 'sulawesi',
    'organik', 'ammonia', 'subsidi', 'korporasi',
    'alokasi', 'realisasi', 'penjualan', 'wilayah', 'distribusi',
]

export function normalizeTypos(qLower: string): NormalizeTyposResult {
    if (!qLower || !qLower.trim()) return { text: qLower, changed: false }
    let text = qLower
    let changed = false

    // 1. Phrase-level replacements first
    for (const [re, replacement] of TYPO_PHRASE_MAP) {
        if (re.test(text)) {
            text = text.replace(re, replacement)
            changed = true
        }
        re.lastIndex = 0
    }

    // 2. Token-level slang/dictionary + Levenshtein fuzzy (<= 2 for len >= 7, <= 1 for len 4-6)
    let ambiguous: TypoAmbiguity | undefined
    const outTokens = text.split(/(\s+|[,.;:?!()]+)/)
    for (let i = 0; i < outTokens.length; i++) {
        const part = outTokens[i]
        if (!part || /^[\s,.;:?!()]+$/.test(part)) continue
        // Never touch numbers or years (2024, 2025, 2026, 2027, etc.)
        if (/^\d+$/.test(part)) continue

        const mapped = TYPO_TOKEN_MAP[part]
        if (mapped) {
            if (mapped !== part) {
                outTokens[i] = mapped
                changed = true
            }
            continue
        }

        if (TYPO_EXACT_SAFE_WORDS.has(part) || part.length <= 3) continue
        if (TYPO_FUZZY_TARGETS.includes(part)) continue

        const maxDist = part.length >= 7 ? 2 : 1
        let bestDist = maxDist + 1
        let bestCands: string[] = []
        for (const target of TYPO_FUZZY_TARGETS) {
            if (Math.abs(target.length - part.length) > maxDist) continue
            const d = levenshteinDistance(part, target)
            if (d <= maxDist) {
                if (d < bestDist) {
                    bestDist = d
                    bestCands = [target]
                } else if (d === bestDist && !bestCands.includes(target)) {
                    bestCands.push(target)
                }
            }
        }
        if (bestCands.length === 1) {
            outTokens[i] = bestCands[0]
            changed = true
        } else if (bestCands.length > 1 && !ambiguous) {
            ambiguous = { token: part, candidates: bestCands.slice(0, 2) }
        }
    }

    const finalText = outTokens.join('')
    return { text: finalText, changed, ambiguous }
}