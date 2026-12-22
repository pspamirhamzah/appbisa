import type { DataRecord } from './api'
import {
  MONTHS,
  normalizeAiText,
  buildQueryPlan,
  analyzeStockSnapshot,
  filterRelevantTransitions,
  analyzeSalesTrendAndCauses,
  buildClarificationFollowUps,
  finalizeReply,
  type LocalAiReply,
  type LocalAiContext,
} from './local-ai'
import { normalizeTypos } from './local-ai/typoNormalizer'
import {
  detectDocRoute,
  searchDocuments,
  answerFromTablesData,
  findDocSourcePageLine,
  buildReadableDocAnswer,
  type DocTableRecord,
  type SearchableDoc,
} from './local-ai/docSearch'
import { formatAssistantStyle, polishReplyTone } from './local-ai/style'
import { tryHandleDomainKnowledge } from './local-ai/domainKnowledge'
import { tryHandleDist } from './local-ai/handlers/distHandler'
import { tryHandleExecutive } from './local-ai/handlers/executiveHandler'
export { normalizeTypos } from './local-ai/typoNormalizer'
export {
  detectDocRoute,
  searchDocuments,
  answerFromTablesData,
  type DocTableRecord,
  type SearchableDoc,
} from './local-ai/docSearch'
export { reasonFromNumericPatterns } from './local-ai/reasoning'
export { formatAssistantStyle, polishReplyTone } from './local-ai/style'


export type {
  LocalAiLastContext,
  LocalAiReply,
  LocalAiMessage,
  LocalAiAuditEntry,
  LocalAiContext,
} from './local-ai'


const txt = (v: unknown) => String(v ?? '').trim()


function num(v: unknown): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}


function fmt(n: number, dec = 0): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: dec,
  }).format(n)
}


function fmtPct(n: number, dec = 1): string {
  return `${n.toLocaleString('id-ID', { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`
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


function yearOf(p: unknown): string {
  const s = txt(p)
  return s.length >= 4 ? s.slice(0, 4) : ''
}


function monthOf(p: unknown): number {
  const s = txt(p)
  const m = Number(s.slice(5, 7))
  return Number.isFinite(m) && m >= 1 && m <= 12 ? m - 1 : -1
}


function fmtPeriod(p: unknown): string {
  const s = txt(p)
  const y = yearOf(s)
  const mIdx = monthOf(s)
  if (!y || mIdx < 0) return s || '—'
  return `${MONTHS[mIdx]} ${y}`
}






export function getQuickPromptsForPage(page: string): string[] {
  switch (page) {
    case 'Stok':
      return [
        'Cek stok di bawah safety',
        'Berapa alokasi subsidi Sumatera Barat?',
        'Ringkasan distribusi truk dan kapal',
      ]
    case 'Distribusi':
      return [
        'Ringkasan distribusi truk dan kapal',
        'Cek stok di bawah safety',
        'Provinsi capaian terendah',
      ]
    case 'Lini 1':
      return [
        'Ringkasan produksi Lini 1',
        'Ringkasan distribusi truk dan kapal',
        'Cek stok di bawah safety',
      ]
    case 'Harga Global':
      return [
        'Update harga global terbaru',
        'Saran agar realisasi tercapai',
        'Provinsi capaian terendah',
      ]
    default:
      return [
        'Ringkasan eksekutif',
        'Saran agar realisasi tercapai',
        'Bandingkan realisasi 2025 vs 2026',
        'Cek stok di bawah safety',
      ]
  }
}


export function formatReplyForWhatsApp(reply: LocalAiReply, question?: string): string {
  const cleanMd = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1')
  const lines: string[] = []
  if (question) lines.push(`Pertanyaan: ${cleanMd(question)}`)
  lines.push(cleanMd(reply.headline))
  if (reply.sectorCards && reply.sectorCards.length > 0) {
    lines.push('')
    for (const sc of reply.sectorCards) {
      lines.push(`[${sc.sector}]`)
      for (const pr of sc.products) {
        lines.push(`• ${pr.name}: ${pr.metrics.map((m) => `${m.label} ${m.value}`).join(' · ')}`)
      }
    }
  } else if (reply.productGroups && reply.productGroups.length > 0) {
    lines.push('')
    for (const pg of reply.productGroups) {
      lines.push(`[${pg.title}]`)
      for (const m of pg.metrics) {
        lines.push(`• ${m.label}: ${m.value}`)
      }
    }
  } else if (reply.metrics && reply.metrics.length > 0) {
    lines.push('')
    for (const m of reply.metrics) lines.push(`• ${m.label}: ${m.value}`)
  }
  if (reply.bullets && reply.bullets.length > 0) {
    lines.push('')
    for (const b of reply.bullets) {
      const plain = cleanMd(b)
      if (plain.startsWith('  - ')) lines.push(`  ◦ ${plain.slice(4)}`)
      else lines.push(`• ${plain}`)
    }
  }
  if (reply.notes && reply.notes.length > 0) {
    lines.push('')
    lines.push('Catatan Informasi:')
    for (const n of reply.notes.slice(0, 3)) lines.push(`• [${n.periode || '-'}] ${n.kategori}: ${n.text}`)
  }
  if (reply.sources.length > 0) {
    lines.push('')
    lines.push(`Sumber: ${reply.sources.join(', ')}`)
  }
  return lines.join('\n')
}



type TurnMemory = {
  question?: string
  regionId?: string
  productId?: string
  year?: string
  sectorId?: string
  docId?: string
}

const INDONESIA_PROVINCE_ALIASES: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: 'Aceh', aliases: ['aceh', 'nad', 'nanggroe aceh darussalam'] },
  { canonical: 'Sumatera Utara', aliases: ['sumatera utara', 'sumut'] },
  { canonical: 'Sumatera Barat', aliases: ['sumatera barat', 'sumbar'] },
  { canonical: 'Riau', aliases: ['riau'] },
  { canonical: 'Kepulauan Riau', aliases: ['kepulauan riau', 'kepri'] },
  { canonical: 'Jambi', aliases: ['jambi'] },
  { canonical: 'Sumatera Selatan', aliases: ['sumatera selatan', 'sumsel'] },
  { canonical: 'Bangka Belitung', aliases: ['bangka belitung', 'babel'] },
  { canonical: 'Bengkulu', aliases: ['bengkulu'] },
  { canonical: 'Lampung', aliases: ['lampung'] },
  { canonical: 'DKI Jakarta', aliases: ['dki jakarta', 'dki', 'jakarta'] },
  { canonical: 'Banten', aliases: ['banten'] },
  { canonical: 'Jawa Barat', aliases: ['jawa barat', 'jabar'] },
  { canonical: 'Jawa Tengah', aliases: ['jawa tengah', 'jateng'] },
  { canonical: 'DI Yogyakarta', aliases: ['di yogyakarta', 'yogyakarta', 'jogja', 'diy'] },
  { canonical: 'Jawa Timur', aliases: ['jawa timur', 'jatim'] },
  { canonical: 'Bali', aliases: ['bali'] },
  { canonical: 'Nusa Tenggara Barat', aliases: ['nusa tenggara barat', 'ntb'] },
  { canonical: 'Nusa Tenggara Timur', aliases: ['nusa tenggara timur', 'ntt'] },
  { canonical: 'Kalimantan Barat', aliases: ['kalimantan barat', 'kalbar'] },
  { canonical: 'Kalimantan Tengah', aliases: ['kalimantan tengah', 'kalteng'] },
  { canonical: 'Kalimantan Selatan', aliases: ['kalimantan selatan', 'kalsel'] },
  { canonical: 'Kalimantan Timur', aliases: ['kalimantan timur', 'kaltim'] },
  { canonical: 'Kalimantan Utara', aliases: ['kalimantan utara', 'kaltara', 'kalut'] },
  { canonical: 'Sulawesi Utara', aliases: ['sulawesi utara', 'sulut'] },
  { canonical: 'Sulawesi Tengah', aliases: ['sulawesi tengah', 'sulteng'] },
  { canonical: 'Sulawesi Selatan', aliases: ['sulawesi selatan', 'sulsel'] },
  { canonical: 'Sulawesi Tenggara', aliases: ['sulawesi tenggara', 'sultra'] },
  { canonical: 'Sulawesi Barat', aliases: ['sulawesi barat', 'sulbar'] },
  { canonical: 'Gorontalo', aliases: ['gorontalo'] },
  { canonical: 'Maluku Utara', aliases: ['maluku utara', 'malut'] },
  { canonical: 'Maluku', aliases: ['maluku'] },
  { canonical: 'Papua Barat', aliases: ['papua barat', 'pabar'] },
  { canonical: 'Papua', aliases: ['papua'] },
]

function isRowActiveLocal(row: DataRecord): boolean {
  const status = String(row.STATUS ?? '').trim().toUpperCase()
  return !status || status === 'AKTIF'
}

/**
 * Menghitung daftar nama wilayah EFEKTIF untuk tahun aktif yang ditanyakan:
 * (a) status aktif di MASTER_WILAYAH,
 * (b) punya baris data pada salesData / stockData / korporasiData untuk tahun aktif,
 * (c) bukan WIL018 NASIONAL.
 */
function getEffectiveRegionNames(ctx: LocalAiContext, targetYear?: string): string[] {
  const year = String(targetYear || ctx.activeYear || '').trim()
  const activeRegionIds = new Set<string>()
  const collectIds = (rows: DataRecord[] | undefined) => {
    if (!Array.isArray(rows)) return
    for (const r of rows) {
      const p = String(r.PERIODE ?? '').trim()
      if (year && !p.startsWith(year)) continue
      const wid = String(r.WILAYAH_ID ?? '').trim().toUpperCase()
      if (wid && wid !== 'WIL018') activeRegionIds.add(wid)
    }
  }
  collectIds(ctx.salesData)
  collectIds(ctx.stockData)
  collectIds(ctx.korporasiData)

  // Jika tahun yang ditanya belum punya baris data sama sekali, JANGAN kembalikan semua MASTER_WILAYAH!
  if (activeRegionIds.size === 0) return []

  const rawRegs = Array.isArray(ctx.regions) ? ctx.regions : []
  const names = rawRegs
    .filter((r) => {
      if (!isRowActiveLocal(r)) return false
      const wid = String(r.WILAYAH_ID ?? '').trim().toUpperCase()
      const nm = String(r.NAMA_WILAYAH ?? '').trim()
      if (!nm || wid === 'WIL018' || nm.toUpperCase() === 'NASIONAL') return false
      if (wid && !activeRegionIds.has(wid)) return false
      return true
    })
    .map((r) => toTitle(String(r.NAMA_WILAYAH ?? '').trim()))
    .filter(Boolean)

  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'id'))
}

const OUT_OF_SCOPE_MESSAGE =
  'Pertanyaan tersebut tidak tersedia dalam data maupun dokumen yang tersedia di aplikasi ini. Data yang tersedia saat ini: Alokasi, Realisasi, Stok, Distribusi, dan Dokumen Arsip. Silakan pilih topik yang ingin ditampilkan.'

function isOutOfScopeQuestion(rawQ: string): boolean {
  const qLow = String(rawQ || '').toLowerCase()
  const hasFertilizerCue = /\b(urea|npk|amonia|ammonia|organik|phonska|pupuk|za)\b/.test(qLow)
  if (hasFertilizerCue) return false
  return /\b(emas|gold|perak|beras|sawit|cpo|kopi|teh|gula|bbm|bensin|solar|batu\s*bara|batubara|nikel|minyak\s+goreng|jagung|kedelai|gandum|cabai|bawang|telur|ayam|daging|presiden|wapres|pilpres|pemilu|politik|cuaca|hujan|gempa|resep|masak|memasak|makan|restoran|film|lagu|musik|sepak\s*bola|bola|timnas|bitcoin|kripto|crypto|ethereum|saham|ihsg|kurs\s+rupiah)\b/.test(
    qLow,
  )
}

function detectUnknownProvinceMention(rawQ: string, ctx: LocalAiContext, targetYear?: string): string | null {
  const qLow = String(rawQ || '').toLowerCase()
  // Jangan blokir pertanyaan dokumen/arsip/regulasi yang menyebut provinsi luar daftar (mis. Kepmentan 2027)
  if (/\b(dokumen|arsip|berkas|file|pdf|surat|sk|kepmentan|permentan|pasal|coa|presentasi)\b/.test(qLow)) {
    return null
  }
  const rawRegs = Array.isArray(ctx.regions) ? ctx.regions : []
  const masterActiveNorm = new Set(
    rawRegs
      .filter((r) => {
        if (!isRowActiveLocal(r)) return false
        const wid = String(r.WILAYAH_ID ?? '').trim().toUpperCase()
        const nm = String(r.NAMA_WILAYAH ?? '').trim().toUpperCase()
        return Boolean(nm) && wid !== 'WIL018' && nm !== 'NASIONAL'
      })
      .map((r) => String(r.NAMA_WILAYAH ?? '').trim().toLowerCase()),
  )
  const effectiveNorm = new Set(
    getEffectiveRegionNames(ctx, targetYear).map((n) => n.toLowerCase()),
  )
  const isStrictAlokOrCmp = /\b(alokasi|kuota|pagu|rkap|banding|bandingin|bandingkan|selisih|beda|bedanya|vs|versus)\b/.test(qLow)
  const hasSpecificProdOrSec = /\b(urea|npk|amonia|ammonia|organik|phonska|subsidi|pso|ritel|retail|korporasi|ekspor|non\s*subsidi)\b/.test(qLow)
  const availYears = getAvailableYearsInData(ctx)
  const isMissingYearQuery = Boolean(
    targetYear && availYears.length > 0 && !availYears.includes(String(targetYear).trim()),
  )
  // Hapus frasa terpanjang dulu agar "kepulauan riau" tidak memicu "riau", dll.
  let scanQ = ` ${qLow.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()} `
  const entries = [...INDONESIA_PROVINCE_ALIASES].sort((a, b) => b.canonical.length - a.canonical.length)
  for (const prov of entries) {
    const sortedAliases = [...prov.aliases].sort((a, b) => b.length - a.length)
    for (const al of sortedAliases) {
      const token = ` ${al} `
      if (scanQ.includes(token)) {
        scanQ = scanQ.split(token).join(' ')
        const canonLow = prov.canonical.toLowerCase()
        const notInMaster = masterActiveNorm.size > 0 && !masterActiveNorm.has(canonLow)
        const notInEffective = effectiveNorm.size > 0 && !effectiveNorm.has(canonLow)
        // 1. Jika tidak ada di MASTER_WILAYAH aktif -> langsung pakai template PSP.
        if (notInMaster) {
          return prov.canonical
        }
        // 2. Jika ADA di MASTER_WILAYAH aktif, namun pertanyaan menyebut produk/sektor spesifik
        //    atau tahun yang tidak tersedia -> biar ditangani buildMissingComboMessage (template produk/tahun).
        if (isStrictAlokOrCmp && notInEffective && !hasSpecificProdOrSec && !isMissingYearQuery) {
          return prov.canonical
        }
        break
      }
    }
  }

  // Fallback generik: deteksi nama tempat tak dikenal (mis. "di Mars?", "di Atlantis?", "di Pluto?")
  // setelah preposisi wilayah ("di", "untuk", "wilayah", "provinsi", "daerah").
  const nonPlaceWords = new Set([
    'mana', 'sini', 'situ', 'sana', 'atas', 'bawah', 'dalam', 'luar', 'depan', 'belakang',
    'awal', 'akhir', 'saat', 'ini', 'itu', 'sekarang', 'nanti', 'kemarin', 'lalu', 'baru', 'lama',
    'tahun', 'bulan', 'periode', 'kuartal', 'triwulan', 'semester', 'hari', 'minggu', 'waktu',
    'januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember',
    'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'agu', 'agt', 'sep', 'okt', 'nov', 'des',
    'd1', 'psp', 'app', 'dashboard', 'aplikasi', 'sistem', 'modul', 'menu', 'tabel', 'arsip',
    'dokumen', 'pdf', 'sheet', 'data', 'database', 'memori', 'halaman', 'layar', 'chart', 'grafik',
    'laporan', 'rekap', 'ringkasan', 'detail', 'rincian', 'catatan', 'informasi', 'info',
    'sektor', 'produk', 'pupuk', 'komoditas', 'lini', 'pabrik', 'gudang', 'safety', 'buffer',
    'pasar', 'negeri', 'ekspor', 'nasional', 'global', 'dunia', 'asean', 'indonesia',
    'sumatera', 'jawa', 'kalimantan', 'sulawesi', 'bali', 'maluku', 'papua', 'nusa', 'tenggara',
    'barat', 'timur', 'tengah', 'utara', 'selatan', 'kepulauan', 'lombok', 'sumbawa',
    'subsidi', 'pso', 'ritel', 'retail', 'korporasi', 'urea', 'npk', 'amonia', 'ammonia', 'organik', 'phonska',
    'inbag', 'curah', 'kantong', 'truk', 'kapal', 'armada', 'moda', 'angkutan', 'fob', 'cfr', 'cif', 'usd',
    'black', 'sea', 'mid', 'east', 'china', 'egypt', 'usa', 'nola', 'india', 'brazil', 'vietnam', 'thailand', 'malaysia',
    'apa', 'saja', 'aja', 'berapa', 'siapa', 'kapan', 'semua', 'seluruh', 'setiap', 'tiap', 'masing',
    'beberapa', 'banyak', 'sedikit', 'lain', 'lainnya', 'bisa', 'harus', 'akan', 'sudah', 'belum',
    'tidak', 'bukan', 'yang', 'dan', 'atau', 'dengan', 'tanpa', 'per', 'dari', 'sumber', 'cek', 'lihat',
    'hitung', 'tampilkan', 'jual', 'kirim', 'simpan', 'stok', 'stock', 'realisasi', 'alokasi', 'rkap',
    'target', 'capaian', 'serapan', 'sisa', 'kelebihan', 'penjualan', 'penyaluran', 'distribusi',
    'pengiriman', 'produksi', 'harga', 'persen', 'persentase', 'ton', 'tonase', 'volume', 'paling',
    'terbesar', 'terkecil', 'tertinggi', 'terendah', 'rata', 'total', 'jumlah', 'daftar', 'list',
    'urutan', 'peringkat', 'top', 'bagaimana', 'gimana', 'kenapa', 'mengapa', 'sebab', 'penyebab',
    'saran', 'solusi', 'strategi', 'rekomendasi', 'kejar', 'percepat', 'upaya', 'cara', 'audit',
    'kelengkapan', 'input', 'isi', 'ubah', 'edit', 'hapus', 'cari', 'buat', 'bikin', 'export', 'unduh',
    'wilayah', 'provinsi', 'daerah', 'kota', 'kabupaten', 'kecamatan', 'desa', 'pulau',
    'aktif', 'nonaktif', 'normal', 'aman', 'kritis', 'tipis', 'kosong', 'hilang', 'penuh',
    'rendah', 'tinggi', 'besar', 'kecil', 'baik', 'buruk', 'sekitar', 'hampir', 'kurang', 'lebih',
    'maksimal', 'minimal', 'tetap', 'juga', 'lagi', 'masih', 'hanya', 'cuma', 'khusus', 'umum',
    'resmi', 'sementara', 'berikut', 'tersebut', 'terkait', 'mengenai', 'tentang', 'berdasarkan',
    'sesuai', 'karena', 'supaya', 'agar', 'sehingga', 'bahwa', 'yaitu', 'yakni', 'seperti', 'contoh',
    'misal', 'misalnya', 'antara', 'termasuk', 'kecuali', 'hingga', 'sampai', 'sejak', 'selama',
    'sebelum', 'sesudah', 'setelah', 'terhadap', 'bagi', 'kepada', 'oleh', 'pada', 'dekat', 'jauh',
    'selain', 'kantor', 'cabang', 'unit', 'pusat', 'regional', 'area', 'zona', 'rayon', 'jaring',
    'distributor', 'kios', 'petani', 'pelanggan', 'konsumen', 'rekanan', 'mitra', 'pihak',
    'semuanya', 'seluruhnya', 'sebagian', 'samping', 'persediaan', 'ketersediaan',
    'alokasinya', 'realisasinya', 'stoknya', 'distribusinya', 'harganya',
  ])
  const knownRegionWords = new Set<string>()
  for (const r of rawRegs) {
    const nm = String(r.NAMA_WILAYAH ?? '').trim().toLowerCase()
    for (const w of nm.split(/\s+/)) if (w.length >= 2) knownRegionWords.add(w)
  }
  for (const prov of INDONESIA_PROVINCE_ALIASES) {
    for (const w of prov.canonical.toLowerCase().split(/\s+/)) if (w.length >= 2) knownRegionWords.add(w)
    for (const al of prov.aliases) {
      for (const w of al.toLowerCase().split(/\s+/)) if (w.length >= 2) knownRegionWords.add(w)
    }
  }
  if (Array.isArray(ctx.korporasiData)) {
    for (const r of ctx.korporasiData) {
      const ps = String(r.PASAR ?? '').trim().toLowerCase()
      for (const w of ps.split(/\s+/)) if (w.length >= 2) knownRegionWords.add(w)
    }
  }
  if (Array.isArray(ctx.hargaGlobalData)) {
    for (const r of ctx.hargaGlobalData) {
      const wp = String(r.WILAYAH_PASAR ?? '').trim().toLowerCase()
      for (const w of wp.split(/\s+/)) if (w.length >= 2) knownRegionWords.add(w)
    }
  }
  const prepRe = /\b(?:di|untuk|pada\s+wilayah|wilayah|provinsi|daerah)\s+([a-z]{3,24})(?=\s|\?|\.|,|!|$)/gi
  let mPrep: RegExpExecArray | null
  while ((mPrep = prepRe.exec(qLow)) !== null) {
    const cand = mPrep[1].toLowerCase()
    if (!cand || /^\d+$/.test(cand)) continue
    if (nonPlaceWords.has(cand)) continue
    if (knownRegionWords.has(cand)) continue
    return toTitle(cand)
  }

  return null
}

function getAvailableRegionsForCombo(
  ctx: LocalAiContext,
  sectorId: string,
  productId: string,
  targetYear?: string,
): string[] {
  const year = String(targetYear || ctx.activeYear || '').trim()
  const activeRegionIds = new Set<string>()
  const sales = Array.isArray(ctx.salesData) ? ctx.salesData : []
  for (const r of sales) {
    const p = String(r.PERIODE ?? '').trim()
    if (year && !p.startsWith(year)) continue
    if (String(r.SEKTOR_ID ?? '').trim() !== sectorId) continue
    if (String(r.PRODUK_ID ?? '').trim() !== productId) continue
    if (num(r.TONASE) <= 0) continue
    const wid = String(r.WILAYAH_ID ?? '').trim().toUpperCase()
    if (wid && wid !== 'WIL018') activeRegionIds.add(wid)
  }
  const regs = Array.isArray(ctx.regions) ? ctx.regions : []
  const names = regs
    .filter((r) => {
      if (!isRowActiveLocal(r)) return false
      const wid = String(r.WILAYAH_ID ?? '').trim().toUpperCase()
      const nm = String(r.NAMA_WILAYAH ?? '').trim()
      return Boolean(nm) && wid !== 'WIL018' && nm.toUpperCase() !== 'NASIONAL' && activeRegionIds.has(wid)
    })
    .map((r) => toTitle(String(r.NAMA_WILAYAH ?? '').trim()))
    .filter(Boolean)
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'id'))
}

function getAvailableYearsInData(ctx: LocalAiContext): string[] {
  const years = new Set<string>()
  const scan = (rows: DataRecord[] | undefined) => {
    if (!Array.isArray(rows)) return
    for (const r of rows) {
      const y = String(r.PERIODE ?? '').trim().slice(0, 4)
      if (/^20\d{2}$/.test(y) && num(r.TONASE) > 0) years.add(y)
    }
  }
  scan(ctx.salesData)
  scan(ctx.korporasiData)
  return [...years].sort((a, b) => a.localeCompare(b))
}

function getAvailableTargetsForSector(
  ctx: LocalAiContext,
  sectorId: string,
  sectorNameStr: string,
  targetYear?: string,
): string[] {
  const year = String(targetYear || ctx.activeYear || '').trim()
  const isKorpSec = sectorNameStr.toLowerCase().includes('korporasi')
  if (isKorpSec) {
    const markets = new Set<string>()
    const korp = Array.isArray(ctx.korporasiData) ? ctx.korporasiData : []
    for (const r of korp) {
      const p = String(r.PERIODE ?? '').trim()
      if (year && !p.startsWith(year)) continue
      if (num(r.TONASE) <= 0) continue
      const ps = String(r.PASAR ?? '').trim()
      if (ps) markets.add(ps)
    }
    if (markets.size > 0) return [...markets].sort((a, b) => a.localeCompare(b, 'id'))
  }
  const activeRegionIds = new Set<string>()
  const sales = Array.isArray(ctx.salesData) ? ctx.salesData : []
  for (const r of sales) {
    const p = String(r.PERIODE ?? '').trim()
    if (year && !p.startsWith(year)) continue
    if (String(r.SEKTOR_ID ?? '').trim() !== sectorId) continue
    if (num(r.TONASE) <= 0) continue
    const wid = String(r.WILAYAH_ID ?? '').trim().toUpperCase()
    if (wid && wid !== 'WIL018') activeRegionIds.add(wid)
  }
  const regs = Array.isArray(ctx.regions) ? ctx.regions : []
  const names = regs
    .filter((r) => {
      if (!isRowActiveLocal(r)) return false
      const wid = String(r.WILAYAH_ID ?? '').trim().toUpperCase()
      const nm = String(r.NAMA_WILAYAH ?? '').trim()
      return Boolean(nm) && wid !== 'WIL018' && nm.toUpperCase() !== 'NASIONAL' && activeRegionIds.has(wid)
    })
    .map((r) => toTitle(String(r.NAMA_WILAYAH ?? '').trim()))
    .filter(Boolean)
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'id'))
}

function buildMissingComboMessage(
  ctx: LocalAiContext,
  matchedRegion: { id: string; name: string } | null,
  matchedSector: { id: string; name: string } | null,
  matchedProduct: { id: string; name: string } | null,
  qYear: string,
): { headline: string; followUps: string[] } | null {
  const availYears = getAvailableYearsInData(ctx)
  if (qYear && availYears.length > 0 && !availYears.includes(qYear)) {
    return {
      headline: `Data ${qYear} tidak tersedia / belum di-input. Data yang tersedia: ${formatIndonesianJoin(availYears)}. Silakan cek Surat Kepmentan ${qYear} di Arsip Dokumen dan input di Manajemen Data → Penjualan agar bisa ditampilkan.`,
      followUps: availYears.slice(-3).map((y) => (matchedRegion ? `${toTitle(matchedRegion.name)} ${y}` : `Penjualan ${y}`)),
    }
  }
  if (matchedRegion && matchedProduct && matchedSector && qYear) {
    const availRegs = getAvailableRegionsForCombo(ctx, matchedSector.id, matchedProduct.id, qYear)
    if (availRegs.length > 0) {
      const prodLbl = toTitle(matchedProduct.name)
      const secLbl = toTitle(matchedSector.name)
      const regLbl = toTitle(matchedRegion.name)
      return {
        headline: `${prodLbl} ${secLbl} tidak tersedia untuk ${regLbl} pada ${qYear}. ${prodLbl} ${secLbl} saat ini hanya tersedia di ${formatIndonesianJoin(availRegs)}. Silakan pilih wilayah yang ingin ditampilkan.`,
        followUps: availRegs.slice(0, 3).map((r) => `${prodLbl} ${secLbl} ${r}`),
      }
    }
  }
  if (matchedRegion && matchedSector && !matchedProduct && qYear) {
    const availTargets = getAvailableTargetsForSector(ctx, matchedSector.id, matchedSector.name, qYear)
    if (availTargets.length > 0) {
      const secLbl = toTitle(matchedSector.name)
      const regLbl = toTitle(matchedRegion.name)
      return {
        headline: `${secLbl} tidak tersedia untuk ${regLbl} pada ${qYear}. ${secLbl} saat ini hanya tersedia di ${formatIndonesianJoin(availTargets)}. Silakan pilih wilayah yang ingin ditampilkan.`,
        followUps: availTargets.slice(0, 3).map((r) => `${secLbl} ${r}`),
      }
    }
  }
  return null
}

function formatIndonesianJoin(items: string[]): string {
  if (items.length === 0) return ''
  if (items.length === 1) return items[0]
  if (items.length === 2) return `${items[0]} dan ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, dan ${items[items.length - 1]}`
}

function formatD1RegionList(ctx: LocalAiContext, targetYear?: string): string {
  const effectiveNames = getEffectiveRegionNames(ctx, targetYear)
  if (effectiveNames.length === 0) return 'belum ada wilayah PSP tersedia saat ini'
  return effectiveNames.join(', ')
}

function hasExplicitRegionMention(qLow: string, ctx: LocalAiContext): boolean {
  const aliases = [
    'jawa barat', 'jabar', 'jawa timur', 'jatim', 'jawa tengah', 'jateng',
    'sumatera selatan', 'sumsel', 'sumatera barat', 'sumbar', 'sumatera utara', 'sumut',
    'lampung', 'bengkulu', 'jambi', 'riau', 'kepri', 'bangka', 'belitung', 'babel', 'aceh',
    'banten', 'dki', 'jakarta', 'yogyakarta', 'jogja', 'diy', 'bali', 'ntb', 'ntt',
    'kalimantan', 'kalbar', 'kaltim', 'kalsel', 'kalteng', 'kalut',
    'sulawesi', 'sulsel', 'sulut', 'sulteng', 'sultra', 'sulbar', 'gorontalo',
    'maluku', 'papua',
  ]
  if (aliases.some((a) => new RegExp(`\\b${a.replace(/\s+/g, '\\s+')}\\b`).test(qLow))) return true
  const regs = Array.isArray(ctx.regions) ? ctx.regions : []
  for (const r of regs) {
    const nm = String(r.NAMA_WILAYAH ?? '').trim().toLowerCase()
    if (nm.length >= 3 && qLow.includes(nm)) return true
  }
  return false
}

function getEffectiveLastContext(rawQ: string, ctx: LocalAiContext): LocalAiContext['lastContext'] {
  const base = ctx.lastContext || {}
  const qLow = String(rawQ || '').toLowerCase()
  const mentionsRegion = hasExplicitRegionMention(qLow, ctx)
  const mentionsYear = /\b202\d\b/.test(qLow)
  const mentionsProduct = /\b(urea|npk|amonia|ammonia|organik|phonska)\b/.test(qLow)
  const isFollowUpCue =
    /\b(nya|tersebut|itu|tadi|lanjut|terus|bagaimana dengan|gimana dengan|stoknya|realisasinya|alokasinya|kenapa|penyebabnya)\b/.test(qLow)

  // Cek apakah pertanyaan baru memiliki intent metrik eksplisit sendiri
  const hasExplicitIntent =
    /\b(alokasi(?:nya)?|kuota|pagu|rkap(?:nya)?|realisasi(?:nya)?|penjualan|penyaluran|stok(?:nya)?|stock|persediaan|safety|gudang|distribusi(?:nya)?|kirim|pengiriman|truk|kapal|harga|global|fob|usd|lini|produksi|pabrik|banding|bandingin|bandingkan|selisih|beda|bedanya|vs|versus|urutin|urutkan|peringkat|ranking)\b/.test(
      qLow,
    )

  // Saring recentTurns agar riwayat wilayah lain (mis. Lampung saat tanya Jawa Timur) tidak ikut terbawa
  const rawRecent: TurnMemory[] = Array.isArray((base as { recentTurns?: TurnMemory[] }).recentTurns)
    ? ((base as { recentTurns?: TurnMemory[] }).recentTurns || []).slice(-4)
    : []
  const matchedExplicitRegionIds = new Set<string>()
  if (mentionsRegion) {
    const rawRegs = Array.isArray(ctx.regions) ? ctx.regions : []
    for (const r of rawRegs) {
      const rid = String(r.WILAYAH_ID ?? '').trim()
      const nm = String(r.NAMA_WILAYAH ?? '').trim().toLowerCase()
      if (rid && nm.length >= 3 && qLow.includes(nm)) matchedExplicitRegionIds.add(rid)
    }
  }
  const filteredRecent = mentionsRegion
    ? rawRecent.filter((t) => {
      if (!t.regionId) return true
      if (matchedExplicitRegionIds.size > 0) return matchedExplicitRegionIds.has(t.regionId)
      return false
    })
    : rawRecent

  const isSameExplicitRegion = Boolean(
    mentionsRegion && base.regionId && matchedExplicitRegionIds.has(base.regionId),
  )

  // Jika menyebut wilayah eksplisit:
  // - Selalu buang regionId lama bila wilayah berbeda (dan saring recentTurns dari wilayah lain)
  // - Pertahankan lastIntent bila tidak ada intent baru (mis. "Kalau Lampung?" setelah cek stok)
  //   atau bila menyebut wilayah yang sama lagi
  const nextBase = {
    ...base,
    ...(mentionsRegion && !isSameExplicitRegion ? { regionId: undefined } : {}),
    ...(mentionsRegion && hasExplicitIntent && !isSameExplicitRegion ? { lastIntent: undefined } : {}),
    ...(mentionsProduct ? { productId: undefined } : {}),
    ...(mentionsYear ? { year: undefined } : {}),
  }

  if (!isFollowUpCue) return nextBase

  const recent: TurnMemory[] = filteredRecent

  let lastRegionId = nextBase.regionId
  let lastProductId = nextBase.productId
  let lastYear = nextBase.year
  let lastSectorId = nextBase.sectorId
  let lastDocId = nextBase.lastDocId

  for (let i = recent.length - 1; i >= 0; i--) {
    const turn = recent[i]
    if (!mentionsRegion && !lastRegionId && turn.regionId) lastRegionId = turn.regionId
    if (!mentionsProduct && !lastProductId && turn.productId) lastProductId = turn.productId
    if (!mentionsYear && !lastYear && turn.year) lastYear = turn.year
    if (!lastSectorId && turn.sectorId) lastSectorId = turn.sectorId
    if (!lastDocId && turn.docId) lastDocId = turn.docId
  }

  return {
    ...nextBase,
    regionId: lastRegionId,
    productId: lastProductId,
    year: lastYear,
    sectorId: lastSectorId,
    lastDocId,
  }
}

