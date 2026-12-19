import { saveAiChatLog, type DataRecord } from './api'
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
  type LocalAiMessage,
  type LocalAiAuditEntry,
  type LocalAiContext,
} from './local-ai'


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
  'urea', 'wilayah', 'yang', 'ammonia', 'alokasi', 'kecil', 'besar', 'naik', 'turun', 'beda',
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

  // 2. Token-level slang/dictionary + Levenshtein fuzzy (<= 2 for len >= 5, <= 1 for len 4)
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

    const maxDist = part.length >= 5 ? 2 : 1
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

export function answerLocalAi(rawQuestionInput: string, ctx: LocalAiContext): LocalAiReply {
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
  const isSubsidiSec = (secId: string, secNameStr?: string) => {
    const idClean = txt(secId).toUpperCase()
    const nmClean = normalizeAiText(secNameStr || sectorName(secId))
    return idClean === 'SEC001' || (nmClean.includes('subsidi') && !nmClean.includes('non'))
  }


  const detectAllocationShiftBullets = (rows: DataRecord[]): string[] => {
    const groups = new Map<string, { secLabel: string; prodLabel: string; hasProd: boolean; byYm: Map<string, number> }>()
    for (const r of rows) {
      if (txt(r.JENIS_DATA).toUpperCase() !== 'ALOKASI') continue
      const p = txt(r.PERIODE).slice(0, 7)
      if (!/^\d{4}-\d{2}$/.test(p)) continue
      const wid = txt(r.WILAYAH_ID)
      const isKorpRow = !wid && Boolean(txt(r.PASAR))
      const secId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID) || 'SEC001'
      const secLabel = isKorpRow ? 'Korporasi' : toTitle(sectorName(secId))
      const pid = txt(r.PRODUK_ID)
      const hasProd = Boolean(pid)
      const prodLabel = hasProd ? toTitle(productName(pid)) : ''
      const gKey = `${secId}|${pid || '__AGG__'}`
      const grp = groups.get(gKey) || { secLabel, prodLabel, hasProd, byYm: new Map() }
      grp.byYm.set(p, (grp.byYm.get(p) || 0) + num(r.TONASE))
      groups.set(gKey, grp)
    }
    const shifts: string[] = []
    for (const grp of groups.values()) {
      const sorted = [...grp.byYm.entries()].sort(([a], [b]) => a.localeCompare(b))
      if (sorted.length < 3) continue
      for (let i = 2; i < sorted.length; i++) {
        const [ym, val] = sorted[i]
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
      .replace(/Data untuk kombinasi filter ini belum tersedia di memori dashboard; pastikan periode\/wilayah sudah diinput atau pilih saran di bawah\./gi, 'Data untuk kombinasi filter ini belum tercatat pada periode tersebut.')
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


  const extractRelevantDocChunks = (
    rawText: string | undefined,
    queryTokens: string[],
    focusRegionName = '',
    maxChunks = 3,
  ): string[] => {
    if (!rawText) return []
    // Normalisasi spasi tanpa mengubah angka asli
    const lines = rawText
      .replace(/\r\n/g, '\n')
      .split(/\n+/)
      .map((l) => l.replace(/[ \t]+/g, ' ').trim())
      .filter((l) => l.length >= 4)
    if (lines.length === 0) return []

    // Bangun chunk 1-3 baris sambil mempertahankan penanda [Halaman N] agar sumber halaman jelas
    const chunks: string[] = []
    let currentPage = ''
    let buf = ''
    const flushBuf = () => {
      if (!buf) return
      chunks.push(currentPage ? `[${currentPage}] ${buf}` : buf)
      buf = ''
    }
    for (const line of lines) {
      const pageMatch = /^\[Halaman\s+(\d+)\]$/i.exec(line)
      if (pageMatch) {
        flushBuf()
        currentPage = `Hal. ${pageMatch[1]}`
        continue
      }
      if (!buf) {
        buf = line
      } else if (buf.length + 1 + line.length <= 280) {
        buf = `${buf} | ${line}`
      } else {
        flushBuf()
        buf = line
      }
      if (buf.length >= 240) flushBuf()
    }
    flushBuf()

    const regionNorm = focusRegionName ? normalizeAiText(focusRegionName) : ''
    const scored = chunks
      .map((chunk, idx) => {
        const cn = normalizeAiText(chunk)
        let score = 0
        const hasExactRegion = Boolean(regionNorm && cn.includes(regionNorm))
        if (hasExactRegion) score += 30
        for (const tok of queryTokens) {
          if (tok.length >= 2 && cn.includes(tok)) {
            const isGeneric = /^(alokasi|kepmentan|permentan|skep|selindo|202\d|tahun|anggaran|berapa|apa|dasar|hukum|ketentuan)$/.test(tok)
            score += isGeneric ? 2 : (tok.length >= 4 ? 7 : 3)
          }
        }
        if (score > 0) {
          if (/\d[\d.,]{1,}/.test(chunk)) score += 3
          if (/\b(ton|kg|urea|npk|alokasi|realokasi|subsidi|pasal|dasar|ketentuan|kepmentan|provinsi)\b/.test(cn)) {
            score += 2
          }
        }
        return { chunk, score, idx }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.idx - b.idx)

    const picked: string[] = []
    const seen = new Set<string>()
    for (const item of scored) {
      const clipped = item.chunk.length > 260 ? `${item.chunk.slice(0, 260)}…` : item.chunk
      const key = clipped.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      picked.push(clipped)
      if (picked.length >= maxChunks) break
    }
    return picked
  }

  interface ParsedAllocationRow {
    provinsi: string
    urea: string
    npk: string
    khusus: string
    organik: string
    za: string
    total: string
    totalNum: number
    isGrandTotal: boolean
  }

  const parseIndoNumLocal = (raw: string): number => {
    const t = String(raw || '').trim()
    if (!t || t === '-' || t === '–') return 0
    const n = Number(t.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.'))
    return Number.isFinite(n) ? n : 0
  }

  const parseFlattenedAllocationRows = (rawText: string | undefined): ParsedAllocationRow[] => {
    if (!rawText) return []
    const rows: ParsedAllocationRow[] = []
    const seen = new Set<string>()
    const lines = rawText.replace(/\r\n/g, '\n').split(/\n+/)
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || !line.includes('|')) continue
      // Format flattened: "SUMATERA SELATAN | UREA 142.552 | NPK 214.153 | ... | TOTAL 366.752"
      if (!/\bUREA\s+[\d.,-]+/i.test(line) || !/\bTOTAL\s+[\d.,-]+/i.test(line)) continue
      const segs = line.split('|').map((s) => s.trim()).filter(Boolean)
      if (segs.length < 3) continue
      const prov = segs[0].replace(/^\d+\s*/, '').replace(/\s+/g, ' ').trim().toUpperCase()
      if (!prov || prov.length < 3) continue
      if (seen.has(prov)) continue
      const pick = (re: RegExp): string => {
        for (const s of segs.slice(1)) {
          const m = re.exec(s)
          if (m) return m[1].trim()
        }
        return '-'
      }
      const urea = pick(/^UREA\s+(.+)$/i)
      const npk = pick(/^NPK\s+(.+)$/i)
      const khusus = pick(/^NPK\s+FORMULA\s+KHUSUS\s+(.+)$/i)
      const organik = pick(/^ORGANIK\s+(.+)$/i)
      const za = pick(/^ZA\s+(.+)$/i)
      const total = pick(/^TOTAL\s+(.+)$/i)
      seen.add(prov)
      rows.push({
        provinsi: prov,
        urea,
        npk,
        khusus,
        organik,
        za,
        total,
        totalNum: parseIndoNumLocal(total),
        isGrandTotal: /\b(JUMLAH|GRAND TOTAL|TOTAL KESELURUHAN)\b/i.test(prov),
      })
    }
    return rows
  }

  const formatAllocationRowBullet = (r: ParsedAllocationRow): string => {
    const label = r.isGrandTotal ? 'Total Nasional' : toTitle(r.provinsi)
    const parts = [
      `Urea: **${r.urea}** ton`,
      `NPK: **${r.npk}** ton`,
      ...(r.khusus !== '-' ? [`NPK Formula Khusus: **${r.khusus}** ton`] : []),
      `Organik: **${r.organik}** ton`,
      ...(r.za !== '-' ? [`ZA: **${r.za}** ton`] : []),
      `Total: **${r.total}** ton`,
    ]
    return `**${label}** — ${parts.join(' · ')}`
  }

  const buildReadableDocAnswer = (
    doc: {
      title: string
      category?: string
      doc_number?: string
      periode?: string
      file_name?: string
      summary_text?: string
      extracted_text?: string
      extract_status?: string
      extract_error?: string
      extracted_chars?: number
    },
    queryText: string,
    queryTokens: string[],
    focusRegionName = '',
    detailMode = false,
  ): {
    metrics?: Array<{ label: string; value: string }>
    bullets: string[]
    hasStructured: boolean
  } => {
    const allocRows = parseFlattenedAllocationRows(doc.extracted_text)
    if (allocRows.length >= 3) {
      const qNorm = normalizeAiText(queryText)
      const regNorm = focusRegionName ? normalizeAiText(focusRegionName) : ''
      const matchedProvRows = allocRows.filter((r) => {
        if (r.isGrandTotal) return false
        const pn = normalizeAiText(r.provinsi)
        return (regNorm && pn.includes(regNorm)) || (pn.length >= 4 && qNorm.includes(pn))
      })
      const grandRow = allocRows.find((r) => r.isGrandTotal)
      const docMeta = [
        doc.doc_number ? `No: ${doc.doc_number}` : '',
        doc.periode ? `Periode: ${doc.periode}` : '',
        doc.file_name ? `Berkas: ${doc.file_name}` : '',
      ].filter(Boolean).join(' · ')

      if (matchedProvRows.length > 0) {
        const first = matchedProvRows[0]
        const bullets = matchedProvRows.map(formatAllocationRowBullet)
        if (grandRow && /\b(total nasional|nasional|seluruh indonesia|keseluruhan)\b/.test(qNorm)) {
          bullets.push(formatAllocationRowBullet(grandRow))
        }
        bullets.push(`Sumber dokumen: **${doc.title}**${docMeta ? ` (${docMeta})` : ''}.`)
        return {
          hasStructured: true,
          metrics: [
            { label: `${toTitle(first.provinsi)} · Total`, value: `${first.total} ton` },
            { label: 'Urea', value: `${first.urea} ton` },
            { label: 'NPK', value: `${first.npk} ton` },
            { label: 'Organik', value: `${first.organik} ton` },
          ],
          bullets,
        }
      }

      // Pertanyaan umum tanpa menyebut provinsi spesifik -> ringkas dulu, detail semua provinsi hanya saat diminta
      const provOnly = allocRows.filter((r) => !r.isGrandTotal).sort((a, b) => b.totalNum - a.totalNum)
      const top3 = provOnly.slice(0, 3)
      const bullets: string[] = []
      if (detailMode) {
        if (grandRow) bullets.push(formatAllocationRowBullet(grandRow))
        provOnly.forEach((r) => bullets.push(formatAllocationRowBullet(r)))
        if (docMeta) bullets.push(`Sumber: **${doc.title}** (${docMeta}).`)
      } else {
        if (grandRow) {
          bullets.push(`Total alokasi nasional mencapai **${grandRow.total} ton** untuk **${provOnly.length} provinsi** (terbanyak NPK **${grandRow.npk} ton** dan Urea **${grandRow.urea} ton**).`)
        }
        if (top3.length > 0) {
          bullets.push(`Tiga provinsi terbesar: ${top3.map((r) => `**${toTitle(r.provinsi)}** (${r.total} ton)`).join(', ')}.`)
        }
        if (docMeta) bullets.push(`Info berkas: ${docMeta}.`)
        bullets.push('Kalau mau saya jabarkan semua provinsi atau tanya satu provinsi tertentu, tinggal bilang **"rincikan"** ya.')
      }
      return {
        hasStructured: true,
        metrics: grandRow
          ? [
            { label: 'Total Nasional', value: `${grandRow.total} ton` },
            { label: 'Urea', value: `${grandRow.urea} ton` },
            { label: 'NPK', value: `${grandRow.npk} ton` },
            { label: 'Organik', value: `${grandRow.organik} ton` },
          ]
          : undefined,
        bullets,
      }
    }

    // Fallback untuk dokumen teks/naratif biasa (bersihkan baris pipa mentah & penanda halaman)
    const parts: string[] = [`**${doc.title}** (${doc.category || 'Umum'})`]
    const meta = [
      doc.doc_number ? `No: ${doc.doc_number}` : '',
      doc.periode ? `Periode: ${doc.periode}` : '',
      doc.file_name ? `Berkas: ${doc.file_name}` : '',
    ].filter(Boolean)
    if (meta.length) parts.push(meta.join(' · '))

    const linePreservedText = String(doc.extracted_text || '')
      .replace(/\r\n/g, '\n')
      .replace(/^===\s*HALAMAN\s+\d+\s*===$/gim, '')
      .replace(/^\s*\d+\s*\|[^\n]*$/gm, '')
      .split('\n')
      .map((line) => line.replace(/\s*\|\s*/g, ' ').replace(/[ \t]+/g, ' ').trim())
      .filter((line) => line.length > 0)
      .join('\n')

    const cleanedText = linePreservedText.replace(/\s+/g, ' ').trim()

    const cleanSummary = String(doc.summary_text || '').replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim()

    // Lompat langsung ke "Pasal N" jika user menyebut nomor pasal tertentu
    const pasalMatch = /\bpasal\s+(\d+[a-z]?)\b/i.exec(queryText)
    if (pasalMatch && linePreservedText) {
      const targetNum = pasalMatch[1]
      const targetBase = parseInt(targetNum, 10)
      const pasalHeadingRe = new RegExp(`(?:^|\\n)\\s*Pasal\\s+${targetNum}\\b`, 'i')
      const pasalInlineRe = new RegExp(`\\bPasal\\s+${targetNum}\\b`, 'i')
      const hit = pasalHeadingRe.exec(linePreservedText) || pasalInlineRe.exec(linePreservedText)
      if (hit) {
        const start = hit.index + (hit[0].startsWith('\n') ? 1 : 0)
        const after = linePreservedText.slice(start + hit[0].trim().length)
        // Cari heading Pasal berikutnya (hindari salah potong di referensi silang seperti "dalam Pasal 4")
        const nextHeadingRe = /(?:^|\n)\s*Pasal\s+\d+[a-z]?\b/i
        const nextHeadingHit = nextHeadingRe.exec(after)
        const nextSeqHit = !Number.isNaN(targetBase)
          ? new RegExp(`(?<!\\b(?:dalam|pada|di|sebagaimana|ketentuan)\\s)\\bPasal\\s+${targetBase + 1}\\b`, 'i').exec(after)
          : null
        const cutIndex = nextHeadingHit
          ? nextHeadingHit.index
          : nextSeqHit
            ? nextSeqHit.index
            : -1
        const rawSlice = cutIndex >= 0
          ? after.slice(0, Math.min(cutIndex, 900))
          : after.slice(0, 900)
        const fullSlice = `${linePreservedText.slice(start, start + hit[0].trim().length)}${rawSlice}`
          .replace(/\s+/g, ' ')
          .trim()
        const isTruncated = cutIndex > 900 || (cutIndex < 0 && after.length > 900)
        return {
          hasStructured: false,
          bullets: [
            parts.join(' — '),
            `${fullSlice}${isTruncated ? '…' : ''}`,
          ],
        }
      }
    }

    // Jika user menanyakan topik spesifik di dalam dokumen (di luar judul/nomor/tahun), langsung ambil bagian yang cocok
    const metaTokensSet = new Set(
      normalizeAiText(`${doc.title || ''} ${doc.category || ''} ${doc.doc_number || ''} ${doc.periode || ''} ${doc.file_name || ''}`)
        .split(/\s+/)
        .filter(Boolean),
    )
    const genericDocWords = new Set(['peraturan', 'aturan', 'regulasi', 'pasal', 'definisi', 'maksud', 'ketentuan', 'poin', 'bagian', 'undang'])
    const topicTokens = queryTokens.filter((t) => t.length >= 3 && !metaTokensSet.has(t) && !genericDocWords.has(t))
    if (!detailMode && topicTokens.length > 0 && cleanedText) {
      const topicExcerpts = extractRelevantDocChunks(linePreservedText, topicTokens, focusRegionName, 3)
      if (topicExcerpts.length > 0) {
        const bullets: string[] = [parts.join(' — ')]
        topicExcerpts.forEach((ex) => {
          const cleanEx = ex.replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim()
          if (cleanEx) bullets.push(cleanEx)
        })
        return { hasStructured: false, bullets }
      }
    }

    if (!detailMode) {
      const bullets: string[] = [parts.join(' — ')]
      if (cleanSummary) {
        bullets.push(cleanSummary.length > 320 ? `${cleanSummary.slice(0, 320)}…` : cleanSummary)
      } else if (cleanedText) {
        const snippet = cleanedText.length > 320 ? `${cleanedText.slice(0, 320).replace(/\s+\S*$/, '')}…` : cleanedText
        bullets.push(snippet)
      } else {
        const stNote = describeDocExtractStatus(doc)
        if (stNote) bullets.push(stNote)
      }
      if (cleanedText.length > 320) {
        bullets.push('Kalau mau saya tampilkan bagian atau pasal lainnya, tinggal bilang **"rincikan"** atau sebut topik/nomor pasalnya (mis. **"pasal 5"**) ya.')
      }
      return { hasStructured: false, bullets }
    }

    const bullets: string[] = [parts.join(' — ')]
    if (cleanSummary) {
      bullets.push(`Ringkasan: ${cleanSummary}`)
    }
    const rawKeywords = queryTokens.length > 0 ? queryTokens : []
    const excerpts = rawKeywords.length > 0
      ? extractRelevantDocChunks(linePreservedText, rawKeywords, focusRegionName, 5)
      : []
    if (excerpts.length > 0) {
      excerpts.forEach((ex) => {
        const cleanEx = ex.replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim()
        if (cleanEx) bullets.push(cleanEx)
      })
    } else if (cleanedText) {
      // Pecah isi dokumen panjang menjadi beberapa potongan bacaan yang rapi (maks ~4 blok / ~1.400 kar)
      const chunkSize = 350
      let pos = 0
      let count = 0
      while (pos < cleanedText.length && count < 4) {
        const slice = cleanedText.slice(pos, pos + chunkSize)
        let end = slice.length
        if (pos + chunkSize < cleanedText.length) {
          const lastSpace = slice.lastIndexOf(' ')
          if (lastSpace > 180) end = lastSpace
        }
        const part = slice.slice(0, end).trim()
        if (part) bullets.push(part + (pos + end < cleanedText.length && count === 3 ? '…' : ''))
        pos += end
        count += 1
      }
    }
    return { hasStructured: false, bullets }
  }

  const describeDocExtractStatus = (d: {
    extract_status?: string
    extract_error?: string
    extracted_text?: string
    extracted_chars?: number
  }): string => {
    const st = String(d.extract_status || '').trim().toLowerCase()
    const chars = Number(d.extracted_chars ?? (d.extracted_text ? d.extracted_text.length : 0)) || 0
    if (chars > 0) return ''
    if (st === 'empty_text') return 'Dokumen sudah diproses tetapi tidak mengandung teks terbaca.'
    if (st === 'drive_service_disabled') return 'BISAin belum dapat mengakses berkas ini untuk dibaca.'
    if (st === 'error' || st.startsWith('error:')) {
      return `BISAin belum berhasil membaca isi dokumen ini (${d.extract_error || st}). Gunakan tombol **Baca Ulang** di menu **Arsip Dokumen**.`
    }
    return 'Isi dokumen belum terbaca BISAin. Gunakan tombol **Baca Ulang** di menu **Arsip Dokumen** atau tambahkan ringkasan.'
  }

  // Arsip Dokumen Search Handler
  const qDocNorm = normalizeAiText(rawQuestion)
  const wantsDocDetail =
    /\b(detail|detailnya|rinci|rincian|rincikan|jabarkan|penjabaran|lengkap|lengkapnya|semua provinsi|seluruh provinsi|38 provinsi|per provinsi|uraikan|bedah|isi lengkap|semua baris)\b/.test(qDocNorm)
  const isDocFollowUp = Boolean(
    ctx.lastContext?.lastDocId &&
    /\b(detail|detailnya|rinci|rincian|rincikan|jabarkan|penjabaran|lengkap|lengkapnya|semua provinsi|seluruh provinsi|38 provinsi|per provinsi|uraikan|bedah|isi lengkap|rangkum|ringkas|ringkasan|isinya|apa isinya|maksudnya|pasal\s+\d+[a-z]?)\b/.test(qDocNorm),
  )
  const docCueExplicit =
    /\b(dokumen|arsip|berkas|lampiran|surat|pdf|pptx|ppt|coa|certificate of analysis|presentasi|kepmentan|permentan|keputusan menteri|skep|selindo|peraturan|aturan|regulasi|pasal\s+\d+[a-z]?)\b/.test(qDocNorm) ||
    /\bsk\s+(?:alokasi|re-?alokasi|realokasi|penyaluran|terbaru|nomor)\b/.test(qDocNorm) ||
    /\b(?:cari|carikan|tampilkan|lihat|cek|mana|ada|rangkum|ringkas|daftar|list)\s+(?:file|dokumen|arsip|berkas|surat|sk|coa|presentasi|peraturan|aturan|regulasi)\b/.test(qDocNorm) ||
    /\b(?:daftar|list|jumlah|total)\s+(?:file|dokumen|arsip|berkas|sk|coa|presentasi|peraturan|aturan)\b/.test(qDocNorm) ||
    isDocFollowUp
  const isPureNumericWithoutDoc =
    !docCueExplicit &&
    /\b(rkap|realisasi|penjualan|stok|distribusi|lini 1|harga global|margin|persen|grafik|tren|saran)\b/.test(qDocNorm)
  if (docCueExplicit && !isPureNumericWithoutDoc) {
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

    const normDocText = (val?: string) => normalizeAiText(val || '')
    const matchesPhrase = (hay: string, phrase: string) => hay.includes(phrase)

    let matchedDocs = docs
    if (!wantsAllDocs && (rawDocTokens.length > 0 || /\bsk\s+(?:alokasi|re-?alokasi|realokasi)\b/.test(qDocNorm))) {
      const scored = docs
        .map((d) => {
          const titleN = normDocText(d.title)
          const catN = normDocText(d.category)
          const numN = normDocText(d.doc_number)
          const fileN = normDocText(d.file_name)
          const kwN = normDocText(d.keywords)
          const sumN = normDocText(d.summary_text)
          const extN = normDocText(d.extracted_text)
          const perN = normDocText(d.periode)
          const combined = `${titleN} ${catN} ${numN} ${fileN} ${kwN} ${sumN} ${extN} ${perN}`
          let score = 0

          if (matchesPhrase(qDocNorm, 'sk re alokasi') || matchesPhrase(qDocNorm, 'sk realokasi') || matchesPhrase(qDocNorm, 'sk re-alokasi')) {
            if (catN.includes('re alokasi') || catN.includes('realokasi') || catN.includes('re-alokasi') || titleN.includes('re alokasi') || titleN.includes('realokasi')) score += 6
          } else if (matchesPhrase(qDocNorm, 'sk alokasi')) {
            if ((catN.includes('alokasi') && !catN.includes('re')) || (titleN.includes('alokasi') && !titleN.includes('re'))) score += 6
          }

          for (const tok of rawDocTokens) {
            if (tok === 'sk') {
              if (catN.includes('sk') || titleN.includes('sk') || numN.includes('sk')) score += 2
              continue
            }
            const escTok = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            const tokRe = new RegExp(`\\b${escTok}\\b`)
            if (catN.includes(tok)) score += 6
            if ((tok === 'aturan' || tok === 'regulasi') && catN.includes('peraturan')) score += 6
            if (titleN.includes(tok)) score += 8
            if (numN.includes(tok)) score += 8
            if (kwN.includes(tok)) score += 5
            if (fileN.includes(tok)) score += 6
            if (perN.includes(tok)) score += 6
            if (tokRe.test(sumN)) score += 3
            if (tokRe.test(extN)) score += 1
          }
          const metaOnly = `${titleN} ${catN} ${numN} ${fileN} ${kwN} ${perN}`
          // Strong bonus if all tokens match metadata (title/file/category/number/periode)
          if (rawDocTokens.length > 1 && rawDocTokens.every((tok) => metaOnly.includes(tok))) {
            score += 12
          } else if (rawDocTokens.length > 1 && rawDocTokens.every((tok) => combined.includes(tok))) {
            score += 4
          }
          return { doc: d, score }
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
      const topScore = scored[0]?.score || 0
      const filteredScored = topScore >= 8
        ? scored.filter((item) => item.score >= Math.max(4, topScore * 0.45))
        : scored
      matchedDocs = filteredScored.map((item) => item.doc)
    }

    if (docs.length === 0) {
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

    if (matchedDocs.length === 0) {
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

    const followUpDoc = isDocFollowUp && rawDocTokens.length === 0 && ctx.lastContext?.lastDocId
      ? docs.find((d) => d.id === ctx.lastContext?.lastDocId)
      : undefined
    const effectiveMatches = followUpDoc && matchedDocs.length !== 1 ? [followUpDoc] : matchedDocs
    const shown = effectiveMatches.slice(0, 8)
    const uniqueCats = new Set(effectiveMatches.map((d) => d.category || 'Lainnya'))
    if (shown.length === 1) {
      const formatted = buildReadableDocAnswer(
        shown[0],
        rawQuestion,
        rawDocTokens.length > 0 ? rawDocTokens : ['alokasi', 'urea', 'npk'],
        matchedRegion ? matchedRegion.name : '',
        wantsDocDetail,
      )
      if (formatted.hasStructured) {
        const docReply = withStaticCtx({
          headline: wantsDocDetail
            ? `Ini rincian lengkap dari **${shown[0].title}**:`
            : matchedRegion
              ? `Ini data **${matchedRegion.name}** dari **${shown[0].title}**:`
              : `Ini ringkasan singkat dari **${shown[0].title}**:`,
          metrics: formatted.metrics,
          bullets: formatted.bullets,
          documents: [{
            id: shown[0].id,
            title: shown[0].title,
            file_name: shown[0].file_name,
            mime_type: shown[0].mime_type,
          }],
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
    if (effectiveMatches.length > shown.length) {
      bullets.push(`Dan ${effectiveMatches.length - shown.length} dokumen lainnya di Arsip Dokumen.`)
    }

    const multiReply = withStaticCtx({
      headline: effectiveMatches.length === 1
        ? (wantsDocDetail
          ? `Ini rincian dari **${shown[0].title}**:`
          : `Ini ringkasan singkat dari **${shown[0].title}**:`)
        : `Ada **${effectiveMatches.length} dokumen** yang cocok dengan pertanyaanmu:`,
      metrics: [
        { label: 'Dokumen Ditemukan', value: `${effectiveMatches.length}` },
        { label: 'Kategori Tercakup', value: `${uniqueCats.size}` },
        { label: 'Total Arsip', value: `${docs.length}` },
      ],
      bullets,
      documents: shown.map((d) => ({
        id: d.id,
        title: d.title,
        file_name: d.file_name,
        mime_type: d.mime_type,
      })),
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

  // Creator / Developer Credit Handler
  const qCreatorNorm = normalizeAiText(rawQuestion)
  const asksCreator =
    /(siapa|siapakah|siapo|sapa|who|pembuat|creator|developer|author|perancang|pengembang)/.test(qCreatorNorm) &&
    /(buat|bikin|bangun|rancang|kembang|develop|create|app bisa|appbisa|aplikasi|sistem|dashboard|web|ini|pembuat|developer|pengembang|creator)/.test(
      qCreatorNorm,
    )
  const asksDirectCreator =
    /\b(created by|made by|pembuatnya|developernya|pengembangnya|siapa yang buat|siapa yang bikin|siapo yang buat|siapo yg buat|sapa yang buat|sapa yg buat|yang buat siapa|yang bikin siapa|yg buat ini sapa|yang buat ini sapa|yang buat ini|yg buat ini)\b/.test(
      qCreatorNorm,
    )
  if ((asksCreator || asksDirectCreator) && !/(alokasi|rkap|realisasi|stok|distribusi|harga|urea|npk|amonia)/.test(qCreatorNorm)) {
    return withStaticCtx({
      headline:
        'APP Bisa V2 ~(Administrasi Pemasaran dan Penjualan)~ dirancang dan dikembangkan oleh Amir Hamzah ~(Badge 00.0034)~.',
      bullets: [
        '**Pengembang:** Amir Hamzah',
        '**Badge:** 00.0034',
        '**Unit Kerja:** Adm Penjualan PSO & Ritel',
        '**Departemen:** Administrasi Pemasaran & Penjualan',
        '**Cakupan Sistem:** Dashboard eksekutif interaktif dan *mobile-friendly* yang dapat diakses di mana pun dan kapan pun, manajemen data operasional lintas sektor, sinkronisasi *cloud*, serta asisten analisis **BISAin Aja · Asisten (100% Lokal)** untuk membantu tim dan pimpinan membaca cerita di balik angka.',
      ],
      sources: ['Tentang APP Bisa V2'],
      followUps: ['Ringkasan penjualan tahun ini', 'Cek wilayah stok kritis', 'Tren harga global tahun ini'],
    })
  }

  // Domain Knowledge Handler: Pimpinan & Penanggung Jawab Departemen APP
  const hasLeaderMetricBlock =
    /(alokasi|rkap|realisasi|stok|distribusi|harga|lini 1|ton|tonase|capaian|urea|npk|amonia)/.test(qCreatorNorm)
  const isCreatorVerb =
    /(buat|bikin|bangun|rancang|kembang|develop|create|pembuat|developer|pengembang|creator)/.test(qCreatorNorm)
  const asksLeadershipCue =
    /\b(bos(?:nya|nyo)?|pimpinan(?:nya|nyo)?|kepala(?:nya|nyo)?|pic(?:nya|nyo)?|penanggung jawab(?:nya|nyo)?|atasan(?:nya|ya|nyo)?|manager(?:nya|nyo)?|manajer(?:nya|nyo)?|leader(?:nya|nyo)?)\b/.test(
      qCreatorNorm,
    ) ||
    (/(siapa|siapakah|siapo|sapa|who)/.test(qCreatorNorm) &&
      /\b(korpo|kopro|korporasi|pso|ritel|pelaporan|business support|departemen|adm pemasaran|administrasi pemasaran|app)\b/.test(
        qCreatorNorm,
      ))
  if (asksLeadershipCue && !hasLeaderMetricBlock && !isCreatorVerb) {
    if (/\b(korpo|kopro|korporasi)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'Penanggung jawab unit **Penjualan Korporasi** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Dian Kemala Putri** (Badge 080747).',
        bullets: [
          '**Nama:** Dian Kemala Putri',
          '**Badge:** 080747',
          '**Unit Kerja:** Penjualan Korporasi',
          '**Departemen:** Administrasi Pemasaran & Penjualan',
        ],
        sources: ['Struktur Departemen APP'],
        followUps: ['Ringkasan penjualan Korporasi tahun ini', 'Siapa pimpinan departemen APP?', 'Siapa yang buat aplikasi ini?'],
      })
    }
    if (/\b(pso|subsidi|ritel|non subsidi)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'Penanggung jawab unit **Adm Penjualan PSO & Ritel** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Mukhrizal** (Badge 931338).',
        bullets: [
          '**Nama:** Mukhrizal',
          '**Badge:** 931338',
          '**Unit Kerja:** Adm Penjualan PSO & Ritel',
          '**Departemen:** Administrasi Pemasaran & Penjualan',
        ],
        sources: ['Struktur Departemen APP'],
        followUps: ['Ringkasan penjualan Subsidi tahun ini', 'Siapa pimpinan departemen APP?', 'Cek wilayah stok kritis'],
      })
    }
    if (/\b(pelaporan|laporan|business support|support)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'Penanggung jawab unit **Business Support & Pelaporan** di Departemen Administrasi Pemasaran & Penjualan saat ini adalah **Nico Valentino** (Badge 020503).',
        bullets: [
          '**Nama:** Nico Valentino',
          '**Badge:** 020503',
          '**Unit Kerja:** Business Support & Pelaporan',
          '**Departemen:** Administrasi Pemasaran & Penjualan',
        ],
        sources: ['Struktur Departemen APP'],
        followUps: ['Siapa pimpinan departemen APP?', 'Ringkasan eksekutif', 'Siapa yang buat aplikasi ini?'],
      })
    }
    return withStaticCtx({
      headline:
        'Pimpinan **Departemen Administrasi Pemasaran & Penjualan (APP)** saat ini adalah **Kriswidiatmoko** (Badge 112235).',
      bullets: [
        '**Pimpinan Departemen:** Kriswidiatmoko (Badge 112235)',
        '**Adm Penjualan PSO & Ritel:** Mukhrizal (Badge 931338)',
        '**Penjualan Korporasi:** Dian Kemala Putri (Badge 080747)',
        '**Business Support & Pelaporan:** Nico Valentino (Badge 020503)',
      ],
      sources: ['Struktur Departemen APP'],
      followUps: ['Siapa bosnya korpo?', 'Siapa bos PSO & Ritel?', 'Siapa yang buat aplikasi ini?'],
    })
  }


  // Domain Knowledge Handler: Aturan Alokasi Subsidi (bukan Target)
  const asksSubsidiRule =
    /\b(subsidi|alokasi)\b/.test(qCreatorNorm) &&
    /\b(tidak ada target|tanpa target|bukan target|bedanya|dibayar|melebihi|lebih dari alokasi|aturan|ketentuan|prinsip|kenapa tidak|kenapa alokasi)\b/.test(
      qCreatorNorm,
    ) &&
    !/\b(re rayon|rerayon|realokasi)\b/.test(qCreatorNorm) &&
    !matchedRegion &&
    !intent.isRanking &&
    !intent.isStock &&
    !intent.isDist &&
    !intent.isLini1 &&
    !intent.isHarga
  if (asksSubsidiRule) {
    return withStaticCtx({
      headline:
        'Untuk sektor Subsidi tidak ada istilah Target — yang berlaku adalah Alokasi (pagu batas maksimal dari pemerintah).',
      bullets: [
        '**Batas Maksimal Pemerintah:** Alokasi merupakan kuota/batasan penyaluran yang ditetapkan oleh pemerintah.',
        '**Konsekuensi Kelebihan Penyaluran:** Jika penyaluran melebihi alokasi yang diberikan, kelebihannya **tidak dibayar oleh pemerintah**.',
        '**Peran Produsen:** Produsen pupuk hanya menyalurkan pupuk bersubsidi **sesuai dengan alokasi** yang telah ditetapkan pemerintah (bukan mengejar target di atas pagu).',
      ],
      sources: ['Aturan Penyaluran Pupuk Bersubsidi'],
      followUps: ['Ringkasan eksekutif', 'Cek stok di bawah safety', 'Produk subsidi apa saja di Jambi?'],
    })
  }

  // Domain Knowledge & Rule Lookup: Re-Rayon / Realokasi Wilayah
  const isReRayonDefinitionQuery =
    /\b(apa itu|apa arti|artinya|maksudnya|maksud dari|pengertian|definisi|bedanya|perbedaan|beda antara|apa beda)\b/.test(
      qCreatorNorm,
    ) &&
    matchedRegions.length === 0 &&
    matchedProducts.length === 0 &&
    yearsMentioned.length === 0 &&
    qMonths === null
  const asksReRayonRules =
    /\b(re rayon|rerayon|realokasi)\b/.test(qCreatorNorm) &&
    !isReRayonDefinitionQuery &&
    !intent.isRanking &&
    !intent.isStock &&
    !intent.isDist &&
    !intent.isLini1 &&
    !intent.isHarga
  if (asksReRayonRules) {
    const requestedYm =
      yearsMentioned.length > 0 && qMonths && qMonths.length > 0
        ? `${yearsMentioned[0]}-${String(qMonths[0]).padStart(2, '0')}`
        : null
    const matchingRules = regionTransitions.filter((r) => {
      if (matchedSector && r.sectors && r.sectors.length > 0) {
        const secNorm = normalizeAiText(matchedSector.name)
        const secIdNorm = normalizeAiText(matchedSector.id)
        const secOk = r.sectors.some((rs) => {
          const n = normalizeAiText(rs)
          return n === secNorm || n === secIdNorm
        })
        if (!secOk) return false
      }
      if (matchedRegions.length > 0) {
        const ruleRegs = [...(r.outgoing_regions || []), ...(r.incoming_regions || [])].map((x) =>
          normalizeAiText(x),
        )
        const regOk = matchedRegions.some(
          (mr) => ruleRegs.includes(normalizeAiText(mr.name)) || ruleRegs.includes(normalizeAiText(mr.id)),
        )
        if (!regOk) return false
      }
      if (requestedYm) {
        const eff = txt(r.effective_month)
        if (eff && eff > requestedYm) return false
      } else if (yearsMentioned.length > 0) {
        const effY = txt(r.effective_month).slice(0, 4)
        const endY = txt(r.transition_end_month).slice(0, 4) || effY
        const yrOk = yearsMentioned.some((y) => y >= effY && (y <= endY || Number(y) >= Number(effY)))
        if (!yrOk) return false
      }
      return true
    })

    if (matchingRules.length > 0) {
      const ruleBullets = matchingRules.map((r) => {
        const outStr = (r.outgoing_regions || []).map(toTitle).join(', ') || 'Tidak ada'
        const inStr = (r.incoming_regions || []).map(toTitle).join(', ') || 'Tidak ada'
        const secStr = (r.sectors || []).length ? (r.sectors || []).map(toTitle).join(', ') : 'Semua Sektor'
        const prdStr = (r.products || []).length ? ` (${(r.products || []).map(toTitle).join(', ')})` : ''
        const endStr = r.transition_end_month ? ` · Transisi sisa alokasi s.d. ${r.transition_end_month}` : ''
        const noteStr = r.note ? ` — ${r.note}` : ''
        return `**TMT ${r.effective_month || '-'} (${secStr}${prdStr}):** Keluar: ${outStr} → Masuk: ${inStr}${endStr}${noteStr}.`
      })
      return withCtx(
        {
          headline: `Ditemukan ${matchingRules.length} aturan Re-Rayon / realokasi wilayah${matchedSector ? ` sektor ${matchedSector.name}` : ''}${requestedYm ? ` yang berlaku per ${requestedYm}` : ''}:`,
          bullets: ruleBullets,
          sources: ['Manajemen Data → Aturan Re-Rayon'],
          followUps: ['Apa itu Re-Rayon?', 'Ringkasan eksekutif', 'Cek stok di bawah safety'],
        },
        matchingRules.length,
      )
    }

    return withStaticCtx({
      headline: `Belum ada aturan Re-Rayon / realokasi yang tercatat${matchedSector ? ` untuk sektor ${matchedSector.name}` : ''}${requestedYm ? ` pada periode ${requestedYm}` : ''}.`,
      bullets: [
        '**Cara Cek atau Tambah Aturan:** Buka menu **Manajemen Data → Re-Rayon** untuk melihat atau mengatur wilayah keluar/masuk dan tanggal efektif (*TMT*).',
      ],
      sources: ['Manajemen Data → Aturan Re-Rayon'],
      followUps: ['Apa itu Re-Rayon?', 'Ringkasan eksekutif', 'Cek stok di bawah safety'],
    })
  }


  // Domain Knowledge Handler: Keamanan Data & Privasi APP Bisa V2
  const hasOperationalMetricWord = /\b(stok|alokasi|rkap|realisasi|harga|distribusi|produksi|lini 1|ton|tonase|urea|npk|amonia)\b/.test(
    qCreatorNorm,
  )
  const asksSecurity =
    !hasOperationalMetricWord &&
    (/(keamanan|kemanan|privasi|privacy|enkripsi|bocor|server luar|pihak ketiga|security|hack|hacker|bobol|dibobol|jebol|dijebol|usil|iseng|brute force)/.test(
      qCreatorNorm,
    ) ||
      (/\b(aman|amankah|terjaga|dilindungi|proteksi)\b/.test(qCreatorNorm) &&
        /\b(data|app|appbisa|aplikasi|sistem|web|ai|bisain|lokal|chat|password|akun|cloud|ini)\b/.test(qCreatorNorm)))
  if (asksSecurity) {
    return withStaticCtx({
      headline:
        'APP Bisa V2 (Administrasi Pemasaran dan Penjualan) dilindungi pengamanan berlapis dari sisi API, database, maupun browser — dan BISAin Aja · Asisten berjalan 100% lokal tanpa kirim data ke AI luar.',
      bullets: [
        '**Anti Tebak Password (Rate Limit):** Percobaan login gagal berulang kali otomatis diblokir sementara oleh backend, sehingga tidak bisa ditembak paksa (*brute force*).',
        '**Proteksi Password & Sesi Ketat:** Password di-hash satu arah dengan standar enkripsi modern (bukan teks asli), sesi diverifikasi token bertanda tangan digital, dan kunci rahasia disimpan terpisah di environment server (bukan di kode).',
        '**Kunci Domain Resmi & Super Admin:** API hanya menerima akses dari domain resmi aplikasi, jalur komunikasi terenkripsi **HTTPS/TLS**, dan rute sensitif (kelola akun, migrasi database, hapus log) terkunci khusus untuk **Super Admin**.',
        '**Tanpa 2FA untuk Kepraktisan Internal:** Aplikasi ini sengaja tidak menerapkan 2FA agar pelaporan operasional dan akses pimpinan tetap cepat tanpa hambatan OTP, sementara pengamanan tetap dijaga lewat *rate limit*, pembatasan role, dan jejak audit.',
        '**Lokal AI & Jejak Audit:** Analisis **BISAin Aja** diproses 100% di browser tanpa mengirim data ke server AI luar, dan setiap login, ubah data, upload Excel, hingga chat tercatat di **Log Aktivitas**.',
      ],
      sources: ['Arsitektur Keamanan APP Bisa V2'],
      followUps: ['Kamu bisa apa aja?', 'Apa bedanya Alokasi dan RKAP?', 'Ringkasan eksekutif'],
    })
  }


  // Domain Knowledge Handler: Kamus Istilah & Aturan Bisnis (Poin 1)
  const asksDefinition =
    /\b(apa itu|apa arti|artinya|maksudnya|maksud dari|pengertian|definisi|bedanya|perbedaan|beda antara|apa beda)\b/.test(
      qCreatorNorm,
    ) &&
    matchedRegions.length === 0 &&
    matchedProducts.length === 0 &&
    yearsMentioned.length === 0 &&
    qMonths === null
  if (asksDefinition) {
    if (/\b(rkap|alokasi)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'Alokasi dipakai untuk sektor Subsidi (kuota pemerintah), sedangkan RKAP dipakai untuk sektor Ritel dan Korporasi (target perusahaan).',
        bullets: [
          '**Alokasi (Subsidi):** Pagu batas maksimal penyaluran yang ditetapkan oleh pemerintah. Penyaluran tidak boleh melebihi pagu karena kelebihannya tidak dibayar pemerintah.',
          '**RKAP (Ritel & Korporasi):** Rencana Kerja dan Anggaran Perusahaan — target penjualan komersial yang memang didorong untuk dicapai atau dilampaui.',
          '**Konsistensi Data:** Di belakang layar keduanya tersimpan rapi untuk menghitung `% Capaian` (Realisasi dibagi Alokasi/RKAP) dan selisih sisa target.',
        ],
        sources: ['Kamus Istilah APP Bisa V2'],
        followUps: ['Ringkasan eksekutif', 'Apa itu Safety Stok?', 'Apa itu Growth YoY dan YTD?'],
      })
    }
    if (/\b(safety|safety stok|stok safety|stok minimum)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'Safety Stok adalah batas minimum persediaan yang harus dijaga di wilayah (khususnya sektor Subsidi) agar tidak terjadi kelangkaan.',
        bullets: [
          '**Fungsi Pengaman:** Menjadi alarm dini jika **Stok Aktual** turun di bawah kebutuhan penyaluran minimum.',
          '**Indikator Kritis:** Jika rasio `Stok Aktual / Safety Stok < 100%`, wilayah tersebut ditandai **di bawah safety** dan perlu prioritas pasokan.',
          '**Cakupan Sektor:** Batas Safety Stok aktif dipantau pada sektor **Subsidi**; sektor Ritel dan Korporasi hanya memantau posisi stok aktual.',
        ],
        sources: ['Kamus Istilah APP Bisa V2'],
        followUps: ['Cek stok di bawah safety', 'Apa bedanya Alokasi dan RKAP?', 'Ringkasan distribusi truk dan kapal'],
      })
    }
    if (/\b(yoy|year on year|ytd|year to date|growth)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'YTD adalah akumulasi data sejak Januari hingga bulan terakhir berjalan, sedangkan Growth YoY membandingkan capaian YTD tersebut dengan periode yang sama tahun lalu.',
        bullets: [
          '**YTD (Year-to-Date):** Menjumlahkan realisasi/target dari **Januari s.d. bulan terakhir yang sudah terisi datanya** di tahun aktif (bukan dibanding 12 bulan penuh tahun lalu) agar perbandingannya seimbang.',
          '**Growth YoY (Year-on-Year):** Persentase naik atau turunnya angka YTD tahun ini dibandingkan rentang bulan yang sama di tahun sebelumnya.',
          '**Contoh:** Jika data 2026 baru terisi sampai November, maka `YTD Nov 2026` otomatis dibandingkan dengan `Jan–Nov 2025`.',
        ],
        sources: ['Kamus Istilah APP Bisa V2'],
        followUps: ['Bandingkan penjualan tahun ini vs tahun lalu', 'Apa bedanya Alokasi dan RKAP?', 'Ringkasan eksekutif'],
      })
    }
    if (/\b(inbag|curah|kemasan)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'Inbag adalah penyaluran pupuk dalam kemasan karung/zak, sedangkan Curah adalah penyaluran tanpa kemasan karung (bulk).',
        bullets: [
          '**Inbag:** Pupuk sudah dikemas dalam karung (umumnya untuk distribusi ritel/subsidi melalui truk atau kapal kontainer/gudang lini).',
          '**Curah:** Pupuk diangkut dalam bentuk curah tanpa karung, umumnya untuk kebutuhan industri/korporasi atau pengapalan volume besar sebelum pengantongan.',
        ],
        sources: ['Kamus Istilah APP Bisa V2'],
        followUps: ['Ringkasan distribusi truk dan kapal', 'Ringkasan Lini 1 tahun ini', 'Kamu bisa apa aja?'],
      })
    }
    if (/\b(re rayon|rerayon|rayon)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline:
          'Re-rayon adalah pengalihan wilayah tanggung jawab penyaluran pupuk antarpabrikan/produsen sesuai ketentuan resmi.',
        bullets: [
          '**Dampak ke Data:** Wilayah yang masuk mulai periode tertentu baru mencatat penyaluran sejak tanggal efektif (*TMT*), sedangkan wilayah yang keluar masih bisa mencatat **penyaluran sisa alokasi** selama masa transisi.',
          '**Pencatatan di Sistem:** Aturan re-rayon wilayah dicatat di menu **Manajemen Data → Re-Rayon** agar analisis BISAin Aja tidak salah menganggap wilayah transisi sebagai keterlambatan.',
        ],
        sources: ['Kamus Istilah APP Bisa V2'],
        followUps: ['Ringkasan eksekutif', 'Cek stok di bawah safety', 'Kamu bisa apa aja?'],
      })
    }
  }


  // Domain Knowledge Handler: Panduan Cara Pakai Aplikasi (Poin 2)
  const asksAppGuide =
    /\b(cara|bagaimana|gimana|kenapa ditolak|gagal upload|panduan|tutorial|langkah)\b/.test(qCreatorNorm) &&
    !hasOperationalMetricWord
  if (asksAppGuide) {
    if (/\b(upload|unggah|import|excel|xlsx|template|ditolak)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline: 'Panduan Upload Excel di Manajemen Data agar file tidak ditolak sistem:',
        bullets: [
          '**1. Unduh Template Resmi:** Masuk ke menu **Manajemen Data** → pilih tab modul (`Penjualan`, `Stok`, `Korporasi`, `Distribusi`, `Lini 1`, atau `Harga Global`) → klik **Unduh Template**.',
          '**2. Jangan Ubah Nama Sheet & Header:** Biarkan nama sheet asli (`Realisasi`, `Alokasi` / `RKAP`, `Aktual`, `Safety`, `Truk`, `Kapal`) dan baris judul kolom tetap utuh.',
          '**3. Isi Angka Secara Fleksibel:** Sel kosong tidak menimpa data lama, dan desimal boleh memakai titik (`.`) atau koma (`,`).',
          '**4. Penyebab Umum Ditolak:** File dari tab modul lain tertukar (misalnya file Stok di-upload di tab Penjualan) atau nama kolom wajib (`PROVINSI` / `PASAR` / `WILAYAH_PASAR`) terhapus.',
        ],
        sources: ['Panduan Manajemen Data APP Bisa V2'],
        followUps: ['Cara edit angka langsung di tabel?', 'Cara ganti mode gelap?', 'Kamu bisa apa aja?'],
      })
    }
    if (/\b(edit angka|ubah angka|klik angka|koreksi|inline)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline: 'Untuk akun Admin, angka operasional bisa diedit langsung dari tabel tanpa perlu upload ulang Excel:',
        bullets: [
          '**1. Buka Halaman Modul:** Masuk ke **Penjualan**, **Stok**, **Distribusi**, **Lini 1**, atau **Harga Global**.',
          '**2. Pilih Tab Angka:** Pastikan bukan di tab rasio/persentase (`%` atau `Capaian`), melainkan tab nilai tonase/harga (`Realisasi`, `Alokasi`/`RKAP`, `Aktual`, `Safety`, `Truk`, `Kapal`, dll.).',
          '**3. Klik Angka di Tabel:** Klik langsung sel bulan yang ingin dikoreksi, masukkan angka baru, lalu simpan.',
          '**4. Catat Revisi (Opsional):** Saat mengubah Alokasi/RKAP, Anda bisa mencentang **Revisi Alokasi/RKAP** agar otomatis tercatat ke feed **Informasi**.',
        ],
        sources: ['Panduan Modul Operasional APP Bisa V2'],
        followUps: ['Cara upload Excel?', 'Cara ganti mode gelap?', 'Kamu bisa apa aja?'],
      })
    }
    if (/\b(tema|theme|dark mode|mode gelap|mode terang|tampilan|gaya grafik|kapsul|klasik|minimalis)\b/.test(qCreatorNorm)) {
      return withStaticCtx({
        headline: 'Anda dapat mengganti Mode Gelap/Terang dan Gaya Grafik langsung dari menu Pengaturan:',
        bullets: [
          '**1. Buka Pengaturan:** Klik menu **Pengaturan** di sidebar paling bawah → pilih tab **Tampilan**.',
          '**2. Pilih Mode Warna:** Pilih **Terang** atau **Gelap** (mode gelap menggunakan palet arang hangat dengan aksen kuning brand).',
          '**3. Pilih Gaya Grafik:** Tersedia gaya **Default**, **Kapsul**, **Minimalis**, **Klasik**, dan **Dot-Matrix** yang langsung diterapkan ke seluruh grafik Dashboard dan modul operasional.',
        ],
        sources: ['Panduan Pengaturan Tampilan APP Bisa V2'],
        followUps: ['Cara upload Excel?', 'Cara edit angka langsung di tabel?', 'Keamanan data APP Bisa V2'],
      })
    }
  }


  // Domain Knowledge Handler: Fitur & Profil APP Bisa V2
  const asksAppFeatures =
    !hasOperationalMetricWord &&
    /(fitur apa|fitur disini|fitur di sini|fitur app|fitur aplikasi|menu apa|tentang app|apa itu app|fungsi aplikasi|kegunaan aplikasi)/.test(
      qCreatorNorm,
    )
  if (asksAppFeatures) {
    return withStaticCtx({
      headline:
        'APP Bisa V2 (Administrasi Pemasaran dan Penjualan) adalah dashboard interaktif dan *mobile-friendly* yang bisa diakses kapan pun dan di mana pun (desktop, tablet, maupun HP).',
      bullets: [
        '**Overview (KPI Utama):** Ringkasan capaian YTD, progres RKAP, stok aktual, dan tren operasional secara *real-time*.',
        '**Penjualan, Stok, Distribusi, Lini 1 & Harga Global:** Grafik interaktif per sektor/produk/wilayah serta rincian tabel bulanan.',
        '**Informasi (Catatan, Diskusi & Feedback):** Catatan kebijakan resmi, ruang koordinasi antar-Admin, serta obrolan Feedback bersama tim terkait.',
        '**Manajemen Data & Edit Cepat:** Unggah Excel massal, edit nilai langsung di tabel (*inline edit*), pengaturan aturan Re-Rayon, serta jejak audit.',
        '**BISAin Aja · Asisten (Lokal):** Tanya jawab data, perbandingan periode/wilayah, dan saran strategi 100% lokal di *browser*.',
      ],
      sources: ['Profil & Fitur APP Bisa V2'],
      followUps: ['Aman gak data di sini?', 'BISAin Aja bisa apa?', 'Apa itu RKAP?'],
    })
  }

  // Domain Knowledge Handler: Ruang Diskusi & Feedback Antar-Admin
  const asksAdminDiscussion =
    !hasOperationalMetricWord &&
    /(diskusi|forum|ngobrol|komunikasi|koordinasi|feedback)/.test(qCreatorNorm) &&
    /(admin|tim|sesama|dimana|di mana|tempat|ruang|menu|fitur|cara)/.test(qCreatorNorm)
  if (asksAdminDiscussion) {
    return withStaticCtx({
      headline:
        'Ruang koordinasi, catatan kebijakan, dan diskusi antar-Admin tersedia di menu **Informasi**.',
      bullets: [
        '**Cara Akses:** Buka menu **Informasi** di sidebar → pilih tab **Diskusi** untuk berkoordinasi dengan sesama Admin atau tab **Feedback** untuk masukan sistem.',
        '**Catatan Kebijakan:** Pembaruan aturan resmi dan revisi Alokasi/RKAP juga tercatat otomatis di halaman **Informasi**.',
      ],
      sources: ['Menu Informasi APP Bisa V2'],
      followUps: ['Fitur apa saja di APP Bisa V2?', 'Cara upload Excel?', 'Ringkasan eksekutif'],
    })
  }


  // Domain Knowledge Handler: Kemampuan & Panduan Asisten (Poin 3)
  const asksCapabilities =
    !hasOperationalMetricWord &&
    /(bisa apa|kemampuan|fitur asisten|fitur ai|fitur chat|contoh pertanyaan|cara tanya|cara pakai|cara menggunakan|cara gunakan|panduan chat|panduan asisten|tutorial|\bbantuan\b|\bhelp\b)/.test(
      qCreatorNorm,
    )
  if (asksCapabilities) {
    return withStaticCtx({
      headline:
        'BISAin Aja · Asisten siap membantu membaca data operasional, membandingkan periode/wilayah, dan memberi saran strategi secara lokal di browser:',
      bullets: [
        '**Cara Pakai & Tanya Lanjutan:** Ketik pertanyaan dengan bahasa sehari-hari (sebutkan metrik, wilayah, produk, atau tahun jika spesifik), lalu lanjutkan percakapan secara alami seperti *"Bagaimana dengan stoknya?"* atau *"Kalau dibandingkan tahun lalu?"*.',
        '**Penjualan & Capaian:** Cek Alokasi/RKAP, Realisasi, sisa target, peringkat provinsi tertinggi/terendah, serta rincian per sektor (Subsidi, Ritel, Korporasi) dan produk.',
        '**Stok & Safety Stok:** Pantau posisi stok aktual per wilayah dan deteksi otomatis wilayah yang berada di bawah batas Safety Stok.',
        '**Distribusi, Lini 1 & Harga Global:** Cek volume truk vs kapal (Inbag/Curah), produksi Lini 1, serta pergerakan harga pasar global.',
        '**Perbandingan & Analisis:** Bandingkan kinerja antarwilayah atau YoY antartahun, lengkap dengan rekomendasi langkah cepat.',
        '**Aturan Bisnis & Panduan:** Tanya istilah (`Alokasi vs RKAP`, `YTD/YoY`, `Safety Stok`), cara upload Excel/edit tabel, hingga keamanan data.',
      ],
      sources: ['BISAin Aja · Asisten'],
      followUps: [
        'Ringkasan eksekutif',
        'Cek stok di bawah safety',
        'Provinsi capaian terendah',
        'Bagaimana keamanan data di APP Bisa V2?',
      ],
    })
  }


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
      if (matchedRegions.some((mr) => rRegions.includes(mr.id))) score += 6
      if (matchedSector && rSectors.includes(matchedSector.id)) score += 4
      if (matchedProducts.some((mp) => rProducts.includes(mp.id))) score += 4
      if (qYear && yearOf(r.PERIODE) === qYear) score += 2
      for (const tk of tokens) {
        if (tk.length >= 3 && rLow.includes(tk)) score += 2
        else if ((tk === 'kebijakan' && rLow.includes('strategi')) || (tk === 'strategi' && rLow.includes('kebijakan'))) score += 2
      }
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
      bullets.push(`**Semua Modul Terisi:** Seluruh 7 modul memiliki data untuk ${periodLabel}.`)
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
          ? `Audit Kelengkapan Data ${periodLabel}: ${missingModules.length} modul belum tercatat (${missingModules.map((m) => m.name).join(', ')}).`
          : `Audit Kelengkapan Data ${periodLabel}: Seluruh ${modules.length} modul sudah terisi.`,
      metrics: [
        { label: 'Sudah Terisi', value: `${filledModules.length} Modul` },
        { label: 'Belum Tercatat', value: `${missingModules.length} Modul` },
        { label: 'Baris Penjualan', value: `${salesPeriodRows.length}` },
        { label: 'Baris Stok', value: `${stockPeriodRows.length}` },
      ],
      bullets,
      sources: [`Audit Data ${periodLabel}`],
      followUps: ['Ringkasan eksekutif', 'Saran agar realisasi tercapai', 'Cek stok di bawah safety'],
    }, modules.reduce((sum, module) => sum + (module.isInformation ? 0 : module.count), 0))
  }


  if (isExecutive) {
    const salesYear = salesData.filter((r) => period.matchesPeriod(r.PERIODE))
    const korpYear = korporasiData.filter((r) => period.matchesPeriod(r.PERIODE))
    const byProv = new Map<string, { name: string; alok: number; real: number; secId: string }>()
    const bySectorProdExec = new Map<string, { sectorName: string; prodName: string; alok: number; real: number }>()


    for (const r of [...salesYear, ...korpYear]) {
      const j = txt(r.JENIS_DATA).toUpperCase()
      const v = num(r.TONASE)
      const a = j === 'ALOKASI' ? v : 0
      const rl = j === 'REALISASI' ? v : 0
      const wid = txt(r.WILAYAH_ID)
      const isKorpRow = !wid && Boolean(txt(r.PASAR))
      const secId = isKorpRow ? 'KORPORASI' : txt(r.SEKTOR_ID) || 'KORPORASI'
      const secName = isKorpRow || secId === 'KORPORASI' ? 'Korporasi' : sectorName(secId)
      if (wid) {
        const cur = byProv.get(`${secId}|${wid}`) || { name: regionName(wid), alok: 0, real: 0, secId }
        cur.alok += a
        cur.real += rl
        byProv.set(`${secId}|${wid}`, cur)
      }
      const pid = txt(r.PRODUK_ID)
      const spKey = `${secId}|${pid}`
      const spCur = bySectorProdExec.get(spKey) || { sectorName: secName, prodName: productName(pid), alok: 0, real: 0 }
      spCur.alok += a
      spCur.real += rl
      bySectorProdExec.set(spKey, spCur)
    }


    const SECTOR_ORDER = ['subsidi', 'ritel', 'korporasi']
    const sectorRank = (name: string) => {
      const idx = SECTOR_ORDER.indexOf(name.trim().toLowerCase())
      return idx >= 0 ? idx : 99
    }


    const execPairs = [...bySectorProdExec.values()].filter((sp) => sp.alok > 0 || sp.real > 0)
    const sectorMapExec = new Map<string, typeof execPairs>()
    for (const sp of execPairs) {
      const label = toTitle(sp.sectorName)
      const arr = sectorMapExec.get(label) || []
      arr.push(sp)
      sectorMapExec.set(label, arr)
    }


    const sectorCards = [...sectorMapExec.entries()]
      .sort(([a], [b]) => sectorRank(a) - sectorRank(b) || a.localeCompare(b))
      .map(([secLabel, items]) => ({
        sector: secLabel,
        products: items
          .sort((a, b) => b.alok - a.alok || b.real - a.real)
          .map((sp) => {
            const pSisa = sp.alok - sp.real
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


    const byProvProdExec = new Map<string, { wid: string; name: string; alok: number; real: number; secId: string; pid: string }>()
    for (const r of salesYear) {
      const wid = txt(r.WILAYAH_ID)
      if (!wid) continue
      const secId = txt(r.SEKTOR_ID)
      const pid = txt(r.PRODUK_ID)
      const j = txt(r.JENIS_DATA).toUpperCase()
      const v = num(r.TONASE)
      const k = `${secId}|${pid}|${wid}`
      const cur = byProvProdExec.get(k) || { wid, name: regionName(wid), alok: 0, real: 0, secId, pid }
      if (j === 'ALOKASI') cur.alok += v
      else if (j === 'REALISASI') cur.real += v
      byProvProdExec.set(k, cur)
    }
    const lagProvCandidates = [...byProvProdExec.values()].filter((w) => {
      if (w.alok <= 0 || w.real >= w.alok) return false
      const isSubRow = isSubsidiSec(w.secId, sectorName(w.secId))
      if (isSubRow && isRegionMasterInactive(w.wid)) return false
      if (isSubRow && !isRegionAllowedForSubsidiProduct(w.wid, w.name, w.pid, qYear, qMonths)) return false
      const st = getRegionTransitionStatus(w.wid, w.name, qYear, qMonths, w.secId, w.pid, true)
      return st.status === 'normal'
    })
    const lagProv = lagProvCandidates.sort((a, b) => {
      const subA = isSubsidiSec(a.secId, sectorName(a.secId)) ? 0 : 1
      const subB = isSubsidiSec(b.secId, sectorName(b.secId)) ? 0 : 1
      return subA - subB || a.real / a.alok - b.real / b.alok
    })[0]


    // Stok Kritis: cek posisi BULAN TERAKHIR per (SEKTOR_ID, WILAYAH_ID, PRODUK_ID), agar defisit satu produk tidak tertutup surplus produk lain
    const stockYear = stockData.filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
    let maxGlobalStockYm = ''
    const stockBySecWilMonth = new Map<string, { wid: string; secId: string; pid: string; name: string; ym: string; aktual: number; safety: number }>()
    for (const r of stockYear) {
      const wid = txt(r.WILAYAH_ID)
      const secId = txt(r.SEKTOR_ID) || 'SEC001'
      const pid = txt(r.PRODUK_ID) || 'PRD001'
      const ym = ymOf(r.PERIODE)
      if (!wid || !ym) continue
      if (ym > maxGlobalStockYm) maxGlobalStockYm = ym
      const k = `${secId}|${wid}|${pid}|${ym}`
      const cur = stockBySecWilMonth.get(k) || { wid, secId, pid, name: regionName(wid), ym, aktual: 0, safety: 0 }
      if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') cur.safety += num(r.TONASE)
      else cur.aktual += num(r.TONASE)
      stockBySecWilMonth.set(k, cur)
    }


    const latestStockPerSecWil = new Map<string, { wid: string; secId: string; pid: string; name: string; ym: string; aktual: number; safety: number }>()
    for (const entry of stockBySecWilMonth.values()) {
      const k = `${entry.secId}|${entry.wid}|${entry.pid}`
      const prev = latestStockPerSecWil.get(k)
      if (!prev || entry.ym > prev.ym) latestStockPerSecWil.set(k, entry)
    }


    let stAktualLatest = 0
    let stSafetyLatest = 0
    const critProvs: Array<{ name: string; sector: string; pct: number; isSevere: boolean }> = []
    const globalMonthIdx = maxGlobalStockYm ? Number(maxGlobalStockYm.slice(5, 7)) - 1 : -1


    for (const v of latestStockPerSecWil.values()) {
      const checkMonthIdx = globalMonthIdx >= 0 ? globalMonthIdx : Number(v.ym.slice(5, 7)) - 1
      const isSubStock = isSubsidiSec(v.secId, sectorName(v.secId))
      if (isSubStock && isRegionMasterInactive(v.wid, v.name, qYear, [checkMonthIdx], 'Subsidi')) continue
      if (isSubStock && !isRegionAllowedForSubsidiProduct(v.wid, v.name, v.pid, qYear, [checkMonthIdx])) continue
      const st = getRegionTransitionStatus(v.wid, v.name, qYear, [checkMonthIdx], v.secId, v.pid, true)
      if (st.status === 'exited' || st.status === 'not_started') continue
      if (maxGlobalStockYm && v.ym < maxGlobalStockYm && st.status === 'transition') continue
      stAktualLatest += v.aktual
      stSafetyLatest += v.safety
      if (v.safety > 0 && v.aktual < v.safety) {
        const prodLbl = v.pid ? ` ${toTitle(productName(v.pid))}` : ''
        const ratioPct = (v.aktual / v.safety) * 100
        critProvs.push({ name: toTitle(v.name), sector: `${toTitle(sectorName(v.secId))}${prodLbl}`, pct: ratioPct, isSevere: ratioPct < 80 })
      }
    }
    critProvs.sort((a, b) => a.pct - b.pct)


    let lini1Prod = 0
    for (const r of lini1Data) {
      if (!qYear || yearOf(r.PERIODE) === qYear) lini1Prod += num(r.PRODUKSI)
    }
    let distTruk = 0
    let distKapal = 0
    for (const r of distribusiData) {
      if (!qYear || yearOf(r.PERIODE) === qYear) {
        const v = num(r.TONASE)
        if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') distKapal += v
        else distTruk += v
      }
    }


    const execHarga = getHargaSummary({ year: qYear })
    const hLatest = execHarga.latest
    const hDelta = execHarga.deltaPct


    const seenExecNotes = new Set<string>()
    const latestNotes = [...infoAiData]
      .filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
      .sort((a, b) => txt(b.PERIODE).localeCompare(txt(a.PERIODE)))
      .filter((r) => {
        const key = `${fmtPeriod(r.PERIODE)}|${txt(r.KATEGORI).toLowerCase()}|${txt(r.INFORMASI).toLowerCase()}`
        if (!txt(r.INFORMASI) || seenExecNotes.has(key)) return false
        seenExecNotes.add(key)
        return true
      })
      .slice(0, 3)
      .map((r) => ({
        kategori: txt(r.KATEGORI) || 'Catatan',
        periode: fmtPeriod(r.PERIODE),
        text: txt(r.INFORMASI),
        meta: txt(r.WILAYAH_ID) ? regionName(r.WILAYAH_ID) : 'Umum',
      }))


    const totalDistExec = distTruk + distKapal
    const bullets: string[] = []
    if (lagProv) {
      const prodTag = lagProv.pid ? ` ${toTitle(productName(lagProv.pid))}` : ''
      bullets.push(`**Wilayah Tertinggal (${toTitle(sectorName(lagProv.secId))}${prodTag}):** ${toTitle(lagProv.name)} (${fmtPct((lagProv.real / lagProv.alok) * 100)}).`)
    }
    const hasSevereCrit = critProvs.some((c) => c.isSevere)
    const hasWatchCrit = critProvs.some((c) => !c.isSevere)
    const critTitle = hasSevereCrit && hasWatchCrit ? 'Stok Kritis & Waspada' : hasSevereCrit ? 'Stok Kritis' : 'Stok di Bawah Safety'
    const critSub = hasSevereCrit ? `${critProvs.length} titik di bawah safety` : `${critProvs.length} titik di bawah safety (waspada 80–99%)`
    const critList = critProvs
      .slice(0, 3)
      .map((c) => `${c.name} (${c.sector} · ${fmtPct(c.pct)}${hasSevereCrit && hasWatchCrit ? ` · ${c.isSevere ? 'Kritis <80%' : 'Waspada'}` : ''})`)
      .join(', ')
    bullets.push(
      critProvs.length > 0
        ? `**${critTitle} (${maxGlobalStockYm || qYear}):** ${critSub} (${critList}).`
        : `**Stok Nasional Aman (${maxGlobalStockYm || qYear}):** Aktual ${fmt(stAktualLatest)} ton vs safety ${fmt(stSafetyLatest)} ton.`,
      totalDistExec > 0
        ? `**Produksi & Distribusi:** Lini 1 produksi ${fmt(lini1Prod)} ton; Distribusi ${fmt(totalDistExec)} ton (Truk ${fmt(distTruk)} · Kapal ${fmt(distKapal)}).`
        : `**Produksi Lini 1:** Tercatat ${fmt(lini1Prod)} ton.`,
      hLatest
        ? `**Harga Global (${fmtPeriod(hLatest.PERIODE)}):** USD ${fmt(num(hLatest.HARGA))}/ton di ${getHargaMarket(hLatest)}${hDelta !== null ? ` (${hDelta >= 0 ? '+' : ''}${fmtPct(hDelta)} MoM)` : ''}.`
        : `**Harga Global:** Belum ada pembaruan untuk ${qYear}.`,
    )


    bullets.push(...formatTransitionBullets([qYear], isAudit || isExecutive))


    return withCtx({
      headline: `Ringkasan Eksekutif APP Bisa ${qYear} (Subsidi, Ritel & Korporasi) · ${critProvs.length} titik stok di bawah safety.`,
      sectorCards: sectorCards.length > 0 ? sectorCards : undefined,
      bullets,
      notes: latestNotes,
      sources: [`Penjualan ${qYear}`, `Stok ${qYear}`, `Lini 1 & Distribusi ${qYear}`, ...(hLatest ? [`Harga Global ${qYear}`] : [])],
      followUps: ['Saran agar realisasi tercapai', 'Provinsi capaian terendah', 'Cek stok di bawah safety'],
    }, salesYear.length + korpYear.length + stockYear.length +
    lini1Data.filter((r) => (!qYear || yearOf(r.PERIODE) === qYear)).length +
    distribusiData.filter((r) => (!qYear || yearOf(r.PERIODE) === qYear)).length +
    execHarga.rows.length)
  }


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
        : `Belum ada data lengkap Harga Global untuk ${mALabel} vs ${mBLabel}.`,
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
      ] : ['Belum ada data pembanding untuk salah satu bulan tersebut.'],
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
          : `Belum ada data perbandingan untuk ${mALabel} vs ${mBLabel}.`,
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
        : `Belum ada data perbandingan ${toTitle(sectorA.name)} vs ${toTitle(sectorB.name)} untuk ${qYear}.`,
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
      const [rA, rB] = matchedRegions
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
            .map((p) => {
              const pA = p.aA > 0 ? (p.rA / p.aA) * 100 : 0
              const pB = p.aB > 0 ? (p.rB / p.aB) * 100 : 0
              return {
                name: toTitle(p.prodName),
                metrics: [
                  { label: rA.name, value: `${fmt(p.rA)} ton` },
                  { label: `Capaian ${rA.name}`, value: `${pA.toFixed(1)}%` },
                  { label: rB.name, value: `${fmt(p.rB)} ton` },
                  { label: `Capaian ${rB.name}`, value: `${pB.toFixed(1)}%` },
                ],
              }
            }),
        }))
        const cmpBullets: string[] = []
        for (const [secLabel, items] of sortedSecs) {
          for (const p of items.sort((a, b) => b.aA + b.aB - (a.aA + a.aB))) {
            const pA = p.aA > 0 ? (p.rA / p.aA) * 100 : 0
            const pB = p.aB > 0 ? (p.rB / p.aB) * 100 : 0
            const diff = p.rA - p.rB
            cmpBullets.push(
              `**${secLabel} — ${toTitle(p.prodName)}:** ${rA.name} ${fmt(p.rA)} / ${fmt(p.aA)} ton (${pA.toFixed(1)}%) vs ${rB.name} ${fmt(p.rB)} / ${fmt(p.aB)} ton (${pB.toFixed(1)}%) · Selisih ${diff >= 0 ? rA.name : rB.name} +${fmt(Math.abs(diff))} ton.`,
            )
          }
        }
        cmpBullets.push(...formatTransitionBullets([qYear]))
        return withCtx({
          headline: `Perbandingan ${rA.name} vs ${rB.name} (${qYear}) per sektor & produk:`,
          sectorCards: cmpSectorCards,
          bullets: cmpBullets,
          notes: scoredNotes,
          sources: [`${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${qYear}`],
          followUps: [`Saran agar realisasi ${rA.name} tercapai`, `Cek stok ${rB.name}`],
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
      const diffReal = dA.real - dB.real
      return withCtx({
        headline: `Perbandingan ${rA.name} vs ${rB.name} (${qYear}): ${rA.name} ${dA.pct.toFixed(1)}% vs ${rB.name} ${dB.pct.toFixed(1)}%.`,
        metrics: [
          { label: rA.name, value: `${fmt(dA.real)} ton` },
          { label: `Capaian ${rA.name}`, value: `${dA.pct.toFixed(1)}%` },
          { label: rB.name, value: `${fmt(dB.real)} ton` },
          { label: `Capaian ${rB.name}`, value: `${dB.pct.toFixed(1)}%` },
        ],
        bullets: [
          `${rA.name}: Realisasi ${fmt(dA.real)} ton dari Alokasi ${fmt(dA.alok)} ton (${dA.pct.toFixed(1)}%).`,
          `${rB.name}: Realisasi ${fmt(dB.real)} ton dari Alokasi ${fmt(dB.alok)} ton (${dB.pct.toFixed(1)}%).`,
          `Selisih Realisasi: ${diffReal >= 0 ? rA.name : rB.name} lebih tinggi ${fmt(Math.abs(diffReal))} ton.`,
          ...formatTransitionBullets([qYear]),
        ],
        notes: scoredNotes,
        sources: [`${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${qYear}`],
        followUps: [`Saran agar realisasi ${rA.name} tercapai`, `Cek stok ${rB.name}`],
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
                { label: 'Selisih YoY', value: `${diff >= 0 ? '+' : ''}${fmt(diff)} ton` },
                { label: 'Pertumbuhan', value: `${yoy >= 0 ? '+' : ''}${yoy.toFixed(1)}%` },
              ],
            }
          }),
      }))
      const cmpBullets: string[] = []
      if (missingYearLabel) {
        cmpBullets.push(`Untuk periode ${missingYearLabel}, realisasi belum tercatat di sistem. Sehingga perbandingan YoY belum dapat dihitung.`)
      }
      for (const [secLabel, items] of sortedSecs) {
        for (const p of items.sort((a, b) => b.aB + b.rB - (a.aB + a.rB))) {
          const labelType = isSubsidiSec('', secLabel) ? 'Alokasi' : 'RKAP'
          if (!p.hasA || !p.hasB) {
            const availYear = p.hasB ? yB : yA
            const availReal = p.hasB ? p.rB : p.rA
            const availAlok = p.hasB ? p.aB : p.aA
            const availPct = availAlok > 0 ? ` (${((availReal / availAlok) * 100).toFixed(1)}%)` : ''
            const missYr = !p.hasA ? yA : yB
            cmpBullets.push(
              `**${secLabel} — ${toTitle(p.prodName)}:** ${missYr} belum tercatat · ${availYear}: Realisasi ${fmt(availReal)} / ${labelType} ${fmt(availAlok)} ton${availPct}.`,
            )
            continue
          }
          const pA = p.aA > 0 ? (p.rA / p.aA) * 100 : 0
          const pB = p.aB > 0 ? (p.rB / p.aB) * 100 : 0
          const diff = p.rB - p.rA
          const yoy = p.rA > 0 ? (diff / p.rA) * 100 : 0
          cmpBullets.push(
            `**${secLabel} — ${toTitle(p.prodName)}:** ${yA} ${fmt(p.rA)} / ${fmt(p.aA)} ton (${pA.toFixed(1)}%) → ${yB} ${fmt(p.rB)} / ${fmt(p.aB)} ton (${pB.toFixed(1)}%) · YoY ${diff >= 0 ? '+' : ''}${fmt(diff)} ton (${yoy >= 0 ? '+' : ''}${yoy.toFixed(1)}%).`,
          )
        }
      }
      if (matchedRegions.length > 0) {
        cmpBullets.push(...formatTransitionBullets([yA, yB]))
      }
      const cmpReply = withCtx({
        headline: missingYearLabel
          ? `Untuk periode ${missingYearLabel}, realisasi belum tercatat di sistem. Sehingga perbandingan YoY ${yA} vs ${yB} belum dapat dihitung.`
          : `Perbandingan ${yA} vs ${yB}${matchedRegion ? ` (${matchedRegion.name})` : ''} per sektor & produk:`,
        sectorCards: cmpSectorCards,
        bullets: cmpBullets,
        notes: scoredNotes,
        sources: [
          `${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${yA} & ${yB}`,
          ...(includeKorpCmp && cmpSectorCards.some((sc) => sc.sector === 'Korporasi') ? [`Korporasi ${yA} & ${yB}`] : []),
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
          `Tahun ${availYr}: Realisasi ${fmt(availD.real)} ton${availD.alok > 0 ? ` dari ${qLabel} ${fmt(availD.alok)} ton (${availD.pct.toFixed(1)}%)` : ''}.`,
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
    const diffReal = dB.real - dA.real
    const yoyPct = dA.real > 0 ? (diffReal / dA.real) * 100 : 0
    return withCtx({
      headline: `Perbandingan ${yA} vs ${yB}${matchedRegion ? ` (${matchedRegion.name})` : ''}: Realisasi ${diffReal >= 0 ? 'naik' : 'turun'} ${Math.abs(yoyPct).toFixed(1)}% (${diffReal >= 0 ? '+' : ''}${fmt(diffReal)} ton).`,
      metrics: [
        { label: `Realisasi ${yA}`, value: `${fmt(dA.real)} ton` },
        { label: `Realisasi ${yB}`, value: `${fmt(dB.real)} ton` },
        { label: 'Selisih YoY', value: `${diffReal >= 0 ? '+' : ''}${fmt(diffReal)} ton` },
        { label: 'Pertumbuhan', value: `${yoyPct >= 0 ? '+' : ''}${yoyPct.toFixed(1)}%` },
      ],
      bullets: [
        `Tahun ${yA}: Realisasi ${fmt(dA.real)} ton dari Alokasi ${fmt(dA.alok)} ton (${dA.pct.toFixed(1)}%).`,
        `Tahun ${yB}: Realisasi ${fmt(dB.real)} ton dari Alokasi ${fmt(dB.alok)} ton (${dB.pct.toFixed(1)}%).`,
        ...(matchedRegions.length > 0 ? formatTransitionBullets([yA, yB]) : []),
      ],
      notes: scoredNotes,
      sources: [`${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${yA} & ${yB}`],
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
              const pSisa = sp.alok - sp.real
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


    const revisiNotes = scoredNotes.filter((n) => n.kategori.toLowerCase().includes('revisi'))
    if (revisiNotes.length > 0) {
      for (const rn of revisiNotes.slice(0, 2)) {
        bullets.push(`**Revisi Alokasi Resmi (${rn.periode}):** ${rn.text}`)
      }
    } else {
      const shiftBulletsAdv = detectAllocationShiftBullets(filteredSalesAdv)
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
      } else {
        bullets.push(...shiftBulletsAdv)
      }
    }
    if (scoredNotes.length > 0) {
      bullets.push(`**Catatan Lapangan:** Terdapat ${scoredNotes.length} catatan di menu Informasi terkait konteks ini (lihat daftar di bawah).`)
    }


    const sources = [
      `${isKorpAdv ? 'Korporasi' : 'Penjualan'} ${qYear}`,
      ...(includeKorpAdv && advSectorCards?.some((sc) => sc.sector === 'Korporasi') ? [`Korporasi ${qYear}`] : []),
      ...(stokSafety > 0 ? [`Stok ${qYear}`] : []),
      ...(!matchedRegion && lini1ProdAdv > 0 ? [`Lini 1 ${qYear}`] : []),
      ...(totalDistAdv > 0 ? [`Distribusi ${qYear}`] : []),
      ...(showHargaInAdv ? [`Harga Global ${qYear}`] : []),
      ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : []),
    ]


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
      notes: scoredNotes,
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
            : `Belum ada data stok per wilayah untuk ${scopeLabel || qYear}.`,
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
            : ['Belum ada data stok wilayah aktif untuk filter ini.'],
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
            : ['**Status Stok:** Belum ada data stok untuk filter ini.']),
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
        ? `Belum ada data stok untuk ${scopeLabel || qYear}${isKorpSector ? ' (stok sektor Korporasi tidak dicatat terpisah pada tabel STOK)' : ''}.`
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
  if (asksDistAdvice && distribusiData.length > 0) {
    const rows = distribusiData.filter((r) => {
      if (!period.matchesPeriod(r.PERIODE)) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector && !matchesSelectedSector(r, false)) return false
      return true
    })
    let truk = 0
    let kapal = 0
    let inbag = 0
    let curah = 0
    const byMonth = new Map<string, number>()
    const byRegion = new Map<string, { name: string; total: number }>()
    for (const r of rows) {
      const v = num(r.TONASE)
      if (v <= 0) continue
      if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') kapal += v
      else truk += v
      if (txt(r.KEMASAN).toUpperCase() === 'CURAH') curah += v
      else inbag += v
      const p = txt(r.PERIODE)
      if (/^\d{4}-\d{2}$/.test(p)) byMonth.set(p, (byMonth.get(p) || 0) + v)
      const rid = txt(r.WILAYAH_ID)
      if (rid) {
        const cur = byRegion.get(rid) || { name: regionName(rid), total: 0 }
        cur.total += v
        byRegion.set(rid, cur)
      }
    }
    const total = truk + kapal
    const sortedMonths = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b))
    const bullets: string[] = []
    if (total > 0) {
      const trukShare = (truk / total) * 100
      const kapalShare = (kapal / total) * 100
      const dominantMode = truk >= kapal ? 'Truk' : 'Kapal'
      const dominantShare = Math.max(trukShare, kapalShare)
      bullets.push(
        `**Komposisi moda transportasi:** **${dominantMode}** mendominasi distribusi sebesar **${dominantShare.toFixed(1).replace('.', ',')}%** (Truk ${fmt(truk)} ton vs Kapal ${fmt(kapal)} ton). Pastikan ketersediaan armada dan jadwal muat pada moda utama tetap terjaga.`,
      )
      const curahShare = (curah / total) * 100
      bullets.push(
        `**Komposisi kemasan:** Distribusi **Inbag** tercatat **${fmt(inbag)} ton** (${(100 - curahShare).toFixed(1).replace('.', ',')}%) dan **Curah** **${fmt(curah)} ton** (${curahShare.toFixed(1).replace('.', ',')}%).`,
      )
      const topReg = [...byRegion.values()].sort((a, b) => b.total - a.total)[0]
      if (topReg) {
        bullets.push(
          `**Konsentrasi wilayah terbesar:** **${toTitle(topReg.name)}** menyerap **${fmt(topReg.total)} ton** (**${fmtPct((topReg.total / total) * 100)}** dari total distribusi).`,
        )
      }
      if (sortedMonths.length >= 2) {
        const [lastP, lastV] = sortedMonths[sortedMonths.length - 1]
        const [prevP, prevV] = sortedMonths[sortedMonths.length - 2]
        if (prevV > 0) {
          const momPct = ((lastV - prevV) / prevV) * 100
          const sign = momPct >= 0 ? '+' : ''
          const lastLbl = fmtPeriod(lastP)
          const prevLbl = fmtPeriod(prevP)
          if (Math.abs(momPct) >= 25) {
            bullets.push(
              `**Deteksi perubahan tajam antar-bulan:** Volume **${lastLbl}** (${fmt(lastV)} ton) berubah **${sign}${momPct.toFixed(1).replace('.', ',')}%** dibanding **${prevLbl}** (${fmt(prevV)} ton). Disarankan meninjau faktor jadwal pengiriman, ketersediaan armada, atau permintaan wilayah pada periode tersebut.`,
            )
          } else {
            bullets.push(
              `**Stabilitas arus distribusi:** Volume **${lastLbl}** (${fmt(lastV)} ton) relatif stabil (**${sign}${momPct.toFixed(1).replace('.', ',')}%**) dibandingkan **${prevLbl}** (${fmt(prevV)} ton).`,
            )
          }
        }
      }
    } else {
      bullets.push('Belum ada data distribusi pada periode dan filter yang dipilih.')
    }
    return withCtx({
      headline: `Evaluasi & Rekomendasi Distribusi ${scopeLabel || qYear}: Total penyaluran tercatat **${fmt(total)} ton**.`,
      metrics: [
        { label: 'Total Distribusi', value: `${fmt(total)} ton` },
        { label: 'Truk', value: `${fmt(truk)} ton` },
        { label: 'Kapal', value: `${fmt(kapal)} ton` },
        { label: 'Inbag / Curah', value: `${fmt(inbag)} / ${fmt(curah)}` },
      ],
      bullets,
      notes: scoredNotes,
      sources: [`Data Distribusi ${qYear}`],
      followUps: ['Saran lini 1?', 'Saran stok?', 'Proyeksi akhir tahun subsidi'],
    }, rows.length)
  }

  if (isDist) {
    const rows = distribusiData.filter((r) => {
      if (!period.matchesPeriod(r.PERIODE)) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector && !matchesSelectedSector(r, false)) return false
      return true
    })
    if (!matchedSector || !matchedProduct) {
      const spMap = new Map<string, { secName: string; prodName: string; truk: number; kapal: number; inbag: number; curah: number }>()
      for (const r of rows) {
        const secId = txt(r.SEKTOR_ID) || 'LAINNYA'
        const secLabel = secId === 'LAINNYA' ? 'Lainnya' : sectorName(secId)
        const pid = txt(r.PRODUK_ID)
        const spKey = `${secId}|${pid}`
        const cur = spMap.get(spKey) || { secName: secLabel, prodName: productName(pid), truk: 0, kapal: 0, inbag: 0, curah: 0 }
        const v = num(r.TONASE)
        if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') cur.kapal += v
        else cur.truk += v
        if (txt(r.KEMASAN).toUpperCase() === 'CURAH') cur.curah += v
        else cur.inbag += v
        spMap.set(spKey, cur)
      }
      const secGroups = new Map<string, Array<{ secName: string; prodName: string; truk: number; kapal: number; inbag: number; curah: number }>>()
      for (const item of spMap.values()) {
        if (item.truk + item.kapal <= 0) continue
        const sLabel = toTitle(item.secName)
        const arr = secGroups.get(sLabel) || []
        arr.push(item)
        secGroups.set(sLabel, arr)
      }
      const sortedSecs = [...secGroups.entries()].sort(
        ([a], [b]) => sectorRankMid(a) - sectorRankMid(b) || a.localeCompare(b),
      )
      const bullets: string[] = []
      const sectorCards = sortedSecs.map(([secLabel, items]) => ({
        sector: secLabel,
        products: items
          .sort((a, b) => b.truk + b.kapal - (a.truk + a.kapal))
          .map((item) => {
            const tot = item.truk + item.kapal
            bullets.push(
              `**${secLabel} — ${toTitle(item.prodName)}:** Total ${fmt(tot)} ton (Truk ${fmt(item.truk)} · Kapal ${fmt(item.kapal)} · Inbag ${fmt(item.inbag)} · Curah ${fmt(item.curah)}).`,
            )
            return {
              name: toTitle(item.prodName),
              metrics: [
                { label: 'Total Distribusi', value: `${fmt(tot)} ton` },
                { label: 'Truk / Kapal', value: `${fmt(item.truk)} / ${fmt(item.kapal)}` },
                { label: 'Inbag', value: `${fmt(item.inbag)} ton` },
                { label: 'Curah', value: `${fmt(item.curah)} ton` },
              ],
            }
          }),
      }))
      return withCtx({
        headline: `Rincian Distribusi ${scopeLabel || qYear} per sektor & produk:`,
        sectorCards: sectorCards.length > 0 ? sectorCards : undefined,
        bullets: bullets.length > 0 ? bullets : ['Belum ada data distribusi pada filter ini.'],
        notes: scoredNotes,
        sources: [`Data Distribusi ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
        followUps: [
          matchedRegion ? `Cek stok ${matchedRegion.name}` : 'Cek stok di bawah safety',
          'Provinsi capaian terendah',
        ],
      }, rows.length)
    }


    let truk = 0
    let kapal = 0
    let inbag = 0
    let curah = 0
    for (const r of rows) {
      const v = num(r.TONASE)
      if (txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL') kapal += v
      else truk += v
      if (txt(r.KEMASAN).toUpperCase() === 'CURAH') curah += v
      else inbag += v
    }
    const total = truk + kapal
    return withCtx({
      headline: `Total Distribusi ${scopeLabel || qYear} tercatat ${fmt(total)} ton.`,
      metrics: [
        { label: 'Total Distribusi', value: `${fmt(total)} ton` },
        { label: 'Truk / Kapal', value: `${fmt(truk)} / ${fmt(kapal)}` },
        { label: 'Inbag', value: `${fmt(inbag)} ton` },
        { label: 'Curah', value: `${fmt(curah)} ton` },
      ],
      notes: scoredNotes,
      sources: [`Data Distribusi ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: [
        matchedRegion ? `Cek stok ${matchedRegion.name}` : 'Cek stok di bawah safety',
        'Provinsi capaian terendah',
      ],
    }, rows.length)
  }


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
        bullets: bullets.length > 0 ? bullets : ['Belum ada data produksi Lini 1 pada periode ini.'],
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
        : `Belum ada data Harga Global untuk tahun ${qYear}.`,
      bullets: rows.slice(0, 6).map((r) => `**${fmtPeriod(r.PERIODE)} · ${displayHargaProd(r)} · ${getHargaMarket(r)}:** USD ${fmt(num(r.HARGA))}/ton`),
      notes: scoredNotes,
      sources: [`Harga Global ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: ['Saran agar realisasi tercapai', 'Berapa alokasi subsidi Sumatera Barat?'],
    }, rows.length)
  }


  // Penyakit 2: Island-level filter (Kalimantan, Sumatera, Jawa, Sulawesi) & Korporasi market filter (Ekspor / Dalam Negeri)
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
              const pSisa = sp.alok - sp.real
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
    if (!isRanking) {
      const clar = buildClarificationFollowUps(plan, {
        years: availableYears,
        sectorNames: sectorList.map((s) => s.name),
        productNames: prodList.map((p) => p.name),
      })
      clarifyFollowUps = clar.followUps
      if (clar.hintBullet) detailBullets.push(clar.hintBullet)
    }


    const qRankLow = normalizeAiText(rawQuestion)
    const asksAlokRank = /\b(alokasi|rkap|pagu)\b/.test(qRankLow) && !/\b(realisasi|capaian|serapan)\b/.test(qRankLow)
    const asksVolumeRank =
      !/\b(capaian|serapan|persen|persentase|%)\b/.test(qRankLow) &&
      /\b(realisasi|alokasi|rkap|tonase|volume|terbesar|terbanyak|terkecil|tersedikit)\b/.test(qRankLow)
    const isRankRegionAllowed = (wid: string, wname: string) => {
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
      .slice(0, 5)
      .map(
        (w, i) =>
          `${i + 1}. **${toTitle(w.name)}:** ${fmt(w.real)} / ${fmt(w.alok)} ton (${fmtPct(
            w.alok > 0 ? (w.real / w.alok) * 100 : 0,
          )})`,
      )


    const rankingBullets: string[] = []
    if (isRanking && !matchedRegion) {
      if (showPerSectorProductCards) {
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
    const salesRevisiNotes = scoredNotes.filter((n) => n.kategori.toLowerCase().includes('revisi'))
    if (salesRevisiNotes.length > 0) {
      for (const rn of salesRevisiNotes.slice(0, 2)) {
        detailBullets.push(`**Revisi Alokasi (${rn.periode}):** ${rn.text}`)
      }
    } else if (matchedRegion && matchedSector && matchedProduct) {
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






    const singleProdSuffix = !matchedProduct && prodList.length === 1 ? ` (${toTitle(prodList[0].name)})` : ''
    const headline =
      filteredSales.length > 0
        ? asksProductList
          ? `Produk ${matchedSector ? `${toTitle(matchedSector.name)} ` : ''}${matchedRegion ? `di ${toTitle(matchedRegion.name)} ` : ''}(${qYear}) berdasarkan data penyaluran: ${prodList.map((p) => toTitle(p.name)).join(', ')} (${prodList.length} produk):`
          : asksRegionList && byProv.size > 0
            ? `Wilayah penyaluran ${scopeLabel || qYear} berdasarkan data (${byProv.size} wilayah): ${[...byProv.values()].sort((a, b) => b.alok - a.alok).slice(0, 5).map((w) => toTitle(w.name)).join(', ')}${byProv.size > 5 ? ', dll.' : ''}:`
            : isRanking && !matchedRegion
              ? `Peringkat ${asksAlokRank ? (isLowest ? 'alokasi terkecil' : 'alokasi terbesar') : asksVolumeRank ? (isLowest ? 'volume terkecil' : 'volume terbesar') : (isLowest ? 'capaian terendah' : 'capaian tertinggi')} ${scopeLabel || qYear}${showPerSectorProductCards ? ' (rincian per sektor & produk)' : ''}:`
              : showPerSectorProductCards
                ? `Rincian ${scopeLabel || `Alokasi & Realisasi ${qYear}`} per sektor & produk:${matchedRegion && matchedProduct ? ` Realisasi total ${fmt(totalReal)} ton.` : ''}`
                : isSisaAlokasiOnly
                  ? `${scopeLabel || `Penjualan ${qYear}`}${singleProdSuffix}: Realisasi penyaluran tercatat ${fmt(totalReal)} ton (penyaluran sisa alokasi).`
                  : `${scopeLabel || `Penjualan ${qYear}`}${singleProdSuffix}: ${matchedSector && !isSubsidiSec(matchedSector.id, matchedSector.name) ? 'RKAP' : 'Alokasi'} tercatat ${fmt(totalAlok)} ton dengan Realisasi ${fmt(totalReal)} ton (${fmtPct(pct)}).`
        : regionTransCheck && regionTransCheck.reason
          ? `Tidak ada data penyaluran untuk ${scopeLabel || qYear} karena ${toTitle(matchedRegion!.name)} ${regionTransCheck.reason}.`
          : `Belum ada angka penjualan/alokasi untuk ${scopeLabel || qYear}.`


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
          headline: `Belum ada angka di tabel Penjualan untuk ${scopeLabel || qYear}, tetapi ditemukan ${fbMatches.length} dokumen relevan di Arsip Dokumen:`,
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
    return withCtx({
      headline,
      metrics:
        filteredSales.length > 0 && !showPerSectorProductCards
          ? [
            { label: salesTargetLbl, value: `${fmt(totalAlok)} ton` },
            { label: 'Realisasi', value: `${fmt(totalReal)} ton` },
            sisa < 0
              ? { label: 'Kelebihan', value: `+${fmt(Math.abs(sisa))} ton` }
              : { label: `Sisa ${salesTargetLbl}`, value: `${fmt(sisa)} ton` },
            { label: 'Capaian', value: isSisaAlokasiOnly ? 'Sisa Alokasi' : fmtPct(pct) },
          ]
          : undefined,
      sectorCards: salesSectorCards,
      bullets: isRanking && !matchedRegion ? rankingBullets : detailBullets,
      notes: scoredNotes,
      sources: [
        `${isKorp ? 'Korporasi' : 'Penjualan'} ${qYear}`,
        ...(includeKorpInGeneral && salesSectorCards?.some((sc) => sc.sector === 'Korporasi') ? [`Korporasi ${qYear}`] : []),
        ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : []),
      ],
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


  return withCtx({
    headline: `Saya belum menemukan metrik atau catatan spesifik untuk "${rawQuestion}". Coba sebutkan wilayah, produk, atau metrik (contoh: alokasi, realisasi, stok, distribusi).`,
    sources: ['BISAin Aja · Asisten'],
    followUps: ['Berapa alokasi subsidi Sumatera Barat?', 'Provinsi capaian terendah', 'Cek stok di bawah safety', 'Ringkasan distribusi truk dan kapal'],
  }, 0)
}


export function isVoiceSupported(): boolean {
  if (typeof window === 'undefined') return false
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}


export function startVoiceRecognition(handlers: {
  onTranscript: (text: string, isFinal: boolean) => void
  onEnd: () => void
  onError: (msg: string) => void
}): (() => void) | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string
      interimResults: boolean
      maxAlternatives: number
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null
      onerror: ((ev: { error?: string }) => void) | null
      onend: (() => void) | null
      start: () => void
      stop: () => void
    }
    webkitSpeechRecognition?: new () => {
      lang: string
      interimResults: boolean
      maxAlternatives: number
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null
      onerror: ((ev: { error?: string }) => void) | null
      onend: (() => void) | null
      start: () => void
      stop: () => void
    }
  }
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
  if (!Ctor) {
    handlers.onError('Browser ini belum mendukung input suara.')
    return null
  }
  const rec = new Ctor()
  rec.lang = 'id-ID'
  rec.interimResults = true
  rec.maxAlternatives = 1


  rec.onresult = (ev) => {
    let text = ''
    let isFinal = false
    for (let i = 0; i < ev.results.length; i++) {
      const res = ev.results[i]
      if (res && res[0]) text += res[0].transcript
      if (res?.isFinal) isFinal = true
    }
    handlers.onTranscript(text.trim(), isFinal)
  }


  rec.onerror = (ev) => {
    const code = ev?.error || ''
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      handlers.onError('Izin mikrofon ditolak oleh browser.')
    } else if (code !== 'aborted' && code !== 'no-speech') {
      handlers.onError('Gagal menangkap suara, coba lagi.')
    }
  }


  rec.onend = () => {
    handlers.onEnd()
  }


  try {
    rec.start()
  } catch {
    handlers.onError('Mikrofon sedang sibuk, coba lagi.')
    return null
  }
  return () => {
    try {
      rec.stop()
    } catch {
      // ignore
    }
  }
}


export function formatChatLogAsText(
  messages: LocalAiMessage[],
  meta?: { page?: string; activeYear?: string },
): string {
  const exportedAt = new Date().toISOString()
  const lines: string[] = [
    '=== APP BISA INTELLIGENCE — LOG PERCAKAPAN ===',
    `Diekspor : ${exportedAt}`,
    ...(meta?.page ? [`Halaman  : ${meta.page}`] : []),
    ...(meta?.activeYear ? [`Tahun    : ${meta.activeYear}`] : []),
    `Jumlah   : ${messages.length} pesan`,
    '==============================================',
    '',
  ]


  messages.forEach((msg, idx) => {
    const timeStr = msg.timestamp ? ` [${msg.timestamp}]` : ''
    if (msg.role === 'user') {
      lines.push(`[#${idx + 1}] USER${timeStr}:`)
      lines.push(msg.text)
      lines.push('')
      return
    }
    lines.push(`[#${idx + 1}] APP BISA INTELLIGENCE${timeStr}:`)
    if (msg.reply) {
      lines.push(formatReplyForWhatsApp(msg.reply))
      if (msg.reply.debug) {
        const d = msg.reply.debug
        const parts = [
          `intent=${d.intent}`,
          d.isRanking ? `ranking=${d.isLowest ? 'terendah' : 'tertinggi'}` : '',
          `tahun=${d.year}`,
          d.monthLabel ? `bulan=${d.monthLabel}` : '',
          d.matchedSector ? `sektor=${d.matchedSector}` : '',
          d.matchedProducts?.length ? `produk=${d.matchedProducts.join(',')}` : '',
          d.matchedRegions?.length ? `wilayah=${d.matchedRegions.join(',')}` : '',
        ].filter(Boolean)
        lines.push(`[Debug: ${parts.join(' | ')}]`)
      }
    } else {
      lines.push(msg.text)
    }
    lines.push('')
    lines.push('----------------------------------------------')
    lines.push('')
  })


  return lines.join('\n')
}


export function formatChatLogAsJson(
  messages: LocalAiMessage[],
  meta?: { page?: string; activeYear?: string },
): string {
  const payload = {
    app: 'BISAin Aja · Asisten',
    exportedAt: new Date().toISOString(),
    page: meta?.page ?? null,
    activeYear: meta?.activeYear ?? null,
    totalMessages: messages.length,
    messages: messages.map((m, idx) => ({
      index: idx + 1,
      id: m.id,
      role: m.role,
      timestamp: m.timestamp ?? null,
      text: m.text,
      formattedReply: m.reply ? formatReplyForWhatsApp(m.reply) : undefined,
      reply: m.reply
        ? {
          headline: m.reply.headline,
          metrics: m.reply.metrics,
          sectorCards: m.reply.sectorCards,
          bullets: m.reply.bullets,
          notes: m.reply.notes,
          sources: m.reply.sources,
          followUps: m.reply.followUps,
          resolvedContext: m.reply.resolvedContext,
          debug: m.reply.debug,
        }
        : undefined,
    })),
  }
  return JSON.stringify(payload, null, 2)
}


export function downloadChatLog(
  messages: LocalAiMessage[],
  format: 'txt' | 'json',
  meta?: { page?: string; activeYear?: string },
): void {
  if (messages.length === 0 || typeof window === 'undefined') return
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const content =
    format === 'json' ? formatChatLogAsJson(messages, meta) : formatChatLogAsText(messages, meta)
  const mime = format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8'
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `appbisa-ai-log-${stamp}.${format}`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}