function answerLocalAiCore(rawQuestionInput: string, ctxInput: LocalAiContext): LocalAiReply {
  const ctx: LocalAiContext = {
    ...ctxInput,
    lastContext: getEffectiveLastContext(rawQuestionInput, ctxInput),
  }
  const typoResult = normalizeTypos(String(rawQuestionInput || '').toLowerCase())
  if (typoResult.ambiguous) {
    const [optA, optB] = typoResult.ambiguous.candidates
    const labelA = toTitle(optA)
    const labelB = toTitle(optB)
    return {
      headline: `Maksudnya ${labelA} atau ${labelB}?`,
      sources: ['BISAin Aja · Asisten'],
      followUps: [
        rawQuestionInput.replace(new RegExp(`\\b${typoResult.ambiguous.token}\\b`, 'i'), optA),
        rawQuestionInput.replace(new RegExp(`\\b${typoResult.ambiguous.token}\\b`, 'i'), optB),
      ],
      confidence: {
        score: 0.4,
        level: 'rendah',
        reasons: [`Kata "${typoResult.ambiguous.token}" memiliki lebih dari satu padanan terdekat.`],
      },
    }
  }
  const rawQuestion = typoResult.changed ? typoResult.text : rawQuestionInput
  const {
    salesData,
    stockData,
    korporasiData,
    distribusiData,
    lini1Data,
    hargaGlobalData,
    infoAiData,
    sectors,
    products,
    regions,
    regionTransitions = [],
  } = ctx


  const mapMultiId = (id: unknown, finder: (singleId: string) => string, fallback: string) => {
    const raw = txt(id)
    if (!raw) return fallback
    if (!raw.includes(',')) return finder(raw) || raw
    return raw.split(',').map((s) => s.trim()).filter(Boolean).map((s) => finder(s) || s).join(', ') || fallback
  }
  const sectorName = (id: unknown) =>
    mapMultiId(id, (s) => txt(sectors.find((x) => txt(x.SEKTOR_ID) === s)?.NAMA_SEKTOR), 'Umum')
  const productName = (id: unknown) =>
    mapMultiId(id, (s) => txt(products.find((x) => txt(x.PRODUK_ID) === s)?.NAMA_PRODUK), 'Umum')
  const isReAlokasiKat = (kat: unknown): boolean => {
    const k = String(kat || '').toLowerCase()
    return k.includes('revisi') || k.includes('re-alokasi') || k.includes('realokasi')
  }
  const isReRayonKat = (kat: unknown): boolean => {
    const k = String(kat || '').toLowerCase()
    return k.includes('re-rayon') || k.includes('rerayon') || k.includes('rayon')
  }
  const formatReAlokasiBullets = (
    notes: Array<{ periode?: string; text?: string; produk?: string; wilayah?: string }>,
  ): string[] => {
    if (!notes.length) return []
    const out: string[] = []
    const padIndoDec = (val: string): string => {
      const s = val.replace(/\s+/g, '')
      return /,\d$/.test(s) ? `${s}0` : s
    }
    const extractScope = (rn: { text?: string; produk?: string; wilayah?: string }): string => {
      const m = /(?:SUBSIDI|NON[-\s]?SUBSIDI|RITEL|KORPORASI)\s+([A-Z][A-Z0-9\s]{1,20}?)\s+di\s+([A-Z][A-Z\s]{2,30}?)\s+sebesar/i.exec(rn.text || '')
      if (m) return `${toTitle(m[1].trim())} ${toTitle(m[2].trim())}`
      const parts = [rn.produk, rn.wilayah].map((x) => String(x || '').trim()).filter(Boolean)
      return parts.length ? parts.map(toTitle).join(' ') : ''
    }
    const scopes = [...new Set(notes.map(extractScope).filter(Boolean))]
    const scopeTag = scopes.length === 1 ? ` · ${scopes[0]}` : ''
    const tmtMatch = /TMT\s+([^),\n—]+)/i.exec(notes[0].text || '')
    const tmtHeader = (tmtMatch ? tmtMatch[1].trim() : String(notes[0].periode || '')).trim()
    out.push(`**Re-Alokasi${scopeTag} (TMT ${tmtHeader}):**`)
    for (const rn of notes) {
      const rawTxt = rn.text || ''
      const monShort = (String(rn.periode || '').split(/\s+/)[0] || '').slice(0, 3)
      const diffM = /([+-]\s*[\d.,]+)\s*ton/i.exec(rawTxt)
      const rangeM = /dari\s+([\d.,]+)\s+menjadi\s+([\d.,]+)/i.exec(rawTxt)
      if (diffM && rangeM) {
        const deltaClean = padIndoDec(diffM[1])
        const fromClean = padIndoDec(rangeM[1])
        const toClean = padIndoDec(rangeM[2])
        const rowScope = scopes.length > 1 ? extractScope(rn) : ''
        out.push(`  - ${monShort}${rowScope ? ` (${rowScope})` : ''}: ${deltaClean} ton (${fromClean} → ${toClean})`)
      } else {
        out.push(`  - ${monShort}: ${rawTxt}`)
      }
    }
    return out
  }
  const isSubsidiSec = (secId: string, secNameStr?: string) => {
    const idClean = txt(secId).toUpperCase()
    const nmClean = normalizeAiText(secNameStr || sectorName(secId))
    return idClean === 'SEC001' || (nmClean.includes('subsidi') && !nmClean.includes('non'))
  }


  const detectAllocationShiftBullets = (rows: DataRecord[], hasExplicitRevisiNote = false): string[] => {
    // Gate wajib: jangan pernah nebak re-alokasi hanya dari selisih angka/rata-rata.
    // Hanya tampil bila ada bukti eksplisit: kolom REALOKASI === 'YA' atau catatan revisi.
    const isSubRowLocal = (r: DataRecord) => {
      const wid = txt(r.WILAYAH_ID)
      if (!wid && Boolean(txt(r.PASAR))) return false
      const sid = txt(r.SEKTOR_ID) || 'SEC001'
      return isSubsidiSec(sid)
    }
    const hasExplicitRealokasi = rows.some(
      (r) => isSubRowLocal(r) && txt(r.REALOKASI).toUpperCase() === 'YA',
    )
    if (!hasExplicitRealokasi && !hasExplicitRevisiNote) return []
    const groups = new Map<string, { secLabel: string; prodLabel: string; hasProd: boolean; byYm: Map<string, number>; realokasiYms: Set<string> }>()
    for (const r of rows) {
      if (txt(r.JENIS_DATA).toUpperCase() !== 'ALOKASI') continue
      if (!isSubRowLocal(r)) continue
      const p = txt(r.PERIODE).slice(0, 7)
      if (!/^\d{4}-\d{2}$/.test(p)) continue
      const secId = txt(r.SEKTOR_ID) || 'SEC001'
      const secLabel = toTitle(sectorName(secId))
      const pid = txt(r.PRODUK_ID)
      const hasProd = Boolean(pid)
      const prodLabel = hasProd ? toTitle(productName(pid)) : ''
      const gKey = `${secId}|${pid || '__AGG__'}`
      const grp = groups.get(gKey) || { secLabel, prodLabel, hasProd, byYm: new Map(), realokasiYms: new Set<string>() }
      grp.byYm.set(p, (grp.byYm.get(p) || 0) + num(r.TONASE))
      if (txt(r.REALOKASI).toUpperCase() === 'YA') {
        grp.realokasiYms.add(p)
      }
      groups.set(gKey, grp)
    }
    const shifts: string[] = []
    for (const grp of groups.values()) {
      const sorted = [...grp.byYm.entries()].sort(([a], [b]) => a.localeCompare(b))
      if (sorted.length < 3) continue
      for (let i = 2; i < sorted.length; i++) {
        const [ym, val] = sorted[i]
        if (!hasExplicitRevisiNote && !grp.realokasiYms.has(ym)) continue
        const prevVals = sorted.slice(0, i).map((x) => x[1]).filter((v) => v > 0)
        if (prevVals.length === 0) continue
        const avgPrev = prevVals.reduce((s, v) => s + v, 0) / prevVals.length
        if (avgPrev <= 0) continue
        const diff = val - avgPrev
        const pctDiff = (diff / avgPrev) * 100
        if (Math.abs(pctDiff) >= 25 && Math.abs(diff) >= 50) {
          const scopeLbl = grp.hasProd
            ? `Alokasi ${grp.secLabel} ${grp.prodLabel}`
            : `Total Alokasi ${grp.secLabel}`
          shifts.push(
            `**Perubahan ${scopeLbl} (${fmtPeriod(ym)}):** Tercatat ${diff > 0 ? 'penambahan' : 'pengurangan'} alokasi ${diff > 0 ? '+' : '-'}${fmt(Math.abs(diff))} ton (${diff > 0 ? '+' : ''}${fmtPct(pctDiff)}) dibanding rata-rata bulan sebelumnya.`,
          )
        }
      }
    }
    return shifts.slice(-4)
  }


  const regionName = (id: unknown) =>
    mapMultiId(id, (s) => txt(regions.find((x) => txt(x.WILAYAH_ID) === s)?.NAMA_WILAYAH), 'Nasional')


  const plan = buildQueryPlan(rawQuestion, ctx)
  const { lang, period, entities, intent, resolvedContext: resolvedCtx, scopeLabel } = plan
  const tokens = lang.contentTokens
  const yearsMentioned = period.yearsMentioned
  const qYear = period.year
  const qMonths = period.months
  const matchesMonth = period.matchesMonthOnly
  const monthLabel = period.monthLabel


  const matchedRegions = entities.regions
  const matchedRegion = entities.primaryRegion
  const matchedProducts = entities.products
  const matchedProduct = entities.primaryProduct
  const matchedSector = entities.sector
  const matchedSectors = entities.sectors ?? (matchedSector ? [matchedSector] : [])
  const isNonSubsidiGroup = Boolean(entities.isNonSubsidiGroup || matchedSector?.id === 'NON_SUBSIDI')
  const matchedSectorIds = new Set(matchedSectors.map((s) => s.id))
  const isKorpSector = Boolean(!isNonSubsidiGroup && matchedSector?.name.toLowerCase().includes('korporasi'))
  const matchesSelectedSector = (row: DataRecord, isKorpRow = false): boolean => {
    if (!matchedSector) return true
    if (isNonSubsidiGroup) {
      if (isKorpRow) return true
      const rowSecId = txt(row.SEKTOR_ID)
      if (matchedSectorIds.size > 0) return matchedSectorIds.has(rowSecId)
      return !isSubsidiSec(rowSecId, sectorName(rowSecId))
    }
    if (isKorpSector) return isKorpRow || txt(row.SEKTOR_ID) === matchedSector.id
    return !isKorpRow && txt(row.SEKTOR_ID) === matchedSector.id
  }
  const matchedRegionIds = new Set(matchedRegions.map((mr) => mr.id))
  const matchedProductIds = new Set(matchedProducts.map((mp) => mp.id))

  const parseHargaNum = (val: unknown): number | null => {
    if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : null
    if (typeof val === 'string') {
      const cleaned = val.trim().replace(/,/g, '')
      if (!cleaned) return null
      const parsed = Number(cleaned)
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null
    }
    return null
  }

  const normHargaProd = (raw: string): string => {
    const u = raw.trim().toUpperCase()
    if (!u) return ''
    if (u === 'AMMONIA' || u === 'AMONIA' || u === 'NH3') return 'AMONIA'
    return u
  }

  const displayHargaProd = (r: DataRecord): string => {
    const raw = txt(r.PRODUK) || (txt(r.PRODUK_ID) ? productName(r.PRODUK_ID) : '')
    const u = raw.trim().toUpperCase()
    if (u === 'UREA') return 'Urea'
    if (u === 'NPK') return 'NPK'
    if (u === 'AMONIA' || u === 'AMMONIA' || u === 'NH3') {
      const masterAm = products.find((pr) =>
        ['AMONIA', 'AMMONIA', 'NH3'].includes(txt(pr.NAMA_PRODUK).trim().toUpperCase()),
      )
      return masterAm ? toTitle(txt(masterAm.NAMA_PRODUK)) : 'Ammonia'
    }
    return raw ? toTitle(raw) : 'Pupuk'
  }

  const getHargaMarket = (r: DataRecord): string => txt(r.WILAYAH_PASAR) || txt(r.PASAR) || 'Pasar Global'

  const getHargaMarketRank = (market: string): number => {
    const u = market.trim().toUpperCase()
    if (u === 'SEA' || u === 'FOB ASEAN') return 0
    if (u.includes('BLACK SEA')) return 1
    if (u.includes('MID EAST')) return 2
    if (u.includes('CHINA')) return 3
    return 4
  }

  const getHargaProdRank = (prodKey: string): number => {
    if (prodKey === 'UREA') return 0
    if (prodKey === 'AMONIA') return 1
    if (prodKey === 'NPK') return 2
    return 3
  }

  const prevCalendarYm = (ym: string): string => {
    const m = /^(\d{4})-(\d{2})$/.exec(ym)
    if (!m) return ''
    let y = Number(m[1])
    let mo = Number(m[2]) - 1
    if (mo <= 0) {
      mo = 12
      y -= 1
    }
    return `${y}-${String(mo).padStart(2, '0')}`
  }

  const getHargaSummary = (opts: { year?: string; monthFilter?: boolean; rawQ?: string }) => {
    const qNormH = normalizeAiText(opts.rawQ || '')
    let explicitMarket: string | null = null
    if (/\bblack\s+sea\b/.test(qNormH)) explicitMarket = 'BLACK SEA'
    else if (/\b(mid\s+east|middle\s+east|timur\s+tengah)\b/.test(qNormH)) explicitMarket = 'MID EAST'
    else if (/\b(china|tiongkok)\b/.test(qNormH)) explicitMarket = 'CHINA'
    else if (/\b(carribean|caribbean|karibia)\b/.test(qNormH)) explicitMarket = 'CARRIBEAN'
    else if (/\bpsp\b/.test(qNormH)) explicitMarket = 'PSP'
    else if (/\bfob\s+asean\b/.test(qNormH)) explicitMarket = 'FOB ASEAN'
    else if (/\bfob\s+eropa\b/.test(qNormH)) explicitMarket = 'FOB EROPA'
    else if (/\b(sea|south\s*east\s+asia|asia\s+tenggara|asean)\b/.test(qNormH)) explicitMarket = 'SEA'

    let explicitProdKey: string | null = null
    const hasGenericProdWordH = /\b(pupuk|komoditas|produk)\b/.test(qNormH)
    if (opts.rawQ && matchedProducts.length > 0 && (!plan.isFollowUpApplied || intent.isFollowUpCue || /\bglobalnya\b/.test(qNormH))) {
      explicitProdKey = normHargaProd(matchedProducts[0].name)
    } else if (/\burea\b/.test(qNormH)) {
      explicitProdKey = 'UREA'
    } else if (/\bnpk\b/.test(qNormH)) {
      explicitProdKey = 'NPK'
    } else if (/\b(amonia|ammonia|nh3)\b/.test(qNormH)) {
      explicitProdKey = 'AMONIA'
    } else if (opts.rawQ && !hasGenericProdWordH) {
      const stopHargaWords = new Set([
        'harga', 'global', 'globalnya', 'terbaru', 'update', 'bagaimana', 'gimana', 'gmn', 'berapa',
        'tren', 'trend', 'perkembangan', 'pergerakan', 'fluktuasi', 'grafik', 'posisi', 'kondisi', 'data', 'info',
        'pasar', 'wilayah', 'sea', 'south', 'southeast', 'asia', 'tenggara', 'black', 'mid', 'middle', 'east',
        'china', 'tiongkok', 'fob', 'asean', 'eropa', 'timur', 'tengah', 'carribean', 'caribbean', 'karibia', 'psp',
        'tertinggi', 'terendah', 'tertingginya', 'terendahnya', 'paling', 'mana', 'apa', 'yang', 'dari', 'pada',
        'tahun', 'bulan', 'di', 'dan', 'untuk', 'saat', 'ini', 'sekarang',
        'januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember',
        'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'agu', 'ags', 'sep', 'okt', 'nov', 'des',
        ...MONTHS.map((m) => m.toLowerCase()),
      ])
      const unknownTok = qNormH
        .split(/\s+/)
        .filter((tk) => tk && !/^\d+$/.test(tk) && !stopHargaWords.has(tk))
      if (unknownTok.length > 0) {
        explicitProdKey = unknownTok.join(' ').toUpperCase()
      }
    }

    const matchesMarketFilter = (marketStr: string): boolean => {
      if (!explicitMarket) return true
      const u = marketStr.trim().toUpperCase()
      if (explicitMarket === 'SEA') return u === 'SEA' || u === 'FOB ASEAN'
      return u.includes(explicitMarket)
    }

    const filtered = hargaGlobalData
      .filter((r) => {
        if (opts.year && yearOf(r.PERIODE) !== opts.year) return false
        if (opts.monthFilter && !matchesMonth(r.PERIODE)) return false
        if (parseHargaNum(r.HARGA) === null) return false
        if (explicitProdKey && normHargaProd(txt(r.PRODUK) || productName(r.PRODUK_ID)) !== explicitProdKey) return false
        if (!matchesMarketFilter(getHargaMarket(r))) return false
        return true
      })
      .sort((a, b) => {
        const cmpYm = ymOf(b.PERIODE).localeCompare(ymOf(a.PERIODE))
        if (cmpYm !== 0) return cmpYm
        const cmpRank = getHargaMarketRank(getHargaMarket(a)) - getHargaMarketRank(getHargaMarket(b))
        if (cmpRank !== 0) return cmpRank
        const pA = normHargaProd(txt(a.PRODUK) || productName(a.PRODUK_ID))
        const pB = normHargaProd(txt(b.PRODUK) || productName(b.PRODUK_ID))
        const cmpProd = getHargaProdRank(pA) - getHargaProdRank(pB)
        if (cmpProd !== 0) return cmpProd
        return getHargaMarket(a).localeCompare(getHargaMarket(b))
      })

    const latest = filtered[0] || null
    let deltaPct: number | null = null
    if (latest) {
      const latestYm = ymOf(latest.PERIODE)
      const strictPrevYm = prevCalendarYm(latestYm)
      const latestProd = normHargaProd(txt(latest.PRODUK) || productName(latest.PRODUK_ID))
      const latestMarket = getHargaMarket(latest).trim().toUpperCase()
      const latestVal = parseHargaNum(latest.HARGA)
      const priorSameProdMarket = strictPrevYm
        ? hargaGlobalData.find((r) => {
          if (ymOf(r.PERIODE) !== strictPrevYm) return false
          if (normHargaProd(txt(r.PRODUK) || productName(r.PRODUK_ID)) !== latestProd) return false
          if (getHargaMarket(r).trim().toUpperCase() !== latestMarket) return false
          return true
        })
        : undefined
      const prevVal = priorSameProdMarket ? parseHargaNum(priorSameProdMarket.HARGA) : null
      if (latestVal !== null && prevVal !== null && prevVal > 0) {
        deltaPct = ((latestVal - prevVal) / prevVal) * 100
      }
    }
    return { rows: filtered, latest, deltaPct }
  }

  const sanitizeCorporateText = (val: string): string =>
    val
      .replace(/\*\*Catatan Data:\*\*\s*Data untuk kombinasi filter ini belum (?:tersedia di memori dashboard|tercatat pada periode tersebut)\.?/gi, '')
      .replace(/belum diinput ke tabel Penjualan dashboard/gi, 'belum tercatat pada tabel Penjualan')
      .replace(/belum tersedia di memori dashboard/gi, 'belum tercatat pada periode tersebut')

  const withCtx = (
    reply: LocalAiReply,
    matchedRows: number,
    validRows?: number,
    isStaticKnowledge = false,
  ): LocalAiReply => {
    const finalized = finalizeReply(
      {
        ...reply,
        resolvedContext: resolvedCtx,
        debug: {
          intent: intent.primary,
          isRanking: intent.isRanking,
          isLowest: intent.isLowest,
          matchedSector: matchedSector?.name,
          matchedProducts: matchedProducts.map((p) => p.name),
          matchedRegions: matchedRegions.map((r) => r.name),
          year: qYear,
          monthLabel: monthLabel || undefined,
          typoCorrections: lang.typoCorrections.length ? lang.typoCorrections : undefined,
          synonymMatches: lang.synonymMatches.length ? lang.synonymMatches : undefined,
        },
      },
      plan,
      { matchedRows, validRows, isStaticKnowledge },
    )
    const hasDocs = Boolean(finalized.documents && finalized.documents.length > 0)
    const cleanedBullets = finalized.bullets
      ? finalized.bullets
        .filter((b) => !(hasDocs && b.includes('Catatan Data:') && /belum tersedia di memori dashboard/i.test(b)))
        .map(sanitizeCorporateText)
      : finalized.bullets
    return {
      ...finalized,
      headline: sanitizeCorporateText(finalized.headline),
      bullets: cleanedBullets,
    }
  }

  const withStaticCtx = (reply: LocalAiReply): LocalAiReply => withCtx(reply, 0, undefined, true)



  // Jalur Perbandingan via tables_data JSON (docSearch.ts) jika tersedia
  const qCompareCheck = normalizeAiText(rawQuestion)
  // Out-of-scope guard: jalankan sebelum handler harga/sales/stock/advice agar konteks lama tidak bocor
  if (isOutOfScopeQuestion(rawQuestion)) {
    return {
      headline: OUT_OF_SCOPE_MESSAGE,
      bullets: [],
      sectorCards: undefined,
      notes: [],
      sources: ['BISAin Aja · Asisten'],
      followUps: ['Alokasi', 'Realisasi', 'Stok', 'Distribusi'],
      resolvedContext: {},
      debug: {
        intent: 'fallback',
        isRanking: false,
        isLowest: false,
        matchedProducts: [],
        matchedRegions: [],
        year: qYear,
      },
      confidence: {
        score: 0.1,
        level: 'rendah',
        reasons: [],
      },
    }
  }

  // Guard Tahun Kosong: jika tahun yang ditanya (mis. 2027) belum memiliki data Penjualan/Korporasi sama sekali,
  // JANGAN tampilkan daftar MASTER_WILAYAH sebagai wilayah tersedia untuk tahun itu.
  const isDataQueryForEmptyYear =
    /\b(alokasi(?:nya)?|realisasi(?:nya)?|penjualan|penyaluran|stok(?:nya)?|stock|persediaan|safety|distribusi(?:nya)?|kirim|pengiriman|saran|solusi|strategi|rekomendasi|kuota|pagu|rkap(?:nya)?|psp|rincian)\b/i.test(
      rawQuestion,
    )
  const isExplicitDocLookup =
    /\b(dokumen|arsip|berkas|file|pdf|surat|sk|kepmentan|permentan|pasal|coa|presentasi)\b/i.test(rawQuestion)
  if (qYear && yearsMentioned.length > 0 && isDataQueryForEmptyYear && !isExplicitDocLookup) {
    const availYearsGlobal = getAvailableYearsInData(ctx)
    if (availYearsGlobal.length > 0 && !availYearsGlobal.includes(qYear)) {
      const kepDoc = (Array.isArray(ctx.documents) ? ctx.documents : []).find((d) => {
        const hay = `${d.title || ''} ${d.periode || ''} ${d.file_name || ''}`.toLowerCase()
        return hay.includes(qYear) && /kepmentan|permentan|alokasi|sk/.test(hay)
      })
      const docHint = kepDoc
        ? `Silakan cek Surat Kepmentan ${qYear} (${kepDoc.file_name || kepDoc.title}) di Arsip Dokumen dan input di Manajemen Data → Penjualan agar bisa ditampilkan.`
        : `Silakan cek Surat Kepmentan ${qYear} di Arsip Dokumen dan input di Manajemen Data → Penjualan agar bisa ditampilkan.`
      return {
        ...withStaticCtx({
          headline: `Data ${qYear} tidak tersedia / belum di-input. Data yang tersedia: ${formatIndonesianJoin(availYearsGlobal)}. ${docHint}`,
          bullets: [],
          sectorCards: undefined,
          notes: [],
          documents: kepDoc
            ? [
              {
                id: kepDoc.id,
                title: kepDoc.title,
                file_name: kepDoc.file_name,
                mime_type: kepDoc.mime_type,
              },
            ]
            : undefined,
          sources: kepDoc ? ['Arsip Dokumen'] : ['Manajemen Data → Penjualan'],
          followUps: availYearsGlobal.slice(-3).map((y) => `Penjualan ${y}`),
        }),
        confidence: {
          score: 0.1,
          level: 'rendah',
          reasons: [`Data untuk tahun ${qYear} belum di-input / tidak tersedia.`],
        },
      }
    }
  }

  // Bug 1 & Bug 3 Guard: jika pertanyaan menyebut provinsi yang TIDAK ADA di MASTER_WILAYAH D1
  // (mis. Jawa Barat), JANGAN fallback ke WIL018 NASIONAL dan JANGAN jawab hanya 1 wilayah.
  const unknownProvName = detectUnknownProvinceMention(rawQuestion, ctx, qYear)
  const isDataQueryForUnknownProv =
    /\b(alokasi(?:nya)?|realisasi(?:nya)?|penjualan|penyaluran|stok(?:nya)?|stock|persediaan|safety|distribusi(?:nya)?|kirim|pengiriman|saran|solusi|strategi|rekomendasi|harga|kuota|pagu|rkap(?:nya)?|banding|bandingin|bandingkan|selisih|beda|bedanya|vs|versus)\b/i.test(
      rawQuestion,
    )
  if (unknownProvName && isDataQueryForUnknownProv) {
    const regListText = formatD1RegionList(ctx, qYear)
    const periodNote = qYear ? ` pada ${qYear}` : ''
    const msg = `${unknownProvName} tidak tersedia dalam daftar wilayah PSP saat ini${periodNote}. Wilayah yang tersedia saat ini${qYear ? ` untuk ${qYear}` : ''}: ${regListText}. Silakan pilih wilayah yang ingin ditampilkan.`
    return withStaticCtx({
      headline: msg,
      bullets: [],
      sectorCards: undefined,
      notes: [],
      sources: ['MASTER_WILAYAH'],
      followUps: ['Alokasi Jawa Timur', 'Alokasi Jawa Tengah', 'Alokasi Sumatera Selatan'],
    })
  }

  if (/\b(banding|bandingin|bandingkan|selisih|beda|bedanya|vs|versus)\b/.test(qCompareCheck)) {
    const allTables: DocTableRecord[] = [
      ...(Array.isArray((ctx as { tablesData?: DocTableRecord[] }).tablesData)
        ? ((ctx as { tablesData?: DocTableRecord[] }).tablesData || [])
        : []),
      ...(Array.isArray(ctx.documents)
        ? ctx.documents.flatMap((d) => {
          const dt = (d as { tables_data?: DocTableRecord[] }).tables_data
          return Array.isArray(dt) ? dt : []
        })
        : []),
    ]
    if (allTables.length > 0) {
      const tblCmp = answerFromTablesData(allTables, rawQuestion)
      if (tblCmp.found) {
        const styledCmp = formatAssistantStyle({
          opener: tblCmp.headline || 'Ini hasil perbandingan dari data tabel:',
          coreNumbers: tblCmp.bullets.filter((b) => !/^sumber:/i.test(b)),
          conclusion: 'Angka perbandingan dan selisih dihitung langsung dari data tabel yang tersedia.',
          suggestion: 'Sebutkan dua wilayah atau produk lain kalau ingin dibandingkan lagi.',
          sourceLine: tblCmp.sourceLine,
        })
        return withStaticCtx({
          headline: styledCmp.headline,
          metrics: tblCmp.metrics,
          bullets: styledCmp.bullets,
          sources: tblCmp.sourceLine ? [tblCmp.sourceLine.replace(/^Sumber:\s*/i, '')] : ['Arsip Dokumen'],
          followUps: ['Siapa yang terbesar?', 'Daftar semua dokumen'],
        })
      }
    }
  }

  // Arsip Dokumen Search Handler
  const qDocNorm = normalizeAiText(rawQuestion)
  const wantsDocDetail =
    /\b(detail|detailnya|rinci|rincian|rincikan|jabarkan|penjabaran|lengkap|lengkapnya|semua provinsi|seluruh provinsi|38 provinsi|per provinsi|uraikan|bedah|isi lengkap|semua baris)\b/.test(qDocNorm)
  const isDocFollowUp = Boolean(
    ctx.lastContext?.lastDocId &&
    /\b(detail|detailnya|rinci|rincian|rincikan|jabarkan|penjabaran|lengkap|lengkapnya|semua provinsi|seluruh provinsi|38 provinsi|per provinsi|uraikan|bedah|isi lengkap|rangkum|ringkas|ringkasan|isinya|apa isinya|maksudnya|pasal\s+\d+[a-z]?)\b/.test(qDocNorm),
  )
  const docRoute = detectDocRoute(qDocNorm, isDocFollowUp)
  const { hasNumericCue, shouldTryDocPath } = docRoute
  let fellThroughFromDoc = false
  if (shouldTryDocPath) {
    const docs = Array.isArray(ctx.documents) ? ctx.documents : []
    const docStopwords = new Set([
      'cari', 'carikan', 'tolong', 'tampilkan', 'lihat', 'cek', 'daftar', 'list', 'semua',
      'ada', 'mana', 'yang', 'yg', 'di', 'ke', 'dari', 'dan', 'atau', 'untuk', 'dengan',
      'dokumen', 'arsip', 'berkas', 'file', 'lampiran', 'surat', 'apa', 'saja', 'aja',
      'terbaru', 'dong', 'lur', 'ya', 'mohon', 'bisa', 'minta', 'info', 'informasi',
      'jumlah', 'total', 'berapa', 'menu', 'tentang', 'terkait', 'nomor', 'no',
      'isi', 'isinya', 'rangkum', 'rangkuman', 'ringkas', 'ringkasan', 'detail', 'detailnya',
      'rinci', 'rincian', 'rincikan', 'jabarkan', 'penjabaran', 'lengkap', 'lengkapnya',
      'uraikan', 'bedah', 'maksudnya', 'seluruh', 'per', 'provinsi',
    ])
    const wantsAllDocs =
      /\b(semua|daftar|list|jumlah|total|apa saja|terbaru)\b/.test(qDocNorm) &&
      !/\b(sk|coa|presentasi|peraturan|aturan|regulasi|kepmentan|permentan|urea|npk|alokasi|re-?alokasi|202\d)\b/.test(qDocNorm)
    const rawDocTokens = qDocNorm
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && !docStopwords.has(t))


    let matchedDocs = searchDocuments(docs as SearchableDoc[], qDocNorm, rawDocTokens, wantsAllDocs) as typeof docs

    if (docs.length === 0) {
      if (hasNumericCue) {
        fellThroughFromDoc = true
      } else {
        return withStaticCtx({
          headline: 'Belum ada dokumen yang tersedia di Arsip Dokumen saat ini.',
          bullets: [
            'Silakan buka menu **Arsip Dokumen** untuk mengunggah dokumen baru atau menyinkronkan berkas yang sudah tersedia.',
            'Pengelolaan unggah dan kategori dapat dilakukan oleh **Owner** atau **Editor**.',
          ],
          sources: ['Arsip Dokumen'],
          followUps: ['Ringkasan penjualan tahun ini', 'Cek wilayah stok kritis'],
        })
      }
    }

    const isPasalOnlyFollowUp = Boolean(
      ctx.lastContext?.lastDocId &&
      /\bpasal\s+\d+[a-z]?\b/.test(qDocNorm) &&
      !/\b(permentan|kepmentan|sk|coa|presentasi|dokumen|berkas|202\d)\b/.test(qDocNorm),
    )
    const lastContextDoc = ctx.lastContext?.lastDocId
      ? docs.find((d) => d.id === ctx.lastContext?.lastDocId)
      : undefined
    if (isPasalOnlyFollowUp && lastContextDoc) {
      matchedDocs = [lastContextDoc]
    } else if (isDocFollowUp && rawDocTokens.length === 0 && lastContextDoc && matchedDocs.length === 0) {
      matchedDocs = [lastContextDoc]
    }

    if (!fellThroughFromDoc && matchedDocs.length === 0 && hasNumericCue) {
      fellThroughFromDoc = true
    }
    if (!fellThroughFromDoc && matchedDocs.length === 0) {
      const catCounts = new Map<string, number>()
      for (const d of docs) {
        const c = d.category || 'Lainnya'
        catCounts.set(c, (catCounts.get(c) || 0) + 1)
      }
      const catList = [...catCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([c, n]) => `${c} (${n})`)
        .join(', ')
      return withStaticCtx({
        headline: 'Tidak ditemukan dokumen yang sesuai dengan kata kunci tersebut di Arsip Dokumen.',
        metrics: [
          { label: 'Dokumen Ditemukan', value: '0' },
          { label: 'Total Arsip Tersedia', value: `${docs.length}` },
        ],
        bullets: [
          `**Kategori yang tersedia saat ini:** ${catList || '-'}.`,
          'Coba gunakan kata kunci yang lebih spesifik seperti nomor surat, periode (`2026`), nama kategori (`SK Alokasi`, `COA Urea`, `COA NPK`, `Presentasi`), atau buka menu **Arsip Dokumen** untuk menelusuri seluruh daftar berkas.',
        ],
        sources: ['Arsip Dokumen'],
        followUps: ['Daftar semua dokumen', 'Cari dokumen SK Alokasi', 'Cari dokumen COA Urea'],
      })
    }

    if (!fellThroughFromDoc) {
      const followUpDoc = isDocFollowUp && rawDocTokens.length === 0 && ctx.lastContext?.lastDocId
        ? docs.find((d) => d.id === ctx.lastContext?.lastDocId)
        : undefined
      const effectiveMatches = followUpDoc && matchedDocs.length !== 1 ? [followUpDoc] : matchedDocs
      const hasSpecificYearInQ = /\b20\d{2}\b/.test(rawQuestion)
      const isSpecificSingleDocQuery =
        effectiveMatches.length > 1 && (Boolean(matchedRegion) || hasSpecificYearInQ)
      const primaryDoc = isSpecificSingleDocQuery
        ? (() => {
          const qYears = Array.from(new Set(rawQuestion.match(/\b20\d{2}\b/g) || []))
          const regN = matchedRegion ? normalizeAiText(matchedRegion.name) : ''
          const ranked = [...effectiveMatches].sort((a, b) => {
            const scoreDoc = (d: typeof a) => {
              let sc = 0
              const metaYears = Array.from(new Set(`${d.periode || ''} ${d.title || ''} ${d.file_name || ''}`.match(/\b20\d{2}\b/g) || []))
              if (qYears.length > 0 && qYears.some((y) => metaYears.includes(y))) sc += 50
              else if (qYears.length > 0 && metaYears.length > 0) sc -= 30
              const extN = normalizeAiText(d.extracted_text || '')
              if (regN && extN.includes(regN)) sc += 20
              return sc
            }
            return scoreDoc(b) - scoreDoc(a)
          })
          return ranked[0]
        })()
        : effectiveMatches[0]
      const otherMatchedDocs = isSpecificSingleDocQuery
        ? effectiveMatches.filter((d) => d.id !== primaryDoc.id)
        : []
      const shown = isSpecificSingleDocQuery ? [primaryDoc] : effectiveMatches.slice(0, 8)
      const uniqueCats = new Set(effectiveMatches.map((d) => d.category || 'Lainnya'))
      if (shown.length === 1) {
        const docTables = (shown[0] as { tables_data?: DocTableRecord[] }).tables_data
        const globalTables = (ctx as { tablesData?: DocTableRecord[] }).tablesData
        const candidateTables = Array.isArray(docTables) && docTables.length > 0
          ? docTables
          : Array.isArray(globalTables)
            ? globalTables.filter((t) => !t.doc_id || String(t.doc_id) === String(shown[0].id))
            : []
        const tableAns = answerFromTablesData(
          candidateTables,
          rawQuestion,
          shown[0].title,
          matchedRegion ? matchedRegion.name : '',
        )
        if (tableAns.found) {
          const styledTable = formatAssistantStyle({
            opener: tableAns.headline || `Data tabel ditemukan pada ${shown[0].title}.`,
            coreNumbers: tableAns.bullets.filter((b) => !/^sumber:/i.test(b)),
            conclusion: `Angka di atas dihitung langsung dari tabel pada ${shown[0].title}.`,
            suggestion: 'Tanyakan wilayah lain atau perbandingan antar provinsi untuk cek selisihnya.',
            sourceLine: tableAns.sourceLine,
          })
          const tableReply = withStaticCtx({
            headline: styledTable.headline,
            metrics: tableAns.metrics,
            bullets: styledTable.bullets,
            documents: [{
              id: shown[0].id,
              title: shown[0].title,
              file_name: shown[0].file_name,
              mime_type: shown[0].mime_type,
            }],
            otherDocuments: otherMatchedDocs.length > 0
              ? otherMatchedDocs.map((d) => ({
                id: d.id,
                title: d.title,
                file_name: d.file_name,
                mime_type: d.mime_type,
              }))
              : undefined,
            sources: ['Arsip Dokumen'],
            followUps: ['Bandingkan dua wilayah di tabel', 'Siapa yang terbesar?', 'Daftar semua dokumen'],
          })
          return {
            ...tableReply,
            resolvedContext: {
              ...(tableReply.resolvedContext || {}),
              lastDocId: shown[0].id,
            },
          }
        }

        const formatted = buildReadableDocAnswer(
          shown[0],
          rawQuestion,
          rawDocTokens.length > 0 ? rawDocTokens : ['alokasi', 'urea', 'npk'],
          matchedRegion ? matchedRegion.name : '',
          wantsDocDetail,
        )
        if (formatted.hasStructured) {
          const srcPageLine = findDocSourcePageLine(
            shown[0],
            rawDocTokens.length > 0 ? rawDocTokens : ['alokasi', 'urea', 'npk'],
            matchedRegion ? matchedRegion.name : '',
            formatted.bullets.join(' '),
            rawQuestion,
          )
          const structBullets = srcPageLine && !formatted.bullets.some((b) => b.includes(srcPageLine))
            ? [...formatted.bullets, srcPageLine]
            : formatted.bullets
          const docReply = withStaticCtx({
            headline: wantsDocDetail
              ? `Ini rincian lengkap dari **${shown[0].title}**:`
              : matchedRegion
                ? `Ini data **${matchedRegion.name}** dari **${shown[0].title}**:`
                : `Ini ringkasan singkat dari **${shown[0].title}**:`,
            metrics: formatted.metrics,
            semulaMenjadiTable: formatted.semulaMenjadiTable,
            bullets: structBullets,
            documents: [{
              id: shown[0].id,
              title: shown[0].title,
              file_name: shown[0].file_name,
              mime_type: shown[0].mime_type,
            }],
            otherDocuments: otherMatchedDocs.length > 0
              ? otherMatchedDocs.map((d) => ({
                id: d.id,
                title: d.title,
                file_name: d.file_name,
                mime_type: d.mime_type,
              }))
              : undefined,
            sources: ['Arsip Dokumen'],
            followUps: wantsDocDetail
              ? ['Alokasi Sumatera Selatan 2027', 'Alokasi Jawa Timur 2027', 'Daftar semua dokumen']
              : ['Rincikan semua provinsi', 'Alokasi Sumatera Selatan 2027', 'Daftar semua dokumen'],
          })
          return {
            ...docReply,
            resolvedContext: {
              ...(docReply.resolvedContext || {}),
              lastDocId: shown[0].id,
            },
          }
        }
      }

      const bullets = shown.flatMap((d) =>
        buildReadableDocAnswer(
          d,
          rawQuestion,
          rawDocTokens.length > 0 ? rawDocTokens : ['alokasi', 'urea', 'npk'],
          matchedRegion ? matchedRegion.name : '',
          wantsDocDetail,
        ).bullets,
      )
      if ((hasNumericCue || /\balokasi\b/.test(qDocNorm)) && shown[0]) {
        const docBody = `${shown[0].summary_text || ''} ${shown[0].extracted_text || ''}`.replace(/\s+/g, ' ').trim()
        const numSnippets = docBody.match(/(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s*(?:ton|t\b|%|kg|m3|liter)/gi) || []
        const uniqNums = [...new Set(numSnippets.map((s) => s.trim()))].slice(0, 4)
        if (uniqNums.length > 0 && !bullets.some((b) => uniqNums.some((n) => b.includes(n)))) {
          bullets.push(`Angka dalam dokumen: ${uniqNums.join(', ')}`)
        }
      }
      if (effectiveMatches.length === 1 && shown[0]) {
        const srcPageLine = findDocSourcePageLine(
          shown[0],
          rawDocTokens.length > 0 ? rawDocTokens : ['alokasi', 'urea', 'npk'],
          matchedRegion ? matchedRegion.name : '',
          bullets.join(' '),
          rawQuestion,
        )
        if (srcPageLine && !bullets.some((b) => b.includes(srcPageLine))) {
          bullets.push(srcPageLine)
        }
      }
      if (effectiveMatches.length > shown.length) {
        bullets.push(`Dan ${effectiveMatches.length - shown.length} dokumen lainnya di Arsip Dokumen.`)
      }

      const polishedMulti = polishReplyTone(
        effectiveMatches.length === 1
          ? (wantsDocDetail
            ? `Ini rincian dari **${shown[0].title}**:`
            : `Ini ringkasan singkat dari **${shown[0].title}**:`)
          : `Ada **${effectiveMatches.length} dokumen** yang cocok dengan pertanyaanmu:`,
        bullets,
        effectiveMatches.length === 1
          ? `Informasi diambil langsung dari dokumen ${shown[0].title}.`
          : `Ditemukan ${effectiveMatches.length} dokumen relevan di Arsip Dokumen.`,
        effectiveMatches.length === 1
          ? 'Kalau butuh angka per wilayah atau pasal tertentu, sebutkan langsung di pertanyaan berikutnya.'
          : 'Sebutkan nama atau periode dokumen yang ingin dibuka lebih rinci.',
      )

      const multiReply = withStaticCtx({
        headline: polishedMulti.headline,
        metrics: [
          { label: 'Dokumen Ditemukan', value: `${effectiveMatches.length}` },
          { label: 'Kategori Tercakup', value: `${uniqueCats.size}` },
          { label: 'Total Arsip', value: `${docs.length}` },
        ],
        bullets: polishedMulti.bullets,
        documents: shown.map((d) => ({
          id: d.id,
          title: d.title,
          file_name: d.file_name,
          mime_type: d.mime_type,
        })),
        otherDocuments: otherMatchedDocs.length > 0
          ? otherMatchedDocs.map((d) => ({
            id: d.id,
            title: d.title,
            file_name: d.file_name,
            mime_type: d.mime_type,
          }))
          : undefined,
        sources: ['Arsip Dokumen'],
        followUps: effectiveMatches.length === 1
          ? ['Jabarkan isinya', 'Daftar semua dokumen']
          : ['Daftar semua dokumen', 'Cari dokumen SK Re-Alokasi', 'Cari dokumen Presentasi'],
      })
      return {
        ...multiReply,
        resolvedContext: {
          ...(multiReply.resolvedContext || {}),
          lastDocId: shown[0]?.id,
        },
      }
    }
  }

  const domainKnowledgeReply = tryHandleDomainKnowledge({
    rawQuestion,
    intent,
    matchedRegion,
    matchedRegions,
    matchedProducts,
    matchedSector,
    yearsMentioned,
    qMonths,
    regionTransitions,
    withCtx: withCtx as any,
    withStaticCtx,
  })
  if (domainKnowledgeReply) return domainKnowledgeReply



  const {
    isStock,
    isDist,
    isLini1,
    isHarga,
    isRanking,
    isLowest,
    isSalesOrQuota,
    isCausal,
    isAdvice: isAdviceOnly,
    isCompare,
    isExecutive,
    isAudit,
  } = intent
  const isAdvice = isCausal || isAdviceOnly


  const seenNoteKeys = new Set<string>()
  const scoredNotes = infoAiData
    .filter((r) => period.matchesPeriod(r.PERIODE))
    .map((r) => {
      const text = txt(r.INFORMASI)
      const kat = txt(r.KATEGORI)
      const rLow = normalizeAiText(
        `${kat} ${text} ${sectorName(r.SEKTOR_ID)} ${productName(r.PRODUK_ID)} ${regionName(r.WILAYAH_ID)}`,
      )
      const splitIds = (v: unknown) => txt(v).split(',').map((s) => s.trim()).filter(Boolean)
      const rRegions = splitIds(r.WILAYAH_ID)
      const rSectors = splitIds(r.SEKTOR_ID)
      const rProducts = splitIds(r.PRODUK_ID)
      if (matchedRegions.length > 0 && rRegions.length > 0 && !matchedRegions.some((mr) => rRegions.includes(mr.id))) {
        return { r, score: 0 }
      }
      if (matchedProducts.length > 0 && rProducts.length > 0 && !matchedProducts.some((mp) => rProducts.includes(mp.id))) {
        return { r, score: 0 }
      }
      if (matchedSector && !isNonSubsidiGroup && rSectors.length > 0 && !rSectors.includes(matchedSector.id)) {
        return { r, score: 0 }
      }
      let score = 0
      let hasContentMatch = false
      if (matchedRegions.some((mr) => rRegions.includes(mr.id))) {
        score += 6
        hasContentMatch = true
      }
      if (matchedSector && rSectors.includes(matchedSector.id)) {
        score += 4
        hasContentMatch = true
      }
      if (matchedProducts.some((mp) => rProducts.includes(mp.id))) {
        score += 4
        hasContentMatch = true
      }
      for (const tk of tokens) {
        if (tk.length >= 3 && rLow.includes(tk)) {
          score += 2
          hasContentMatch = true
        } else if ((tk === 'kebijakan' && rLow.includes('strategi')) || (tk === 'strategi' && rLow.includes('kebijakan'))) {
          score += 2
          hasContentMatch = true
        }
      }
      const explicitPeriod = yearsMentioned.length > 0 || qMonths !== null
      if ((hasContentMatch || explicitPeriod) && qYear && yearOf(r.PERIODE) === qYear) score += 2
      return { r, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .filter(({ r }) => {
      const key = `${fmtPeriod(r.PERIODE)}|${txt(r.KATEGORI).toLowerCase()}|${txt(r.INFORMASI).toLowerCase()}`
      if (seenNoteKeys.has(key)) return false
      seenNoteKeys.add(key)
      return true
    })
    .slice(0, 3)
    .map(({ r }) => ({
      kategori: txt(r.KATEGORI) || 'Catatan',
      periode: fmtPeriod(r.PERIODE),
      text: txt(r.INFORMASI),
      meta: `${sectorName(r.SEKTOR_ID)} · ${productName(r.PRODUK_ID)} · ${regionName(r.WILAYAH_ID)}`,
    }))


  const ymOf = (p: unknown): string => {
    const y = yearOf(p)
    const m = monthOf(p)
    if (!y || m < 0) return ''
    return `${y}-${String(m + 1).padStart(2, '0')}`
  }


  const regionDataWindow = new Map<string, { minYm: string; maxYm: string }>()
  for (const row of [...salesData, ...stockData, ...distribusiData]) {
    const wid = txt(row.WILAYAH_ID)
    const ym = ymOf(row.PERIODE)
    if (!wid || !ym) continue
    if (qYear && !ym.startsWith(qYear)) continue
    const cur = regionDataWindow.get(wid) || { minYm: ym, maxYm: ym }
    if (ym < cur.minYm) cur.minYm = ym
    if (ym > cur.maxYm) cur.maxYm = ym
    regionDataWindow.set(wid, cur)
  }


  const matchesRuleRegion = (list: string[], regId: string, regName: string) => {
    const idNorm = normalizeAiText(regId)
    const nmNorm = normalizeAiText(regName)
    return list.some((item) => {
      const it = normalizeAiText(item)
      return Boolean(it && (it === idNorm || it === nmNorm))
    })
  }


  const matchesRuleSector = (ruleSectors: string[] | undefined, sectorIdOrName?: string) => {
    if (!ruleSectors || ruleSectors.length === 0) return true
    if (!sectorIdOrName) return true
    const targetNorm = normalizeAiText(sectorIdOrName)
    const targetNameNorm = normalizeAiText(sectorName(sectorIdOrName))
    return ruleSectors.some((rs) => {
      const n = normalizeAiText(rs)
      return Boolean(n && (n === targetNorm || n === targetNameNorm))
    })
  }


  const matchesRuleProduct = (ruleProducts: string[] | undefined, prodIdOrName?: string) => {
    if (!ruleProducts || ruleProducts.length === 0) return true
    if (!prodIdOrName) return true
    const targetNorm = normalizeAiText(prodIdOrName)
    const targetNameNorm = normalizeAiText(productName(prodIdOrName))
    return ruleProducts.some((rp) => {
      const n = normalizeAiText(rp)
      return Boolean(n && (n === targetNorm || n === targetNameNorm))
    })
  }

  const isRegionMasterInactive = (
    regId: string,
    regName = '',
    yr = '',
    months: number[] | null = null,
    secName = 'Subsidi',
  ): boolean => {
    const reg = regions.find((r) => txt(r.WILAYAH_ID) === regId)
    if (!reg) return false
    const st = txt((reg as DataRecord).STATUS).toUpperCase()
    if (st !== 'NONAKTIF' && st !== 'INACTIVE') return false
    if (yr && months && months.length > 0) {
      const checkYm = `${yr}-${String(months[months.length - 1] + 1).padStart(2, '0')}`
      const hasFutureExit = regionTransitions.some(
        (rule) =>
          matchesRuleSector(rule.sectors, secName) &&
          matchesRuleRegion(rule.outgoing_regions || [], regId, regName || txt(reg.NAMA_WILAYAH)) &&
          txt(rule.effective_month) > checkYm,
      )
      if (hasFutureExit) return false
    }
    return true
  }

  const isRegionAllowedForSubsidiProduct = (
    regId: string,
    regName: string,
    prodId: string,
    yr: string,
    months: number[] | null,
  ): boolean => {
    if (!prodId) return true
    const reg = regions.find((r) => txt(r.WILAYAH_ID) === regId)
    const subProdRaw = txt((reg as DataRecord | undefined)?.SUBSIDI_PRODUK)
    if (!subProdRaw) return true
    const allowedIds = subProdRaw.split(',').map((s) => s.trim()).filter(Boolean)
    const inMaster = allowedIds.includes(prodId)
    if (!inMaster) return false
    const targetYms = yr
      ? (months && months.length > 0
        ? months.map((m) => `${yr}-${String(m + 1).padStart(2, '0')}`)
        : [`${yr}-12`])
      : []
    const checkYm = targetYms[targetYms.length - 1] || ''
    const incomingRule = regionTransitions
      .filter((rule) => matchesRuleSector(rule.sectors, 'Subsidi') && matchesRuleProduct((rule as unknown as { products?: string[] }).products, prodId))
      .filter((rule) => matchesRuleRegion(rule.incoming_regions || [], regId, regName))
      .sort((a, b) => txt(a.effective_month).localeCompare(txt(b.effective_month)))[0]
    if (incomingRule && checkYm && txt(incomingRule.effective_month) > checkYm) {
      return false
    }
    return true
  }

  const getRegionTransitionStatus = (
    regId: string,
    regName: string,
    yr: string,
    months: number[] | null,
    sectorIdOrName?: string,
    prodIdOrName?: string,
    forActiveCheck = false,
  ): { expectedActive: boolean; status: 'normal' | 'transition' | 'exited' | 'not_started'; reason?: string } => {
    type EventStatus = { expectedActive: boolean; status: 'normal' | 'transition' | 'exited' | 'not_started'; reason?: string }


    const timeline = regionTransitions
      .map((rule) => {
        const eff = txt(rule.effective_month)
        if (!eff) return null
        if (!matchesRuleSector(rule.sectors, sectorIdOrName)) return null
        if (!matchesRuleProduct((rule as unknown as { products?: string[] }).products, prodIdOrName)) return null
        const isOut = matchesRuleRegion(rule.outgoing_regions || [], regId, regName)
        const isIn = matchesRuleRegion(rule.incoming_regions || [], regId, regName)
        if (!isOut && !isIn) return null
        return {
          eff,
          end: txt(rule.transition_end_month) || eff,
          type: isIn ? ('in' as const) : ('out' as const),
          incoming: rule.incoming_regions || [],
          createdAt: txt(rule.created_at),
        }
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.eff.localeCompare(b.eff) || a.createdAt.localeCompare(b.createdAt))


    const evalSingleMonth = (ym: string): EventStatus => {
      let latestBefore: (typeof timeline)[number] | null = null
      let earliestAfter: (typeof timeline)[number] | null = null


      for (const ev of timeline) {
        if (ev.eff <= ym) latestBefore = ev
        else if (!earliestAfter) earliestAfter = ev
      }


      if (!latestBefore) {
        if (earliestAfter && earliestAfter.type === 'in') {
          return {
            expectedActive: false,
            status: 'not_started',
            reason: `baru bergabung melalui re-rayon efektif ${earliestAfter.eff}`,
          }
        }
        return { expectedActive: true, status: 'normal' }
      }


      if (latestBefore.type === 'in') {
        return { expectedActive: true, status: 'normal' }
      }


      if (ym <= latestBefore.end) {
        return {
          expectedActive: false,
          status: 'transition',
          reason: `masa transisi sisa alokasi (${latestBefore.eff} s.d. ${latestBefore.end})`,
        }
      }


      return {
        expectedActive: false,
        status: 'exited',
        reason: `re-rayon keluar efektif ${latestBefore.eff}${latestBefore.end !== latestBefore.eff ? ` (sisa alokasi s.d. ${latestBefore.end})` : ''}${latestBefore.incoming.length ? `, digantikan ${latestBefore.incoming.map(toTitle).join(', ')}` : ''}`,
      }
    }


    const targetYms = yr
      ? (months && months.length > 0
        ? months.map((m) => `${yr}-${String(m + 1).padStart(2, '0')}`)
        : Array.from({ length: 12 }, (_, m) => `${yr}-${String(m + 1).padStart(2, '0')}`))
      : []


    if (timeline.length > 0 && targetYms.length > 0) {
      const states = targetYms.map(evalSingleMonth)
      const hasNormal = states.some((s) => s.status === 'normal')
      const hasNonNormal = states.some((s) => s.status !== 'normal')
      if (forActiveCheck && states[states.length - 1].status !== 'normal') {
        return states[states.length - 1]
      }
      if (hasNormal && hasNonNormal) {
        return {
          expectedActive: true,
          status: 'normal',
          reason: 'status wilayah berubah di dalam rentang periode ini karena aturan re-rayon',
        }
      }
      if (hasNormal) {
        return { expectedActive: true, status: 'normal' }
      }
      const trans = states.find((s) => s.status === 'transition')
      if (trans) return trans
      return states[states.length - 1]
    }


    if (yr && months && months.length > 0) {
      const win = regionDataWindow.get(regId)
      if (win && targetYms.every((ym) => ym < win.minYm)) {
        return {
          expectedActive: false,
          status: 'not_started',
          reason: `data transaksi di ${yr} baru dimulai pada ${win.minYm}`,
        }
      }
    }


    return { expectedActive: true, status: 'normal' }
  }


  const formatTransitionBullets = (yearsToCheck: string[], includeAllRegions = false): string[] =>
    filterRelevantTransitions(
      regionTransitions,
      yearsToCheck,
      includeAllRegions ? [] : matchedRegions,
      includeAllRegions ? null : matchedSector,
    )


  if (isAudit) {
    const periodLabel = `${monthLabel ? monthLabel + ' ' : ''}${qYear}`
    const matchPeriod = (r: DataRecord) => period.matchesPeriod(r.PERIODE)
    const matchPeriodRegion = (r: DataRecord) =>
      period.matchesPeriod(r.PERIODE) && (!matchedRegion || txt(r.WILAYAH_ID) === matchedRegion.id)


    const modules: Array<{ name: string; count: number; isInformation: boolean }> = [
      { name: 'Penjualan', count: salesData.filter(matchPeriodRegion).length, isInformation: false },
      { name: 'Korporasi', count: korporasiData.filter(matchPeriod).length, isInformation: false },
      { name: 'Stok', count: stockData.filter(matchPeriodRegion).length, isInformation: false },
      { name: 'Distribusi', count: distribusiData.filter(matchPeriodRegion).length, isInformation: false },
      { name: 'Lini 1', count: lini1Data.filter(matchPeriod).length, isInformation: false },
      { name: 'Harga Global', count: hargaGlobalData.filter(matchPeriod).length, isInformation: false },
      { name: 'Informasi', count: infoAiData.filter(matchPeriod).length, isInformation: true },
    ]


    const missingModules = modules.filter((m) => m.count === 0)
    const filledModules = modules.filter((m) => m.count > 0)


    const activeRegions = regions.filter((r) => {
      const wid = txt(r.WILAYAH_ID)
      const rawName = txt(r.NAMA_WILAYAH)
      const nm = normalizeAiText(rawName)
      if (!nm || nm === 'nasional' || nm === 'all') return false
      return getRegionTransitionStatus(wid, rawName, qYear, qMonths).expectedActive
    })


    const salesPeriodRows = salesData.filter(matchPeriodRegion)
    const salesRegSet = new Set(salesPeriodRows.map((r) => txt(r.WILAYAH_ID)).filter(Boolean))
    const missingSalesRegs =
      salesPeriodRows.length > 0
        ? activeRegions.filter((r) => !salesRegSet.has(txt(r.WILAYAH_ID))).map((r) => toTitle(txt(r.NAMA_WILAYAH)))
        : []


    let salesAlokCount = 0
    let salesRealCount = 0
    for (const r of salesPeriodRows) {
      const j = txt(r.JENIS_DATA).toUpperCase()
      if (j === 'ALOKASI' && num(r.TONASE) > 0) salesAlokCount++
      if (j === 'REALISASI' && num(r.TONASE) > 0) salesRealCount++
    }


    const stockPeriodRows = stockData.filter(matchPeriodRegion)
    const stockRegSet = new Set(stockPeriodRows.map((r) => txt(r.WILAYAH_ID)).filter(Boolean))
    const missingStockRegs =
      stockPeriodRows.length > 0
        ? activeRegions.filter((r) => !stockRegSet.has(txt(r.WILAYAH_ID))).map((r) => toTitle(txt(r.NAMA_WILAYAH)))
        : []


    const bullets: string[] = []
    if (missingModules.length > 0) {
      bullets.push(`**Belum Tercatat (0 data):**`)
      for (const m of missingModules) bullets.push(`  - ${m.name}`)
    } else {
      bullets.push(`**Semua Data Terisi:** Seluruh 7 jenis data sudah tercatat untuk ${periodLabel}.`)
    }


    if (filledModules.length > 0) {
      bullets.push(`**Sudah Terisi:**`)
      for (const m of filledModules) bullets.push(`  - ${m.name} (${m.count.toLocaleString('id-ID')} baris)`)
    }


    if (salesAlokCount > 0 && salesRealCount === 0) {
      bullets.push(`**Catatan Penjualan:** Data Alokasi sudah masuk, namun **Realisasi** untuk ${periodLabel} masih 0.`)
    }
    if (missingSalesRegs.length > 0 && missingSalesRegs.length < activeRegions.length) {
      bullets.push(
        `**Wilayah Belum Masuk di Penjualan (${missingSalesRegs.length}):** ${missingSalesRegs.slice(0, 5).join(', ')}${missingSalesRegs.length > 5 ? ', dll.' : ''}.`,
      )
    }
    if (missingStockRegs.length > 0 && missingStockRegs.length < activeRegions.length) {
      bullets.push(
        `**Wilayah Belum Masuk di Stok (${missingStockRegs.length}):** ${missingStockRegs.slice(0, 5).join(', ')}${missingStockRegs.length > 5 ? ', dll.' : ''}.`,
      )
    }


    bullets.push(...formatTransitionBullets([qYear], isAudit || isExecutive))


    return withCtx({
      headline:
        missingModules.length > 0
          ? `Audit Kelengkapan Data ${periodLabel}: ${missingModules.length} data belum tercatat (${missingModules.map((m) => m.name).join(', ')}).`
          : `Audit Kelengkapan Data ${periodLabel}: Seluruh ${modules.length} jenis data sudah terisi.`,
      metrics: [
        { label: 'Sudah Terisi', value: `${filledModules.length} Data` },
        { label: 'Belum Tercatat', value: `${missingModules.length} Data` },
        { label: 'Baris Penjualan', value: `${salesPeriodRows.length}` },
        { label: 'Baris Stok', value: `${stockPeriodRows.length}` },
      ],
      bullets,
      sources: [`Audit Data ${periodLabel}`],
      followUps: ['Ringkasan eksekutif', 'Saran agar realisasi tercapai', 'Cek stok di bawah safety'],
    }, modules.reduce((sum, module) => sum + (module.isInformation ? 0 : module.count), 0))
  }


  const execHandlerReply = tryHandleExecutive({
    isExecutive,
    salesData,
    korporasiData,
    stockData,
    distribusiData,
    lini1Data,
    infoAiData,
    period,
    qYear,
    qMonths,
    sectorName,
    productName,
    regionName,
    isSubsidiSec,
    isAudit,
    isRegionMasterInactive,
    isRegionAllowedForSubsidiProduct,
    getRegionTransitionStatus,
    formatTransitionBullets,
    getHargaMarket,
    ymOf,
    fmtPeriod,
    getHargaSummary,
    withCtx: withCtx as any,
  })
  if (execHandlerReply) return execHandlerReply


  const compareMonthTokens = (() => {
    const mAliases: Array<[RegExp, number]> = [
      [/\b(januari|jan)\b/, 0],
      [/\b(februari|feb)\b/, 1],
      [/\b(maret|mar)\b/, 2],
      [/\b(april|apr)\b/, 3],
      [/\b(mei|may)\b/, 4],
      [/\b(juni|jun)\b/, 5],
      [/\b(juli|jul)\b/, 6],
      [/\b(agustus|agu|agt|aug)\b/, 7],
      [/\b(september|sep|sept)\b/, 8],
      [/\b(oktober|okt|oct)\b/, 9],
      [/\b(november|nov)\b/, 10],
      [/\b(desember|des|dec)\b/, 11],
    ]
    const qCmpLow = normalizeAiText(rawQuestion)
    const found: Array<{ idx: number; pos: number }> = []
    for (const [re, idx] of mAliases) {
      const m = re.exec(qCmpLow)
      if (m) found.push({ idx, pos: m.index })
    }
    found.sort((a, b) => a.pos - b.pos)
    const uniq: number[] = []
    for (const f of found) {
      if (!uniq.includes(f.idx)) uniq.push(f.idx)
    }
    return uniq
  })()


  if (isCompare && isHarga && compareMonthTokens.length >= 2) {
    const mA = compareMonthTokens[0]
    const mB = compareMonthTokens[1]
    const yA = yearsMentioned[0] || qYear
    const yB = yearsMentioned[1] || yA
    const ymA = `${yA}-${String(mA + 1).padStart(2, '0')}`
    const ymB = `${yB}-${String(mB + 1).padStart(2, '0')}`
    const mALabel = `${MONTHS[mA]} ${yA}`
    const mBLabel = `${MONTHS[mB]} ${yB}`
    const pickHargaRow = (ym: string) => {
      const rows = hargaGlobalData.filter((r) => ymOf(r.PERIODE) === ym && (!matchedProduct || normalizeAiText(txt(r.PRODUK)).includes(normalizeAiText(matchedProduct.name)) || (matchedProduct.name.toLowerCase().includes('ammon') && normalizeAiText(txt(r.PRODUK)).includes('amon'))))
      rows.sort((a, b) => getHargaMarketRank(getHargaMarket(a)) - getHargaMarketRank(getHargaMarket(b)))
      return { row: rows[0] || null, count: rows.length }
    }
    const hA = pickHargaRow(ymA)
    const hB = pickHargaRow(ymB)
    const vA = hA.row ? num(hA.row.HARGA) : 0
    const vB = hB.row ? num(hB.row.HARGA) : 0
    const diff = vB - vA
    const pctDiff = vA > 0 ? (diff / vA) * 100 : 0
    return withCtx({
      headline: hA.row && hB.row
        ? `Perbandingan Harga Global ${matchedProduct ? `${toTitle(matchedProduct.name)} ` : ''}${mALabel} (USD ${fmt(vA)}/ton) vs ${mBLabel} (USD ${fmt(vB)}/ton):`
        : `Belum terdapat data lengkap Harga Global untuk ${mALabel} vs ${mBLabel}.`,
      metrics: hA.row && hB.row ? [
        { label: mALabel, value: `USD ${fmt(vA)}/ton` },
        { label: mBLabel, value: `USD ${fmt(vB)}/ton` },
        { label: 'Selisih', value: `${diff >= 0 ? '+' : ''}USD ${fmt(diff)}/ton` },
        { label: 'Perubahan', value: `${pctDiff >= 0 ? '+' : ''}${fmtPct(pctDiff)}` },
      ] : undefined,
      bullets: hA.row && hB.row ? [
        `**${mALabel}:** USD ${fmt(vA)}/ton (${getHargaMarket(hA.row)}).`,
        `**${mBLabel}:** USD ${fmt(vB)}/ton (${getHargaMarket(hB.row)}).`,
        `**Perubahan:** ${diff >= 0 ? '+' : ''}USD ${fmt(diff)}/ton (${pctDiff >= 0 ? '+' : ''}${fmtPct(pctDiff)}).`,
      ] : ['Belum terdapat data pembanding untuk salah satu bulan tersebut.'],
      sources: [`Harga Global ${yA}${yB !== yA ? ` & ${yB}` : ''}`],
      followUps: ['Update harga global terbaru', 'Ringkasan eksekutif'],
    }, hA.count + hB.count)
  }

  if (isCompare && compareMonthTokens.length >= 2 && matchedRegions.length < 2) {
    const mA = compareMonthTokens[0]
    const mB = compareMonthTokens[1]
    const yA = yearsMentioned[0] || qYear
    const yB = yearsMentioned[1] || yA
    const mALabel = `${MONTHS[mA]} ${yA}`
    const mBLabel = `${MONTHS[mB]} ${yB}`
    const isKorpMC = isKorpSector
    const includeKorpMC = isNonSubsidiGroup || (!isKorpMC && !matchedSector && !matchedRegion)
    const srcMC = isKorpMC ? korporasiData : includeKorpMC ? [...salesData, ...korporasiData] : salesData
    const spMapMC = new Map<string, { secName: string; prodName: string; aA: number; rA: number; aB: number; rB: number }>()
    let matchedRowsMC = 0
    for (const row of srcMC) {
      const rYr = yearOf(row.PERIODE)
      const mIdx = monthOf(row.PERIODE)
      const isA = mIdx === mA && (!yA || rYr === yA)
      const isB = mIdx === mB && (!yB || rYr === yB)
      if (!isA && !isB) continue
      const wid = txt(row.WILAYAH_ID)
      if (matchedRegion && wid !== matchedRegion.id) continue
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(row.PRODUK_ID))) continue
      if (matchedSector && !matchesSelectedSector(row, !txt(row.WILAYAH_ID) && Boolean(txt(row.PASAR)))) continue
      const isKorpRow = isKorpMC || (!wid && Boolean(txt(row.PASAR)))
      if (!includeKorpMC && !isKorpMC && isKorpRow) continue
      matchedRowsMC++
      const secId = isKorpRow ? 'KORPORASI' : txt(row.SEKTOR_ID)
      const secLabel = isKorpRow ? 'Korporasi' : sectorName(secId)
      const pid = txt(row.PRODUK_ID)
      const spKey = `${secId}|${pid}`
      const cur = spMapMC.get(spKey) || { secName: secLabel, prodName: productName(pid), aA: 0, rA: 0, aB: 0, rB: 0 }
      const j = txt(row.JENIS_DATA).toUpperCase()
      const v = num(row.TONASE)
      if (isA) {
        if (j === 'ALOKASI') cur.aA += v
        else if (j === 'REALISASI') cur.rA += v
      } else {
        if (j === 'ALOKASI') cur.aB += v
        else if (j === 'REALISASI') cur.rB += v
      }
      spMapMC.set(spKey, cur)
    }
    const SECTOR_ORDER_MC = ['subsidi', 'ritel', 'korporasi']
    const sectorRankMC = (name: string) => {
      const idx = SECTOR_ORDER_MC.indexOf(name.trim().toLowerCase())
      return idx >= 0 ? idx : 99
    }
    const pairsMC = [...spMapMC.values()].filter((p) => p.aA > 0 || p.rA > 0 || p.aB > 0 || p.rB > 0)
    const secGroupsMC = new Map<string, typeof pairsMC>()
    for (const item of pairsMC) {
      const sLabel = toTitle(item.secName)
      const arr = secGroupsMC.get(sLabel) || []
      arr.push(item)
      secGroupsMC.set(sLabel, arr)
    }
    const sortedSecsMC = [...secGroupsMC.entries()].sort(
      ([a], [b]) => sectorRankMC(a) - sectorRankMC(b) || a.localeCompare(b),
    )
    const mcSectorCards = sortedSecsMC.map(([secLabel, items]) => ({
      sector: secLabel,
      products: items
        .sort((a, b) => b.aA + b.aB - (a.aA + a.aB))
        .map((p) => {
          const diff = p.rB - p.rA
          const pctDiff = p.rA > 0 ? (diff / p.rA) * 100 : 0
          return {
            name: toTitle(p.prodName),
            metrics: [
              { label: mALabel, value: `${fmt(p.rA)} ton` },
              { label: mBLabel, value: `${fmt(p.rB)} ton` },
              { label: 'Selisih', value: `${diff >= 0 ? '+' : ''}${fmt(diff)} ton` },
              { label: 'Perubahan', value: `${pctDiff >= 0 ? '+' : ''}${pctDiff.toFixed(1)}%` },
            ],
          }
        }),
    }))
    const mcBullets: string[] = []
    for (const [secLabel, items] of sortedSecsMC) {
      for (const p of items.sort((a, b) => b.aA + b.aB - (a.aA + a.aB))) {
        const diff = p.rB - p.rA
        const pctDiff = p.rA > 0 ? (diff / p.rA) * 100 : 0
        mcBullets.push(
          `**${secLabel} — ${toTitle(p.prodName)}:** ${mALabel} ${fmt(p.rA)} ton → ${mBLabel} ${fmt(p.rB)} ton · Selisih ${diff >= 0 ? '+' : ''}${fmt(diff)} ton (${pctDiff >= 0 ? '+' : ''}${pctDiff.toFixed(1)}%).`,
        )
      }
    }
    return withCtx({
      headline:
        mcSectorCards.length > 0
          ? `Perbandingan realisasi ${mALabel} vs ${mBLabel}${scopeLabel ? ` (${scopeLabel})` : ''}:`
          : `Belum terdapat data perbandingan untuk ${mALabel} vs ${mBLabel}.`,
      sectorCards: mcSectorCards.length > 0 ? mcSectorCards : undefined,
      bullets: mcBullets,
      notes: scoredNotes,
      sources: [`${isKorpMC ? 'Korporasi' : 'Penjualan'} ${qYear}`],
      followUps: ['Saran agar realisasi tercapai', 'Ringkasan eksekutif'],
    }, matchedRowsMC)
  }


  if (isCompare && plan.comparisonPlan?.mode === 'sectors' && plan.comparisonPlan.sectorA && plan.comparisonPlan.sectorB) {
    const { sectorA, sectorB } = plan.comparisonPlan
    const nonSubIds = new Set(
      sectors
        .filter((s) => {
          const nm = normalizeAiText(txt(s.NAMA_SEKTOR))
          return nm.includes('ritel') || nm.includes('retail') || nm.includes('korporasi') || (nm.includes('non') && nm.includes('subsidi'))
        })
        .map((s) => txt(s.SEKTOR_ID)),
    )
    const rowMatchesCmpSec = (r: DataRecord, sec: { id: string; name: string }, isKorpRow: boolean) => {
      if (sec.id === 'NON_SUBSIDI') {
        if (isKorpRow) return true
        return nonSubIds.size > 0 ? nonSubIds.has(txt(r.SEKTOR_ID)) : !isSubsidiSec(txt(r.SEKTOR_ID), sectorName(r.SEKTOR_ID))
      }
      if (sec.name.toLowerCase().includes('korporasi')) return isKorpRow || txt(r.SEKTOR_ID) === sec.id
      return !isKorpRow && txt(r.SEKTOR_ID) === sec.id
    }
    const aggSec = (sec: { id: string; name: string }) => {
      let alok = 0
      let real = 0
      let rowsCount = 0
      const byProd = new Map<string, { name: string; alok: number; real: number }>()
      for (const r of [...salesData, ...korporasiData]) {
        if (qYear && yearOf(r.PERIODE) !== qYear) continue
        if (!matchesMonth(r.PERIODE)) continue
        const wid = txt(r.WILAYAH_ID)
        const isKorpRow = !wid && Boolean(txt(r.PASAR))
        if (matchedRegion && wid !== matchedRegion.id) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
        if (!rowMatchesCmpSec(r, sec, isKorpRow)) continue
        rowsCount++
        const j = txt(r.JENIS_DATA).toUpperCase()
        const v = num(r.TONASE)
        const a = j === 'ALOKASI' ? v : 0
        const re = j === 'REALISASI' ? v : 0
        alok += a
        real += re
        const pid = txt(r.PRODUK_ID)
        const pCur = byProd.get(pid) || { name: productName(pid), alok: 0, real: 0 }
        pCur.alok += a
        pCur.real += re
        byProd.set(pid, pCur)
      }
      return { alok, real, pct: alok > 0 ? (real / alok) * 100 : 0, rowsCount, byProd }
    }
    const resA = aggSec(sectorA)
    const resB = aggSec(sectorB)
    const diffReal = resA.real - resB.real
    const secCards = [
      { sec: sectorA, res: resA },
      { sec: sectorB, res: resB },
    ].map(({ sec, res }) => ({
      sector: toTitle(sec.name),
      products: [...res.byProd.values()]
        .filter((p) => p.alok > 0 || p.real > 0)
        .sort((a, b) => b.real - a.real || b.alok - a.alok)
        .map((p) => ({
          name: toTitle(p.name),
          metrics: [
            { label: isSubsidiSec(sec.id, sec.name) ? 'Alokasi' : 'RKAP', value: `${fmt(p.alok)} ton` },
            { label: 'Realisasi', value: `${fmt(p.real)} ton` },
            { label: 'Capaian', value: fmtPct(p.alok > 0 ? (p.real / p.alok) * 100 : 0) },
          ],
        })),
    })).filter((c) => c.products.length > 0)

    const totalRowsSecCmp = resA.rowsCount + resB.rowsCount
    return withCtx({
      headline: totalRowsSecCmp > 0
        ? `Perbandingan ${toTitle(sectorA.name)} vs ${toTitle(sectorB.name)} (${monthLabel ? `${monthLabel} ` : ''}${qYear}):`
        : `Belum terdapat data perbandingan ${toTitle(sectorA.name)} vs ${toTitle(sectorB.name)} untuk ${qYear}.`,
      metrics: totalRowsSecCmp > 0
        ? [
          { label: toTitle(sectorA.name), value: `${fmt(resA.real)} ton`, sub: `${fmtPct(resA.pct)} dr ${fmt(resA.alok)}` },
          { label: toTitle(sectorB.name), value: `${fmt(resB.real)} ton`, sub: `${fmtPct(resB.pct)} dr ${fmt(resB.alok)}` },
          { label: 'Selisih Realisasi', value: `${diffReal >= 0 ? '+' : ''}${fmt(diffReal)} ton` },
        ]
        : undefined,
      sectorCards: secCards.length > 0 ? secCards : undefined,
      bullets: [
        `**${toTitle(sectorA.name)}:** Realisasi ${fmt(resA.real)} / ${isSubsidiSec(sectorA.id, sectorA.name) ? 'Alokasi' : 'RKAP'} ${fmt(resA.alok)} ton (${fmtPct(resA.pct)}).`,
        `**${toTitle(sectorB.name)}:** Realisasi ${fmt(resB.real)} / ${isSubsidiSec(sectorB.id, sectorB.name) ? 'Alokasi' : 'RKAP'} ${fmt(resB.alok)} ton (${fmtPct(resB.pct)}).`,
        `**Selisih:** ${toTitle(sectorA.name)} ${diffReal >= 0 ? 'lebih tinggi' : 'lebih rendah'} **${fmt(Math.abs(diffReal))} ton** dibanding ${toTitle(sectorB.name)}.`,
      ],
      notes: scoredNotes,
      sources: [`Penjualan & Korporasi ${qYear}`],
      followUps: [`Produk ${toTitle(sectorA.name)} ${qYear}`, `Produk ${toTitle(sectorB.name)} ${qYear}`],
    }, totalRowsSecCmp)
  }

  if (isCompare && (yearsMentioned.length >= 2 || matchedRegions.length >= 2 || yearsMentioned.length === 1 || plan.comparisonPlan?.mode === 'years')) {
    const isKorpCmp = isKorpSector
    const includeKorpCmp = isNonSubsidiGroup || (!isKorpCmp && !matchedSector && !matchedRegion && matchedRegions.length < 2)
    const srcSales = isKorpCmp
      ? korporasiData
      : includeKorpCmp
        ? [...salesData, ...korporasiData]
        : salesData
    const SECTOR_ORDER_CMP = ['subsidi', 'ritel', 'korporasi']
    const sectorRankCmp = (name: string) => {
      const idx = SECTOR_ORDER_CMP.indexOf(name.trim().toLowerCase())
      return idx >= 0 ? idx : 99
    }
    const needBreakdownCmp = !matchedSector || !matchedProduct


    if (matchedRegions.length >= 2 && isStock && !isSalesOrQuota) {
      const [rA, rB] = matchedRegions
      const sA = analyzeStockSnapshot(stockData, {
        period,
        matchedRegionIds: new Set([rA.id]),
        matchedProductIds,
        matchedSectorId: isNonSubsidiGroup ? undefined : matchedSector?.id,
        matchedSectorIds: isNonSubsidiGroup && matchedSectorIds.size > 0 ? matchedSectorIds : undefined,
        regionName,
      })
      const sB = analyzeStockSnapshot(stockData, {
        period,
        matchedRegionIds: new Set([rB.id]),
        matchedProductIds,
        matchedSectorId: isNonSubsidiGroup ? undefined : matchedSector?.id,
        matchedSectorIds: isNonSubsidiGroup && matchedSectorIds.size > 0 ? matchedSectorIds : undefined,
        regionName,
      })
      const diffSt = sA.aktual - sB.aktual
      return withCtx({
        headline: `Perbandingan Stok ${toTitle(rA.name)} (${fmt(sA.aktual)} ton) vs ${toTitle(rB.name)} (${fmt(sB.aktual)} ton) (${qYear}):`,
        metrics: [
          { label: toTitle(rA.name), value: `${fmt(sA.aktual)} ton`, sub: `Safety ${fmt(sA.safety)} ton` },
          { label: toTitle(rB.name), value: `${fmt(sB.aktual)} ton`, sub: `Safety ${fmt(sB.safety)} ton` },
          { label: 'Selisih Aktual', value: `${diffSt >= 0 ? '+' : ''}${fmt(diffSt)} ton` },
        ],
        bullets: [
          `**${toTitle(rA.name)}:** Stok Aktual ${fmt(sA.aktual)} ton vs Safety ${fmt(sA.safety)} ton (${fmtPct(sA.rasio)}).`,
          `**${toTitle(rB.name)}:** Stok Aktual ${fmt(sB.aktual)} ton vs Safety ${fmt(sB.safety)} ton (${fmtPct(sB.rasio)}).`,
        ],
        sources: [`Data Stok ${qYear}`],
        followUps: [`Cek stok ${toTitle(rA.name)}`, `Cek stok ${toTitle(rB.name)}`],
      }, sA.matchedRows + sB.matchedRows)
    }

    if (matchedRegions.length >= 2 && isDist) {
      const [rA, rB] = matchedRegions
      const sumDist = (rid: string) => {
        let total = 0
        let count = 0
        for (const r of distribusiData) {
          if (!period.matchesPeriod(r.PERIODE)) continue
          if (txt(r.WILAYAH_ID) !== rid) continue
          if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
          if (matchedSector && !matchesSelectedSector(r, false)) continue
          total += num(r.TONASE)
          count++
        }
        return { total, count }
      }
      const dA = sumDist(rA.id)
      const dB = sumDist(rB.id)
      const diffD = dA.total - dB.total
      return withCtx({
        headline: `Perbandingan Distribusi ${toTitle(rA.name)} (${fmt(dA.total)} ton) vs ${toTitle(rB.name)} (${fmt(dB.total)} ton) (${qYear}):`,
        metrics: [
          { label: toTitle(rA.name), value: `${fmt(dA.total)} ton` },
          { label: toTitle(rB.name), value: `${fmt(dB.total)} ton` },
          { label: 'Selisih', value: `${diffD >= 0 ? '+' : ''}${fmt(diffD)} ton` },
        ],
        bullets: [
          `**${toTitle(rA.name)}:** Total Distribusi ${fmt(dA.total)} ton.`,
          `**${toTitle(rB.name)}:** Total Distribusi ${fmt(dB.total)} ton.`,
        ],
        sources: [`Data Distribusi ${qYear}`],
        followUps: [`Distribusi ke ${toTitle(rA.name)}`, `Distribusi ke ${toTitle(rB.name)}`],
      }, dA.count + dB.count)
    }

    if (matchedRegions.length >= 2) {
      const qCmpNorm = normalizeAiText(rawQuestion)
      const [rA, rB] = [...matchedRegions].slice(0, 2).sort((x, y) => {
        const ix = qCmpNorm.indexOf(normalizeAiText(x.name))
        const iy = qCmpNorm.indexOf(normalizeAiText(y.name))
        if (ix >= 0 && iy >= 0) return ix - iy
        return 0
      })
      const rAName = toTitle(rA.name)
      const rBName = toTitle(rB.name)
      const fmtValCap = (real: number, alok: number): string =>
        alok > 0
          ? `${fmt(real)} / ${fmt(alok)} ton (${fmtPct((real / alok) * 100)})`
          : `${fmt(real)} ton (—)`
      if (needBreakdownCmp) {
        const spMap = new Map<
          string,
          { secName: string; prodName: string; aA: number; rA: number; aB: number; rB: number }
        >()
        let matchedRowsCmp = 0
        for (const row of srcSales) {
          if (qYear && yearOf(row.PERIODE) !== qYear) continue
          if (!matchesMonth(row.PERIODE)) continue
          const wid = txt(row.WILAYAH_ID)
          if (wid !== rA.id && wid !== rB.id) continue
          if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(row.PRODUK_ID))) continue
          if (matchedSector && !matchesSelectedSector(row, !txt(row.WILAYAH_ID) && Boolean(txt(row.PASAR)))) continue
          matchedRowsCmp++
          const secId = txt(row.SEKTOR_ID)
          const secLabel = sectorName(secId)
          const pid = txt(row.PRODUK_ID)
          const spKey = `${secId}|${pid}`
          const cur = spMap.get(spKey) || { secName: secLabel, prodName: productName(pid), aA: 0, rA: 0, aB: 0, rB: 0 }
          const j = txt(row.JENIS_DATA).toUpperCase()
          const v = num(row.TONASE)
          if (wid === rA.id) {
            if (j === 'ALOKASI') cur.aA += v
            else if (j === 'REALISASI') cur.rA += v
          } else {
            if (j === 'ALOKASI') cur.aB += v
            else if (j === 'REALISASI') cur.rB += v
          }
          spMap.set(spKey, cur)
        }
        const pairs = [...spMap.values()].filter((p) => p.aA > 0 || p.rA > 0 || p.aB > 0 || p.rB > 0)
        const secGroups = new Map<string, typeof pairs>()
        for (const item of pairs) {
          const sLabel = toTitle(item.secName)
          const arr = secGroups.get(sLabel) || []
          arr.push(item)
          secGroups.set(sLabel, arr)
        }
        const sortedSecs = [...secGroups.entries()].sort(
          ([a], [b]) => sectorRankCmp(a) - sectorRankCmp(b) || a.localeCompare(b),
        )
        const cmpSectorCards = sortedSecs.map(([secLabel, items]) => ({
          sector: secLabel,
          products: items
            .sort((a, b) => b.aA + b.aB - (a.aA + a.aB))
            .map((p) => ({
              name: toTitle(p.prodName),
              metrics: [
                { label: rAName, value: fmtValCap(p.rA, p.aA) },
                { label: rBName, value: fmtValCap(p.rB, p.aB) },
              ],
            })),
        }))
        const cmpBullets: string[] = []
        if (sortedSecs.length > 0) {
          cmpBullets.push('**Selisih Realisasi:**')
          for (const [secLabel, items] of sortedSecs) {
            for (const p of items.sort((a, b) => b.aA + b.aB - (a.aA + a.aB))) {
              const diffRound = Math.round(p.rA) - Math.round(p.rB)
              const leader = diffRound === 0 ? 'Imbang' : `${diffRound > 0 ? rAName : rBName} unggul +${fmt(Math.abs(diffRound))} ton`
              cmpBullets.push(`  - ${secLabel} ${toTitle(p.prodName)}: ${leader}`)
            }
          }
        }
        const allowSubRevisiCmp = !matchedSector || isSubsidiSec(matchedSector.id, matchedSector.name)
        const cmpRevisiNotes = allowSubRevisiCmp ? scoredNotes.filter((n) => isReAlokasiKat(n.kategori)) : []
        if (cmpRevisiNotes.length > 0) {
          cmpBullets.push(...formatReAlokasiBullets(cmpRevisiNotes))
        }
        const transBulletsReg = formatTransitionBullets([qYear])
        cmpBullets.push(...transBulletsReg)
        const hasReRayonReg = transBulletsReg.some((b) => b.includes('Re-Rayon'))
        const filteredNotesReg = scoredNotes.filter(
          (n) => !(cmpRevisiNotes.length > 0 && isReAlokasiKat(n.kategori)) && !(hasReRayonReg && isReRayonKat(n.kategori)),
        )
        return withCtx({
          headline: `Perbandingan ${rAName} vs ${rBName} (${qYear}) per sektor & produk:`,
          sectorCards: cmpSectorCards,
          bullets: cmpBullets,
          notes: filteredNotesReg,
          sources: [
            `${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${qYear}`,
            ...(filteredNotesReg.length ? [`${filteredNotesReg.length} Catatan Informasi`] : []),
          ],
          followUps: [`Saran agar realisasi ${rAName} tercapai`, `Cek stok ${rBName}`],
        }, matchedRowsCmp)
      }


      let matchedRowsReg = 0
      const calcReg = (rid: string) => {
        let a = 0
        let rl = 0
        for (const row of srcSales) {
          if (qYear && yearOf(row.PERIODE) !== qYear) continue
          if (!matchesMonth(row.PERIODE)) continue
          if (txt(row.WILAYAH_ID) !== rid) continue
          if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(row.PRODUK_ID))) continue
          if (matchedSector && !matchesSelectedSector(row, !txt(row.WILAYAH_ID) && Boolean(txt(row.PASAR)))) continue
          matchedRowsReg++
          const j = txt(row.JENIS_DATA).toUpperCase()
          if (j === 'ALOKASI') a += num(row.TONASE)
          else if (j === 'REALISASI') rl += num(row.TONASE)
        }
        return { alok: a, real: rl, pct: a > 0 ? (rl / a) * 100 : 0 }
      }
      const dA = calcReg(rA.id)
      const dB = calcReg(rB.id)
      const diffRound = Math.round(dA.real) - Math.round(dB.real)
      const pctALbl = dA.alok > 0 ? fmtPct(dA.pct) : '—'
      const pctBLbl = dB.alok > 0 ? fmtPct(dB.pct) : '—'
      const allowSubRevisiSingle = !matchedSector || isSubsidiSec(matchedSector.id, matchedSector.name)
      const cmpRevisiSingle = allowSubRevisiSingle ? scoredNotes.filter((n) => isReAlokasiKat(n.kategori)) : []
      const transBulletsSingle = formatTransitionBullets([qYear])
      const hasReRayonSingle = transBulletsSingle.some((b) => b.includes('Re-Rayon'))
      const filteredNotesSingle = scoredNotes.filter(
        (n) => !(cmpRevisiSingle.length > 0 && isReAlokasiKat(n.kategori)) && !(hasReRayonSingle && isReRayonKat(n.kategori)),
      )
      return withCtx({
        headline: `Perbandingan ${rAName} vs ${rBName} (${qYear}): ${rAName} ${pctALbl} vs ${rBName} ${pctBLbl}.`,
        metrics: [
          { label: rAName, value: fmtValCap(dA.real, dA.alok) },
          { label: rBName, value: fmtValCap(dB.real, dB.alok) },
        ],
        bullets: [
          diffRound === 0
            ? 'Selisih Realisasi: Imbang.'
            : `Selisih Realisasi: ${diffRound > 0 ? rAName : rBName} unggul +${fmt(Math.abs(diffRound))} ton.`,
          ...(cmpRevisiSingle.length > 0 ? formatReAlokasiBullets(cmpRevisiSingle) : []),
          ...transBulletsSingle,
        ],
        notes: filteredNotesSingle,
        sources: [
          `${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${qYear}`,
          ...(filteredNotesSingle.length ? [`${filteredNotesSingle.length} Catatan Informasi`] : []),
        ],
        followUps: [`Saran agar realisasi ${rAName} tercapai`, `Cek stok ${rBName}`],
      }, matchedRowsReg)
    }


    const yB = plan.comparisonPlan?.mode === 'years' && plan.comparisonPlan.yearB
      ? plan.comparisonPlan.yearB
      : yearsMentioned.length >= 2 ? yearsMentioned[1] : qYear
    const yA = plan.comparisonPlan?.mode === 'years' && plan.comparisonPlan.yearA
      ? plan.comparisonPlan.yearA
      : yearsMentioned.length >= 2 ? yearsMentioned[0] : String(Number(qYear) - 1)
    if (needBreakdownCmp) {
      const spMap = new Map<
        string,
        { secName: string; prodName: string; aA: number; rA: number; aB: number; rB: number; hasA: boolean; hasB: boolean }
      >()
      let matchedRowsCmpYear = 0
      for (const row of srcSales) {
        const yr = yearOf(row.PERIODE)
        if (yr !== yA && yr !== yB) continue
        if (!matchesMonth(row.PERIODE)) continue
        const wid = txt(row.WILAYAH_ID)
        const isKorpRow = isKorpCmp || (!wid && Boolean(txt(row.PASAR)))
        if (matchedRegion && wid !== matchedRegion.id) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(row.PRODUK_ID))) continue
        if (matchedSector && !matchesSelectedSector(row, !txt(row.WILAYAH_ID) && Boolean(txt(row.PASAR)))) continue
        if (!includeKorpCmp && !isKorpCmp && isKorpRow) continue
        matchedRowsCmpYear++
        const secId = isKorpRow ? 'KORPORASI' : txt(row.SEKTOR_ID)
        const secLabel = isKorpRow ? 'Korporasi' : sectorName(secId)
        const pid = txt(row.PRODUK_ID)
        const spKey = `${secId}|${pid}`
        const cur = spMap.get(spKey) || { secName: secLabel, prodName: productName(pid), aA: 0, rA: 0, aB: 0, rB: 0, hasA: false, hasB: false }
        const j = txt(row.JENIS_DATA).toUpperCase()
        const v = num(row.TONASE)
        if (yr === yA) {
          cur.hasA = true
          if (j === 'ALOKASI') cur.aA += v
          else if (j === 'REALISASI') cur.rA += v
        } else {
          cur.hasB = true
          if (j === 'ALOKASI') cur.aB += v
          else if (j === 'REALISASI') cur.rB += v
        }
        spMap.set(spKey, cur)
      }
      const pairs = [...spMap.values()].filter((p) => p.aA > 0 || p.rA > 0 || p.aB > 0 || p.rB > 0)
      const secGroups = new Map<string, typeof pairs>()
      for (const item of pairs) {
        const sLabel = toTitle(item.secName)
        const arr = secGroups.get(sLabel) || []
        arr.push(item)
        secGroups.set(sLabel, arr)
      }
      const sortedSecs = [...secGroups.entries()].sort(
        ([a], [b]) => sectorRankCmp(a) - sectorRankCmp(b) || a.localeCompare(b),
      )
      const missingYearA = !pairs.some((p) => p.hasA)
      const missingYearB = !pairs.some((p) => p.hasB)
      const missingYearLabel = missingYearA && !missingYearB ? yA : missingYearB && !missingYearA ? yB : ''
      const cmpSectorCards = sortedSecs.map(([secLabel, items]) => ({
        sector: secLabel,
        products: items
          .sort((a, b) => b.aB + b.rB - (a.aB + a.rB))
          .map((p) => {
            if (!p.hasA || !p.hasB) {
              return {
                name: toTitle(p.prodName),
                metrics: [
                  { label: `Realisasi ${yA}`, value: p.hasA ? `${fmt(p.rA)} ton` : 'Belum tercatat' },
                  { label: `Realisasi ${yB}`, value: p.hasB ? `${fmt(p.rB)} ton` : 'Belum tercatat' },
                ],
              }
            }
            const diff = p.rB - p.rA
            const yoy = p.rA > 0 ? (diff / p.rA) * 100 : 0
            return {
              name: toTitle(p.prodName),
              metrics: [
                { label: `Realisasi ${yA}`, value: `${fmt(p.rA)} ton` },
                { label: `Realisasi ${yB}`, value: `${fmt(p.rB)} ton` },
                { label: 'Selisih YoY', value: `${Math.round(p.rB) - Math.round(p.rA) >= 0 ? '+' : ''}${fmt(Math.round(p.rB) - Math.round(p.rA))} ton` },
                { label: 'Pertumbuhan', value: p.rA > 0 ? `${yoy >= 0 ? '+' : ''}${fmtPct(yoy)}` : '—' },
              ],
            }
          }),
      }))
      const cmpBullets: string[] = []
      if (missingYearLabel) {
        cmpBullets.push(`Untuk periode ${missingYearLabel}, realisasi belum tercatat di sistem. Sehingga perbandingan YoY belum dapat dihitung.`)
      }
      if (sortedSecs.length > 0) {
        cmpBullets.push('**Selisih YoY:**')
        for (const [secLabel, items] of sortedSecs) {
          for (const p of items.sort((a, b) => b.aB + b.rB - (a.aB + a.rB))) {
            const labelType = isSubsidiSec('', secLabel) ? 'Alokasi' : 'RKAP'
            if (!p.hasA || !p.hasB) {
              const availYear = p.hasB ? yB : yA
              const availReal = p.hasB ? p.rB : p.rA
              const availAlok = p.hasB ? p.aB : p.aA
              const availPct = availAlok > 0 ? ` (${fmtPct((availReal / availAlok) * 100)})` : ' (—)'
              const missYr = !p.hasA ? yA : yB
              cmpBullets.push(
                `  - ${secLabel} ${toTitle(p.prodName)}: ${missYr} belum tercatat · ${availYear}: ${fmt(availReal)} / ${labelType} ${fmt(availAlok)} ton${availPct}`,
              )
              continue
            }
            const diffRound = Math.round(p.rB) - Math.round(p.rA)
            const yoy = p.rA > 0 ? ((p.rB - p.rA) / p.rA) * 100 : 0
            const yoyTxt = p.rA > 0 ? ` (${yoy >= 0 ? '+' : ''}${fmtPct(yoy)})` : ''
            cmpBullets.push(
              `  - ${secLabel} ${toTitle(p.prodName)}: ${diffRound >= 0 ? '+' : ''}${fmt(diffRound)} ton${yoyTxt}`,
            )
          }
        }
      }
      const transBulletsYoy = matchedRegions.length > 0 ? formatTransitionBullets([yA, yB]) : []
      cmpBullets.push(...transBulletsYoy)
      const hasReRayonYoy = transBulletsYoy.some((b) => b.includes('Re-Rayon'))
      const filteredNotesYoy = hasReRayonYoy ? scoredNotes.filter((n) => !isReRayonKat(n.kategori)) : scoredNotes
      const cmpReply = withCtx({
        headline: missingYearLabel
          ? `Untuk periode ${missingYearLabel}, realisasi belum tercatat di sistem. Sehingga perbandingan YoY ${yA} vs ${yB} belum dapat dihitung.`
          : `Perbandingan ${yA} vs ${yB}${matchedRegion ? ` (${toTitle(matchedRegion.name)})` : ''} per sektor & produk:`,
        sectorCards: cmpSectorCards,
        bullets: cmpBullets,
        notes: filteredNotesYoy,
        sources: [
          `${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${yA} & ${yB}`,
          ...(includeKorpCmp && cmpSectorCards.some((sc) => sc.sector === 'Korporasi') ? [`Korporasi ${yA} & ${yB}`] : []),
          ...(filteredNotesYoy.length ? [`${filteredNotesYoy.length} Catatan Informasi`] : []),
        ],
        followUps: [`Saran agar realisasi ${yB} tercapai`, 'Ringkasan eksekutif'],
      }, matchedRowsCmpYear)
      if (missingYearLabel) {
        return {
          ...cmpReply,
          confidence: {
            score: 0.35,
            level: 'rendah',
            reasons: [`Data realisasi periode ${missingYearLabel} belum tercatat di sistem.`],
          },
        }
      }
      return cmpReply
    }


    let matchedRowsYear = 0
    const calcYear = (yr: string) => {
      let a = 0
      let rl = 0
      let cnt = 0
      for (const row of srcSales) {
        if (yearOf(row.PERIODE) !== yr) continue
        if (!matchesMonth(row.PERIODE)) continue
        if (matchedRegion && txt(row.WILAYAH_ID) !== matchedRegion.id) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(row.PRODUK_ID))) continue
        if (matchedSector && !matchesSelectedSector(row, !txt(row.WILAYAH_ID) && Boolean(txt(row.PASAR)))) continue
        matchedRowsYear++
        cnt++
        const j = txt(row.JENIS_DATA).toUpperCase()
        if (j === 'ALOKASI') a += num(row.TONASE)
        else if (j === 'REALISASI') rl += num(row.TONASE)
      }
      return { alok: a, real: rl, pct: a > 0 ? (rl / a) * 100 : 0, hasRows: cnt > 0 }
    }
    const dA = calcYear(yA)
    const dB = calcYear(yB)
    if (!dA.hasRows || !dB.hasRows) {
      const missYr = !dA.hasRows ? yA : yB
      const availYr = dB.hasRows ? yB : yA
      const availD = dB.hasRows ? dB : dA
      const qLabel = matchedSector && !isSubsidiSec(matchedSector.id, matchedSector.name) ? 'RKAP' : 'Alokasi'
      const missReply = withCtx({
        headline: `Untuk periode ${missYr}, realisasi belum tercatat di sistem. Sehingga perbandingan YoY belum dapat dihitung.`,
        metrics: [
          { label: `Realisasi ${yA}`, value: dA.hasRows ? `${fmt(dA.real)} ton` : 'Belum tercatat' },
          { label: `Realisasi ${yB}`, value: dB.hasRows ? `${fmt(dB.real)} ton` : 'Belum tercatat' },
        ],
        bullets: [
          `Tahun ${availYr}: Realisasi ${fmt(availD.real)} ton${availD.alok > 0 ? ` dari ${qLabel} ${fmt(availD.alok)} ton (${fmtPct(availD.pct)})` : ''}.`,
          ...(matchedRegions.length > 0 ? formatTransitionBullets([yA, yB]) : []),
        ],
        notes: scoredNotes,
        sources: [`${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${yA} & ${yB}`],
        followUps: [`Saran agar realisasi ${availYr} tercapai`, 'Ringkasan eksekutif'],
      }, matchedRowsYear)
      return {
        ...missReply,
        confidence: {
          score: 0.35,
          level: 'rendah',
          reasons: [`Data realisasi periode ${missYr} belum tercatat di sistem.`],
        },
      }
    }
    const diffRoundY = Math.round(dB.real) - Math.round(dA.real)
    const yoyPct = dA.real > 0 ? ((dB.real - dA.real) / dA.real) * 100 : 0
    const transBulletsYS = matchedRegions.length > 0 ? formatTransitionBullets([yA, yB]) : []
    const hasReRayonYS = transBulletsYS.some((b) => b.includes('Re-Rayon'))
    const filteredNotesYS = hasReRayonYS ? scoredNotes.filter((n) => !isReRayonKat(n.kategori)) : scoredNotes
    const pctAY = dA.alok > 0 ? fmtPct(dA.pct) : '—'
    const pctBY = dB.alok > 0 ? fmtPct(dB.pct) : '—'
    return withCtx({
      headline: `Perbandingan ${yA} vs ${yB}${matchedRegion ? ` (${toTitle(matchedRegion.name)})` : ''}: Realisasi ${diffRoundY >= 0 ? 'naik' : 'turun'} ${dA.real > 0 ? fmtPct(Math.abs(yoyPct)) : '—'} (${diffRoundY >= 0 ? '+' : ''}${fmt(diffRoundY)} ton).`,
      metrics: [
        { label: `Realisasi ${yA}`, value: `${fmt(dA.real)} ton (${pctAY})` },
        { label: `Realisasi ${yB}`, value: `${fmt(dB.real)} ton (${pctBY})` },
        { label: 'Selisih YoY', value: `${diffRoundY >= 0 ? '+' : ''}${fmt(diffRoundY)} ton` },
        { label: 'Pertumbuhan', value: dA.real > 0 ? `${yoyPct >= 0 ? '+' : ''}${fmtPct(yoyPct)}` : '—' },
      ],
      bullets: [
        ...transBulletsYS,
      ],
      notes: filteredNotesYS,
      sources: [
        `${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${yA} & ${yB}`,
        ...(filteredNotesYS.length ? [`${filteredNotesYS.length} Catatan Informasi`] : []),
      ],
      followUps: [`Saran agar realisasi ${yB} tercapai`, 'Ringkasan eksekutif'],
    }, matchedRowsYear)
  }


  if (isAdvice && (!isStock && !isDist && !isLini1 && !isHarga || isSalesOrQuota)) {
    const isKorpAdv = isKorpSector
    const includeKorpAdv = isNonSubsidiGroup || (!isKorpAdv && !matchedSector && !matchedRegion)
    const sourceSalesAdv = isKorpAdv
      ? korporasiData
      : includeKorpAdv
        ? [...salesData, ...korporasiData]
        : salesData
    const filteredSalesAdv = sourceSalesAdv.filter((r) => {
      if (!period.matchesPeriod(r.PERIODE)) return false
      const wid = txt(r.WILAYAH_ID)
      const isKorpRow = !wid && Boolean(txt(r.PASAR))
      if (matchedRegion && wid !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector && !matchesSelectedSector(r, !txt(r.WILAYAH_ID) && Boolean(txt(r.PASAR)))) return false
      if (!includeKorpAdv && !isKorpAdv && isKorpRow) return false
      return true
    })


    let totalAlok = 0
    let totalReal = 0
    let maxMonthIdx = -1
    const byProd = new Map<string, { name: string; alok: number; real: number }>()
    const byProv = new Map<string, { id: string; name: string; sectorName: string; alok: number; real: number }>()
    const bySectorProdAdv = new Map<string, { sectorName: string; prodName: string; alok: number; real: number }>()


    for (const r of filteredSalesAdv) {
      const jenis = txt(r.JENIS_DATA).toUpperCase()
      const val = num(r.TONASE)
      const alok = jenis === 'ALOKASI' ? val : 0
      const real = jenis === 'REALISASI' ? val : 0
      totalAlok += alok
      totalReal += real
      const mIdx = monthOf(r.PERIODE)
      if (real > 0 && mIdx >= 0 && mIdx > maxMonthIdx) maxMonthIdx = mIdx


      const wid = txt(r.WILAYAH_ID)
      const isKorpRow = isKorpAdv || (!wid && Boolean(txt(r.PASAR)))
      const spSecId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID)
      const spSecName = isKorpRow ? 'Korporasi' : sectorName(spSecId)


      const pid = txt(r.PRODUK_ID)
      const pCur = byProd.get(pid) || { name: productName(pid), alok: 0, real: 0 }
      pCur.alok += alok
      pCur.real += real
      byProd.set(pid, pCur)


      const spKey = `${spSecId}|${pid}`
      const spCur = bySectorProdAdv.get(spKey) || { sectorName: spSecName, prodName: productName(pid), alok: 0, real: 0 }
      spCur.alok += alok
      spCur.real += real
      bySectorProdAdv.set(spKey, spCur)


      if (wid || isKorpRow) {
        const baseKey = wid || txt(r.PASAR) || 'KORPORASI'
        const key = `${spSecId}|${baseKey}`
        const wCur = byProv.get(key) || {
          id: wid,
          name: wid ? regionName(wid) : txt(r.PASAR) || 'Korporasi',
          sectorName: spSecName,
          alok: 0,
          real: 0,
        }
        wCur.alok += alok
        wCur.real += real
        byProv.set(key, wCur)
      }
    }


    const ADV_SECTOR_ORDER = ['subsidi', 'ritel', 'korporasi']
    const advSectorRank = (name: string) => {
      const idx = ADV_SECTOR_ORDER.indexOf(name.trim().toLowerCase())
      return idx >= 0 ? idx : 99
    }
    const advPairs = [...bySectorProdAdv.values()].filter((sp) => sp.alok > 0 || sp.real > 0)
    const advSectorMap = new Map<string, typeof advPairs>()
    for (const sp of advPairs) {
      const label = toTitle(sp.sectorName)
      const arr = advSectorMap.get(label) || []
      arr.push(sp)
      advSectorMap.set(label, arr)
    }
    const showAdvSectorCards = filteredSalesAdv.length > 0 && (advPairs.length > 1 || (!matchedSector && !matchedProduct))
    const advSectorCards = showAdvSectorCards
      ? [...advSectorMap.entries()]
        .sort(([a], [b]) => advSectorRank(a) - advSectorRank(b) || a.localeCompare(b))
        .map(([secLabel, items]) => ({
          sector: secLabel,
          products: items
            .sort((a, b) => b.alok - a.alok || b.real - a.real)
            .map((sp) => {
              const pSisa = Math.round(sp.alok) - Math.round(sp.real)
              const pPct = sp.alok > 0 ? (sp.real / sp.alok) * 100 : 0
              const pSisaAlok = sp.alok === 0 && sp.real > 0
              return {
                name: toTitle(sp.prodName),
                metrics: [
                  { label: isSubsidiSec('', secLabel) ? 'Alokasi' : 'RKAP', value: `${fmt(sp.alok)} ton` },
                  { label: 'Realisasi', value: `${fmt(sp.real)} ton` },
                  pSisa < 0
                    ? { label: 'Kelebihan', value: `+${fmt(Math.abs(pSisa))} ton` }
                    : { label: isSubsidiSec('', secLabel) ? 'Sisa Alokasi' : 'Sisa RKAP', value: `${fmt(pSisa)} ton` },
                  { label: 'Capaian', value: pSisaAlok ? (isSubsidiSec('', secLabel) ? 'Tanpa Alokasi' : 'Tanpa RKAP') : fmtPct(pPct) },
                ],
              }
            }),
        }))
      : undefined


    const sisa = Math.max(0, totalAlok - totalReal)
    const pct = totalAlok > 0 ? (totalReal / totalAlok) * 100 : 0
    const remainingMonths = maxMonthIdx >= 0 ? Math.max(1, 11 - maxMonthIdx) : 12
    const targetPerMonth = sisa / remainingMonths
    const remStartIdx = maxMonthIdx >= 0 ? Math.min(11, maxMonthIdx + 1) : 11
    const remainingPeriodLabel =
      remainingMonths <= 1 ? `${MONTHS[remStartIdx]} ${qYear}` : `${MONTHS[remStartIdx]}–Des ${qYear}`


    const laggingProvs = [...byProv.values()]
      .filter((w) => {
        if (w.alok <= 0 || w.real >= w.alok) return false
        const isSubW = isSubsidiSec('', w.sectorName)
        if (isSubW && w.id && isRegionMasterInactive(w.id)) return false
        const st = w.id ? getRegionTransitionStatus(w.id, w.name, qYear, qMonths, w.sectorName, matchedProduct?.id, true) : { status: 'normal' as const }
        return st.status === 'normal'
      })
      .sort((a, b) => (a.real / a.alok) - (b.real / b.alok) || (b.alok - b.real) - (a.alok - a.real))
      .slice(0, 3)


    const laggingProds = [...byProd.values()]
      .filter((pr) => pr.alok > 0 && pr.real < pr.alok)
      .sort((a, b) => (a.real / a.alok) - (b.real / b.alok))
      .slice(0, 2)


    // Cross-check Stok (snapshot posisi bulan terakhir) & Tren MoM/YoY + Sektor
    const stockSnapAdv = analyzeStockSnapshot(stockData, {
      period,
      matchedRegionIds,
      matchedProductIds,
      matchedSectorId: matchedSector?.id,
      regionName,
    })
    const stokAktual = stockSnapAdv.aktual
    const stokSafety = stockSnapAdv.safety
    const lowStockLagging = laggingProvs.filter((w) => {
      const st = stockSnapAdv.byProv.get(w.id)
      return st && st.safety > 0 && st.aktual < st.safety
    })
    const trendDiag = analyzeSalesTrendAndCauses(sourceSalesAdv, {
      qYear,
      matchedRegionIds,
      matchedProductIds,
      matchedSectorId: matchedSector?.id,
      isKorporasi: Boolean(isKorpAdv),
      sectorName,
    })


    const distRowsAdv = distribusiData.filter((r) => {
      if (qYear && yearOf(r.PERIODE) !== qYear) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector) {
        const dSecId = txt(r.SEKTOR_ID)
        if (!dSecId || dSecId !== matchedSector.id) return false
      }
      return true
    })
    let totalDistAdv = 0
    let distTrukAdv = 0
    let distKapalAdv = 0
    for (const r of distRowsAdv) {
      const v = num(r.TONASE)
      if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') distKapalAdv += v
      else distTrukAdv += v
      totalDistAdv += v
    }


    let lini1ProdAdv = 0
    for (const r of lini1Data) {
      if (qYear && yearOf(r.PERIODE) !== qYear) continue
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
      lini1ProdAdv += num(r.PRODUKSI)
    }


    // Cross-check Harga Global terbaru vs bulan sebelumnya
    const advHarga = getHargaSummary({ year: qYear })
    const latestHarga = advHarga.latest
    const hargaDeltaPct = advHarga.deltaPct


    const parseLabelYm = (label: string): string => {
      const parts = label.trim().split(/\s+/)
      if (parts.length === 2) {
        const mIdx = MONTHS.findIndex((m) => m.toLowerCase() === parts[0].toLowerCase())
        if (mIdx >= 0 && /^\d{4}$/.test(parts[1])) {
          return `${parts[1]}-${String(mIdx + 1).padStart(2, '0')}`
        }
      }
      return /^\d{4}-\d{2}/.test(label) ? label.slice(0, 7) : ''
    }
    const fmtMonthRange = (prevLabel: string, latestLabel: string): string => {
      const pParts = prevLabel.trim().split(/\s+/)
      const lParts = latestLabel.trim().split(/\s+/)
      if (
        pParts.length === 2 &&
        lParts.length === 2 &&
        /^\d{4}$/.test(pParts[1]) &&
        pParts[1] === lParts[1]
      ) {
        return `${pParts[0]} → ${lParts[0]} ${lParts[1]}`
      }
      return `${prevLabel} → ${latestLabel}`
    }
    const prevYmKey = parseLabelYm(trendDiag.prevYm)
    const latestYmKey = parseLabelYm(trendDiag.latestYm)
    const maxYoyMonth = latestYmKey ? latestYmKey.slice(5, 7) : '12'


    const isSubsidiAdvScope = Boolean(matchedSector && isSubsidiSec(matchedSector.id, matchedSector.name))
    const splitByProductInAdv = Boolean(matchedSector && !matchedProduct && advPairs.length > 1)
    const bullets: string[] = []
    if (showAdvSectorCards && splitByProductInAdv) {
      const sortedAdvProds = [...advPairs].sort((a, b) => b.alok - a.alok || b.real - a.real)
      // Tren Bulanan per produk
      if (prevYmKey && latestYmKey) {
        const momProdParts: string[] = []
        for (const sp of sortedAdvProds) {
          let prevR = 0
          let latestR = 0
          for (const r of filteredSalesAdv) {
            if (txt(r.JENIS_DATA).toUpperCase() !== 'REALISASI') continue
            if (productName(r.PRODUK_ID).toUpperCase() !== sp.prodName.toUpperCase()) continue
            const ym = txt(r.PERIODE).slice(0, 7)
            if (ym === prevYmKey) prevR += num(r.TONASE)
            else if (ym === latestYmKey) latestR += num(r.TONASE)
          }
          if (prevR > 0 || latestR > 0) {
            const d = latestR - prevR
            const sign = d >= 0 ? '+' : ''
            const pctStr = prevR > 0 ? ` (${sign}${fmtPct((d / prevR) * 100)})` : ''
            momProdParts.push(`${toTitle(sp.prodName)} ${sign}${fmt(d)} ton${pctStr}`)
          }
        }
        if (momProdParts.length > 0) {
          bullets.push(`**Tren Bulanan (${fmtMonthRange(trendDiag.prevYm, trendDiag.latestYm)}):**`)
          for (const item of momProdParts) bullets.push(`  - ${item}`)
        }
      }


      // Perbandingan YoY per produk
      if (trendDiag.yoyPrevYear && latestYmKey) {
        const yoyProdParts: string[] = []
        for (const sp of sortedAdvProds) {
          let prevYR = 0
          let curYR = 0
          for (const r of sourceSalesAdv) {
            if (txt(r.JENIS_DATA).toUpperCase() !== 'REALISASI') continue
            if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
            if (!isKorpAdv && txt(r.SEKTOR_ID) !== matchedSector!.id) continue
            if (productName(r.PRODUK_ID).toUpperCase() !== sp.prodName.toUpperCase()) continue
            const p = txt(r.PERIODE)
            const y = p.slice(0, 4)
            const m = p.slice(5, 7)
            if (m > maxYoyMonth) continue
            if (y === trendDiag.yoyPrevYear) prevYR += num(r.TONASE)
            else if (y === qYear) curYR += num(r.TONASE)
          }
          if (prevYR > 0 || curYR > 0) {
            const d = curYR - prevYR
            const sign = d >= 0 ? '+' : ''
            const pctStr = prevYR > 0 ? ` (${sign}${fmtPct((d / prevYR) * 100)})` : ''
            yoyProdParts.push(`${toTitle(sp.prodName)} ${sign}${fmt(d)} ton${pctStr}`)
          }
        }
        if (yoyProdParts.length > 0) {
          bullets.push(`**Perbandingan YoY (vs ${trendDiag.yoyPrevYear} periode sama):**`)
          for (const item of yoyProdParts) bullets.push(`  - ${item}`)
        }
      }


      // Sisa Alokasi & Ritme Penyaluran per produk
      const prodTargets = sortedAdvProds.map((sp) => {
        if (sp.alok <= 0) {
          return `${toTitle(sp.prodName)} tanpa ${isSubsidiAdvScope ? 'alokasi' : 'RKAP'} (realisasi ${fmt(sp.real)} ton)`
        }
        const pSisa = Math.max(0, sp.alok - sp.real)
        const pPct = (sp.real / sp.alok) * 100
        if (pSisa <= 0) {
          return isSubsidiAdvScope
            ? `${toTitle(sp.prodName)} alokasi terserap penuh (${fmtPct(pPct)})`
            : pPct > 100
              ? `${toTitle(sp.prodName)} Realisasi melampaui RKAP (${fmtPct(pPct)})`
              : `${toTitle(sp.prodName)} RKAP tercapai (${fmtPct(pPct)})`
        }
        if (isSubsidiAdvScope) {
          return remainingMonths <= 1
            ? `${toTitle(sp.prodName)} sisa alokasi ${fmt(pSisa)} ton`
            : `${toTitle(sp.prodName)} maks ±${fmt(pSisa / remainingMonths)} ton/bln (sisa ${fmt(pSisa)} ton)`
        }
        return remainingMonths <= 1
          ? `${toTitle(sp.prodName)} sisa ${fmt(pSisa)} ton`
          : `${toTitle(sp.prodName)} ±${fmt(pSisa / remainingMonths)} ton/bln (sisa ${fmt(pSisa)} ton)`
      })
      if (prodTargets.length > 0) {
        const paceLabel = isSubsidiAdvScope ? 'Sisa Alokasi & Ritme Penyaluran' : 'Target Kecepatan'
        bullets.push(
          `**${paceLabel} (${remainingPeriodLabel}):** ${prodTargets.join(' · ')}.`,
        )
      }
    } else if (showAdvSectorCards && trendDiag.orderedSectors.length > 0) {
      if (prevYmKey && latestYmKey) {
        const momRows: string[] = []
        for (const s of trendDiag.orderedSectors) {
          if (s.momDeltaTon === null) continue
          const d = s.momDeltaTon
          const sign = d >= 0 ? '+' : ''
          const pctStr = s.momDeltaPct !== null ? ` / ${sign}${fmtPct(s.momDeltaPct)}` : ''
          const secProds = advPairs
            .filter((sp) => toTitle(sp.sectorName) === toTitle(s.name) && (sp.alok > 0 || sp.real > 0))
            .sort((a, b) => b.alok - a.alok || b.real - a.real)
          const prodMomParts: string[] = []
          for (const sp of secProds) {
            let prevR = 0
            let latestR = 0
            for (const r of sourceSalesAdv) {
              if (txt(r.JENIS_DATA).toUpperCase() !== 'REALISASI') continue
              if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
              const rIsKorpRow = !txt(r.WILAYAH_ID) && Boolean(txt(r.PASAR))
              const rSecLabel = rIsKorpRow ? 'Korporasi' : toTitle(sectorName(r.SEKTOR_ID))
              if (!isKorpAdv && rSecLabel !== toTitle(s.name)) continue
              if (productName(r.PRODUK_ID).toUpperCase() !== sp.prodName.toUpperCase()) continue
              const ym = txt(r.PERIODE).slice(0, 7)
              if (ym === prevYmKey) prevR += num(r.TONASE)
              else if (ym === latestYmKey) latestR += num(r.TONASE)
            }
            if (prevR > 0 || latestR > 0) {
              const pd = latestR - prevR
              const pSign = pd >= 0 ? '+' : ''
              const pPctStr = prevR > 0 ? ` (${pSign}${fmtPct((pd / prevR) * 100)})` : ''
              prodMomParts.push(`${toTitle(sp.prodName)} ${pSign}${fmt(pd)} ton${pPctStr}`)
            }
          }
          if (prodMomParts.length > 0) {
            momRows.push(`  - **${toTitle(s.name)} (${sign}${fmt(d)} ton${pctStr}):** ${prodMomParts.join(' · ')}`)
          } else {
            momRows.push(`  - **${toTitle(s.name)}:** ${sign}${fmt(d)} ton${pctStr ? ` (${sign}${fmtPct(s.momDeltaPct!)})` : ''}`)
          }
        }
        if (momRows.length > 0) {
          bullets.push(`**Tren Bulanan (${fmtMonthRange(trendDiag.prevYm, trendDiag.latestYm)}):**`)
          for (const row of momRows) bullets.push(row)
        }
      }


      if (trendDiag.yoyPrevYear && latestYmKey) {
        const yoyRows: string[] = []
        for (const s of trendDiag.orderedSectors) {
          if (s.yoyDeltaTon === null) continue
          const d = s.yoyDeltaTon
          const sign = d >= 0 ? '+' : ''
          const pctStr = s.yoyDeltaPct !== null ? ` / ${sign}${fmtPct(s.yoyDeltaPct)}` : ''
          const secProds = advPairs
            .filter((sp) => toTitle(sp.sectorName) === toTitle(s.name) && (sp.alok > 0 || sp.real > 0))
            .sort((a, b) => b.alok - a.alok || b.real - a.real)
          const prodYoyParts: string[] = []
          for (const sp of secProds) {
            let prevYR = 0
            let curYR = 0
            for (const r of sourceSalesAdv) {
              if (txt(r.JENIS_DATA).toUpperCase() !== 'REALISASI') continue
              if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
              const rIsKorpRow = !txt(r.WILAYAH_ID) && Boolean(txt(r.PASAR))
              const rSecLabel = rIsKorpRow ? 'Korporasi' : toTitle(sectorName(r.SEKTOR_ID))
              if (!isKorpAdv && rSecLabel !== toTitle(s.name)) continue
              if (productName(r.PRODUK_ID).toUpperCase() !== sp.prodName.toUpperCase()) continue
              const p = txt(r.PERIODE)
              const y = p.slice(0, 4)
              const m = p.slice(5, 7)
              if (m > maxYoyMonth) continue
              if (y === trendDiag.yoyPrevYear) prevYR += num(r.TONASE)
              else if (y === qYear) curYR += num(r.TONASE)
            }
            if (prevYR > 0 || curYR > 0) {
              const pd = curYR - prevYR
              const pSign = pd >= 0 ? '+' : ''
              const pPctStr = prevYR > 0 ? ` (${pSign}${fmtPct((pd / prevYR) * 100)})` : ''
              prodYoyParts.push(`${toTitle(sp.prodName)} ${pSign}${fmt(pd)} ton${pPctStr}`)
            }
          }
          if (prodYoyParts.length > 0) {
            yoyRows.push(`  - **${toTitle(s.name)} (${sign}${fmt(d)} ton${pctStr}):** ${prodYoyParts.join(' · ')}`)
          } else {
            yoyRows.push(`  - **${toTitle(s.name)}:** ${sign}${fmt(d)} ton${pctStr ? ` (${sign}${fmtPct(s.yoyDeltaPct!)})` : ''}`)
          }
        }
        if (yoyRows.length > 0) {
          bullets.push(`**Perbandingan YoY (vs ${trendDiag.yoyPrevYear} periode sama):**`)
          for (const row of yoyRows) bullets.push(row)
        }
      }


      if (trendDiag.orderedSectors.length > 1 && !matchedSector) {
        const worstNote = trendDiag.worstSectorName
          ? ` — tekanan capaian terbesar di sektor ${toTitle(trendDiag.worstSectorName)}`
          : ''
        bullets.push(`**Capaian per Sektor${worstNote}:**`)
        for (const s of trendDiag.orderedSectors) {
          const secProds = advPairs
            .filter((sp) => toTitle(sp.sectorName) === toTitle(s.name) && (sp.alok > 0 || sp.real > 0))
            .sort((a, b) => b.alok - a.alok || b.real - a.real)
          const secZeroLabel = isSubsidiSec('', s.name) ? 'Tanpa Alokasi' : 'Tanpa RKAP'
          const secPctLabel = s.alok > 0 ? fmtPct(s.pct) : secZeroLabel
          if (secProds.length > 0) {
            const prodPctStr = secProds
              .map((sp) => `${toTitle(sp.prodName)} ${sp.alok > 0 ? fmtPct((sp.real / sp.alok) * 100) : secZeroLabel}`)
              .join(' · ')
            bullets.push(`  - **${toTitle(s.name)} (${secPctLabel}):** ${prodPctStr}`)
          } else {
            bullets.push(`  - **${toTitle(s.name)}:** ${secPctLabel}`)
          }
        }
      }


      const hasSubsidiInMix = trendDiag.orderedSectors.some((s) => isSubsidiSec('', s.name))
      const paceLabel = hasSubsidiInMix ? 'Sisa Alokasi & Ritme Penyaluran' : 'Target Kecepatan'
      const secProdRows: string[] = []
      for (const s of trendDiag.orderedSectors) {
        const secProds = advPairs
          .filter((sp) => toTitle(sp.sectorName) === toTitle(s.name) && (sp.alok > 0 || sp.real > 0))
          .sort((a, b) => b.alok - a.alok || b.real - a.real)
        const isSubSecItem = isSubsidiSec('', s.name)
        if (secProds.length > 0) {
          const prodItemsStr = secProds
            .map((sp) => {
              if (sp.alok <= 0) {
                return `${toTitle(sp.prodName)} tanpa ${isSubSecItem ? 'alokasi' : 'RKAP'} (realisasi ${fmt(sp.real)} ton)`
              }
              const pSisa = Math.max(0, sp.alok - sp.real)
              const pPct = (sp.real / sp.alok) * 100
              if (pSisa <= 0) {
                return isSubSecItem
                  ? `${toTitle(sp.prodName)} terserap penuh (${fmtPct(pPct)})`
                  : pPct > 100
                    ? `${toTitle(sp.prodName)} Realisasi melampaui RKAP (${fmtPct(pPct)})`
                    : `${toTitle(sp.prodName)} RKAP tercapai (${fmtPct(pPct)})`
              }
              if (remainingMonths <= 1) return `${toTitle(sp.prodName)} ${fmt(pSisa)} ton`
              return `${toTitle(sp.prodName)} ±${fmt(pSisa / remainingMonths)} ton/bln (sisa ${fmt(pSisa)} ton)`
            })
            .join(' · ')
          secProdRows.push(`  - **${toTitle(s.name)}:** ${prodItemsStr}`)
        } else {
          const sSisa = Math.max(0, s.alok - s.real)
          if (sSisa <= 0) {
            secProdRows.push(`  - **${toTitle(s.name)}:** ${isSubSecItem ? 'alokasi terserap penuh' : 'tercapai'} (${fmtPct(s.pct)})`)
          } else if (remainingMonths <= 1) {
            secProdRows.push(`  - **${toTitle(s.name)}:** ${fmt(sSisa)} ton`)
          } else {
            secProdRows.push(`  - **${toTitle(s.name)}:** ±${fmt(sSisa / remainingMonths)} ton/bln (sisa ${fmt(sSisa)} ton)`)
          }
        }
      }
      if (secProdRows.length > 0) {
        bullets.push(`**${paceLabel} (${remainingPeriodLabel}):**`)
        bullets.push(...secProdRows)
      }


    } else {
      if (trendDiag.momDeltaTon !== null && trendDiag.momDeltaPct !== null) {
        const sign = trendDiag.momDeltaTon >= 0 ? '+' : ''
        const momLabel = trendDiag.isConsecutiveMom
          ? `${sign}${fmtPct(trendDiag.momDeltaPct)} MoM`
          : `${sign}${fmtPct(trendDiag.momDeltaPct)}, jeda ${trendDiag.momGapMonths} bulan karena bulan antara kosong`
        bullets.push(
          `**Tren Bulanan (${fmtMonthRange(trendDiag.prevYm, trendDiag.latestYm)}):** Realisasi ${trendDiag.momDeltaTon >= 0 ? 'naik' : 'turun'} ${sign}${fmt(trendDiag.momDeltaTon)} ton (${momLabel}).`,
        )
      }
      if (trendDiag.yoyDeltaTon !== null && trendDiag.yoyDeltaPct !== null) {
        const sign = trendDiag.yoyDeltaTon >= 0 ? '+' : ''
        bullets.push(
          `**Perbandingan YoY (vs ${trendDiag.yoyPrevYear} periode sama):** Realisasi ${trendDiag.yoyDeltaTon >= 0 ? 'naik' : 'turun'} ${sign}${fmt(trendDiag.yoyDeltaTon)} ton (${sign}${fmtPct(trendDiag.yoyDeltaPct)}).`,
        )
      }
      if (isSubsidiAdvScope) {
        if (sisa > 0) {
          if (remainingMonths <= 1) {
            bullets.push(
              `**Sisa Alokasi & Ritme Penyaluran (${remainingPeriodLabel}):** Sisa alokasi ${fmt(sisa)} ton — salurkan sesuai batas alokasi pemerintah (kelebihan penyaluran tidak dibayar pemerintah).`,
            )
          } else {
            bullets.push(
              `**Sisa Alokasi & Ritme Penyaluran (${remainingPeriodLabel}):** Sisa alokasi ${fmt(sisa)} ton atau rata-rata maks ±${fmt(targetPerMonth)} ton/bulan — ikuti batas alokasi pemerintah.`,
            )
          }
        } else if (totalAlok > 0) {
          bullets.push(
            `**Batas Alokasi Terpenuhi:** Penyaluran mencapai ${fmtPct(pct)} dari pagu alokasi. Jaga ketertiban penyaluran agar tidak melampaui alokasi pemerintah karena kelebihannya tidak dibayar.`,
          )
        }
      } else if (sisa > 0) {
        if (remainingMonths <= 1) {
          bullets.push(
            `**Target Kecepatan:** Sisa alokasi ${fmt(sisa)} ton perlu dituntaskan pada bulan terakhir ${qYear}.`,
          )
        } else {
          bullets.push(
            `**Target Kecepatan:** Sisa alokasi ${fmt(sisa)} ton perlu dikejar rata-rata ±${fmt(targetPerMonth)} ton/bulan (sisa ${remainingMonths} bulan efektif di ${qYear}).`,
          )
        }
      } else if (totalAlok > 0) {
        bullets.push(`**Target Tercapai:** Realisasi melampaui RKAP (${fmtPct(pct)}). Pertahankan ritme pasokan dan jaga stok pengaman.`)
      }
    }


    if (laggingProvs.length > 0 && !matchedRegion) {
      bullets.push(`**Prioritas Wilayah & Pasar Tertinggal:** Fokuskan akselerasi penyaluran di:`)
      for (const w of laggingProvs) {
        bullets.push(`  - ${toTitle(w.sectorName)} — ${toTitle(w.name)} (${fmtPct((w.real / w.alok) * 100)} · kurang ${fmt(w.alok - w.real)} ton)`)
      }
    }


    const laggingSecProds = advPairs
      .filter((sp) => sp.alok > 0 && sp.real < sp.alok)
      .sort((a, b) => a.real / a.alok - b.real / b.alok)
      .slice(0, 3)


    if (showAdvSectorCards && laggingSecProds.length > 0 && !matchedProduct) {
      const focusProds =
        isSubsidiAdvScope && laggingSecProds.some((sp) => sp.real / sp.alok < 0.9)
          ? laggingSecProds.filter((sp) => sp.real / sp.alok < 0.9)
          : laggingSecProds
      if (focusProds.length === 1 && matchedSector) {
        const sp = focusProds[0]
        bullets.push(`**Produk Perlu Dorongan:** ${toTitle(sp.prodName)} (${fmtPct((sp.real / sp.alok) * 100)}).`)
      } else {
        bullets.push(`**Produk Perlu Dorongan:**`)
        for (const sp of focusProds) {
          bullets.push(
            matchedSector
              ? `  - ${toTitle(sp.prodName)} (${fmtPct((sp.real / sp.alok) * 100)})`
              : `  - ${toTitle(sp.sectorName)} — ${toTitle(sp.prodName)} (${fmtPct((sp.real / sp.alok) * 100)})`,
          )
        }
      }
    } else if (laggingProds.length > 0 && !matchedProduct) {
      if (laggingProds.length === 1) {
        const pr = laggingProds[0]
        bullets.push(`**Produk Perlu Dorongan:** ${toTitle(pr.name)} (${fmtPct((pr.real / pr.alok) * 100)}).`)
      } else {
        bullets.push(`**Produk Perlu Dorongan:**`)
        for (const pr of laggingProds) {
          bullets.push(`  - ${toTitle(pr.name)} (${fmtPct((pr.real / pr.alok) * 100)})`)
        }
      }
    }


    const allowSafetyAdv = !matchedSector || isSubsidiSec(matchedSector.id, matchedSector.name)
    if (allowSafetyAdv && stokSafety > 0) {
      const snapPeriodLbl = stockSnapAdv.latestYm ? fmtPeriod(stockSnapAdv.latestYm) : qYear
      const prodStockMap = new Map<string, { name: string; aktual: number; safety: number }>()
      if (stockSnapAdv.latestYm) {
        for (const r of stockData) {
          if (txt(r.PERIODE).slice(0, 7) !== stockSnapAdv.latestYm) continue
          if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
          if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
          if (!isSubsidiSec(txt(r.SEKTOR_ID), sectorName(r.SEKTOR_ID))) continue
          const pid = txt(r.PRODUK_ID)
          if (!pid) continue
          const cur = prodStockMap.get(pid) || { name: productName(pid), aktual: 0, safety: 0 }
          const js = txt(r.JENIS_STOK).toUpperCase()
          if (js === 'SAFETY') cur.safety += num(r.TONASE)
          else cur.aktual += num(r.TONASE)
          prodStockMap.set(pid, cur)
        }
      }
      const critProds = [...prodStockMap.values()].filter((p) => p.safety > 0 && p.aktual < p.safety)
      const safeProds = [...prodStockMap.values()].filter((p) => p.safety > 0 && p.aktual >= p.safety)
      const critNote =
        !matchedRegion && stockSnapAdv.criticalProvs.length > 0
          ? ` Namun terdapat ${stockSnapAdv.criticalProvs.length} titik di bawah safety (${stockSnapAdv.criticalProvs.slice(0, 3).map((c) => toTitle(c.name)).join(', ')}).`
          : ''
      if (matchedRegion && critProds.length > 0) {
        const subSuffix = !matchedSector ? ' Subsidi' : ''
        const critStr = critProds.map((p) => `${toTitle(p.name)}${subSuffix} (${fmt(p.aktual)} vs safety ${fmt(p.safety)} ton)`).join(', ')
        const safeStr =
          safeProds.length > 0
            ? ` Sementara stok ${safeProds.map((p) => `${toTitle(p.name)}${subSuffix} (${fmt(p.aktual)} vs ${fmt(p.safety)} ton)`).join(', ')} di atas safety.`
            : ''
        bullets.push(
          `**Pasokan & Stok (${snapPeriodLbl}):** Stok ${critStr} di bawah safety — prioritaskan pengisian stok.${safeStr}`,
        )
      } else if (lowStockLagging.length > 0) {
        bullets.push(
          `**Pasokan & Stok (${snapPeriodLbl}):** Stok di ${lowStockLagging.map((w) => toTitle(w.name)).join(', ')} di bawah safety stock — percepat pengiriman dari Lini 1/Distribusi${totalDistAdv > 0 ? ` (total kirim tercatat ${fmt(totalDistAdv)} ton)` : ''}.`,
        )
      } else if (stokAktual >= stokSafety) {
        bullets.push(
          `**Pasokan & Stok (${snapPeriodLbl}):** Stok aktual (${fmt(stokAktual)} ton) di atas safety (${fmt(stokSafety)} ton) — kendala lebih pada serapan hilir, dorong penebusan distributor/kios.${critNote}`,
        )
      }
    }


    // Peringatan Dini Over-Alokasi Subsidi (>= 95% atau > 100%)
    if (!matchedSector || isSubsidiAdvScope) {
      const subProvMap = new Map<string, { name: string; alok: number; real: number }>()
      for (const r of sourceSalesAdv) {
        if (qYear && yearOf(r.PERIODE) !== qYear) continue
        if (!matchesMonth(r.PERIODE)) continue
        const wid = txt(r.WILAYAH_ID)
        if (!wid) continue
        if (matchedRegion && wid !== matchedRegion.id) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
        if (!isSubsidiSec(txt(r.SEKTOR_ID), sectorName(r.SEKTOR_ID))) continue
        const wName = regionName(wid)
        if (isRegionMasterInactive(wid, wName, qYear, qMonths, 'Subsidi')) continue
        const stSub = getRegionTransitionStatus(wid, wName, qYear, qMonths, 'Subsidi', matchedProduct?.id, true)
        if (stSub.status !== 'normal') continue
        const cur = subProvMap.get(wid) || { name: wName, alok: 0, real: 0 }
        const j = txt(r.JENIS_DATA).toUpperCase()
        if (j === 'ALOKASI') cur.alok += num(r.TONASE)
        else if (j === 'REALISASI') cur.real += num(r.TONASE)
        subProvMap.set(wid, cur)
      }
      const overProvs = [...subProvMap.values()]
        .filter((w) => w.alok > 0 && w.real > w.alok)
        .sort((a, b) => b.real / b.alok - a.real / a.alok)
      const nearLimitProvs = [...subProvMap.values()]
        .filter((w) => w.alok > 0 && w.real <= w.alok && w.real / w.alok >= 0.95)
        .sort((a, b) => b.real / b.alok - a.real / a.alok)
      if (overProvs.length > 0) {
        bullets.push(
          `**Peringatan Over-Alokasi Subsidi (>100%):** ${overProvs
            .slice(0, 3)
            .map((w) => `${toTitle(w.name)} (${fmtPct((w.real / w.alok) * 100)} · +${fmt(w.real - w.alok)} ton)`)
            .join(', ')} — kelebihan penyaluran tidak dibayar pemerintah, kendalikan agar tidak melebihi pagu.`,
        )
      }
      if (nearLimitProvs.length > 0) {
        bullets.push(
          `**Mendekati Batas Alokasi Subsidi (≥95%):** ${nearLimitProvs
            .slice(0, 3)
            .map((w) => `${toTitle(w.name)} (${fmtPct((w.real / w.alok) * 100)} · sisa ${fmt(w.alok - w.real)} ton)`)
            .join(', ')} — pantau ketat penyaluran agar tidak melampaui alokasi.`,
        )
      }
    }


    const showHargaInAdv = Boolean(latestHarga && !isSubsidiAdvScope && hargaDeltaPct !== null && Math.abs(hargaDeltaPct) > 2)
    if (showHargaInAdv && latestHarga && hargaDeltaPct !== null) {
      const pasar = getHargaMarket(latestHarga)
      const hVal = fmt(num(latestHarga.HARGA))
      const scopeSubject = matchedRegion ? 'wilayah ini' : 'secara nasional'
      if (hargaDeltaPct > 2) {
        bullets.push(
          `**Tren Harga Global (+${fmtPct(hargaDeltaPct)} ke USD ${hVal}/ton di ${pasar}):** Untuk Non-Subsidi/Korporasi, dorong penguncian kontrak/PO lebih awal sebelum pembeli menunda; untuk Subsidi, jaga kelancaran pasokan Lini 1.`,
        )
      } else if (hargaDeltaPct < -2) {
        bullets.push(
          `**Tren Harga Global (${fmtPct(hargaDeltaPct)} ke USD ${hVal}/ton di ${pasar}):** ${trendDiag.hasSubsidiDominant ? `Porsi utama ${scopeSubject} adalah Subsidi (harga diatur pemerintah), namun penurunan harga global bisa dimanfaatkan untuk mempercepat serapan ${matchedRegion ? 'Ritel/Non-Subsidi' : 'Ritel/Non-Subsidi & Korporasi'}.` : 'Manfaatkan momentum penurunan harga untuk mempercepat serapan komersial Non-Subsidi & Korporasi.'}`,
        )
      }
    }


    if (matchedRegion) {
      if (totalDistAdv > 0) {
        const trukPct = (distTrukAdv / totalDistAdv) * 100
        const kapalPct = (distKapalAdv / totalDistAdv) * 100
        const distByProd = new Map<string, { name: string; total: number }>()
        if (matchedSector && !matchedProduct) {
          for (const r of distRowsAdv) {
            const pid = txt(r.PRODUK_ID)
            if (!pid) continue
            const cur = distByProd.get(pid) || { name: productName(pid), total: 0 }
            cur.total += num(r.TONASE)
            distByProd.set(pid, cur)
          }
        }
        const prodDistArr = [...distByProd.values()].filter((p) => p.total > 0).sort((a, b) => b.total - a.total)
        const prodDistStr =
          prodDistArr.length > 1 ? ` (${prodDistArr.map((p) => `${toTitle(p.name)} ${fmt(p.total)} ton`).join(' · ')} · ` : ' ('
        bullets.push(
          `**Distribusi ${toTitle(matchedRegion.name)}:** Tercatat ${fmt(totalDistAdv)} ton${prodDistStr}Truk ${trukPct.toFixed(0)}% · Kapal ${kapalPct.toFixed(0)}%).`,
        )
      }
    } else if (lini1ProdAdv > 0 || totalDistAdv > 0) {
      const coverNote =
        sisa > 0 && stokAktual + lini1ProdAdv >= sisa
          ? 'kapasitas produksi + stok mencukupi memenuhi sisa alokasi'
          : sisa > 0
            ? 'perlu penguatan pasokan Lini 1 & percepatan rotasi stok'
            : 'pasokan terjaga'
      if (lini1ProdAdv > 0 && totalDistAdv > 0) {
        const trukPct = (distTrukAdv / totalDistAdv) * 100
        const kapalPct = (distKapalAdv / totalDistAdv) * 100
        bullets.push(
          `**Alur Lini 1 → Distribusi:** Produksi Lini 1 Nasional tercatat ${fmt(lini1ProdAdv)} ton (${coverNote}); Distribusi ${fmt(totalDistAdv)} ton (Truk ${trukPct.toFixed(0)}% · Kapal ${kapalPct.toFixed(0)}%).`,
        )
      } else if (lini1ProdAdv > 0) {
        bullets.push(`**Pasokan Lini 1:** Produksi Lini 1 Nasional tercatat ${fmt(lini1ProdAdv)} ton (${coverNote}).`)
      } else if (totalDistAdv > 0) {
        const trukPct = (distTrukAdv / totalDistAdv) * 100
        const kapalPct = (distKapalAdv / totalDistAdv) * 100
        bullets.push(`**Distribusi:** Tercatat ${fmt(totalDistAdv)} ton (Truk ${trukPct.toFixed(0)}% · Kapal ${kapalPct.toFixed(0)}%).`)
      }
    }


    const allowSubRevisiAdv = !matchedSector || isSubsidiSec(matchedSector.id, matchedSector.name)
    const revisiNotes = allowSubRevisiAdv
      ? scoredNotes.filter((n) => isReAlokasiKat(n.kategori))
      : []
    const advTargetRegs =
      matchedRegions.length > 0 ? matchedRegions : matchedRegion ? [matchedRegion] : []
    const advTransBullets = allowSubRevisiAdv
      ? filterRelevantTransitions(regionTransitions, [qYear], advTargetRegs, matchedSector)
      : []
    const nonRevisiNotesAdv = scoredNotes.filter(
      (n) => !isReAlokasiKat(n.kategori) && !(advTransBullets.length > 0 && isReRayonKat(n.kategori)),
    )
    if (revisiNotes.length > 0) {
      bullets.push(...formatReAlokasiBullets(revisiNotes))
    } else {
      const shiftBulletsAdv = allowSubRevisiAdv ? detectAllocationShiftBullets(filteredSalesAdv) : []
      if (shiftBulletsAdv.length > 1) {
        const compactShifts = shiftBulletsAdv
          .map((b) => {
            const m = /\*\*Perubahan ((?:Total )?Alokasi[^()]*)\(([^)]+)\):\*\*\s*(.+)/.exec(b)
            if (!m) return b.replace(/\*\*/g, '').replace(/\.$/, '')
            const scopePart = m[1] ? `${m[1].trim()} ` : ''
            const periodPart = m[2]
            const bodyPart = m[3]
            const cleanBody = bodyPart
              .replace(/^Tercatat\s+penambahan\s+alokasi\s+\+?/i, '+')
              .replace(/^Tercatat\s+pengurangan\s+alokasi\s+/i, '')
              .replace(/^Tercatat\s+/i, '')
              .replace(/\s+dibanding\s+rata-rata\s+bulan\s+sebelumnya\.?$/i, '')
              .replace(/\.$/, '')
            return `${scopePart}(${periodPart}): ${cleanBody}`
          })
          .join(' · ')
        bullets.push(`**Perubahan Alokasi (vs rata-rata sebelumnya):** ${compactShifts}.`)
      } else if (shiftBulletsAdv.length === 1) {
        bullets.push(...shiftBulletsAdv)
      }
    }
    if (advTransBullets.length > 0) {
      bullets.push(...advTransBullets)
    }
    if (nonRevisiNotesAdv.length > 0) {
      bullets.push(`**Catatan Lapangan:** Terdapat ${nonRevisiNotesAdv.length} catatan di menu Informasi terkait konteks ini (lihat daftar di bawah).`)
    }


    const sources = [
      `${isKorpAdv ? 'Korporasi' : 'Penjualan'} ${qYear}`,
      ...(includeKorpAdv && advSectorCards?.some((sc) => sc.sector === 'Korporasi') ? [`Korporasi ${qYear}`] : []),
      ...(stokSafety > 0 ? [`Stok ${qYear}`] : []),
      ...(!matchedRegion && lini1ProdAdv > 0 ? [`Lini 1 ${qYear}`] : []),
      ...(totalDistAdv > 0 ? [`Distribusi ${qYear}`] : []),
      ...(showHargaInAdv ? [`Harga Global ${qYear}`] : []),
      ...(nonRevisiNotesAdv.length ? [`${nonRevisiNotesAdv.length} Catatan Informasi`] : []),
    ]


    if (filteredSalesAdv.length === 0) {
      const missingMsg = buildMissingComboMessage(ctx, matchedRegion, matchedSector, matchedProduct, qYear)
      if (missingMsg) {
        return withCtx({
          headline: missingMsg.headline,
          bullets: [],
          sectorCards: undefined,
          notes: [],
          sources: [qYear ? `Penjualan ${qYear}` : 'Penjualan'],
          followUps: missingMsg.followUps,
        }, 0)
      }
    }

    if (filteredSalesAdv.length > 0 && totalAlok <= 0 && !isSubsidiAdvScope) {
      bullets.unshift(`**Status RKAP:** RKAP belum ditetapkan, sehingga persentase capaian belum dapat ditampilkan. Realisasi tercatat sebesar ${fmt(totalReal)} ton.`)
    }
    return withCtx({
      headline:
        filteredSalesAdv.length > 0
          ? showAdvSectorCards
            ? `${isCausal && !isAdviceOnly ? 'Analisis Penyebab & Strategi' : isSubsidiAdvScope ? 'Rekomendasi Optimalisasi Penyaluran Alokasi' : 'Rekomendasi Strategi Pencapaian'} ${isSubsidiAdvScope ? '' : 'Realisasi '}${scopeLabel || qYear}${matchedSector ? ':' : ' (rincian per sektor & produk):'}`
            : totalAlok <= 0 && !isSubsidiAdvScope
              ? `${isCausal && !isAdviceOnly ? 'Analisis Penyebab & Strategi' : 'Rekomendasi Strategi Pencapaian'} Realisasi ${scopeLabel || qYear} (RKAP belum ditetapkan · realisasi tercatat sebesar ${fmt(totalReal)} ton):`
              : `${isCausal && !isAdviceOnly ? 'Analisis Penyebab & Strategi' : isSubsidiAdvScope ? 'Rekomendasi Optimalisasi Penyaluran Alokasi' : 'Rekomendasi Strategi Pencapaian'} ${isSubsidiAdvScope ? '' : 'Realisasi '}${scopeLabel || qYear} (${isSubsidiAdvScope ? 'Serapan' : 'Capaian'} saat ini ${fmtPct(pct)} · ${fmt(totalReal)} dari ${fmt(totalAlok)} ton):`
          : `Belum terdapat data penjualan untuk menyusun analisis pada ${scopeLabel || qYear}.`,
      metrics:
        filteredSalesAdv.length > 0 && !showAdvSectorCards
          ? isSubsidiAdvScope
            ? [
              { label: 'Serapan Alokasi', value: fmtPct(pct) },
              { label: 'Sisa Alokasi', value: `${fmt(sisa)} ton` },
              { label: 'Pagu / Bulan', value: `±${fmt(targetPerMonth)} ton` },
              { label: 'Stok Aktual', value: `${fmt(stokAktual)} ton` },
            ]
            : totalAlok <= 0
              ? [
                { label: 'Realisasi Tercatat', value: `${fmt(totalReal)} ton` },
                { label: 'RKAP', value: 'Belum ditetapkan' },
                { label: 'Capaian', value: 'Tanpa RKAP' },
                { label: 'Stok Aktual', value: `${fmt(stokAktual)} ton` },
              ]
              : [
                { label: 'Capaian Saat Ini', value: fmtPct(pct) },
                { label: 'Sisa RKAP', value: `${fmt(sisa)} ton` },
                { label: 'Target / Bulan', value: `±${fmt(targetPerMonth)} ton` },
                { label: 'Stok Aktual', value: `${fmt(stokAktual)} ton` },
              ]
          : undefined,
      sectorCards: advSectorCards,
      bullets,
      notes: nonRevisiNotesAdv,
      sources,
      followUps:
        matchedRegion && !matchedSector && trendDiag.orderedSectors.length > 1
          ? [
            ...trendDiag.orderedSectors.slice(0, 2).map((s) => `Saran ${toTitle(s.name)} ${toTitle(matchedRegion.name)}`),
            `Cek stok ${toTitle(matchedRegion.name)}`,
          ]
          : [
            'Provinsi capaian terendah',
            'Cek stok di bawah safety',
            'Update harga global terbaru',
          ],
    }, filteredSalesAdv.length === 0 ? 0 : filteredSalesAdv.length + stockSnapAdv.matchedRows + distRowsAdv.length +
      lini1Data.filter((r) =>
        (!qYear || yearOf(r.PERIODE) === qYear) &&
        (matchedProductIds.size === 0 || matchedProductIds.has(txt(r.PRODUK_ID))),
      ).length +
      advHarga.rows.length)
  }


  const SECTOR_ORDER_MID = ['subsidi', 'ritel', 'korporasi']
  const sectorRankMid = (name: string) => {
    const idx = SECTOR_ORDER_MID.indexOf(name.trim().toLowerCase())
    return idx >= 0 ? idx : 99
  }


  if (isStock && isSalesOrQuota && !isLini1 && !isRanking) {
    const isKorpBoth = isKorpSector
    const includeKorpBoth = isNonSubsidiGroup || (!isKorpBoth && !matchedSector && !matchedRegion)
    const srcBoth = isKorpBoth
      ? korporasiData
      : includeKorpBoth
        ? [...salesData, ...korporasiData]
        : salesData


    if (!matchedSector || !matchedProduct) {
      const spSalesMap = new Map<string, { secId: string; secName: string; pid: string; prodName: string; alok: number; real: number }>()
      let matchedRowsBoth = 0
      for (const r of srcBoth) {
        if (!period.matchesPeriod(r.PERIODE)) continue
        const wid = txt(r.WILAYAH_ID)
        const isKorpRow = isKorpBoth || (!wid && Boolean(txt(r.PASAR)))
        if (matchedRegion && wid !== matchedRegion.id) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
        if (matchedSector && !matchesSelectedSector(r, !txt(r.WILAYAH_ID) && Boolean(txt(r.PASAR)))) continue
        if (!includeKorpBoth && !isKorpBoth && isKorpRow) continue
        matchedRowsBoth++
        const secId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID)
        const secLabel = isKorpRow ? 'Korporasi' : sectorName(secId)
        const pid = txt(r.PRODUK_ID)
        const spKey = `${secId}|${pid}`
        const cur = spSalesMap.get(spKey) || { secId, secName: secLabel, pid, prodName: productName(pid), alok: 0, real: 0 }
        const j = txt(r.JENIS_DATA).toUpperCase()
        if (j === 'ALOKASI') cur.alok += num(r.TONASE)
        else if (j === 'REALISASI') cur.real += num(r.TONASE)
        spSalesMap.set(spKey, cur)
      }


      const pairs = [...spSalesMap.values()].filter((p) => p.alok > 0 || p.real > 0)
      const secGroups = new Map<string, typeof pairs>()
      for (const item of pairs) {
        const sLabel = toTitle(item.secName)
        const arr = secGroups.get(sLabel) || []
        arr.push(item)
        secGroups.set(sLabel, arr)
      }
      const sortedSecs = [...secGroups.entries()].sort(
        ([a], [b]) => sectorRankMid(a) - sectorRankMid(b) || a.localeCompare(b),
      )
      const bullets: string[] = []
      const matchedStockRowsBoth = stockData.filter((r) =>
        period.matchesPeriod(r.PERIODE) &&
        (matchedRegionIds.size === 0 || matchedRegionIds.has(txt(r.WILAYAH_ID))) &&
        (matchedProductIds.size === 0 || matchedProductIds.has(txt(r.PRODUK_ID))) &&
        (!matchedSector || txt(r.SEKTOR_ID) === matchedSector.id),
      ).length
      const sectorCards = sortedSecs.map(([secLabel, items]) => ({
        sector: secLabel,
        products: items
          .sort((a, b) => b.alok - a.alok || b.real - a.real)
          .map((p) => {
            const pct = p.alok > 0 ? (p.real / p.alok) * 100 : 0
            const isKorpItem = p.secId === 'KORPORASI'
            const snap = isKorpItem
              ? null
              : analyzeStockSnapshot(stockData, {
                period,
                matchedRegionIds,
                matchedProductIds: new Set([p.pid]),
                matchedSectorId: p.secId,
                regionName,
              })
            const isSub = isSubsidiSec(p.secId, secLabel)
            if (snap && isSub && (snap.aktual > 0 || snap.safety > 0)) {
              bullets.push(
                `**${secLabel} — ${toTitle(p.prodName)}:** Realisasi ${fmt(p.real)} / ${fmt(p.alok)} ton (${fmtPct(pct)}) · Stok Aktual ${fmt(snap.aktual)} ton vs Safety ${fmt(snap.safety)} ton (${snap.aktual >= snap.safety ? 'aman' : 'di bawah safety'}).`,
              )
            } else if (snap && !isSub && snap.aktual > 0) {
              bullets.push(
                `**${secLabel} — ${toTitle(p.prodName)}:** Realisasi ${fmt(p.real)} / ${fmt(p.alok)} ton (${fmtPct(pct)}) · Stok Aktual ${fmt(snap.aktual)} ton.`,
              )
            } else {
              bullets.push(
                `**${secLabel} — ${toTitle(p.prodName)}:** Realisasi ${fmt(p.real)} / ${fmt(p.alok)} ton (${fmtPct(pct)}).`,
              )
            }
            return {
              name: toTitle(p.prodName),
              metrics: [
                { label: 'Alokasi', value: `${fmt(p.alok)} ton` },
                { label: 'Realisasi', value: `${fmt(p.real)} ton (${fmtPct(pct)})` },
                { label: 'Stok Aktual', value: snap ? `${fmt(snap.aktual)} ton` : '—' },
                ...(isSub
                  ? [{ label: 'Safety Stok', value: snap ? `${fmt(snap.safety)} ton (${fmtPct(snap.rasio)})` : '—' }]
                  : snap?.latestYm
                    ? [{ label: 'Posisi Stok', value: fmtPeriod(snap.latestYm) }]
                    : []),
              ],
            }
          }),
      }))


      return withCtx({
        headline: `Ringkasan Stok & Realisasi ${scopeLabel || qYear} (rincian per sektor & produk):`,
        sectorCards,
        bullets,
        notes: scoredNotes,
        sources: [
          `Penjualan ${qYear}`,
          `Stok ${qYear}`,
          ...(includeKorpBoth && sectorCards.some((sc) => sc.sector === 'Korporasi') ? [`Korporasi ${qYear}`] : []),
          ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : []),
        ],
        followUps: [
          matchedRegion ? `Saran agar realisasi ${toTitle(matchedRegion.name)} tercapai` : 'Saran agar realisasi tercapai',
          'Ringkasan distribusi truk dan kapal',
        ],
      }, matchedRowsBoth + matchedStockRowsBoth)
    }


    let alok = 0
    let real = 0
    let matchedRowsBoth = 0
    for (const r of srcBoth) {
      if (qYear && yearOf(r.PERIODE) !== qYear) continue
      if (!matchesMonth(r.PERIODE)) continue
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
      if (matchedSector && !matchesSelectedSector(r, !txt(r.WILAYAH_ID) && Boolean(txt(r.PASAR)))) continue
      matchedRowsBoth++
      const j = txt(r.JENIS_DATA).toUpperCase()
      if (j === 'ALOKASI') alok += num(r.TONASE)
      else if (j === 'REALISASI') real += num(r.TONASE)
    }
    const stockSnapBoth = analyzeStockSnapshot(stockData, {
      period,
      matchedRegionIds,
      matchedProductIds,
      matchedSectorId: matchedSector?.id,
      regionName,
    })
    const aktual = stockSnapBoth.aktual
    const safety = stockSnapBoth.safety
    const pct = alok > 0 ? (real / alok) * 100 : 0
    const rasio = stockSnapBoth.rasio
    const isSubSingleBoth = matchedSector ? isSubsidiSec(matchedSector.id, matchedSector.name) : true
    return withCtx({
      headline: `Ringkasan Stok & Realisasi ${scopeLabel || qYear}: Realisasi ${fmtPct(pct)} (${fmt(real)} ton) · Stok Aktual ${fmt(aktual)} ton.`,
      metrics: [
        { label: isSubSingleBoth ? 'Alokasi' : 'RKAP', value: `${fmt(alok)} ton` },
        { label: 'Realisasi', value: `${fmt(real)} ton (${fmtPct(pct)})` },
        { label: 'Stok Aktual', value: `${fmt(aktual)} ton` },
        ...(isSubSingleBoth
          ? [{ label: 'Safety Stok', value: `${fmt(safety)} ton (${fmtPct(rasio)})` }]
          : [{ label: 'Posisi Stok', value: stockSnapBoth.latestYm ? fmtPeriod(stockSnapBoth.latestYm) : qYear }]),
      ],
      bullets: [
        `**Penjualan:** Tercatat realisasi ${fmt(real)} ton dari ${isSubSingleBoth ? 'alokasi' : 'RKAP'} ${fmt(alok)} ton (${fmtPct(pct)}).`,
        isSubSingleBoth
          ? `**Stok:** Posisi aktual ${fmt(aktual)} ton dibanding batas safety ${fmt(safety)} ton (${aktual >= safety ? 'di atas safety' : 'di bawah safety'}).`
          : `**Stok:** Posisi aktual ${fmt(aktual)} ton (sektor non-subsidi tidak menggunakan batas safety stok).`,
      ],
      notes: scoredNotes,
      sources: [`Penjualan ${qYear}`, `Stok ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: [
        matchedRegion ? `Saran agar realisasi ${toTitle(matchedRegion.name)} tercapai` : 'Saran agar realisasi tercapai',
        'Ringkasan distribusi truk dan kapal',
      ],
    }, matchedRowsBoth + stockSnapBoth.matchedRows)
  }


  if (isStock && (!isSalesOrQuota || isRanking) && !isLini1) {
    if (isRanking && !matchedRegion) {
      const stockSnapRank = analyzeStockSnapshot(stockData, {
        period,
        matchedRegionIds,
        matchedProductIds,
        matchedSectorId: isNonSubsidiGroup ? undefined : matchedSector?.id,
        matchedSectorIds: isNonSubsidiGroup && matchedSectorIds.size > 0 ? matchedSectorIds : undefined,
        regionName,
      })
      const isSubRank = !matchedSector || isSubsidiSec(matchedSector.id, matchedSector.name)
      const rankedProvs = [...stockSnapRank.byProv.entries()]
        .map(([wid, v]) => ({ wid, ...v }))
        .filter((w) => {
          if (w.aktual <= 0 && w.safety <= 0) return false
          if (isSubRank && isRegionMasterInactive(w.wid, w.name, qYear, qMonths, matchedSector?.name || 'Subsidi')) return false
          const st = getRegionTransitionStatus(w.wid, w.name, qYear, qMonths, matchedSector?.name, matchedProduct?.id, true)
          return st.status === 'normal'
        })
        .sort((a, b) => (isLowest ? a.aktual - b.aktual : b.aktual - a.aktual))
      const topRankProvs = rankedProvs.slice(0, 5)
      const snapLbl = stockSnapRank.latestYm ? ` (posisi ${fmtPeriod(stockSnapRank.latestYm)})` : ''
      const bulletsRank = topRankProvs.map((w, i) => {
        const ras = w.safety > 0 ? ` (${fmtPct((w.aktual / w.safety) * 100)})` : ''
        const safeStr = isSubRank && w.safety > 0 ? ` vs Safety ${fmt(w.safety)} ton${ras}` : ''
        return `${i + 1}. **${toTitle(w.name)}:** Stok Aktual ${fmt(w.aktual)} ton${safeStr}`
      })
      return withCtx({
        headline:
          topRankProvs.length > 0
            ? `Peringkat stok ${isLowest ? 'terendah' : 'tertinggi'} ${scopeLabel || qYear}${snapLbl}: ${toTitle(topRankProvs[0].name)} (${fmt(topRankProvs[0].aktual)} ton).`
            : `Belum terdapat data stok per wilayah untuk ${scopeLabel || qYear}.`,
        metrics:
          topRankProvs.length > 0
            ? [
              { label: isLowest ? 'Stok Terendah' : 'Stok Tertinggi', value: toTitle(topRankProvs[0].name) },
              { label: 'Stok Aktual', value: `${fmt(topRankProvs[0].aktual)} ton` },
              ...(isSubRank && topRankProvs[0].safety > 0
                ? [{ label: 'Safety Stok', value: `${fmt(topRankProvs[0].safety)} ton` }]
                : []),
            ]
            : undefined,
        bullets:
          bulletsRank.length > 0
            ? bulletsRank
            : ['Belum terdapat data stok wilayah aktif untuk filter ini.'],
        notes: scoredNotes,
        sources: [`Data Stok ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
        followUps: [
          topRankProvs[0] ? `Cek stok ${toTitle(topRankProvs[0].name)}` : 'Cek stok di bawah safety',
          'Ringkasan eksekutif',
        ],
      }, stockSnapRank.matchedRows)
    }
    const causalStockBullets: string[] = []
    if (isCausal) {
      const stockByYm = new Map<string, number>()
      for (const r of stockData) {
        if (!period.matchesPeriod(r.PERIODE)) continue
        if (matchedRegionIds.size > 0 && !matchedRegionIds.has(txt(r.WILAYAH_ID))) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
        if (matchedSector && !matchesSelectedSector(r, false)) continue
        if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') continue
        const ym = ymOf(r.PERIODE)
        if (!ym) continue
        stockByYm.set(ym, (stockByYm.get(ym) || 0) + num(r.TONASE))
      }
      const sortedStockYms = [...stockByYm.entries()].sort(([a], [b]) => a.localeCompare(b))
      if (sortedStockYms.length >= 2) {
        const [prevYmSt, prevAktualSt] = sortedStockYms[0]
        const [latYmSt, latAktualSt] = sortedStockYms[sortedStockYms.length - 1]
        const sumSalesYm = (ym: string) =>
          salesData
            .filter(
              (r) =>
                ymOf(r.PERIODE) === ym &&
                txt(r.JENIS_DATA).toUpperCase() === 'REALISASI' &&
                (matchedRegionIds.size === 0 || matchedRegionIds.has(txt(r.WILAYAH_ID))) &&
                (matchedProductIds.size === 0 || matchedProductIds.has(txt(r.PRODUK_ID))) &&
                (!matchedSector || matchesSelectedSector(r, false)),
            )
            .reduce((s, r) => s + num(r.TONASE), 0)
        const sumDistYm = (ym: string) =>
          distribusiData
            .filter(
              (r) =>
                ymOf(r.PERIODE) === ym &&
                (matchedRegionIds.size === 0 || matchedRegionIds.has(txt(r.WILAYAH_ID))) &&
                (matchedProductIds.size === 0 || matchedProductIds.has(txt(r.PRODUK_ID))) &&
                (!matchedSector || matchesSelectedSector(r, false)),
            )
            .reduce((s, r) => s + num(r.TONASE), 0)
        const prevRealSt = sumSalesYm(prevYmSt)
        const latRealSt = sumSalesYm(latYmSt)
        const prevDistSt = sumDistYm(prevYmSt)
        const latDistSt = sumDistYm(latYmSt)
        if (latAktualSt < prevAktualSt) {
          causalStockBullets.push(
            `**Analisis Penyebab Penurunan Stok (${fmtPeriod(prevYmSt)} → ${fmtPeriod(latYmSt)}):** Stok aktual turun dari ${fmt(prevAktualSt)} ton menjadi ${fmt(latAktualSt)} ton.`,
          )
          if (latRealSt > prevRealSt) {
            causalStockBullets.push(
              `Penurunan terjadi karena **stok terkuras**: **Realisasi penyaluran naik** dari ${fmt(prevRealSt)} ton menjadi ${fmt(latRealSt)} ton${prevDistSt > 0 || latDistSt > 0 ? `, sementara pasokan distribusi ${fmt(prevDistSt)} ton → ${fmt(latDistSt)} ton` : ''}.`,
            )
          } else if (latDistSt < prevDistSt) {
            causalStockBullets.push(
              `**Pasokan Distribusi Melemah:** Pasokan distribusi turun dari ${fmt(prevDistSt)} ton menjadi ${fmt(latDistSt)} ton.`,
            )
          }
        }
      }
    }

    if (!matchedSector || !matchedProduct) {
      const spKeys = new Map<string, { secId: string; secName: string; pid: string; prodName: string }>()
      let matchedRowsStock = 0
      for (const r of stockData) {
        if (!period.matchesPeriod(r.PERIODE)) continue
        if (matchedRegionIds.size > 0 && !matchedRegionIds.has(txt(r.WILAYAH_ID))) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
        if (matchedSector && !matchesSelectedSector(r, false)) continue
        const secId = txt(r.SEKTOR_ID)
        const pid = txt(r.PRODUK_ID)
        if (!secId || !pid) continue
        matchedRowsStock++
        const key = `${secId}|${pid}`
        if (!spKeys.has(key)) {
          spKeys.set(key, { secId, secName: sectorName(secId), pid, prodName: productName(pid) })
        }
      }
      const secGroups = new Map<string, Array<{ secId: string; secName: string; pid: string; prodName: string }>>()
      for (const item of spKeys.values()) {
        const sLabel = toTitle(item.secName)
        const arr = secGroups.get(sLabel) || []
        arr.push(item)
        secGroups.set(sLabel, arr)
      }
      const sortedSecs = [...secGroups.entries()].sort(
        ([a], [b]) => sectorRankMid(a) - sectorRankMid(b) || a.localeCompare(b),
      )
      const bullets: string[] = []
      let latestYmGlobal = ''
      const sectorCards = sortedSecs.map(([secLabel, items]) => {
        const enriched = items
          .map((item) => ({
            item,
            snap: analyzeStockSnapshot(stockData, {
              period,
              matchedRegionIds,
              matchedProductIds: new Set([item.pid]),
              matchedSectorId: item.secId,
              regionName,
            }),
          }))
          .sort((a, b) => b.snap.aktual - a.snap.aktual || a.item.prodName.localeCompare(b.item.prodName))
        return {
          sector: secLabel,
          products: enriched.map(({ item, snap }) => {
            if (snap.latestYm && snap.latestYm > latestYmGlobal) latestYmGlobal = snap.latestYm
            const isSub = isSubsidiSec(item.secId, secLabel)
            if (!isSub) {
              bullets.push(
                `**${secLabel} — ${toTitle(item.prodName)}:** Stok aktual ${fmt(snap.aktual)} ton${snap.latestYm ? ` (posisi ${fmtPeriod(snap.latestYm)})` : ''} — sektor non-subsidi tidak menggunakan batas safety stok.`,
              )
              return {
                name: toTitle(item.prodName),
                metrics: [
                  { label: 'Stok Aktual', value: `${fmt(snap.aktual)} ton` },
                  { label: 'Posisi', value: snap.latestYm ? fmtPeriod(snap.latestYm) : qYear },
                ],
              }
            }
            if (snap.criticalProvs.length > 0) {
              bullets.push(
                `**${secLabel} — ${toTitle(item.prodName)} (${snap.criticalProvs.length} titik di bawah safety):** ${snap.criticalProvs
                  .slice(0, 4)
                  .map((c) => `${toTitle(c.name)} (${fmt(c.aktual)} vs ${fmt(c.safety)} ton)`)
                  .join(', ')}.`,
              )
            } else {
              bullets.push(
                `**${secLabel} — ${toTitle(item.prodName)}:** Aktual ${fmt(snap.aktual)} ton vs Safety ${fmt(snap.safety)} ton (${fmtPct(snap.rasio)}) — semua wilayah di atas safety.`,
              )
            }
            return {
              name: toTitle(item.prodName),
              metrics: [
                { label: 'Stok Aktual', value: `${fmt(snap.aktual)} ton` },
                { label: 'Safety Stok', value: `${fmt(snap.safety)} ton` },
                { label: 'Rasio Aman', value: fmtPct(snap.rasio) },
                { label: 'Wilayah Kritis', value: `${snap.criticalProvs.length} prov` },
              ],
            }
          }),
        }
      })
      const snapLabel = latestYmGlobal ? ` (posisi ${fmtPeriod(latestYmGlobal)})` : ''
      return withCtx({
        headline: `Ringkasan Stok ${scopeLabel || qYear}${snapLabel} per sektor & produk:`,
        sectorCards: sectorCards.length > 0 ? sectorCards : undefined,
        bullets: [
          ...causalStockBullets,
          ...(bullets.length > 0
            ? bullets
            : ['**Status Stok:** Belum terdapat data stok untuk filter ini.']),
        ],
        notes: scoredNotes,
        sources: [`Data Stok ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
        followUps: [
          matchedRegion ? `Berapa alokasi & realisasi ${toTitle(matchedRegion.name)}?` : 'Berapa alokasi subsidi Sumatera Barat?',
          'Ringkasan distribusi truk dan kapal',
        ],
      }, matchedRowsStock)
    }

    const stockSnap = analyzeStockSnapshot(stockData, {
      period,
      matchedRegionIds,
      matchedProductIds,
      matchedSectorId: isNonSubsidiGroup ? undefined : matchedSector?.id,
      matchedSectorIds: isNonSubsidiGroup && matchedSectorIds.size > 0 ? matchedSectorIds : undefined,
      regionName,
    })
    const aktual = stockSnap.aktual
    const safety = stockSnap.safety
    const critical = stockSnap.criticalProvs
    const rasio = stockSnap.rasio
    const snapLabel = stockSnap.latestYm ? ` (posisi ${fmtPeriod(stockSnap.latestYm)})` : ''
    const bullets = [...critical]
      .sort((a, b) => (a.aktual / (a.safety || 1)) - (b.aktual / (b.safety || 1)))
      .slice(0, 5)
      .map((c) => {
        const pct = c.safety > 0 ? (c.aktual / c.safety) * 100 : 0
        return `  - **${toTitle(c.name)}:** Aktual ${fmt(c.aktual)} ton vs Safety ${fmt(c.safety)} ton (${fmtPct(pct)} · ${pct < 80 ? 'Kritis <80%' : 'Waspada'})`
      })
    const isSubStockSingle = matchedSector ? isSubsidiSec(matchedSector.id, matchedSector.name) : true
    return withCtx({
      headline: stockSnap.matchedRows === 0
        ? `Belum terdapat data stok untuk ${scopeLabel || qYear}${isKorpSector ? ' (stok sektor Korporasi tidak dicatat terpisah pada tabel STOK)' : ''}.`
        : isSubStockSingle
          ? `Ringkasan Stok ${scopeLabel || qYear}${snapLabel}: Aktual ${fmt(aktual)} ton dibanding Safety ${fmt(safety)} ton (${fmtPct(rasio)}).`
          : `Ringkasan Stok ${scopeLabel || qYear}${snapLabel}: Stok Aktual tercatat ${fmt(aktual)} ton.`,
      metrics: stockSnap.matchedRows === 0
        ? undefined
        : isSubStockSingle
          ? [
            { label: 'Stok Aktual', value: `${fmt(aktual)} ton` },
            { label: 'Safety Stok', value: `${fmt(safety)} ton` },
            { label: 'Rasio Aman', value: fmtPct(rasio) },
            { label: 'Wilayah Kritis', value: `${critical.length} prov` },
          ]
          : [
            { label: 'Stok Aktual', value: `${fmt(aktual)} ton` },
            { label: 'Posisi', value: stockSnap.latestYm ? fmtPeriod(stockSnap.latestYm) : qYear },
          ],
      bullets: [
        ...causalStockBullets,
        ...(isSubStockSingle
          ? bullets.length > 0
            ? ['**Wilayah dengan stok di bawah safety:**', ...bullets]
            : ['**Status Stok:** Semua wilayah pada filter ini berada di atas batas safety stok.']
          : ['**Catatan:** Sektor non-subsidi tidak menggunakan batas safety stok maupun status wilayah kritis.']),
      ],
      notes: scoredNotes,
      sources: [`Data Stok ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: [
        matchedRegion ? `Berapa alokasi & realisasi ${toTitle(matchedRegion.name)}?` : 'Berapa alokasi subsidi Sumatera Barat?',
        'Ringkasan distribusi truk dan kapal',
      ],
    }, stockSnap.matchedRows)
  }

  const asksDistAdvice =
    isDist &&
    /\b(saran|rekomendasi|evaluasi|analisa|analisis|anomali|efisiensi|kendala|tindak\s+lanjut)\b/i.test(rawQuestion)
  const distHandlerReply = tryHandleDist({
    asksDistAdvice,
    isDist,
    distribusiData,
    period,
    matchedSector,
    matchedProduct,
    matchedProductIds,
    matchedRegion,
    matchesSelectedSector,
    productName,
    regionName,
    sectorName,
    sectorRankMid,
    fmtPeriod,
    qYear,
    scopeLabel,
    scoredNotes,
    withCtx: withCtx as any,
  })
  if (distHandlerReply) return distHandlerReply


  // Evaluasi & Proyeksi Akhir Tahun (Run-Rate + Landing Estimate + YoY + Anomali)
  const asksPacingOrSubAdvice =
    /\b(proyeksi|run\s*-?\s*rate|landing\s*estimate|estimasi\s+akhir\s+tahun|saran\s+subsidi|evaluasi\s+subsidi|analisa\s+subsidi|analisis\s+subsidi|saran\s+penjualan|evaluasi\s+penjualan)\b/i.test(
      rawQuestion,
    )
  if (asksPacingOrSubAdvice && !isLini1 && !isStock) {
    const prevYearStr = String(Number(qYear) - 1)
    const mShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    const isSubRow = (r: DataRecord) => {
      const sid = txt(r.SEKTOR_ID)
      const sName = (txt(sectors.find((s) => txt(s.SEKTOR_ID) === sid)?.NAMA_SEKTOR) || '').toUpperCase()
      return sName ? sName.includes('SUBSIDI') : sid === 'SEC001'
    }
    const parseYmLocal = (p: string) => {
      const m = /^(\d{4})-(\d{1,2})$/.exec(p)
      return m ? { y: m[1], m: Number(m[2]) } : null
    }
    const cats = ['UREA', 'NPK'] as const
    const cards: Array<{ name: string; metrics: Array<{ label: string; value: string }> }> = []
    const bullets: string[] = []
    for (const cat of cats) {
      let alok = 0
      let real = 0
      const byMCurr = Array.from({ length: 12 }, () => 0)
      const byMPrev = Array.from({ length: 12 }, () => 0)
      const regGap = new Map<string, { name: string; alok: number; real: number }>()
      let lastM = 0
      for (const r of salesData) {
        if (!isSubRow(r)) continue
        const pName = productName(txt(r.PRODUK_ID)).toUpperCase()
        if (!pName.includes(cat)) continue
        const ym = parseYmLocal(txt(r.PERIODE))
        if (!ym || ym.m < 1 || ym.m > 12) continue
        const j = txt(r.JENIS_DATA).toUpperCase()
        const v = num(r.TONASE)
        if (ym.y === qYear) {
          const rid = txt(r.WILAYAH_ID)
          const rg = regGap.get(rid) || { name: regionName(rid), alok: 0, real: 0 }
          if (j === 'ALOKASI') {
            alok += v
            rg.alok += v
          } else if (j === 'REALISASI') {
            real += v
            rg.real += v
            byMCurr[ym.m - 1] += v
            if (v > 0 && ym.m > lastM) lastM = ym.m
          }
          if (rid) regGap.set(rid, rg)
        } else if (ym.y === prevYearStr && j === 'REALISASI') {
          byMPrev[ym.m - 1] += v
        }
      }
      if (alok <= 0 && real <= 0) continue
      const sisa = Math.max(0, alok - real)
      const pct = alok > 0 ? (real / alok) * 100 : 0
      const recent3 = byMCurr.slice(Math.max(0, lastM - 3), lastM).filter((v) => v > 0)
      const avg3 = recent3.length > 0 ? recent3.reduce((a, b) => a + b, 0) / recent3.length : 0
      const remMonths = Math.max(0, 12 - lastM)
      const landing = real + avg3 * remMonths
      const landingPct = alok > 0 ? (landing / alok) * 100 : 0
      const lastReal = lastM > 0 ? byMCurr[lastM - 1] : 0
      const prevSame = lastM > 0 ? byMPrev[lastM - 1] : 0
      const yoy = prevSame > 0 ? ((lastReal - prevSame) / prevSame) * 100 : null
      const lowestReg = [...regGap.values()]
        .filter((x) => x.alok > 0)
        .map((x) => ({ ...x, pct: (x.real / x.alok) * 100, gap: x.alok - x.real }))
        .sort((a, b) => a.pct - b.pct)[0]

      cards.push({
        name: cat === 'UREA' ? 'Urea Subsidi' : 'NPK Subsidi',
        metrics: [
          { label: 'Capaian YTD', value: fmtPct(pct) },
          { label: 'Sisa Alokasi', value: `${fmt(sisa)} ton` },
          { label: 'Proyeksi Akhir Tahun', value: `${fmt(landing)} ton (${fmtPct(landingPct)})` },
          { label: 'YoY Bulan Terakhir', value: yoy !== null ? `${yoy >= 0 ? '+' : ''}${yoy.toFixed(1).replace('.', ',')}%` : '—' },
        ],
      })
      const mLbl = lastM >= 1 ? `${mShort[lastM - 1]} ${qYear}` : qYear
      const catLabel = cat === 'UREA' ? 'Urea' : 'NPK'
      const gapTone =
        landingPct >= 98
          ? 'mendekati realisasi penuh terhadap alokasi tahunan'
          : landingPct >= 90
            ? 'berpotensi menyisakan sebagian kecil kuota apabila tidak ditingkatkan'
            : 'perlu percepatan penyaluran di wilayah dengan serapan rendah'
      bullets.push(
        `**${catLabel} (data s.d. ${mLbl}):** Dengan rata-rata penyaluran 3 bulan terakhir sebesar **${fmt(avg3)} ton/bulan**, realisasi akhir tahun ${qYear} diproyeksikan mencapai **${fmt(landing)} ton** (**${fmtPct(landingPct)}** dari alokasi) — ${gapTone}.`,
      )
      if (lowestReg) {
        bullets.push(
          `**Wilayah serapan ${catLabel} terendah:** ${toTitle(lowestReg.name)} baru mencapai **${fmtPct(lowestReg.pct)}** (sisa alokasi ${fmt(lowestReg.gap)} ton). Prioritaskan koordinasi penebusan di wilayah tersebut.`,
        )
      }
    }
    if (cards.length > 0) {
      return withCtx({
        headline: `Proyeksi & Evaluasi Penyaluran Subsidi ${qYear} (Berdasarkan Rata-Rata 3 Bulan Terakhir):`,
        sectorCards: [{ sector: 'Subsidi (PSO)', products: cards }],
        bullets,
        notes: scoredNotes,
        sources: [`Data Penjualan Subsidi ${prevYearStr}–${qYear}`],
        followUps: ['Saran lini 1?', 'Saran stok?', 'Provinsi capaian terendah'],
      }, salesData.length)
    }
  }

  // Evaluasi & Saran Stok (Ketahanan DoS + Kritis <80% + Overstock >200%)
  const asksStockAdvice =
    isStock && /\b(saran|rekomendasi|evaluasi|analisa|analisis|ketahanan|dos|overstock|menumpuk|tindak\s+lanjut)\b/i.test(rawQuestion)
  if (asksStockAdvice && !isLini1 && stockData.length > 0) {
    const snap = analyzeStockSnapshot(stockData, {
      period,
      matchedRegionIds,
      matchedProductIds,
      matchedSectorId: isNonSubsidiGroup ? undefined : matchedSector?.id,
      matchedSectorIds: isNonSubsidiGroup && matchedSectorIds.size > 0 ? matchedSectorIds : undefined,
      regionName,
    })
    const provStats = new Map<string, { name: string; aktual: number; safety: number }>()
    for (const r of stockData) {
      if (snap.latestYm && txt(r.PERIODE) !== snap.latestYm) continue
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
      if (matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) continue
      const rid = txt(r.WILAYAH_ID)
      if (!rid) continue
      const cur = provStats.get(rid) || { name: regionName(rid), aktual: 0, safety: 0 }
      const j = txt(r.JENIS_STOK).toUpperCase()
      if (j === 'AKTUAL') cur.aktual += num(r.TONASE)
      else if (j === 'SAFETY') cur.safety += num(r.TONASE)
      provStats.set(rid, cur)
    }
    const items = [...provStats.values()].filter((p) => p.safety > 0)
    const critical = items.filter((p) => p.aktual < p.safety).sort((a, b) => a.aktual / a.safety - b.aktual / b.safety)
    const overstock = items.filter((p) => p.aktual / p.safety > 2).sort((a, b) => b.aktual / b.safety - a.aktual / a.safety)
    const bullets: string[] = []
    if (critical.length > 0) {
      bullets.push(
        `**Prioritas pengisian stok (${critical.length} wilayah di bawah batas minimum):** ${critical.slice(0, 4).map((c) => `${toTitle(c.name)} (${fmtPct((c.aktual / c.safety) * 100)} dari batas aman)`).join(', ')}. Disarankan mempercepat pengiriman ke wilayah tersebut.`,
      )
    } else {
      bullets.push('**Status stok aman:** Seluruh wilayah berada di atas batas minimum stok (safety stock) pada periode ini.')
    }
    if (overstock.length > 0) {
      bullets.push(
        `**Stok tinggi di atas 2× batas minimum (${overstock.length} wilayah):** ${overstock.slice(0, 4).map((c) => `${toTitle(c.name)} (${fmtPct((c.aktual / c.safety) * 100)})`).join(', ')}. Pertimbangkan penyesuaian jadwal suplai masuk atau pemerataan stok antar-wilayah.`,
      )
    }
    const snapLbl = snap.latestYm ? fmtPeriod(snap.latestYm) : qYear
    return withCtx({
      headline: `Evaluasi & Rekomendasi Stok (${snapLbl}): Total stok aktual **${fmt(snap.aktual)} ton** dibandingkan batas minimum **${fmt(snap.safety)} ton** (**${fmtPct(snap.rasio)}**).`,
      metrics: [
        { label: 'Stok Aktual', value: `${fmt(snap.aktual)} ton` },
        { label: 'Batas Minimum', value: `${fmt(snap.safety)} ton` },
        { label: 'Perlu Pengisian', value: `${critical.length} wilayah` },
        { label: 'Stok Tinggi (>2×)', value: `${overstock.length} wilayah` },
      ],
      bullets,
      notes: scoredNotes,
      sources: [`Data Stok ${qYear}`],
      followUps: ['Saran lini 1?', 'Proyeksi akhir tahun subsidi', 'Ringkasan distribusi truk dan kapal'],
    }, snap.matchedRows)
  }

  if (isLini1) {
    const hasLiniRegionDim = lini1Data.some((r) => Boolean(txt(r.WILAYAH_ID)))
    const rows = lini1Data.filter(
      (r) =>
        period.matchesPeriod(r.PERIODE) &&
        (!matchedRegion || !hasLiniRegionDim || txt(r.WILAYAH_ID) === matchedRegion.id) &&
        (matchedProductIds.size === 0 || matchedProductIds.has(txt(r.PRODUK_ID))),
    )
    const liniPeriodText = monthLabel
      ? (/\b20\d{2}\b/.test(monthLabel) ? monthLabel : `${monthLabel} ${qYear}`)
      : qYear
    const liniSectorTitle = matchedSector ? `Produksi Lini 1 — ${toTitle(matchedSector.name)}` : 'Produksi Lini 1'
    if (!matchedProduct) {
      const byProdLini = new Map<string, { prodName: string; prod: number; curah: number; sub: number; nonsub: number }>()
      for (const r of rows) {
        const pid = txt(r.PRODUK_ID) || 'LAINNYA'
        const pLabel = pid === 'LAINNYA' ? 'Produksi' : productName(pid)
        const cur = byProdLini.get(pid) || { prodName: pLabel, prod: 0, curah: 0, sub: 0, nonsub: 0 }
        cur.prod += num(r.PRODUKSI)
        cur.curah += num(r.CURAH)
        cur.sub += num(r.SUBSIDI)
        cur.nonsub += num(r.NON_SUBSIDI)
        byProdLini.set(pid, cur)
      }
      const prodItems = [...byProdLini.values()]
        .filter((p) => p.prod > 0 || p.curah > 0 || p.sub > 0 || p.nonsub > 0)
        .sort((a, b) => b.prod - a.prod)
      const isNpkName = (name: string) => name.toUpperCase().includes('NPK')
      const asksLini1Advice = /\b(saran|rekomendasi|evaluasi|analisa|analisis|insight|strategi|gimana|bagaimana|optimasi|tindak\s+lanjut)\b/i.test(rawQuestion)
      const fmtPct1 = (part: number, total: number) =>
        total > 0 ? `${((part / total) * 100).toFixed(1).replace('.', ',')}%` : '0%'

      const bullets: string[] = []
      let usedSubsidiCrossCheck = false
      const prevYearStr = String(Number(qYear) - 1)
      const monthNamesShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

      if (asksLini1Advice && prodItems.length > 0) {
        // Cross-check serapan Subsidi (PSO) YTD + Runway + YoY bulan yang sama tahun lalu
        const isSubsidiRow = (r: DataRecord) => {
          const sid = txt(r.SEKTOR_ID)
          const sName = (txt(sectors.find((s) => txt(s.SEKTOR_ID) === sid)?.NAMA_SEKTOR) || '').toUpperCase()
          return sName ? sName.includes('SUBSIDI') : sid === 'SEC001'
        }
        const parseYm = (p: string) => {
          const m = /^(\d{4})-(\d{1,2})$/.exec(p)
          return m ? { y: m[1], m: Number(m[2]) } : null
        }

        for (const p of prodItems) {
          const isNpk = isNpkName(p.prodName)
          const keyCat = isNpk ? 'NPK' : p.prodName.toUpperCase().includes('UREA') ? 'UREA' : ''
          if (!keyCat) continue

          let alokYtd = 0
          let realYtd = 0
          const realByMonthCurr = Array.from({ length: 12 }, () => 0)
          const realByMonthPrev = Array.from({ length: 12 }, () => 0)
          let latestM = 0

          for (const r of salesData) {
            if (!isSubsidiRow(r)) continue
            const prName = productName(txt(r.PRODUK_ID)).toUpperCase()
            if (!prName.includes(keyCat)) continue
            const ym = parseYm(txt(r.PERIODE))
            if (!ym || ym.m < 1 || ym.m > 12) continue
            const jenis = txt(r.JENIS_DATA).toUpperCase()
            const val = num(r.TONASE)
            if (ym.y === qYear) {
              if (jenis === 'ALOKASI') alokYtd += val
              else if (jenis === 'REALISASI') {
                realYtd += val
                realByMonthCurr[ym.m - 1] += val
                if (val > 0 && ym.m > latestM) latestM = ym.m
              }
            } else if (ym.y === prevYearStr && jenis === 'REALISASI') {
              realByMonthPrev[ym.m - 1] += val
            }
          }

          if (alokYtd > 0 && realYtd > 0) {
            usedSubsidiCrossCheck = true
            const pctYtd = (realYtd / alokYtd) * 100
            const sisa = Math.max(0, alokYtd - realYtd)
            const latestReal = latestM > 0 ? realByMonthCurr[latestM - 1] : 0
            const prevSameReal = latestM > 0 ? realByMonthPrev[latestM - 1] : 0
            const runway = latestReal > 0 ? sisa / latestReal : null
            const yoyPct = prevSameReal > 0 ? ((latestReal - prevSameReal) / prevSameReal) * 100 : null
            const remainingMonths = latestM > 0 ? Math.max(0, 12 - latestM) : 0
            const mLbl = latestM >= 1 && latestM <= 12 ? `${monthNamesShort[latestM - 1]} ${qYear}` : qYear
            const prevLbl = latestM >= 1 && latestM <= 12 ? `${monthNamesShort[latestM - 1]} ${prevYearStr}` : prevYearStr
            const yoyText =
              yoyPct !== null
                ? ` (${yoyPct >= 0 ? '+' : ''}${yoyPct.toFixed(1).replace('.', ',')}% vs ${prevLbl})`
                : ''
            const runwayFmt = runway !== null ? runway.toFixed(1).replace('.', ',') : ''
            const runwayDays = runway !== null ? Math.round(runway * 30) : 0
            const exceedsYearEnd =
              runway !== null && remainingMonths > 0 && runway > remainingMonths + 0.2
            const nearExhaustYearEnd =
              runway !== null && remainingMonths > 0 && runway <= remainingMonths + 0.2
            const isThin = (pctYtd >= 85 && !exceedsYearEnd) || (runway !== null && runway <= 1.2)

            let paceSentence = ''
            if (runway !== null) {
              const approxDays = runway < 1.2 ? ` (±${runwayDays} hari)` : ''
              if (exceedsYearEnd) {
                paceSentence = `Berdasarkan laju penyaluran ${mLbl}${yoyText}, sisa kuota tersebut memerlukan waktu sekitar **${runwayFmt} bulan** untuk terserap penuh — lebih panjang dari sisa periode tahun ${qYear}, sehingga berisiko tidak terserap optimal apabila laju tidak ditingkatkan.`
              } else if (nearExhaustYearEnd) {
                paceSentence = `Berdasarkan laju penyaluran ${mLbl}${yoyText}, sisa kuota tersebut setara sekitar **${runwayFmt} bulan**${approxDays} dan diproyeksikan mendekati habis pada akhir tahun ${qYear}.`
              } else {
                paceSentence = `Berdasarkan laju penyaluran ${mLbl}${yoyText}, sisa kuota tersebut setara sekitar **${runwayFmt} bulan**${approxDays}.`
              }
            } else if (yoyPct !== null) {
              paceSentence = `Laju penyaluran ${mLbl} tercatat **${yoyPct >= 0 ? '+' : ''}${yoyPct.toFixed(1).replace('.', ',')}%** vs ${prevLbl}.`
            }

            let actionHeadline = ''
            let actionBody = ''
            if (isThin && (yoyPct === null || yoyPct >= 0)) {
              actionHeadline = `${toTitle(p.prodName)} — Arahkan kapasitas bagging ke Non Subsidi`
              actionBody = `Kapasitas bagging Lini 1 dapat difokuskan ke **Non Subsidi** dengan tetap memastikan pemenuhan sisa kuota PSO.`
            } else if (exceedsYearEnd && yoyPct !== null && yoyPct < 0) {
              actionHeadline = `${toTitle(p.prodName)} — Optimalkan serapan Subsidi, siapkan transisi bertahap`
              actionBody = `Pertahankan prioritas penyaluran **Subsidi** untuk mengoptimalkan serapan akhir tahun, sekaligus siapkan pengalihan bertahap ke **Non Subsidi**.`
            } else if (isThin && yoyPct !== null && yoyPct < 0) {
              actionHeadline = `${toTitle(p.prodName)} — Transisi bertahap ke Non Subsidi`
              actionBody = `Siapkan pengalihan bertahap ke **Non Subsidi** sambil menjaga ketersediaan stok PSO hingga akhir tahun.`
            } else if (!isThin && yoyPct !== null && yoyPct < 0) {
              actionHeadline = `${toTitle(p.prodName)} — Pertahankan fokus bagging Subsidi`
              actionBody = `Sisa alokasi masih cukup besar dan laju penyaluran melambat dibanding tahun lalu; evaluasi hambatan penebusan wilayah serta jaga prioritas bagging **Subsidi**.`
            } else {
              actionHeadline = `${toTitle(p.prodName)} — Pertahankan prioritas bagging Subsidi`
              actionBody = `Momentum serapan baik dan sisa alokasi masih memadai; jaga kelancaran bagging **Subsidi** untuk memaksimalkan realisasi hingga akhir tahun.`
            }

            bullets.push(
              `**${actionHeadline}:** realisasi Subsidi mencapai **${fmtPct1(realYtd, alokYtd)}** dengan sisa kuota **${fmt(sisa)} ton**. ${paceSentence} ${actionBody}`.replace(/\s+/g, ' ').trim(),
            )
          }
        }

        for (const p of prodItems) {
          const hasCurah = !isNpkName(p.prodName)
          const totalOut = (hasCurah ? p.curah : 0) + p.sub + p.nonsub
          if (hasCurah && p.curah > 0 && totalOut > 0) {
            const curahShare = (p.curah / totalOut) * 100
            if (curahShare >= 60) {
              bullets.push(
                `**Pantau ${toTitle(p.prodName)} Curah:** porsi Curah mencapai **${fmtPct1(p.curah, totalOut)}** dari total keluar (${fmt(p.curah)} ton), sehingga kelancaran bongkar/muat curah paling berpengaruh terhadap stok Lini 1.`,
              )
            }
          }
        }
        const ratioSummary = prodItems
          .filter((p) => p.prod > 0)
          .map((p) => {
            const totalOut = (!isNpkName(p.prodName) ? p.curah : 0) + p.sub + p.nonsub
            return `${toTitle(p.prodName)} ${fmtPct1(totalOut, p.prod)}`
          })
        if (ratioSummary.length > 0) {
          bullets.push(
            `**Rekonsiliasi pengeluaran Lini 1:** rasio keluar terhadap produksi tercatat ${ratioSummary.join(' · ')}. Pastikan seluruh mutasi/pengiriman ke Lini 2/3 sudah terinput lengkap.`,
          )
        }
      } else {
        for (const p of prodItems) {
          const hasCurah = !isNpkName(p.prodName)
          const totalOut = (hasCurah ? p.curah : 0) + p.sub + p.nonsub
          if (p.prod > 0) {
            bullets.push(
              `**Rasio Keluar ${toTitle(p.prodName)}:** Total keluar ${fmt(totalOut)} ton (**${fmtPct1(totalOut, p.prod)}** dari produksi).`,
            )
          }
        }
      }
      if (matchedRegion && !hasLiniRegionDim && prodItems.length > 0) {
        bullets.push('**Catatan Cakupan:** Data Lini 1 bersifat nasional/pabrik dan tidak memiliki dimensi wilayah.')
      }

      return withCtx({
        headline: isStock
          ? `Data Lini 1 mencatat Produksi & Pengeluaran pabrik (bukan stok gudang wilayah). Berikut rincian Lini 1 ${liniPeriodText} per produk:`
          : asksLini1Advice
            ? `Evaluasi & Saran Lini 1 ${liniPeriodText}:`
            : `Rincian Produksi Lini 1 ${liniPeriodText} per produk:`,
        sectorCards:
          prodItems.length > 0
            ? [
              {
                sector: liniSectorTitle,
                products: prodItems.map((p) => {
                  const hasCurah = !isNpkName(p.prodName)
                  const totalOut = (hasCurah ? p.curah : 0) + p.sub + p.nonsub
                  const metrics = [
                    { label: 'Produksi', value: `${fmt(p.prod)} ton` },
                    { label: 'Total Keluar', value: `${fmt(totalOut)} ton` },
                  ]
                  if (hasCurah) metrics.push({ label: 'Curah', value: `${fmt(p.curah)} ton` })
                  metrics.push(
                    { label: 'Subsidi', value: `${fmt(p.sub)} ton` },
                    { label: 'Non Subsidi', value: `${fmt(p.nonsub)} ton` },
                  )
                  return { name: toTitle(p.prodName), metrics }
                }),
              },
            ]
            : undefined,
        bullets: bullets.length > 0 ? bullets : ['Belum terdapat data produksi Lini 1 pada periode ini.'],
        notes: scoredNotes,
        sources: [
          `Data Lini 1 ${qYear}`,
          ...(usedSubsidiCrossCheck ? [`Data Penjualan Subsidi ${prevYearStr}–${qYear}`] : []),
          ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : []),
        ],
        followUps: ['Ringkasan distribusi truk dan kapal', 'Berapa alokasi subsidi Sumatera Barat?'],
      }, rows.length)
    }


    let prod = 0
    let curah = 0
    let sub = 0
    let nonsub = 0
    for (const r of rows) {
      prod += num(r.PRODUKSI)
      curah += num(r.CURAH)
      sub += num(r.SUBSIDI)
      nonsub += num(r.NON_SUBSIDI)
    }
    const isSingleNpk = matchedProduct.name.toUpperCase().includes('NPK')
    const singleTotalOut = (isSingleNpk ? 0 : curah) + sub + nonsub
    const singleMetrics = [
      { label: 'Produksi', value: `${fmt(prod)} ton` },
      { label: 'Total Keluar', value: `${fmt(singleTotalOut)} ton` },
    ]
    if (!isSingleNpk) singleMetrics.push({ label: 'Curah', value: `${fmt(curah)} ton` })
    singleMetrics.push(
      { label: 'Subsidi', value: `${fmt(sub)} ton` },
      { label: 'Non Subsidi', value: `${fmt(nonsub)} ton` },
    )
    return withCtx({
      headline: `Ringkasan Lini 1 ${scopeLabel || liniPeriodText}: Total produksi ${fmt(prod)} ton.`,
      metrics: singleMetrics,
      notes: scoredNotes,
      sources: [`Data Lini 1 ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: ['Ringkasan distribusi truk dan kapal', 'Berapa alokasi subsidi Sumatera Barat?'],
    }, rows.length)
  }


  if (isHarga) {
    const { rows, latest, deltaPct } = getHargaSummary({ year: qYear, monthFilter: true, rawQ: rawQuestion })
    if (isRanking && rows.length > 0) {
      const targetMarket = latest ? getHargaMarket(latest) : ''
      const marketScopedRows = targetMarket
        ? rows.filter((r) => getHargaMarket(r) === targetMarket && (!latest || displayHargaProd(r) === displayHargaProd(latest)))
        : rows
      const rankPool = (marketScopedRows.length > 0 ? marketScopedRows : rows).filter((r) => num(r.HARGA) > 0)
      const sortedHarga = [...rankPool].sort((a, b) => (isLowest ? num(a.HARGA) - num(b.HARGA) : num(b.HARGA) - num(a.HARGA)))
      const bestRow = sortedHarga[0]
      if (bestRow) {
        return withCtx({
          headline: `Harga Global ${displayHargaProd(bestRow)} (${getHargaMarket(bestRow)}) ${isLowest ? 'terendah' : 'tertinggi'} pada ${qYear} terjadi pada ${fmtPeriod(bestRow.PERIODE)}: USD ${fmt(num(bestRow.HARGA))}/ton.`,
          metrics: [
            { label: isLowest ? 'Harga Terendah' : 'Harga Tertinggi', value: `USD ${fmt(num(bestRow.HARGA))}/ton` },
            { label: 'Bulan', value: fmtPeriod(bestRow.PERIODE) },
            { label: 'Pasar', value: getHargaMarket(bestRow) },
          ],
          bullets: sortedHarga.slice(0, 6).map((r, i) => `${i + 1}. **${fmtPeriod(r.PERIODE)}** (${displayHargaProd(r)} · ${getHargaMarket(r)}): USD ${fmt(num(r.HARGA))}/ton`),
          notes: scoredNotes,
          sources: [`Harga Global ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
          followUps: [
            isLowest ? 'Tertingginya bulan berapa?' : 'Terendahnya bulan berapa?',
            'Update harga global terbaru',
          ],
        }, rankPool.length)
      }
    }
    return withCtx({
      headline: latest
        ? `Data Harga Global terbaru (${fmtPeriod(latest.PERIODE)}) untuk ${displayHargaProd(latest)} di ${getHargaMarket(latest)}: USD ${fmt(num(latest.HARGA))}/ton${deltaPct !== null ? ` (${deltaPct >= 0 ? '+' : ''}${fmtPct(deltaPct)} MoM)` : ''}.`
        : `Belum terdapat data Harga Global untuk tahun ${qYear}.`,
      bullets: rows.slice(0, 6).map((r) => `**${fmtPeriod(r.PERIODE)} · ${displayHargaProd(r)} · ${getHargaMarket(r)}:** USD ${fmt(num(r.HARGA))}/ton`),
      notes: scoredNotes,
      sources: [`Harga Global ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: ['Saran agar realisasi tercapai', 'Berapa alokasi subsidi Sumatera Barat?'],
    }, rows.length)
  }


  // Filter tingkat pulau (Kalimantan, Sumatera, Jawa, Sulawesi) & pasar Korporasi (Ekspor / Dalam Negeri)
  const qLowerFilter = normalizeAiText(rawQuestion)
  const asksRitelAlokasiTerm =
    Boolean(matchedSector && normalizeAiText(matchedSector.name).includes('ritel')) &&
    /\balokasi\b/.test(qLowerFilter) &&
    !/\bsubsidi\b/.test(qLowerFilter)

  const ISLAND_PROVS: Record<string, { label: string; ritelCovered: boolean; provinces: string[] }> = {
    kalimantan: {
      label: 'Kalimantan',
      ritelCovered: true,
      provinces: ['kalimantan barat', 'kalimantan tengah', 'kalimantan selatan', 'kalimantan timur', 'kalimantan utara'],
    },
    sumatera: {
      label: 'Sumatera',
      ritelCovered: true,
      provinces: ['aceh', 'sumatera utara', 'sumatera barat', 'riau', 'jambi', 'sumatera selatan', 'bengkulu', 'lampung', 'bangka belitung', 'kepulauan riau'],
    },
    jawa: {
      label: 'Jawa',
      ritelCovered: true,
      provinces: ['dki jakarta', 'jawa barat', 'jawa tengah', 'di yogyakarta', 'jawa timur', 'banten'],
    },
    sulawesi: {
      label: 'Sulawesi',
      ritelCovered: false,
      provinces: ['sulawesi utara', 'sulawesi tengah', 'sulawesi selatan', 'sulawesi tenggara', 'gorontalo', 'sulawesi barat'],
    },
  }

  const matchedIslandEntry =
    matchedRegions.length === 0
      ? Object.entries(ISLAND_PROVS).find(([k]) =>
        new RegExp(`\\b${k}\\b(?!\\s+(?:utara|tengah|selatan|tenggara|barat|timur)\\b)`).test(qLowerFilter),
      )
      : undefined

  if (matchedIslandEntry && (isSalesOrQuota || matchedSector || matchedProduct)) {
    const [, islandInfo] = matchedIslandEntry
    const islandRegionIds = new Set(
      regions
        .filter((r) => islandInfo.provinces.includes(normalizeAiText(txt(r.NAMA_WILAYAH))))
        .map((r) => txt(r.WILAYAH_ID)),
    )
    const islRows = salesData.filter((r) => {
      if (!period.matchesPeriod(r.PERIODE)) return false
      if (!islandRegionIds.has(txt(r.WILAYAH_ID))) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector && !matchesSelectedSector(r, false)) return false
      return true
    })
    const prodLabelIsl = matchedProducts.length > 0 ? matchedProducts.map((p) => toTitle(p.name)).join(', ') : ''
    const secLabelIsl = matchedSector ? toTitle(matchedSector.name) : ''
    const isRitelIsl = Boolean(matchedSector && normalizeAiText(matchedSector.name).includes('ritel'))
    const isSubIsl = Boolean(matchedSector && isSubsidiSec(matchedSector.id, matchedSector.name))
    const termLabelIsl = isSubIsl ? 'Alokasi' : 'RKAP'
    if (islRows.length === 0) {
      const noRowMsg =
        islandInfo.ritelCovered && isRitelIsl
          ? `${islandInfo.label} masih termasuk dalam cakupan Ritel. Namun untuk ${prodLabelIsl ? `${prodLabelIsl} Ritel` : 'Ritel'}, sampai periode ini belum terdapat realisasi penjualan yang tercatat.`
          : `Untuk wilayah ${islandInfo.label}${secLabelIsl ? ` sektor ${secLabelIsl}` : ''}${prodLabelIsl ? ` (${prodLabelIsl})` : ''}, belum terdapat realisasi penjualan yang tercatat pada periode ${qYear}.`
      const islBullets: string[] = []
      if (asksRitelAlokasiTerm) islBullets.push('Untuk Ritel, istilah yang digunakan adalah **RKAP** (bukan Alokasi).')
      const islEmptyReply = withCtx({
        headline: noRowMsg,
        bullets: islBullets,
        sources: [`Penjualan ${qYear}`],
        followUps: [`Ringkasan ${secLabelIsl || 'Ritel'} ${qYear}`, 'Provinsi capaian terendah'],
      }, 0)
      return {
        ...islEmptyReply,
        confidence: {
          score: 0.35,
          level: 'rendah',
          reasons: [`Belum terdapat transaksi tercatat untuk ${islandInfo.label} pada periode ${qYear}.`],
        },
      }
    }
    let islAlok = 0
    let islReal = 0
    const islByProv = new Map<string, { name: string; alok: number; real: number }>()
    for (const r of islRows) {
      const j = txt(r.JENIS_DATA).toUpperCase()
      const v = num(r.TONASE)
      const wid = txt(r.WILAYAH_ID)
      const cur = islByProv.get(wid) || { name: regionName(wid), alok: 0, real: 0 }
      if (j === 'ALOKASI') { islAlok += v; cur.alok += v }
      else if (j === 'REALISASI') { islReal += v; cur.real += v }
      islByProv.set(wid, cur)
    }
    const islBullets: string[] = []
    if (asksRitelAlokasiTerm) islBullets.push('Untuk Ritel, istilah yang digunakan adalah **RKAP** (bukan Alokasi).')
    for (const p of [...islByProv.values()].sort((a, b) => b.real - a.real)) {
      islBullets.push(
        `- ${toTitle(p.name)}: Realisasi ${fmt(p.real)} ton${p.alok > 0 ? ` / ${termLabelIsl} ${fmt(p.alok)} ton (${((p.real / p.alok) * 100).toFixed(1)}%)` : ` · ${termLabelIsl} belum ditetapkan`}`,
      )
    }
    return withCtx({
      headline: `${secLabelIsl ? `${secLabelIsl} · ` : ''}${prodLabelIsl ? `${prodLabelIsl} · ` : ''}${islandInfo.label} · ${qYear}: Realisasi tercatat ${fmt(islReal)} ton${islAlok > 0 ? ` dari ${termLabelIsl} ${fmt(islAlok)} ton (${((islReal / islAlok) * 100).toFixed(1)}%)` : ` (${termLabelIsl} belum ditetapkan)`}.`,
      metrics: [
        { label: termLabelIsl, value: islAlok > 0 ? `${fmt(islAlok)} ton` : 'Belum ditetapkan' },
        { label: 'Realisasi', value: `${fmt(islReal)} ton` },
        ...(islAlok > 0 ? [{ label: 'Capaian', value: `${((islReal / islAlok) * 100).toFixed(1)}%` }] : []),
      ],
      bullets: islBullets,
      sources: [`Penjualan ${qYear}`],
      followUps: ['Provinsi capaian terendah', 'Cek stok di bawah safety'],
    }, islRows.length)
  }

  const requestedKorpMarket = isKorpSector
    ? /\bekspor\b/.test(qLowerFilter)
      ? 'EKSPOR'
      : /\b(dalam negeri|domestik)\b/.test(qLowerFilter)
        ? 'DALAM NEGERI'
        : ''
    : ''

  if (requestedKorpMarket && korporasiData.length > 0) {
    const korpProdRowsAll = korporasiData.filter((r) => {
      if (!period.matchesPeriod(r.PERIODE)) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      return true
    })
    const korpMarketRows = korpProdRowsAll.filter((r) =>
      normalizeAiText(txt(r.PASAR)).includes(requestedKorpMarket.toLowerCase()),
    )
    const marketLabel = requestedKorpMarket === 'EKSPOR' ? 'Ekspor' : 'Dalam Negeri'
    const otherMarketLabel = requestedKorpMarket === 'EKSPOR' ? 'Dalam Negeri' : 'Ekspor'
    const prodLabelK = matchedProducts.length > 0 ? matchedProducts.map((p) => toTitle(p.name)).join(', ') : ''
    if (korpMarketRows.length === 0) {
      const hasOther = korpProdRowsAll.some((r) =>
        normalizeAiText(txt(r.PASAR)).includes(otherMarketLabel.toLowerCase()),
      )
      const msg = hasOther
        ? `Untuk Korporasi${prodLabelK ? ` ${prodLabelK}` : ''}, sampai saat ini realisasi yang tercatat baru untuk pasar ${otherMarketLabel}. Untuk pasar ${marketLabel}, belum terdapat transaksi yang tercatat pada periode ini. Hal ini tidak menutup kemungkinan adanya transaksi pada periode berikutnya.`
        : `Untuk Korporasi${prodLabelK ? ` ${prodLabelK}` : ''} pasar ${marketLabel}, belum terdapat transaksi yang tercatat pada periode ${qYear}.`
      const emptyKorpReply = withCtx({
        headline: msg,
        sources: [`Korporasi ${qYear}`],
        followUps: [`Korporasi ${prodLabelK || ''} ${otherMarketLabel} ${qYear}`.trim(), 'Ringkasan Korporasi'],
      }, 0)
      return {
        ...emptyKorpReply,
        confidence: {
          score: 0.35,
          level: 'rendah',
          reasons: [`Belum terdapat transaksi pasar ${marketLabel} yang tercatat pada periode ${qYear}.`],
        },
      }
    }
    let kAlok = 0
    let kReal = 0
    for (const r of korpMarketRows) {
      const j = txt(r.JENIS_DATA).toUpperCase()
      const v = num(r.TONASE)
      if (j === 'ALOKASI') kAlok += v
      else if (j === 'REALISASI') kReal += v
    }
    const kSisa = kAlok - kReal
    return withCtx({
      headline: `Korporasi · ${prodLabelK ? `${prodLabelK} · ` : ''}Pasar ${marketLabel} · ${qYear}: ${kAlok > 0 ? `RKAP tercatat ${fmt(kAlok)} ton dengan Realisasi ${fmt(kReal)} ton (${((kReal / kAlok) * 100).toFixed(1)}%).` : `Realisasi tercatat ${fmt(kReal)} ton (RKAP belum ditetapkan).`}`,
      metrics: [
        { label: 'RKAP', value: kAlok > 0 ? `${fmt(kAlok)} ton` : 'Belum ditetapkan' },
        { label: 'Realisasi', value: `${fmt(kReal)} ton` },
        ...(kAlok > 0 ? [
          { label: kSisa < 0 ? 'Kelebihan' : 'Sisa RKAP', value: `${kSisa < 0 ? '+' : ''}${fmt(Math.abs(kSisa))} ton` },
          { label: 'Capaian', value: `${((kReal / kAlok) * 100).toFixed(1)}%` },
        ] : []),
      ],
      sources: [`Korporasi ${qYear}`],
      followUps: [`Korporasi ${prodLabelK || ''} ${otherMarketLabel} ${qYear}`.trim(), 'Ringkasan eksekutif'],
    }, korpMarketRows.length)
  }

  const isKorp = isKorpSector
  const includeKorpInGeneral = isNonSubsidiGroup || (!isKorp && !matchedSector && !matchedRegion)
  const sourceSales = isKorp
    ? korporasiData
    : includeKorpInGeneral
      ? [...salesData, ...korporasiData]
      : salesData
  const filteredSales = sourceSales.filter((r) => {
    if (!period.matchesPeriod(r.PERIODE)) return false
    const wid = txt(r.WILAYAH_ID)
    const isKorpRow = !wid && Boolean(txt(r.PASAR))
    if (matchedRegion && wid !== matchedRegion.id) return false
    if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
    if (matchedSector && !matchesSelectedSector(r, isKorpRow)) return false
    if (!includeKorpInGeneral && !isKorp && isKorpRow) return false
    return true
  })


  const qDailyGranular = normalizeAiText(rawQuestion)
  const asksDailyOrBagging =
    /\b(pengantongan|bagging\s+harian|harian|per\s+hari|tiap\s+hari|setiap\s+hari|kemarin)\b/.test(qDailyGranular) ||
    (/\brealisasi\b/.test(qDailyGranular) && /\b(hari\s+ini|kemarin|mingguan|per\s+minggu)\b/.test(qDailyGranular))
  if (asksDailyOrBagging && !(Array.isArray(ctx.documents) && ctx.documents.some((d) => normalizeAiText(`${d.title || ''} ${d.keywords || ''}`).includes('pengantongan')))) {
    const topicLabel = qDailyGranular.includes('pengantongan') || qDailyGranular.includes('bagging')
      ? 'realisasi pengantongan harian'
      : 'data harian'
    return withCtx({
      headline: `Data ${topicLabel} belum tersedia di APP Bisa — pencatatan saat ini bersifat bulanan (format YYYY-MM).`,
      bullets: [
        '**Data terdekat yang dapat dicek langsung:**',
        '  - Distribusi bulanan per kemasan (Curah / Kantong) & moda transportasi',
        '  - Produksi Lini 1 bulanan (Curah, Subsidi, Non-Subsidi)',
        '  - Penjualan & Alokasi bulanan per sektor & produk',
      ],
      notes: [],
      sources: ['Cakupan Data APP Bisa'],
      followUps: [
        qYear ? `Distribusi ${qYear}` : 'Distribusi 2026',
        qYear ? `Lini 1 ${qYear}` : 'Lini 1 2026',
        qYear ? `Rincian Subsidi ${qYear}` : 'Rincian Subsidi 2026',
      ],
    }, 0, 0)
  }

  if (isSalesOrQuota || isRanking || matchedRegion || matchedProduct || matchedSector) {
    let totalAlok = 0
    let totalReal = 0
    const bySector = new Map<string, { name: string; alok: number; real: number }>()
    const byProd = new Map<string, { name: string; alok: number; real: number }>()
    const bySectorProd = new Map<string, { sectorName: string; prodName: string; alok: number; real: number }>()
    const byProv = new Map<string, { id: string; name: string; alok: number; real: number }>()


    for (const r of filteredSales) {
      const jenis = txt(r.JENIS_DATA).toUpperCase()
      const val = num(r.TONASE)
      const alok = jenis === 'ALOKASI' ? val : 0
      const real = jenis === 'REALISASI' ? val : 0
      totalAlok += alok
      totalReal += real


      const wid = txt(r.WILAYAH_ID)
      const isKorpRow = isKorp || (!wid && Boolean(txt(r.PASAR)))
      const spSecId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID)
      const spSecName = isKorpRow ? 'Korporasi' : sectorName(spSecId)


      const sCur = bySector.get(spSecId) || { name: spSecName, alok: 0, real: 0 }
      sCur.alok += alok
      sCur.real += real
      bySector.set(spSecId, sCur)


      const pid = txt(r.PRODUK_ID)
      const pCur = byProd.get(pid) || { name: productName(pid), alok: 0, real: 0 }
      pCur.alok += alok
      pCur.real += real
      byProd.set(pid, pCur)


      const spKey = `${spSecId}|${pid}`
      const spCur = bySectorProd.get(spKey) || { sectorName: spSecName, prodName: productName(pid), alok: 0, real: 0 }
      spCur.alok += alok
      spCur.real += real
      bySectorProd.set(spKey, spCur)


      if (wid || isKorp) {
        const key = wid || txt(r.PASAR) || 'KORPORASI'
        const wCur = byProv.get(key) || { id: wid, name: wid ? regionName(wid) : txt(r.PASAR) || 'Korporasi', alok: 0, real: 0 }
        wCur.alok += alok
        wCur.real += real
        byProv.set(key, wCur)
      }
    }
    const sisa = totalAlok - totalReal
    const pct = totalAlok > 0 ? (totalReal / totalAlok) * 100 : 0


    const SECTOR_ORDER = ['subsidi', 'ritel', 'korporasi']
    const sectorRankSales = (name: string) => {
      const idx = SECTOR_ORDER.indexOf(name.trim().toLowerCase())
      return idx >= 0 ? idx : 99
    }


    const prodList = [...byProd.values()].sort((a, b) => b.alok - a.alok)
    const sectorList = [...bySector.values()].sort(
      (a, b) => sectorRankSales(a.name) - sectorRankSales(b.name) || b.alok - a.alok,
    )
    const sectorProdList = [...bySectorProd.values()]
      .filter((sp) => sp.alok > 0 || sp.real > 0)
      .sort((a, b) => sectorRankSales(a.sectorName) - sectorRankSales(b.sectorName) || b.alok - a.alok)


    const qSalesNorm = normalizeAiText(rawQuestion)
    const asksProductList =
      /\b(produk|pupuk|komoditas|jenis)\b.*\b(apa saja|apa aja|mana saja|daftar|list|tersedia|disalurkan|ada di)\b|\b(apa saja|apa aja)\b.*\b(produk|pupuk|komoditas)\b/.test(
        qSalesNorm,
      )
    const asksRegionList =
      /\b(wilayah|provinsi|daerah|mana saja|dimana saja|di mana saja)\b/.test(qSalesNorm) &&
      /\b(apa saja|apa aja|mana saja|dimana saja|di mana saja|daftar|list|disalurkan|terima|dapat|cakupan)\b/.test(
        qSalesNorm,
      ) &&
      !matchedRegion
    const showPerSectorProductCards =
      filteredSales.length > 0 &&
      (asksProductList || sectorProdList.length > 1 || (!matchedSector && !matchedProduct) || (matchedRegion && matchedProduct))


    const sectorMapSales = new Map<string, typeof sectorProdList>()
    for (const sp of sectorProdList) {
      const label = toTitle(sp.sectorName)
      const arr = sectorMapSales.get(label) || []
      arr.push(sp)
      sectorMapSales.set(label, arr)
    }


    const salesSectorCards = showPerSectorProductCards
      ? [...sectorMapSales.entries()]
        .sort(([a], [b]) => sectorRankSales(a) - sectorRankSales(b) || a.localeCompare(b))
        .map(([secLabel, items]) => ({
          sector: secLabel,
          products: items
            .sort((a, b) => b.alok - a.alok || b.real - a.real)
            .map((sp) => {
              const pSisa = Math.round(sp.alok) - Math.round(sp.real)
              const pPct = sp.alok > 0 ? (sp.real / sp.alok) * 100 : 0
              const pSisaAlok = sp.alok === 0 && sp.real > 0
              return {
                name: toTitle(sp.prodName),
                metrics: [
                  { label: isSubsidiSec('', secLabel) ? 'Alokasi' : 'RKAP', value: `${fmt(sp.alok)} ton` },
                  { label: 'Realisasi', value: `${fmt(sp.real)} ton` },
                  pSisa < 0
                    ? { label: 'Kelebihan', value: `+${fmt(Math.abs(pSisa))} ton` }
                    : { label: isSubsidiSec('', secLabel) ? 'Sisa Alokasi' : 'Sisa RKAP', value: `${fmt(pSisa)} ton` },
                  { label: 'Capaian', value: pSisaAlok ? (isSubsidiSec('', secLabel) ? 'Tanpa Alokasi' : 'Tanpa RKAP') : fmtPct(pPct) },
                ],
              }
            }),
        }))
      : undefined


    const detailBullets: string[] = []
    if (asksProductList && matchedRegion && !matchedProduct) {
      const natSecProds = new Map<string, { prodName: string; regions: Set<string> }>()
      for (const r of sourceSales) {
        if (!period.matchesPeriod(r.PERIODE)) continue
        const wid = txt(r.WILAYAH_ID)
        if (!wid) continue
        if (!isKorp && matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) continue
        if (num(r.TONASE) <= 0) continue
        const pid = txt(r.PRODUK_ID)
        if (!pid) continue
        const cur = natSecProds.get(pid) || { prodName: productName(pid), regions: new Set<string>() }
        cur.regions.add(regionName(wid))
        natSecProds.set(pid, cur)
      }
      const presentProdNames = new Set(prodList.map((p) => p.name.toUpperCase()))
      const absentProds = [...natSecProds.values()].filter((np) => !presentProdNames.has(np.prodName.toUpperCase()))
      for (const ap of absentProds) {
        const regList = [...ap.regions].map(toTitle).sort()
        detailBullets.push(
          `**Cakupan ${toTitle(ap.prodName)}${matchedSector ? ` ${toTitle(matchedSector.name)}` : ''}:** Tidak disalurkan di ${toTitle(matchedRegion.name)}; berdasarkan data ${qYear}, penyalurannya hanya di **${regList.join(', ')}**.`,
        )
      }
    }
    if (showPerSectorProductCards) {
      const zeroRealPairs = sectorProdList.filter((sp) => sp.alok > 0 && sp.real === 0)
      if (zeroRealPairs.length > 0) {
        detailBullets.push(
          `**Belum Ada Realisasi:** ${zeroRealPairs.map((sp) => `${toTitle(sp.sectorName)} — ${toTitle(sp.prodName)}`).join(', ')}.`,
        )
      }
    }


    if (!matchedRegion && byProv.size > 1 && !isRanking) {
      const top3 = [...byProv.values()]
        .filter((w) => w.real > 0 || w.alok > 0)
        .sort((a, b) => b.real - a.real)
        .slice(0, 3)
      if (top3.length > 0) {
        detailBullets.push('**Top 3 Wilayah Realisasi:**')
        for (const w of top3) {
          detailBullets.push(
            `  - ${toTitle(w.name)}: ${fmt(w.real)} / ${fmt(w.alok)} ton (${fmtPct(w.alok > 0 ? (w.real / w.alok) * 100 : 0)})`,
          )
        }
      }
    }


    const availableYears = [
      ...new Set(
        sourceSales
          .filter((r) => !matchedRegion || txt(r.WILAYAH_ID) === matchedRegion.id)
          .map((r) => yearOf(r.PERIODE))
          .filter(Boolean),
      ),
    ]
      .sort()
      .reverse()


    let clarifyFollowUps: string[] = []
    let pendingClarifyHint = ''
    if (!isRanking) {
      const clar = buildClarificationFollowUps(plan, {
        years: availableYears,
        sectorNames: sectorList.map((s) => s.name),
        productNames: prodList.map((p) => p.name),
      })
      clarifyFollowUps = clar.followUps
      if (clar.hintBullet) pendingClarifyHint = clar.hintBullet
    }


    const qRankLow = normalizeAiText(rawQuestion)
    const asksAlokRank =
      /\b(alokasi(?:nya)?|rkap(?:nya)?|pagu(?:nya)?)\b/.test(qRankLow) &&
      !/\b(realisasi|capaian|serapan)\b/.test(qRankLow)
    const asksVolumeRank =
      !/\b(capaian|serapan|persen|persentase|%)\b/.test(qRankLow) &&
      /\b(realisasi|alokasi(?:nya)?|rkap(?:nya)?|tonase|volume|terbesar|terbanyak|terkecil|tersedikit|gede)\b/.test(qRankLow)
    const isRankRegionAllowed = (wid: string, wname: string) => {
      if (wid.toUpperCase() === 'WIL018' || wname.trim().toUpperCase() === 'NASIONAL') return false
      if (!wid) return true
      const isSubScope = Boolean(matchedSector && isSubsidiSec(matchedSector.id, matchedSector.name))
      if (isSubScope && isRegionMasterInactive(wid, wname, qYear, qMonths, matchedSector?.name || 'Subsidi')) return false
      if (isSubScope && matchedProduct && !isRegionAllowedForSubsidiProduct(wid, wname, matchedProduct.id, qYear, qMonths)) return false
      const st = getRegionTransitionStatus(
        wid,
        wname,
        qYear,
        qMonths,
        matchedSector?.name,
        matchedProduct?.id,
        true,
      )
      return st.status === 'normal'
    }
    const provSorted = [...byProv.values()]
      .filter((w) => {
        if (!isRankRegionAllowed(w.id, w.name)) return false
        if (asksAlokRank) return w.alok > 0
        if (asksVolumeRank) return w.real > 0 || w.alok > 0
        return w.alok > 0
      })
      .sort((a, b) => {
        if (asksAlokRank) return isLowest ? a.alok - b.alok : b.alok - a.alok
        if (asksVolumeRank) return isLowest ? a.real - b.real : b.real - a.real
        const pa = a.alok > 0 ? a.real / a.alok : 0
        const pb = b.alok > 0 ? b.real / b.alok : 0
        return isLowest ? pa - pb : pb - pa
      })
      .slice(0, (() => {
        const mTop = qRankLow.match(/\b(?:top|urutin|urutkan|tampilkan)?\s*(\d{1,2})\s*(?:wilayah|provinsi|daerah|besar|terbesar|teratas|terendah|terkecil)?\b/)
        const nTop = mTop ? Number(mTop[1]) : 5
        return Number.isFinite(nTop) && nTop >= 1 && nTop <= 19 ? nTop : 5
      })())
      .map(
        (w, i) =>
          asksAlokRank
            ? `${i + 1}. **${toTitle(w.name)}:** ${fmt(w.alok)} ton`
            : `${i + 1}. **${toTitle(w.name)}:** ${fmt(w.real)} / ${fmt(w.alok)} ton (${fmtPct(
              w.alok > 0 ? (w.real / w.alok) * 100 : 0,
            )})`,
      )


    const rankingBullets: string[] = []
    if (isRanking && !matchedRegion) {
      if (showPerSectorProductCards && !asksAlokRank) {
        const bySecProdProv = new Map<
          string,
          {
            secName: string
            prodName: string
            alok: number
            provs: Map<string, { id: string; name: string; alok: number; real: number }>
          }
        >()
        for (const r of filteredSales) {
          const jenis = txt(r.JENIS_DATA).toUpperCase()
          const val = num(r.TONASE)
          const alok = jenis === 'ALOKASI' ? val : 0
          const real = jenis === 'REALISASI' ? val : 0
          const wid = txt(r.WILAYAH_ID)
          const isKorpRow = isKorp || (!wid && Boolean(txt(r.PASAR)))
          if (!wid && !isKorpRow) continue
          const secId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID)
          const secLabel = isKorpRow ? 'Korporasi' : sectorName(secId)
          const pid = txt(r.PRODUK_ID)
          const pLabel = productName(pid)
          const provKey = wid || txt(r.PASAR) || 'KORPORASI'
          const provLabel = wid ? regionName(wid) : txt(r.PASAR) || 'Korporasi'
          const spKey = `${secId}|${pid}`
          const entry = bySecProdProv.get(spKey) || {
            secName: secLabel,
            prodName: pLabel,
            alok: 0,
            provs: new Map(),
          }
          entry.alok += alok
          const pCur = entry.provs.get(provKey) || { id: wid, name: provLabel, alok: 0, real: 0 }
          pCur.alok += alok
          pCur.real += real
          entry.provs.set(provKey, pCur)
          bySecProdProv.set(spKey, entry)
        }
        const sortedGroups = [...bySecProdProv.values()].sort(
          (a, b) => sectorRankSales(a.secName) - sectorRankSales(b.secName) || b.alok - a.alok,
        )
        for (const grp of sortedGroups) {
          const topList = [...grp.provs.values()]
            .filter((w) => {
              if (!isRankRegionAllowed(w.id, w.name)) return false
              if (asksAlokRank) return w.alok > 0
              if (asksVolumeRank) return w.real > 0 || w.alok > 0
              return w.alok > 0
            })
            .sort((a, b) => {
              if (asksAlokRank) return isLowest ? a.alok - b.alok : b.alok - a.alok
              if (asksVolumeRank) return isLowest ? a.real - b.real : b.real - a.real
              const pa = a.alok > 0 ? a.real / a.alok : 0
              const pb = b.alok > 0 ? b.real / b.alok : 0
              return isLowest ? pa - pb : pb - pa
            })
            .slice(0, 5)
          if (topList.length === 0) continue
          rankingBullets.push(
            `**${toTitle(grp.secName)} — ${toTitle(grp.prodName)} (${isLowest ? 'Terendah' : 'Tertinggi'}):**`,
          )
          topList.forEach((w, i) => {
            const wPct = w.alok > 0 ? (w.real / w.alok) * 100 : 0
            rankingBullets.push(
              `  - ${i + 1}. **${toTitle(w.name)}:** ${fmt(w.real)} / ${fmt(w.alok)} ton (${fmtPct(wPct)})`,
            )
          })
        }
      } else {
        rankingBullets.push(...provSorted)
      }
    }


    const regionTransCheck = matchedRegion
      ? getRegionTransitionStatus(matchedRegion.id, matchedRegion.name, qYear, qMonths, matchedSector?.name, matchedProduct?.id, false)
      : null
    const isSisaAlokasiOnly = filteredSales.length > 0 && totalAlok === 0 && totalReal > 0


    if (asksRegionList && byProv.size > 0) {
      const allActiveProvs = [...byProv.values()]
        .filter((w) => w.alok > 0 || w.real > 0)
        .sort((a, b) => b.alok - a.alok || b.real - a.real)
      if (allActiveProvs.length > 0) {
        detailBullets.push(`**Daftar Wilayah Penyaluran (${allActiveProvs.length} wilayah):**`)
        for (const w of allActiveProvs) {
          const wPct = w.alok > 0 ? (w.real / w.alok) * 100 : 0
          detailBullets.push(`  - ${toTitle(w.name)}: Realisasi ${fmt(w.real)} / Alokasi ${fmt(w.alok)} ton (${fmtPct(wPct)})`)
        }
      }
    }
    if (matchedSector && isSubsidiSec(matchedSector.id, matchedSector.name) && byProv.size > 0) {
      const overSub = [...byProv.values()].filter((w) => w.alok > 0 && w.real > w.alok)
      if (overSub.length > 0) {
        detailBullets.push(
          `**Peringatan Over-Alokasi Subsidi:** ${overSub
            .slice(0, 3)
            .map((w) => `${toTitle(w.name)} (${fmtPct((w.real / w.alok) * 100)} · +${fmt(w.real - w.alok)} ton)`)
            .join(', ')} melampaui pagu alokasi pemerintah (kelebihannya tidak dibayar pemerintah).`,
        )
      }
    }
    if (regionTransCheck && regionTransCheck.reason && (filteredSales.length === 0 || regionTransCheck.status !== 'normal' || regionTransCheck.reason.includes('berubah di dalam rentang periode'))) {
      detailBullets.push(`**Status Re-Rayon Wilayah:** ${toTitle(matchedRegion!.name)} ${regionTransCheck.reason}.`)
    }
    if (isSisaAlokasiOnly) {
      detailBullets.push(`**Catatan Transisi:** Pada ${scopeLabel || qYear} tercatat penyaluran sisa alokasi sebesar ${fmt(totalReal)} ton (tanpa alokasi baru di bulan ini).`)
    }
    if (isNonSubsidiGroup && matchedRegion) {
      detailBullets.push(`**Catatan Cakupan Sektor:** Data per provinsi ${toTitle(matchedRegion.name)} hanya mencakup sektor Ritel; sektor Korporasi dicatat per pasar (Dalam Negeri / Ekspor), bukan per provinsi.`)
    }
    const allowSubRevisiSales = !matchedSector || isSubsidiSec(matchedSector.id, matchedSector.name)
    const salesRevisiNotes = allowSubRevisiSales
      ? scoredNotes.filter((n) => isReAlokasiKat(n.kategori))
      : []
    if (salesRevisiNotes.length > 0) {
      detailBullets.push(...formatReAlokasiBullets(salesRevisiNotes))
    } else if (allowSubRevisiSales && matchedRegion && matchedSector && matchedProduct) {
      detailBullets.push(...detectAllocationShiftBullets(filteredSales))
    }
    const actualProvRefs = [...byProv.values()].filter((w) => w.id).map((w) => ({ id: w.id, name: w.name }))
    if (actualProvRefs.length > 0 || matchedRegions.length > 0) {
      detailBullets.push(
        ...filterRelevantTransitions(
          regionTransitions,
          [qYear],
          matchedRegions.length > 0 ? matchedRegions : actualProvRefs,
          matchedSector,
        ),
      )
    }
    if (pendingClarifyHint) {
      detailBullets.push(pendingClarifyHint)
    }






    if (filteredSales.length === 0) {
      const missingMsg = buildMissingComboMessage(ctx, matchedRegion, matchedSector, matchedProduct, qYear)
      if (missingMsg) {
        return withCtx({
          headline: missingMsg.headline,
          bullets: [],
          sectorCards: undefined,
          notes: [],
          sources: [qYear ? `Penjualan ${qYear}` : 'Penjualan'],
          followUps: missingMsg.followUps,
        }, 0)
      }
    }

    const singleProdSuffix = !matchedProduct && prodList.length === 1 ? ` (${toTitle(prodList[0].name)})` : ''
    const headline =
      filteredSales.length > 0
        ? asksProductList
          ? `Produk ${matchedSector ? `${toTitle(matchedSector.name)} ` : ''}${matchedRegion ? `di ${toTitle(matchedRegion.name)} ` : ''}(${qYear}) berdasarkan data penyaluran: ${prodList.map((p) => toTitle(p.name)).join(', ')} (${prodList.length} produk):`
          : asksRegionList && byProv.size > 0
            ? `Wilayah penyaluran ${scopeLabel || qYear} berdasarkan data (${byProv.size} wilayah): ${[...byProv.values()].sort((a, b) => b.alok - a.alok).slice(0, 5).map((w) => toTitle(w.name)).join(', ')}${byProv.size > 5 ? ', dll.' : ''}:`
            : isRanking && !matchedRegion
              ? asksAlokRank
                ? `Peringkat ${isLowest ? 'Alokasi Terkecil' : 'Alokasi Terbesar'}${qYear ? ` ${qYear}` : ''}:`
                : `Peringkat ${asksVolumeRank ? (isLowest ? 'volume terkecil' : 'volume terbesar') : (isLowest ? 'capaian terendah' : 'capaian tertinggi')}${scopeLabel || qYear ? ` ${scopeLabel || qYear}` : ''}${showPerSectorProductCards ? ' (rincian per sektor & produk)' : ''}:`
              : showPerSectorProductCards
                ? `Rincian ${scopeLabel || `Alokasi & Realisasi ${qYear}`} per sektor & produk${matchedSector && !isSubsidiSec(matchedSector.id, matchedSector.name) && /\balokasi\b/i.test(rawQuestion) ? ` (Catatan: sektor ${toTitle(matchedSector.name)} menggunakan target RKAP, bukan Alokasi)` : ''}:${matchedRegion && matchedProduct ? ` Realisasi total ${fmt(totalReal)} ton.` : ''}`
                : isSisaAlokasiOnly
                  ? `${scopeLabel || `Penjualan ${qYear}`}${singleProdSuffix}: Realisasi penyaluran tercatat ${fmt(totalReal)} ton (penyaluran sisa alokasi).`
                  : `${scopeLabel || `Penjualan ${qYear}`}${singleProdSuffix}: ${matchedSector && !isSubsidiSec(matchedSector.id, matchedSector.name) ? 'RKAP' : 'Alokasi'} tercatat ${fmt(totalAlok)} ton dengan Realisasi ${fmt(totalReal)} ton (${fmtPct(pct)}).`
        : regionTransCheck && regionTransCheck.reason
          ? `Tidak ada data penyaluran untuk ${scopeLabel || qYear} karena ${toTitle(matchedRegion!.name)} ${regionTransCheck.reason}.`
          : `Belum terdapat angka penjualan/alokasi untuk ${scopeLabel || qYear}.`


    const baseFollowUps = [
      matchedRegion ? `Cek stok ${toTitle(matchedRegion.name)}` : 'Provinsi capaian terendah',
      matchedRegion ? `Distribusi ke ${toTitle(matchedRegion.name)}` : 'Cek stok di bawah safety',
    ]
    const mergedFollowUps = [...new Set([...clarifyFollowUps, ...baseFollowUps])].slice(0, 6)


    // Fallback otomatis ke Arsip Dokumen jika angka belum ada di tabel Penjualan/Alokasi (mis. Kepmentan 2027)
    if (filteredSales.length === 0 && !(regionTransCheck && regionTransCheck.reason) && Array.isArray(ctx.documents) && ctx.documents.length > 0) {
      const fbNorm = normalizeAiText(rawQuestion)
      const fbStop = new Set(['berapa', 'apa', 'ada', 'yang', 'yg', 'di', 'ke', 'dari', 'dan', 'atau', 'untuk', 'dengan', 'data', 'angka', 'cek', 'lihat', 'info', 'tolong', 'lur', 'ya', 'dong', 'total', 'penjualan'])
      const fbTokens = fbNorm.split(/\s+/).map((t) => t.trim()).filter((t) => t.length >= 2 && !fbStop.has(t))
      const fbMatches = ctx.documents
        .map((d) => {
          const titleN = normalizeAiText(d.title || '')
          const catN = normalizeAiText(d.category || '')
          const numN = normalizeAiText(d.doc_number || '')
          const perN = normalizeAiText(d.periode || '')
          const kwN = normalizeAiText(d.keywords || '')
          const sumN = normalizeAiText(d.summary_text || '')
          const extN = normalizeAiText(d.extracted_text || '')
          const fileN = normalizeAiText(d.file_name || '')
          const hay = `${titleN} ${catN} ${numN} ${perN} ${kwN} ${sumN} ${extN} ${fileN}`
          let score = 0
          if (qYear && hay.includes(String(qYear))) score += 5
          if (matchedRegion && hay.includes(normalizeAiText(matchedRegion.name))) score += 4
          for (const tok of fbTokens) {
            if (titleN.includes(tok) || catN.includes(tok) || perN.includes(tok)) score += 3
            if (kwN.includes(tok) || numN.includes(tok) || sumN.includes(tok)) score += 2
            if (extN.includes(tok)) score += 3
          }
          return { doc: d, score }
        })
        .filter((x) => x.score >= 5)
        .sort((a, b) => b.score - a.score)

      if (fbMatches.length > 0) {
        const topDoc = fbMatches[0].doc
        const wantsFbDetail =
          /\b(detail|detailnya|rinci|rincian|rincikan|jabarkan|lengkap|lengkapnya|semua provinsi|seluruh provinsi|38 provinsi|per provinsi)\b/.test(normalizeAiText(rawQuestion))
        const structuredTop = buildReadableDocAnswer(
          topDoc,
          rawQuestion,
          fbTokens,
          matchedRegion ? matchedRegion.name : '',
          wantsFbDetail,
        )
        if (structuredTop.hasStructured) {
          const isSulutSub = /sulawesi utara/i.test(rawQuestion) && /subsidi/i.test(rawQuestion)
          const firstTotalMetric = structuredTop.metrics?.[0]
          const firstLabelProv = firstTotalMetric ? firstTotalMetric.label.replace(/\s*·\s*Total$/i, '') : ''
          const detailBreakdown = (structuredTop.bullets[0] || '')
            .replace(/^\*\*[^*]+\*\*\s*—\s*/, '')
            .replace(/\*\*/g, '')
            .replace(/\s*·\s*Total:[^·]+$/i, '')
            .trim()
          const headlineFb = isSulutSub && firstTotalMetric
            ? `${firstLabelProv} berada di luar cakupan penugasan Subsidi untuk periode ini. Sebagai referensi, jatah nasional berdasarkan ${topDoc.title.replace(/^Surat Penyampaian\s+/i, '')} tercatat sebesar ${firstTotalMetric.value}${detailBreakdown ? ` (${detailBreakdown})` : ''}.`
            : wantsFbDetail
              ? `Rincian lengkap **${topDoc.title}** (${qYear || scopeLabel || 'Arsip Dokumen'}):`
              : `Ini ringkasan **${topDoc.title}** (${qYear || scopeLabel || 'Arsip Dokumen'}):`
          const fbReply = withCtx({
            headline: headlineFb,
            metrics: structuredTop.metrics,
            bullets: [
              ...structuredTop.bullets,
              ...(isSulutSub ? [] : ['Catatan: angka ini bersumber dari Arsip Dokumen karena belum tercatat pada tabel Penjualan.']),
            ],
            documents: [{
              id: topDoc.id,
              title: topDoc.title,
              file_name: topDoc.file_name,
              mime_type: topDoc.mime_type,
            }],
            sources: ['Arsip Dokumen', `Penjualan ${qYear}`],
            followUps: wantsFbDetail
              ? ['Alokasi Sumatera Selatan 2027', 'Alokasi Jawa Timur 2027']
              : ['Rincikan semua provinsi', 'Alokasi Sumatera Selatan 2027', 'Alokasi Jawa Timur 2027'],
          }, 0, 0)
          return {
            ...fbReply,
            resolvedContext: {
              ...(fbReply.resolvedContext || {}),
              lastDocId: topDoc.id,
            },
          }
        }

        const docBullets = fbMatches.slice(0, 4).flatMap(({ doc: d }) =>
          buildReadableDocAnswer(d, rawQuestion, fbTokens, matchedRegion ? matchedRegion.name : '').bullets,
        )
        docBullets.push('Angka belum tersedia di tabel Penjualan dashboard.')
        return withCtx({
          headline: `Belum terdapat angka di tabel Penjualan untuk ${scopeLabel || qYear}, tetapi ditemukan ${fbMatches.length} dokumen relevan di Arsip Dokumen:`,
          metrics: [
            { label: 'Dokumen Relevan', value: `${fbMatches.length}` },
            { label: 'Periode Dicari', value: `${qYear || '-'}` },
          ],
          bullets: docBullets,
          documents: fbMatches.slice(0, 4).map(({ doc: d }) => ({
            id: d.id,
            title: d.title,
            file_name: d.file_name,
            mime_type: d.mime_type,
          })),
          sources: ['Arsip Dokumen', `Penjualan ${qYear}`],
          followUps: ['Daftar semua dokumen', `Cari dokumen ${qYear || 'SK Alokasi'}`],
        }, 0, 0)
      }
    }

    const salesTargetLbl = matchedSector ? (isSubsidiSec(matchedSector.id, matchedSector.name) ? 'Alokasi' : 'RKAP') : 'Alokasi'
    const isCompactAlokDetail =
      filteredSales.length > 0 &&
      !isRanking &&
      !asksProductList &&
      !asksRegionList &&
      Boolean(matchedRegion && matchedSector)
    if (isCompactAlokDetail && matchedRegion && matchedSector) {
      const prodBadge = matchedProduct
        ? ` (${toTitle(matchedProduct.name)})`
        : prodList.length === 1
          ? ` (${toTitle(prodList[0].name)})`
          : ''
      const cardHeadline = isSisaAlokasiOnly
        ? `${toTitle(matchedSector.name)} · ${toTitle(matchedRegion.name)} · ${qYear}${prodBadge}: Realisasi penyaluran tercatat ${fmt(totalReal)} ton (penyaluran sisa alokasi).`
        : `${toTitle(matchedSector.name)} · ${toTitle(matchedRegion.name)} · ${qYear}${prodBadge}: ${salesTargetLbl} tercatat ${fmt(totalAlok)} ton dengan Realisasi ${fmt(totalReal)} ton (${fmtPct(pct)}).`
      const revisiBullets: string[] = formatReAlokasiBullets(salesRevisiNotes)
      const nonRevisiNotes = scoredNotes.filter((n) => !isReAlokasiKat(n.kategori))
      return withCtx({
        headline: cardHeadline,
        metrics: [
          { label: salesTargetLbl, value: `${fmt(totalAlok)} ton` },
          { label: 'Realisasi', value: `${fmt(totalReal)} ton` },
          sisa < 0
            ? { label: 'Kelebihan', value: `+${fmt(Math.abs(sisa))} ton` }
            : { label: `Sisa ${salesTargetLbl}`, value: `${fmt(sisa)} ton` },
          { label: 'Capaian', value: isSisaAlokasiOnly ? 'Sisa Alokasi' : fmtPct(pct) },
        ],
        sectorCards: undefined,
        bullets: revisiBullets,
        notes: salesRevisiNotes.length > 0 ? [] : nonRevisiNotes,
        sources: [qYear ? `Penjualan ${qYear}` : 'Penjualan'],
        followUps: baseFollowUps,
      }, filteredSales.length, salesRevisiNotes.length)
    }
    return withCtx({
      headline,
      metrics:
        filteredSales.length > 0 && !showPerSectorProductCards && !(isRanking && !matchedRegion && asksAlokRank)
          ? [
            { label: salesTargetLbl, value: `${fmt(totalAlok)} ton` },
            { label: 'Realisasi', value: `${fmt(totalReal)} ton` },
            sisa < 0
              ? { label: 'Kelebihan', value: `+${fmt(Math.abs(sisa))} ton` }
              : { label: `Sisa ${salesTargetLbl}`, value: `${fmt(sisa)} ton` },
            { label: 'Capaian', value: isSisaAlokasiOnly ? 'Sisa Alokasi' : fmtPct(pct) },
          ]
          : undefined,
      sectorCards: isRanking && !matchedRegion && asksAlokRank ? undefined : salesSectorCards,
      bullets: isRanking && !matchedRegion ? rankingBullets : detailBullets,
      notes: (() => {
        if (isRanking && !matchedRegion && asksAlokRank) return []
        const hasReRayonBullet = !(isRanking && !matchedRegion) && detailBullets.some((b) => b.includes('Re-Rayon'))
        return scoredNotes.filter(
          (n) => !(salesRevisiNotes.length > 0 && isReAlokasiKat(n.kategori)) && !(hasReRayonBullet && isReRayonKat(n.kategori)),
        )
      })(),
      sources: (() => {
        const hasReRayonBullet = !(isRanking && !matchedRegion) && detailBullets.some((b) => b.includes('Re-Rayon'))
        const visibleNotesCount = scoredNotes.filter(
          (n) => !(salesRevisiNotes.length > 0 && isReAlokasiKat(n.kategori)) && !(hasReRayonBullet && isReRayonKat(n.kategori)),
        ).length
        return [
          `${isKorp ? 'Korporasi' : 'Penjualan'} ${qYear}`,
          ...(includeKorpInGeneral && salesSectorCards?.some((sc) => sc.sector === 'Korporasi') ? [`Korporasi ${qYear}`] : []),
          ...(visibleNotesCount ? [`${visibleNotesCount} Catatan Informasi`] : []),
        ]
      })(),
      followUps: mergedFollowUps,
    }, filteredSales.length, filteredSales.filter((r) => num(r.TONASE) > 0).length)
  }


  if (scoredNotes.length > 0) {
    return withCtx({
      headline: `Ditemukan ${scoredNotes.length} catatan di Informasi yang relevan dengan pertanyaan Anda:`,
      notes: scoredNotes,
      sources: ['Catatan Informasi'],
      followUps: ['Berapa alokasi subsidi Sumatera Barat?', 'Cek stok di bawah safety', 'Ringkasan distribusi truk dan kapal'],
    }, 0)
  }


  if (qMonths !== null || yearsMentioned.length > 0) {
    const pLabel = monthLabel ? (/\b20\d{2}\b/.test(monthLabel) ? monthLabel : `${monthLabel} ${qYear}`) : qYear
    const matchP = (r: DataRecord) => period.matchesPeriod(r.PERIODE)
    const bySecProdP = new Map<string, { sectorName: string; prodName: string; alok: number; real: number }>()
    const matchedSalesPeriodRows = [...salesData, ...korporasiData].filter(matchP)
    for (const r of matchedSalesPeriodRows) {
      if (!matchP(r)) continue
      const wid = txt(r.WILAYAH_ID)
      const isKorpRow = !wid && Boolean(txt(r.PASAR))
      const secId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID) || 'KORPORASI'
      const secNm = isKorpRow || secId === 'KORPORASI' ? 'Korporasi' : sectorName(secId)
      const pid = txt(r.PRODUK_ID)
      const cur = bySecProdP.get(`${secId}|${pid}`) || { sectorName: secNm, prodName: productName(pid), alok: 0, real: 0 }
      const j = txt(r.JENIS_DATA).toUpperCase()
      if (j === 'ALOKASI') cur.alok += num(r.TONASE)
      else if (j === 'REALISASI') cur.real += num(r.TONASE)
      bySecProdP.set(`${secId}|${pid}`, cur)
    }
    const P_ORDER = ['subsidi', 'ritel', 'korporasi']
    const pRank = (name: string) => {
      const idx = P_ORDER.indexOf(name.trim().toLowerCase())
      return idx >= 0 ? idx : 99
    }
    const pSecMap = new Map<string, Array<{ sectorName: string; prodName: string; alok: number; real: number }>>()
    for (const sp of bySecProdP.values()) {
      if (sp.alok === 0 && sp.real === 0) continue
      const lbl = toTitle(sp.sectorName)
      const arr = pSecMap.get(lbl) || []
      arr.push(sp)
      pSecMap.set(lbl, arr)
    }
    const pSectorCards = [...pSecMap.entries()]
      .sort(([a], [b]) => pRank(a) - pRank(b) || a.localeCompare(b))
      .map(([secLabel, items]) => ({
        sector: secLabel,
        products: items
          .sort((a, b) => b.alok - a.alok || b.real - a.real)
          .map((sp) => {
            const pSisa = sp.alok - sp.real
            const pPct = sp.alok > 0 ? (sp.real / sp.alok) * 100 : 0
            return {
              name: toTitle(sp.prodName),
              metrics: [
                { label: isSubsidiSec('', secLabel) ? 'Alokasi' : 'RKAP', value: `${fmt(sp.alok)} ton` },
                { label: 'Realisasi', value: `${fmt(sp.real)} ton` },
                pSisa < 0
                  ? { label: 'Kelebihan', value: `+${fmt(Math.abs(pSisa))} ton` }
                  : { label: isSubsidiSec('', secLabel) ? 'Sisa Alokasi' : 'Sisa RKAP', value: `${fmt(pSisa)} ton` },
                { label: 'Capaian', value: sp.alok === 0 && sp.real > 0 ? 'Sisa Alokasi' : fmtPct(pPct) },
              ],
            }
          }),
      }))
    const pStockSnap = analyzeStockSnapshot(stockData, {
      period,
      matchedRegionIds: new Set<string>(),
      matchedProductIds: new Set<string>(),
      regionName,
    })
    const pDistRows = distribusiData.filter(matchP)
    const pDist = pDistRows.reduce((s, r) => s + num(r.TONASE), 0)
    return withCtx({
      headline: `Ringkasan Periode ${pLabel} (rincian per sektor & produk):`,
      sectorCards: pSectorCards.length > 0 ? pSectorCards : undefined,
      bullets: [
        `**Stok (${pStockSnap.latestYm ? fmtPeriod(pStockSnap.latestYm) : pLabel}):** Aktual ${fmt(pStockSnap.aktual)} ton vs Safety ${fmt(pStockSnap.safety)} ton.`,
        `**Distribusi:** Total tercatat ${fmt(pDist)} ton.`,
      ],
      notes: scoredNotes,
      sources: [`Ringkasan ${pLabel}`],
      followUps: [`Data apa yang belum tercatat ${pLabel}?`, 'Saran agar realisasi tercapai'],
    }, matchedSalesPeriodRows.length + pStockSnap.matchedRows + pDistRows.length)
  }


  return {
    headline: OUT_OF_SCOPE_MESSAGE,
    bullets: [],
    sectorCards: undefined,
    notes: [],
    sources: ['BISAin Aja · Asisten'],
    followUps: ['Alokasi', 'Realisasi', 'Stok', 'Distribusi'],
    resolvedContext: {},
    debug: {
      intent: 'fallback',
      isRanking: false,
      isLowest: false,
      matchedProducts: [],
      matchedRegions: [],
      year: qYear,
    },
    confidence: {
      score: 0.1,
      level: 'rendah',
      reasons: [],
    },
  }
}

export function answerLocalAi(rawQuestionInput: string, ctxInput: LocalAiContext): LocalAiReply {
  const reply = answerLocalAiCore(rawQuestionInput, ctxInput)
  // Jangan ubah kalimat klarifikasi/ambigu atau pesan wilayah tidak ditemukan
  const isQuestionPrompt =
    reply.headline.trim().endsWith('?') ||
    /^maksudnya\b/i.test(reply.headline.trim()) ||
    reply.headline.includes('tidak tersedia dalam daftar wilayah PSP saat ini') ||
    Boolean((reply as { clarification?: unknown }).clarification)
  // Pertahankan baris Harga Global agar filter produk/pasar tetap presisi tanpa tambahan baris generik
  const isHargaGlobalReply = Boolean(
    reply.sources?.some((s) => /harga global/i.test(s)),
  )
  if (isQuestionPrompt || isHargaGlobalReply) return reply

  // Mode penjelasan formal: susun kalimat jelas tanpa kartu "[Subsidi] • ..." dan tanpa "Persempit Jawaban / Kesimpulan / Saran"
  const wantsExplanationStyle = /\b(jelasin|jelaskan|bahasa\s+(?:yang\s+)?gampang|mudah\s+dipahami|kayak\s+ngobrol|gaya\s+ngobrol|santai|awam|simpel|simple)\b/i.test(
    rawQuestionInput,
  )
  const hasExplainableData = (reply.metrics?.length || 0) > 0 || (reply.sectorCards?.length || 0) > 0
  if (wantsExplanationStyle && hasExplainableData) {
    const regNameRaw = reply.resolvedContext?.regionId
      ? String(ctxInput.regions.find((r) => String(r.WILAYAH_ID ?? '').trim() === reply.resolvedContext?.regionId)?.NAMA_WILAYAH ?? '').trim()
      : ''
    const regLabel = regNameRaw ? toTitle(regNameRaw) : ''
    const explainBullets: string[] = []
    const alokM = reply.metrics?.find((m) => /alokasi|rkap/i.test(m.label))
    const realM = reply.metrics?.find((m) => /realisasi/i.test(m.label))
    const pctM = reply.metrics?.find((m) => /capaian|serapan|%/i.test(m.label))

    if (alokM || realM || pctM) {
      const parts: string[] = []
      if (alokM) parts.push(`${alokM.label.toLowerCase()} sebesar ${alokM.value}`)
      if (realM) parts.push(`realisasi sebesar ${realM.value}`)
      if (pctM) parts.push(`dengan tingkat capaian ${pctM.value}`)
      explainBullets.push(
        `${regLabel ? `Untuk ${regLabel}, ` : ''}${parts.join(', ')}.`.replace(/,\s+dengan/, ' dengan'),
      )
    } else if (reply.sectorCards && reply.sectorCards.length > 0) {
      for (const sc of reply.sectorCards) {
        const prodDescs = sc.products.map((pr) => {
          const pAlok = pr.metrics.find((m) => /alokasi|rkap/i.test(m.label))
          const pReal = pr.metrics.find((m) => /realisasi/i.test(m.label))
          const pPct = pr.metrics.find((m) => /capaian|serapan|%/i.test(m.label))
          const bits: string[] = []
          if (pAlok) bits.push(`${pAlok.label.toLowerCase()} ${pAlok.value}`)
          if (pReal) bits.push(`realisasi ${pReal.value}`)
          if (pPct) bits.push(`capaian ${pPct.value}`)
          return `${pr.name} mencatat ${bits.join(', ')}`
        })
        explainBullets.push(`Pada sektor ${sc.sector}, ${prodDescs.join('; ')}.`)
      }
    }
    const srcLines = (reply.bullets || []).filter((b) => /^\s*sumber\s*:/i.test(b))
    explainBullets.push(...srcLines)
    const opener = regLabel
      ? `Berikut penjelasan alokasi dan realisasi ${regLabel}:`
      : `Berikut penjelasan berdasarkan data yang tersedia:`
    return {
      ...reply,
      headline: opener,
      sectorCards: undefined,
      bullets: explainBullets,
    }
  }

  // Bersihkan kata teknis terlarang tanpa menambahkan Kesimpulan/Saran template generik
  const cleanedBullets = (reply.bullets || []).filter((b) => !/^\s*\*\*?catatan data:/i.test(b))
  const polished = polishReplyTone(reply.headline, cleanedBullets)
  return {
    ...reply,
    headline: polished.headline,
    bullets: polished.bullets,
  }
}

export {
  isVoiceSupported,
  startVoiceRecognition,
  formatChatLogAsText,
  formatChatLogAsJson,
  downloadChatLog,
  getChatAuditLog,
  appendChatAuditEntry,
  updateChatAuditFeedback,
  clearChatAuditLog,
  deduplicateAndSortAuditLogs,
  formatAuditLogAsText,
  formatAuditLogAsJson,
  downloadChatAuditLog,
  type DeduplicatedAuditGroup,
} from './local-ai/voiceAndLogs'