const AI_AUDIT_STORAGE_KEY = 'appbisa_ai_chat_audit_log_v1'


export function getChatAuditLog(): LocalAiAuditEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(AI_AUDIT_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as LocalAiAuditEntry[]) : []
  } catch {
    return []
  }
}


export function appendChatAuditEntry(
  entry: Omit<LocalAiAuditEntry, 'id' | 'timestamp'>,
): string {
  const newId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  if (typeof window === 'undefined') return newId
  try {
    const existing = getChatAuditLog()
    const next: LocalAiAuditEntry = {
      id: newId,
      timestamp: new Date().toISOString(),
      ...entry,
    }
    const merged = [...existing, next].slice(-500)
    localStorage.setItem(AI_AUDIT_STORAGE_KEY, JSON.stringify(merged))
  } catch {
    // ignore storage quota errors
  }

  void saveAiChatLog({
    page: entry.page,
    active_year: entry.activeYear,
    question: entry.question,
    reply: entry.reply,
  }).catch(() => { })
  return newId
}

export function updateChatAuditFeedback(auditId: string, feedback?: 'up' | 'down'): void {
  if (typeof window === 'undefined' || !auditId) return
  try {
    const existing = getChatAuditLog()
    const next = existing.map((item) =>
      item.id === auditId ? { ...item, feedback } : item,
    )
    localStorage.setItem(AI_AUDIT_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
}


export function clearChatAuditLog(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(AI_AUDIT_STORAGE_KEY)
  } catch {
    // ignore
  }
}


export interface DeduplicatedAuditGroup {
  normalizedQuestion: string
  question: string
  count: number
  firstSeen: string
  lastSeen: string
  users: string[]
  pages: string[]
  activeYears: string[]
  formattedReply: string
  reply: LocalAiReply
}


export function deduplicateAndSortAuditLogs(entries: LocalAiAuditEntry[]): DeduplicatedAuditGroup[] {
  const groups = new Map<string, DeduplicatedAuditGroup>()
  const questionTotalCount = new Map<string, number>()


  for (const entry of entries) {
    const normQ = entry.question.trim().toLowerCase().replace(/\s+/g, ' ')
    const formatted = formatReplyForWhatsApp(entry.reply)
    const replyKey = `${entry.reply.headline}||${entry.reply.debug?.intent || ''}||${entry.reply.debug?.year || ''}||${formatted}`
    const compositeKey = `${normQ}||${replyKey}`


    questionTotalCount.set(normQ, (questionTotalCount.get(normQ) || 0) + 1)


    const existing = groups.get(compositeKey)
    if (!existing) {
      groups.set(compositeKey, {
        normalizedQuestion: normQ,
        question: entry.question.trim(),
        count: 1,
        firstSeen: entry.timestamp,
        lastSeen: entry.timestamp,
        users: entry.username ? [entry.username] : [],
        pages: entry.page ? [entry.page] : [],
        activeYears: entry.activeYear ? [entry.activeYear] : [],
        formattedReply: formatted,
        reply: entry.reply,
      })
    } else {
      existing.count += 1
      if (entry.timestamp < existing.firstSeen) existing.firstSeen = entry.timestamp
      if (entry.timestamp > existing.lastSeen) existing.lastSeen = entry.timestamp
      if (entry.username && !existing.users.includes(entry.username)) existing.users.push(entry.username)
      if (entry.page && !existing.pages.includes(entry.page)) existing.pages.push(entry.page)
      if (entry.activeYear && !existing.activeYears.includes(entry.activeYear)) existing.activeYears.push(entry.activeYear)
    }
  }


  return [...groups.values()].sort((a, b) => {
    const totA = questionTotalCount.get(a.normalizedQuestion) || a.count
    const totB = questionTotalCount.get(b.normalizedQuestion) || b.count
    if (totB !== totA) return totB - totA
    const qCmp = a.normalizedQuestion.localeCompare(b.normalizedQuestion)
    if (qCmp !== 0) return qCmp
    if (b.count !== a.count) return b.count - a.count
    return b.lastSeen.localeCompare(a.lastSeen)
  })
}


export function formatAuditLogAsText(entries: LocalAiAuditEntry[]): string {
  const exportedAt = new Date().toISOString()
  const grouped = deduplicateAndSortAuditLogs(entries)
  const lines: string[] = [
    '=== APP BISA INTELLIGENCE — AUDIT LOG PERCAKAPAN (TERDEDUPLIKASI) ===',
    `Diekspor          : ${exportedAt}`,
    `Total Percakapan  : ${entries.length} kali`,
    `Pola Unik         : ${grouped.length} pasang tanya-jawab`,
    '=====================================================================',
    '',
  ]
  grouped.forEach((g, idx) => {
    lines.push(
      `[#${idx + 1}] Ditanyakan ${g.count}x | User: ${g.users.join(', ') || '-'} | Halaman: ${g.pages.join(', ') || '-'}${g.activeYears.length ? ` | Tahun: ${g.activeYears.join(', ')}` : ''} | Terakhir: ${g.lastSeen}`,
    )
    lines.push(`PERTANYAAN: ${g.question}`)
    lines.push('JAWABAN:')
    lines.push(g.formattedReply)
    if (g.reply.debug) {
      const d = g.reply.debug
      const parts = [
        `intent=${d.intent}`,
        d.isRanking ? `ranking=${d.isLowest ? 'terendah' : 'tertinggi'}` : '',
        `tahun=${d.year}`,
        d.monthLabel ? `bulan=${d.monthLabel}` : '',
        d.matchedSector ? `sektor=${d.matchedSector}` : '',
        d.matchedProducts?.length ? `produk=${d.matchedProducts.join(',')}` : '',
        d.matchedRegions?.length ? `wilayah=${d.matchedRegions.join(',')}` : '',
      ].filter(Boolean)
      lines.push(`[Debug: ${parts.join(' | ')}]`)
    }
    lines.push('')
    lines.push('---------------------------------------------------------------------')
    lines.push('')
  })
  return lines.join('\n')
}


export function formatAuditLogAsJson(entries: LocalAiAuditEntry[]): string {
  const grouped = deduplicateAndSortAuditLogs(entries)
  return JSON.stringify(
    {
      app: 'BISAin Aja · Asisten',
      type: 'chat_audit_log_deduplicated',
      exportedAt: new Date().toISOString(),
      totalRawEntries: entries.length,
      totalUniqueGroups: grouped.length,
      entries: grouped.map((g, idx) => ({
        index: idx + 1,
        count: g.count,
        firstSeen: g.firstSeen,
        lastSeen: g.lastSeen,
        users: g.users,
        pages: g.pages,
        activeYears: g.activeYears,
        question: g.question,
        formattedReply: g.formattedReply,
        reply: g.reply,
      })),
    },
    null,
    2,
  )
}


export function downloadChatAuditLog(format: 'txt' | 'json', externalEntries?: LocalAiAuditEntry[]): void {
  const entries = externalEntries ?? getChatAuditLog()
  if (entries.length === 0 || typeof window === 'undefined') return
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const content = format === 'json' ? formatAuditLogAsJson(entries) : formatAuditLogAsText(entries)
  const mime = format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8'
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `appbisa-ai-audit-log-${stamp}.${format}`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}