import type { DataRecord, RegionTransitionRule } from './api'

export interface LocalAiLastContext {
  regionId?: string
  productId?: string
  sectorId?: string
  year?: string
}

export interface LocalAiReply {
  headline: string
  metrics?: Array<{ label: string; value: string; sub?: string }>
  productGroups?: Array<{ title: string; metrics: Array<{ label: string; value: string; sub?: string }> }>
  sectorCards?: Array<{
    sector: string
    products: Array<{ name: string; metrics: Array<{ label: string; value: string; sub?: string }> }>
  }>
  bullets?: string[]
  notes?: Array<{ kategori: string; periode: string; text: string; meta: string }>
  sources: string[]
  followUps: string[]
  resolvedContext?: LocalAiLastContext
}

export interface LocalAiMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  reply?: LocalAiReply
}

export interface LocalAiContext {
  salesData: DataRecord[]
  stockData: DataRecord[]
  korporasiData: DataRecord[]
  distribusiData: DataRecord[]
  lini1Data: DataRecord[]
  hargaGlobalData: DataRecord[]
  infoAiData: DataRecord[]
  sectors: DataRecord[]
  products: DataRecord[]
  regions: DataRecord[]
  activeYear: string
  regionTransitions?: RegionTransitionRule[]
  lastContext?: LocalAiLastContext
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

const REGION_ALIASES: Record<string, string[]> = {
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

const FILLER_WORDS = new Set([
  'tolong', 'dong', 'coba', 'berapa', 'brp', 'cek', 'ya', 'yang', 'di', 'ke',
  'untuk', 'dari', 'dan', 'atau', 'apa', 'bagaimana', 'gimana', 'ada', 'ini',
  'itu', 'saja', 'aja', 'kira', 'tahun', 'bulan', 'saat', 'sekarang', 'info',
  'informasi', 'data', 'jumlah', 'total', 'nya',
])

const MONTH_KEYWORDS: Array<{ idx: number; keys: string[] }> = [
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

const txt = (v: unknown) => String(v ?? '').trim()

function num(v: unknown): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

function fmt(n: number, dec = 2): string {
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

function normalizeAiText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/([a-z0-9])[-/]([a-z0-9])/g, '$1 $2')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\bsumatra\b/g, 'sumatera')
    .replace(/\blini\s+(satu|i)\b/g, 'lini 1')
    .replace(/\s+/g, ' ')
    .trim()
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false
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

export function answerLocalAi(rawQuestion: string, ctx: LocalAiContext): LocalAiReply {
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
    activeYear,
    regionTransitions = [],
    lastContext,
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
  const regionName = (id: unknown) =>
    mapMultiId(id, (s) => txt(regions.find((x) => txt(x.WILAYAH_ID) === s)?.NAMA_WILAYAH), 'Nasional')

  const norm = normalizeAiText(rawQuestion)
  const tokens = norm.split(' ').filter((w) => w && !FILLER_WORDS.has(w))
  const hasAny = (kws: string[]) =>
    kws.some((kw) => norm.includes(kw) || tokens.some((tk) => editDistanceAtMostOne(tk, kw)))

  const yearsMentioned = [...new Set(norm.match(/\b(202[0-9])\b/g) || [])]
  const isFollowUpCue = hasAny([
    'kalau', 'bagaimana', 'gimana', 'stoknya', 'kuotanya', 'realisasinya', 'distribusinya', 'sarannya', 'harganya', 'itu', 'tersebut',
  ])
  const nowDate = new Date()
  const currentCalendarYear = String(nowDate.getFullYear())
  const hasCurrentYearData = [...salesData, ...stockData, ...korporasiData, ...distribusiData, ...lini1Data, ...hargaGlobalData].some(
    (r) => yearOf(r.PERIODE) === currentCalendarYear,
  )
  const defaultYear = hasCurrentYearData ? currentCalendarYear : activeYear
  let qYear = yearsMentioned[0] || defaultYear
  if (yearsMentioned.length === 0) {
    if (hasAny(['tahun lalu', 'tahun kemarin', 'thn lalu'])) {
      qYear = String(Number(defaultYear || nowDate.getFullYear()) - 1)
    } else if (hasAny(['tahun ini', 'thn ini'])) {
      qYear = currentCalendarYear
    }
  }

  let qMonths: number[] | null = null
  let periodCustomLabel = ''

  // 2a. Triwulan / Kuartal / Semester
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

  // 2b. Nama bulan (termasuk rentang "januari sampai juli")
  if (!qMonths) {
    const foundMonthIdxs: number[] = []
    for (const m of MONTH_KEYWORDS) {
      const idxPos = m.keys
        .map((k) => {
          const pad = ` ${norm} `
          return pad.indexOf(` ${k} `)
        })
        .find((pos) => pos >= 0)
      if (idxPos !== undefined) foundMonthIdxs.push(m.idx)
    }
    if (foundMonthIdxs.length >= 2 && /\b(sampai|hingga|sd|s d|ke)\b/.test(norm)) {
      const minM = Math.min(...foundMonthIdxs)
      const maxM = Math.max(...foundMonthIdxs)
      qMonths = Array.from({ length: maxM - minM + 1 }, (_, k) => minM + k)
      periodCustomLabel = `${MONTHS[minM]}–${MONTHS[maxM]}`
    } else if (foundMonthIdxs.length >= 1) {
      qMonths = [foundMonthIdxs[0]]
    }
  }

  // 2c. Angka bulan ("bulan 7", "bln 07", "bulan ke 7", "2026 07", "07 2026")
  if (!qMonths) {
    const numMonthMatch =
      norm.match(/\b(?:bulan|bln)\s*(?:ke\s*)?(1[0-2]|0?[1-9])\b/) ||
      norm.match(/\b202[0-9]\s+(1[0-2]|0?[1-9])\b/) ||
      norm.match(/\b(1[0-2]|0?[1-9])\s+202[0-9]\b/)
    if (numMonthMatch) {
      const mNum = Number(numMonthMatch[1])
      if (mNum >= 1 && mNum <= 12) qMonths = [mNum - 1]
    }
  }

  // 2d. Bulan relatif ("bulan ini", "bulan lalu", "bulan kemarin")
  if (!qMonths) {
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

  const qMonthIdx: number | null = qMonths && qMonths.length === 1 ? qMonths[0] : null
  const matchesMonth = (p: unknown) => qMonths === null || qMonths.includes(monthOf(p))
  const monthLabel = periodCustomLabel || (qMonthIdx !== null ? MONTHS[qMonthIdx] : '')

  const matchedRegions: { id: string; name: string }[] = []
  let normForReg = ` ${norm} `
  const sortedRegions = [...regions].sort(
    (a, b) => normalizeAiText(txt(b.NAMA_WILAYAH)).length - normalizeAiText(txt(a.NAMA_WILAYAH)).length,
  )
  for (const r of sortedRegions) {
    const rId = txt(r.WILAYAH_ID)
    const rName = txt(r.NAMA_WILAYAH)
    const rLow = normalizeAiText(rName)
    if (!rLow || rLow === 'nasional' || rLow === 'all') continue
    let found = normForReg.includes(` ${rLow} `)
    if (found) {
      normForReg = normForReg.replace(` ${rLow} `, ' ')
    }
    if (!found) {
      for (const aliasList of Object.values(REGION_ALIASES)) {
        const regionMatchesAlias = aliasList.some((al) => rLow === al || ` ${rLow} `.includes(` ${al} `))
        const queryMatchesAlias = aliasList.some((al) => normForReg.includes(` ${al} `))
        if (regionMatchesAlias && queryMatchesAlias) {
          found = true
          for (const al of aliasList) normForReg = normForReg.replace(` ${al} `, ' ')
          break
        }
      }
    }
    if (!found) {
      const rWords = rLow.split(' ').filter((w) => w.length >= 4)
      if (rWords.length >= 2 && rWords.every((rw) => tokens.some((tk) => editDistanceAtMostOne(tk, rw)))) {
        found = true
      }
    }
    if (found && !matchedRegions.some((m) => m.id === rId)) {
      matchedRegions.push({ id: rId, name: rName })
    }
  }
  let matchedRegion: { id: string; name: string } | null = matchedRegions[0] || null

  const matchedProducts: { id: string; name: string }[] = []
  let normForProd = ` ${norm} `
  const sortedProducts = [...products].sort(
    (a, b) => normalizeAiText(txt(b.NAMA_PRODUK)).length - normalizeAiText(txt(a.NAMA_PRODUK)).length,
  )
  for (const p of sortedProducts) {
    const pId = txt(p.PRODUK_ID)
    const pName = txt(p.NAMA_PRODUK)
    const pLow = normalizeAiText(pName)
    if (!pLow) continue
    const exactMatch = normForProd.includes(` ${pLow} `)
    const prodTokens = normForProd.trim().split(' ').filter(Boolean)
    const singleWordTokenMatch =
      !pLow.includes(' ') && prodTokens.some((tk) => tk === pLow || (tk.length >= 4 && editDistanceAtMostOne(tk, pLow)))
    if ((exactMatch || singleWordTokenMatch) && !matchedProducts.some((m) => m.id === pId)) {
      matchedProducts.push({ id: pId, name: pName })
      normForProd = normForProd.replace(` ${pLow} `, ' ')
    }
  }
  let matchedProduct: { id: string; name: string } | null = matchedProducts[0] || null

  let matchedSector: { id: string; name: string } | null = null
  const sortedSectors = [...sectors].sort(
    (a, b) => normalizeAiText(txt(b.NAMA_SEKTOR)).length - normalizeAiText(txt(a.NAMA_SEKTOR)).length,
  )
  for (const s of sortedSectors) {
    const sId = txt(s.SEKTOR_ID)
    const sName = txt(s.NAMA_SEKTOR)
    const sLow = normalizeAiText(sName)
    if (sLow && ` ${norm} `.includes(` ${sLow} `)) {
      matchedSector = { id: sId, name: sName }
      break
    }
  }
  if (!matchedSector && hasAny(['non subsidi', 'nonsubsidi', 'komersil', 'komersial', 'retail'])) {
    const found = sectors.find((s) => normalizeAiText(txt(s.NAMA_SEKTOR)).includes('non'))
    if (found) matchedSector = { id: txt(found.SEKTOR_ID), name: txt(found.NAMA_SEKTOR) }
  } else if (!matchedSector && hasAny(['subsidi', 'pso'])) {
    const found = sectors.find((s) => {
      const nm = normalizeAiText(txt(s.NAMA_SEKTOR))
      return nm.includes('subsidi') && !nm.includes('non')
    })
    if (found) matchedSector = { id: txt(found.SEKTOR_ID), name: txt(found.NAMA_SEKTOR) }
  } else if (!matchedSector && hasAny(['korporasi', 'ekspor'])) {
    const found = sectors.find((s) => normalizeAiText(txt(s.NAMA_SEKTOR)).includes('korporasi'))
    if (found) matchedSector = { id: txt(found.SEKTOR_ID), name: txt(found.NAMA_SEKTOR) }
  }

  const seenNoteKeys = new Set<string>()
  const scoredNotes = infoAiData
    .filter((r) => {
      if (qYear && yearOf(r.PERIODE) !== qYear) return false
      if (!matchesMonth(r.PERIODE)) return false
      return true
    })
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
      let score = 0
      if (matchedRegion && rRegions.includes(matchedRegion.id)) score += 6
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

  if (lastContext && (isFollowUpCue || tokens.length <= 3)) {
    if (!matchedRegion && lastContext.regionId) {
      const rFound = regions.find((r) => txt(r.WILAYAH_ID) === lastContext.regionId)
      if (rFound) matchedRegion = { id: txt(rFound.WILAYAH_ID), name: txt(rFound.NAMA_WILAYAH) }
    }
    if (matchedProducts.length === 0 && lastContext.productId) {
      const pFound = products.find((pr) => txt(pr.PRODUK_ID) === lastContext.productId)
      if (pFound) {
        matchedProduct = { id: txt(pFound.PRODUK_ID), name: txt(pFound.NAMA_PRODUK) }
        matchedProducts.push(matchedProduct)
      }
    }
    if (!matchedSector && lastContext.sectorId) {
      const sFound = sectors.find((s) => txt(s.SEKTOR_ID) === lastContext.sectorId)
      if (sFound) matchedSector = { id: txt(sFound.SEKTOR_ID), name: txt(sFound.NAMA_SEKTOR) }
    }
    if (yearsMentioned.length === 0 && lastContext.year) {
      qYear = lastContext.year
    }
  }

  const resolvedCtx: LocalAiLastContext = {
    regionId: matchedRegion?.id,
    productId: matchedProduct?.id,
    sectorId: matchedSector?.id,
    year: qYear,
  }
  const matchedProductIds = new Set(matchedProducts.map((mp) => mp.id))
  const withCtx = (reply: LocalAiReply): LocalAiReply => ({ ...reply, resolvedContext: resolvedCtx })

  const isStock = hasAny(['stok', 'persediaan', 'gudang', 'safety', 'kritis', 'tipis', 'buffer'])
  const isDist = hasAny(['distribusi', 'kirim', 'pengiriman', 'truk', 'kapal', 'inbag', 'curah', 'kantong', 'armada', 'angkutan', 'moda', 'pengangkutan'])
  const isLini1 = hasAny(['lini', 'produksi', 'pabrik'])
  const isHarga = hasAny(['harga', 'global', 'fob', 'usd'])
  const isRanking = hasAny(['tertinggi', 'terbesar', 'terbanyak', 'top', 'terbaik', 'teratas', 'juara', 'terendah', 'terkecil', 'terbawah', 'paling', 'lambat', 'tertinggal'])
  const isLowest = hasAny(['terendah', 'terkecil', 'terbawah', 'minim', 'kurang', 'sedikit', 'lambat', 'tertinggal', 'buruk'])
  const isSalesOrQuota = hasAny([
    'kuota', 'alokasi', 'jatah', 'pagu', 'target', 'rkap', 'realisasi', 'penjualan', 'penyaluran', 'capaian', 'pencapaian', 'penyerapan', 'serapan', 'persen', 'persentase', 'terjual', 'volume', 'tonase', 'subsidi', 'korporasi',
  ])
  const isAdvice = hasAny([
    'saran', 'solusi', 'strategi', 'rekomendasi', 'tips', 'cara', 'upaya',
    'kejar', 'percepat', 'percepatan', 'akselerasi', 'tercapai', 'genjot',
    'mengapa', 'kenapa', 'penyebab', 'hambatan', 'kendala', 'evaluasi', 'tindakan',
  ])
  const isCompare = hasAny(['bandingkan', 'banding', 'perbandingan', 'komparasi', 'dibanding', 'versus', 'selisih', 'perbedaan', 'yoy']) || /\bvs\b/.test(norm)
  const isExecutive =
    hasAny(['eksekutif', 'perhatian', 'briefing', 'keseluruhan', 'overview']) ||
    (hasAny(['ringkasan']) && !isStock && !isDist && !isLini1 && !isHarga && !isSalesOrQuota && !matchedRegion && !matchedProduct)
  const isAudit = hasAny(['belum', 'kosong', 'diinput', 'input', 'lengkap', 'kelengkapan', 'hilang', 'absen'])

  const scopeLabel = [
    matchedSector?.name ? toTitle(matchedSector.name) : '',
    matchedProducts.length > 0 ? matchedProducts.map((mp) => toTitle(mp.name)).join(' & ') : '',
    matchedRegion?.name ? toTitle(matchedRegion.name) : '',
    monthLabel,
    qYear,
  ]
    .filter(Boolean)
    .join(' · ')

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

  const getRegionTransitionStatus = (
    regId: string,
    regName: string,
    yr: string,
    months: number[] | null,
    sectorIdOrName?: string,
  ): { expectedActive: boolean; status: 'normal' | 'transition' | 'exited' | 'not_started'; reason?: string } => {
    type EventStatus = { expectedActive: boolean; status: 'normal' | 'transition' | 'exited' | 'not_started'; reason?: string }

    const timeline = regionTransitions
      .map((rule) => {
        const eff = txt(rule.effective_month)
        if (!eff) return null
        if (!matchesRuleSector(rule.sectors, sectorIdOrName)) return null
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
      if (states.some((s) => s.status === 'normal')) {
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

  const formatTransitionBullets = (yearsToCheck: string[]): string[] => {
    if (!regionTransitions.length) return []
    const yrs = new Set(yearsToCheck.filter(Boolean))
    const matched = regionTransitions.filter((r) => {
      if (yrs.size === 0) return true
      const effY = txt(r.effective_month).slice(0, 4)
      const endY = txt(r.transition_end_month).slice(0, 4) || effY
      return [...yrs].some((y) => (y >= effY && y <= endY) || y === effY || (Number(y) > Number(effY) && yrs.has(effY)))
    })
    return matched.map((r) => {
      const outStr = (r.outgoing_regions || []).map(toTitle).join(', ')
      const inStr = (r.incoming_regions || []).map(toTitle).join(', ')
      const endStr = r.transition_end_month ? ` (sisa alokasi s.d. ${r.transition_end_month})` : ''
      const noteStr = r.note ? ` — ${r.note}` : ''
      return `**Catatan Re-Rayon (${r.effective_month}):** ${outStr ? `Keluar: ${outStr}${endStr}` : ''}${outStr && inStr ? ' → ' : ''}${inStr ? `Masuk: ${inStr}` : ''}${noteStr}.`
    })
  }

  if (isAudit) {
    const periodLabel = `${monthLabel ? monthLabel + ' ' : ''}${qYear}`
    const matchPeriod = (r: DataRecord) =>
      (!qYear || yearOf(r.PERIODE) === qYear) && matchesMonth(r.PERIODE)

    const modules: Array<{ name: string; count: number }> = [
      { name: 'Penjualan', count: salesData.filter(matchPeriod).length },
      { name: 'Korporasi', count: korporasiData.filter(matchPeriod).length },
      { name: 'Stok', count: stockData.filter(matchPeriod).length },
      { name: 'Distribusi', count: distribusiData.filter(matchPeriod).length },
      { name: 'Lini 1', count: lini1Data.filter(matchPeriod).length },
      { name: 'Harga Global', count: hargaGlobalData.filter(matchPeriod).length },
      { name: 'Informasi', count: infoAiData.filter(matchPeriod).length },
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

    const salesPeriodRows = salesData.filter(matchPeriod)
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

    const stockPeriodRows = stockData.filter(matchPeriod)
    const stockRegSet = new Set(stockPeriodRows.map((r) => txt(r.WILAYAH_ID)).filter(Boolean))
    const missingStockRegs =
      stockPeriodRows.length > 0
        ? activeRegions.filter((r) => !stockRegSet.has(txt(r.WILAYAH_ID))).map((r) => toTitle(txt(r.NAMA_WILAYAH)))
        : []

    const bullets: string[] = []
    if (missingModules.length > 0) {
      bullets.push(`**Belum Diinput (0 data):**`)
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

    bullets.push(...formatTransitionBullets([qYear]))

    return withCtx({
      headline:
        missingModules.length > 0
          ? `Audit Kelengkapan Data ${periodLabel}: ${missingModules.length} modul belum diinput (${missingModules.map((m) => m.name).join(', ')}).`
          : `Audit Kelengkapan Data ${periodLabel}: Seluruh ${modules.length} modul sudah terisi.`,
      metrics: [
        { label: 'Sudah Terisi', value: `${filledModules.length} Modul` },
        { label: 'Belum Diinput', value: `${missingModules.length} Modul` },
        { label: 'Baris Penjualan', value: `${salesPeriodRows.length}` },
        { label: 'Baris Stok', value: `${stockPeriodRows.length}` },
      ],
      bullets,
      sources: [`Audit Data ${periodLabel}`],
      followUps: ['Ringkasan eksekutif', 'Saran agar realisasi tercapai', 'Cek stok di bawah safety'],
    })
  }

  if (isExecutive) {
    const salesYear = salesData.filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
    const korpYear = korporasiData.filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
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
                { label: 'Alokasi', value: `${fmt(sp.alok)} ton` },
                { label: 'Realisasi', value: `${fmt(sp.real)} ton` },
                pSisa < 0
                  ? { label: 'Kelebihan', value: `+${fmt(Math.abs(pSisa))} ton` }
                  : { label: 'Sisa Alokasi', value: `${fmt(pSisa)} ton` },
                { label: 'Capaian', value: pSisaAlok ? 'Sisa Alokasi' : fmtPct(pPct) },
              ],
            }
          }),
      }))

    const lagProv = [...byProv.entries()]
      .filter(([key, w]) => {
        if (w.alok <= 0 || w.real >= w.alok) return false
        const wid = key.split('|')[1] || ''
        const st = getRegionTransitionStatus(wid, w.name, qYear, null, w.secId)
        return st.status === 'normal'
      })
      .map(([, w]) => w)
      .sort((a, b) => a.real / a.alok - b.real / b.alok)[0]

    // Stok Kritis: cek posisi BULAN TERAKHIR per (SEKTOR_ID, WILAYAH_ID), bukan dijumlahkan Jan..Des
    const stockYear = stockData.filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
    let maxGlobalStockYm = ''
    const stockBySecWilMonth = new Map<string, { wid: string; secId: string; name: string; ym: string; aktual: number; safety: number }>()
    for (const r of stockYear) {
      const wid = txt(r.WILAYAH_ID)
      const secId = txt(r.SEKTOR_ID) || 'SEC001'
      const ym = ymOf(r.PERIODE)
      if (!wid || !ym) continue
      if (ym > maxGlobalStockYm) maxGlobalStockYm = ym
      const k = `${secId}|${wid}|${ym}`
      const cur = stockBySecWilMonth.get(k) || { wid, secId, name: regionName(wid), ym, aktual: 0, safety: 0 }
      if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') cur.safety += num(r.TONASE)
      else cur.aktual += num(r.TONASE)
      stockBySecWilMonth.set(k, cur)
    }

    const latestStockPerSecWil = new Map<string, { wid: string; secId: string; name: string; ym: string; aktual: number; safety: number }>()
    for (const entry of stockBySecWilMonth.values()) {
      const k = `${entry.secId}|${entry.wid}`
      const prev = latestStockPerSecWil.get(k)
      if (!prev || entry.ym > prev.ym) latestStockPerSecWil.set(k, entry)
    }

    let stAktualLatest = 0
    let stSafetyLatest = 0
    const critProvs: Array<{ name: string; sector: string }> = []
    const globalMonthIdx = maxGlobalStockYm ? Number(maxGlobalStockYm.slice(5, 7)) - 1 : -1

    for (const v of latestStockPerSecWil.values()) {
      const checkMonthIdx = globalMonthIdx >= 0 ? globalMonthIdx : Number(v.ym.slice(5, 7)) - 1
      const st = getRegionTransitionStatus(v.wid, v.name, qYear, [checkMonthIdx], v.secId)
      if (st.status === 'exited') continue
      if (maxGlobalStockYm && v.ym < maxGlobalStockYm && st.status === 'transition') continue
      stAktualLatest += v.aktual
      stSafetyLatest += v.safety
      if (v.safety > 0 && v.aktual < v.safety) {
        critProvs.push({ name: toTitle(v.name), sector: toTitle(sectorName(v.secId)) })
      }
    }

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

    const hRows = hargaGlobalData
      .filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
      .sort((a, b) => txt(b.PERIODE).localeCompare(txt(a.PERIODE)))
    const hLatest = hRows[0]
    const hPrev = hRows.find((r, i) => i > 0 && txt(r.PASAR) === txt(hLatest?.PASAR)) || hRows[1]
    const hDelta =
      hLatest && hPrev && num(hPrev.HARGA) > 0
        ? ((num(hLatest.HARGA) - num(hPrev.HARGA)) / num(hPrev.HARGA)) * 100
        : null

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
      bullets.push(`**Wilayah Tertinggal (${toTitle(sectorName(lagProv.secId))}):** ${toTitle(lagProv.name)} (${fmtPct((lagProv.real / lagProv.alok) * 100)}).`)
    }
    bullets.push(
      critProvs.length > 0
        ? `**Stok Kritis (${maxGlobalStockYm || qYear}):** ${critProvs.length} titik di bawah safety (${critProvs.slice(0, 3).map((c) => `${c.name} (${c.sector})`).join(', ')}).`
        : `**Stok Nasional Aman (${maxGlobalStockYm || qYear}):** Aktual ${fmt(stAktualLatest)} ton vs safety ${fmt(stSafetyLatest)} ton.`,
      totalDistExec > 0
        ? `**Produksi & Distribusi:** Lini 1 produksi ${fmt(lini1Prod)} ton; Distribusi ${fmt(totalDistExec)} ton (Truk ${fmt(distTruk)} · Kapal ${fmt(distKapal)}).`
        : `**Produksi Lini 1:** Tercatat ${fmt(lini1Prod)} ton.`,
      hLatest
        ? `**Harga Global (${fmtPeriod(hLatest.PERIODE)}):** USD ${fmt(num(hLatest.HARGA))}/ton di ${txt(hLatest.PASAR) || 'Global'}${hDelta !== null ? ` (${hDelta >= 0 ? '+' : ''}${fmtPct(hDelta)} MoM)` : ''}.`
        : `**Harga Global:** Belum ada pembaruan untuk ${qYear}.`,
    )

    bullets.push(...formatTransitionBullets([qYear]))

    return withCtx({
      headline: `Ringkasan Eksekutif APP Bisa ${qYear} (Subsidi, Ritel & Korporasi) · ${critProvs.length} titik stok di bawah safety.`,
      sectorCards: sectorCards.length > 0 ? sectorCards : undefined,
      bullets,
      notes: latestNotes,
      sources: [`Penjualan ${qYear}`, `Stok ${qYear}`, `Lini 1 & Distribusi ${qYear}`, ...(hLatest ? [`Harga Global ${qYear}`] : [])],
      followUps: ['Saran agar realisasi tercapai', 'Provinsi capaian terendah', 'Cek stok di bawah safety'],
    })
  }

  if (isCompare && (yearsMentioned.length >= 2 || matchedRegions.length >= 2 || yearsMentioned.length === 1)) {
    const isKorpCmp = matchedSector?.name.toLowerCase().includes('korporasi')
    const srcSales = isKorpCmp ? korporasiData : salesData

    if (matchedRegions.length >= 2) {
      const [rA, rB] = matchedRegions
      const calcReg = (rid: string) => {
        let a = 0
        let rl = 0
        for (const row of srcSales) {
          if (qYear && yearOf(row.PERIODE) !== qYear) continue
          if (!matchesMonth(row.PERIODE)) continue
          if (txt(row.WILAYAH_ID) !== rid) continue
          if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(row.PRODUK_ID))) continue
          if (!isKorpCmp && matchedSector && txt(row.SEKTOR_ID) !== matchedSector.id) continue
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
      })
    }

    const yB = yearsMentioned.length >= 2 ? yearsMentioned[1] : qYear
    const yA = yearsMentioned.length >= 2 ? yearsMentioned[0] : String(Number(qYear) - 1)
    const calcYear = (yr: string) => {
      let a = 0
      let rl = 0
      for (const row of srcSales) {
        if (yearOf(row.PERIODE) !== yr) continue
        if (!matchesMonth(row.PERIODE)) continue
        if (matchedRegion && txt(row.WILAYAH_ID) !== matchedRegion.id) continue
        if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(row.PRODUK_ID))) continue
        if (!isKorpCmp && matchedSector && txt(row.SEKTOR_ID) !== matchedSector.id) continue
        const j = txt(row.JENIS_DATA).toUpperCase()
        if (j === 'ALOKASI') a += num(row.TONASE)
        else if (j === 'REALISASI') rl += num(row.TONASE)
      }
      return { alok: a, real: rl, pct: a > 0 ? (rl / a) * 100 : 0 }
    }
    const dA = calcYear(yA)
    const dB = calcYear(yB)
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
        ...formatTransitionBullets([yA, yB]),
      ],
      notes: scoredNotes,
      sources: [`${isKorpCmp ? 'Korporasi' : 'Penjualan'} ${yA} & ${yB}`],
      followUps: [`Saran agar realisasi ${yB} tercapai`, 'Ringkasan eksekutif'],
    })
  }

  if (isAdvice && (!isStock && !isDist && !isLini1 && !isHarga || isSalesOrQuota)) {
    const isKorpAdv = matchedSector?.name.toLowerCase().includes('korporasi')
    const sourceSalesAdv = isKorpAdv ? korporasiData : salesData
    const filteredSalesAdv = sourceSalesAdv.filter((r) => {
      if (qYear && yearOf(r.PERIODE) !== qYear) return false
      if (!matchesMonth(r.PERIODE)) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (!isKorpAdv && matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) return false
      return true
    })

    let totalAlok = 0
    let totalReal = 0
    let maxMonthIdx = -1
    const byProd = new Map<string, { name: string; alok: number; real: number }>()
    const byProv = new Map<string, { id: string; name: string; alok: number; real: number }>()

    for (const r of filteredSalesAdv) {
      const jenis = txt(r.JENIS_DATA).toUpperCase()
      const val = num(r.TONASE)
      const alok = jenis === 'ALOKASI' ? val : 0
      const real = jenis === 'REALISASI' ? val : 0
      totalAlok += alok
      totalReal += real
      const mIdx = monthOf(r.PERIODE)
      if (real > 0 && mIdx >= 0 && mIdx > maxMonthIdx) maxMonthIdx = mIdx

      const pid = txt(r.PRODUK_ID)
      const pCur = byProd.get(pid) || { name: productName(pid), alok: 0, real: 0 }
      pCur.alok += alok
      pCur.real += real
      byProd.set(pid, pCur)

      const wid = txt(r.WILAYAH_ID)
      if (wid || isKorpAdv) {
        const key = wid || txt(r.PASAR) || 'KORPORASI'
        const wCur = byProv.get(key) || { id: wid, name: wid ? regionName(wid) : txt(r.PASAR) || 'Korporasi', alok: 0, real: 0 }
        wCur.alok += alok
        wCur.real += real
        byProv.set(key, wCur)
      }
    }

    const sisa = Math.max(0, totalAlok - totalReal)
    const pct = totalAlok > 0 ? (totalReal / totalAlok) * 100 : 0
    const remainingMonths = maxMonthIdx >= 0 ? Math.max(1, 11 - maxMonthIdx) : 1
    const targetPerMonth = sisa / remainingMonths

    const laggingProvs = [...byProv.values()]
      .filter((w) => {
        if (w.alok <= 0 || w.real >= w.alok) return false
        const st = getRegionTransitionStatus(w.id, w.name, qYear, qMonths)
        return st.status === 'normal'
      })
      .sort((a, b) => (a.real / a.alok) - (b.real / b.alok) || (b.alok - b.real) - (a.alok - a.real))
      .slice(0, 3)

    const laggingProds = [...byProd.values()]
      .filter((pr) => pr.alok > 0 && pr.real < pr.alok)
      .sort((a, b) => (a.real / a.alok) - (b.real / b.alok))
      .slice(0, 2)

    // Cross-check Stok & Distribusi
    const stockRowsAdv = stockData.filter((r) => {
      if (qYear && yearOf(r.PERIODE) !== qYear) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) return false
      return true
    })
    let stokAktual = 0
    let stokSafety = 0
    const stockByProv = new Map<string, { aktual: number; safety: number }>()
    for (const r of stockRowsAdv) {
      const wid = txt(r.WILAYAH_ID)
      const sc = stockByProv.get(wid) || { aktual: 0, safety: 0 }
      if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') {
        stokSafety += num(r.TONASE)
        sc.safety += num(r.TONASE)
      } else {
        stokAktual += num(r.TONASE)
        sc.aktual += num(r.TONASE)
      }
      stockByProv.set(wid, sc)
    }
    const lowStockLagging = laggingProvs.filter((w) => {
      const st = stockByProv.get(w.id)
      return st && st.safety > 0 && st.aktual < st.safety
    })

    const distRowsAdv = distribusiData.filter((r) => {
      if (qYear && yearOf(r.PERIODE) !== qYear) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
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
    const hargaRowsAdv = hargaGlobalData
      .filter((r) => !qYear || yearOf(r.PERIODE) === qYear)
      .sort((a, b) => txt(b.PERIODE).localeCompare(txt(a.PERIODE)))
    const latestHarga = hargaRowsAdv[0]
    const prevHarga = hargaRowsAdv.find((r, idx) => idx > 0 && txt(r.PASAR) === txt(latestHarga?.PASAR)) || hargaRowsAdv[1]
    const hargaDeltaPct =
      latestHarga && prevHarga && num(prevHarga.HARGA) > 0
        ? ((num(latestHarga.HARGA) - num(prevHarga.HARGA)) / num(prevHarga.HARGA)) * 100
        : null

    const bullets: string[] = []
    if (sisa > 0) {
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
      bullets.push(`**Target Tercapai:** Capaian sudah melampaui 100% (${fmtPct(pct)}). Pertahankan ritme pasokan dan jaga stok pengaman.`)
    }

    if (laggingProvs.length > 0 && !matchedRegion) {
      bullets.push(`**Prioritas Wilayah Tertinggal:** Fokuskan akselerasi penyaluran di:`)
      for (const w of laggingProvs) {
        bullets.push(`  - ${toTitle(w.name)} (${fmtPct((w.real / w.alok) * 100)} · kurang ${fmt(w.alok - w.real)} ton)`)
      }
    }

    if (laggingProds.length > 0 && !matchedProduct) {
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

    if (stokSafety > 0) {
      if (lowStockLagging.length > 0) {
        bullets.push(
          `**Pasokan & Stok:** Stok di ${lowStockLagging.map((w) => toTitle(w.name)).join(', ')} di bawah safety stock — percepat pengiriman dari Lini 1/Distribusi${totalDistAdv > 0 ? ` (total kirim tercatat ${fmt(totalDistAdv)} ton)` : ''}.`,
        )
      } else if (stokAktual >= stokSafety) {
        bullets.push(
          `**Pasokan & Stok:** Stok aktual (${fmt(stokAktual)} ton) di atas safety (${fmt(stokSafety)} ton) — kendala lebih pada serapan hilir, dorong penebusan distributor/kios.`,
        )
      }
    }

    if (latestHarga) {
      const pasar = txt(latestHarga.PASAR) || 'Pasar Global'
      const hVal = fmt(num(latestHarga.HARGA))
      if (hargaDeltaPct !== null && hargaDeltaPct > 2) {
        bullets.push(
          `**Tren Harga Global (+${fmtPct(hargaDeltaPct)} ke USD ${hVal}/ton di ${pasar}):** Untuk Non-Subsidi/Korporasi, dorong penguncian kontrak/PO lebih awal sebelum pembeli menunda; untuk Subsidi, jaga kelancaran pasokan Lini 1.`,
        )
      } else if (hargaDeltaPct !== null && hargaDeltaPct < -2) {
        bullets.push(
          `**Tren Harga Global (${fmtPct(hargaDeltaPct)} ke USD ${hVal}/ton di ${pasar}):** Manfaatkan momentum penurunan harga untuk mempercepat serapan komersial Non-Subsidi & Korporasi.`,
        )
      } else {
        bullets.push(
          `**Tren Harga Global:** Stabil di USD ${hVal}/ton (${pasar}, ${fmtPeriod(latestHarga.PERIODE)}). Fokuskan akselerasi di sisi distribusi dan penebusan wilayah tertinggal.`,
        )
      }
    }

    if (lini1ProdAdv > 0 || totalDistAdv > 0) {
      const coverNote =
        sisa > 0 && stokAktual + lini1ProdAdv >= sisa
          ? 'kapasitas produksi + stok mencukupi menutup sisa target'
          : sisa > 0
            ? 'perlu penguatan pasokan Lini 1 & percepatan rotasi stok'
            : 'pasokan terjaga'
      if (lini1ProdAdv > 0 && totalDistAdv > 0) {
        const trukPct = (distTrukAdv / totalDistAdv) * 100
        const kapalPct = (distKapalAdv / totalDistAdv) * 100
        bullets.push(
          `**Alur Lini 1 → Distribusi:** Produksi Lini 1 tercatat ${fmt(lini1ProdAdv)} ton (${coverNote}); Distribusi ${fmt(totalDistAdv)} ton (Truk ${trukPct.toFixed(0)}% · Kapal ${kapalPct.toFixed(0)}%).`,
        )
      } else if (lini1ProdAdv > 0) {
        bullets.push(`**Pasokan Lini 1:** Produksi Lini 1 tercatat ${fmt(lini1ProdAdv)} ton (${coverNote}).`)
      } else if (totalDistAdv > 0) {
        const trukPct = (distTrukAdv / totalDistAdv) * 100
        const kapalPct = (distKapalAdv / totalDistAdv) * 100
        bullets.push(`**Distribusi:** Tercatat ${fmt(totalDistAdv)} ton (Truk ${trukPct.toFixed(0)}% · Kapal ${kapalPct.toFixed(0)}%).`)
      }
    }

    if (scoredNotes.length > 0) {
      bullets.push(`**Catatan Lapangan:** Terdapat ${scoredNotes.length} catatan di menu Informasi terkait konteks ini (lihat daftar di bawah).`)
    }

    const sources = [
      `${isKorpAdv ? 'Korporasi' : 'Penjualan'} ${qYear}`,
      ...(stokSafety > 0 ? [`Stok ${qYear}`] : []),
      ...(lini1ProdAdv > 0 ? [`Lini 1 ${qYear}`] : []),
      ...(totalDistAdv > 0 ? [`Distribusi ${qYear}`] : []),
      ...(latestHarga ? [`Harga Global ${qYear}`] : []),
      ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : []),
    ]

    return withCtx({
      headline:
        filteredSalesAdv.length > 0
          ? `Rekomendasi Strategi Pencapaian Realisasi ${scopeLabel || qYear} (Capaian saat ini ${fmtPct(pct)} · ${fmt(totalReal)} dari ${fmt(totalAlok)} ton):`
          : `Belum ada data penjualan untuk menyusun saran pada ${scopeLabel || qYear}.`,
      metrics:
        filteredSalesAdv.length > 0
          ? [
              { label: 'Capaian Saat Ini', value: fmtPct(pct) },
              { label: 'Sisa Target', value: `${fmt(sisa)} ton` },
              { label: 'Target / Bulan', value: `±${fmt(targetPerMonth)} ton` },
              { label: 'Stok Aktual', value: `${fmt(stokAktual)} ton` },
            ]
          : undefined,
      bullets,
      notes: scoredNotes,
      sources,
      followUps: [
        'Provinsi capaian terendah',
        'Cek stok di bawah safety',
        'Update harga global terbaru',
      ],
    })
  }

  if (isStock && isSalesOrQuota) {
    const isKorpBoth = matchedSector?.name.toLowerCase().includes('korporasi')
    const srcBoth = isKorpBoth ? korporasiData : salesData
    let alok = 0
    let real = 0
    for (const r of srcBoth) {
      if (qYear && yearOf(r.PERIODE) !== qYear) continue
      if (!matchesMonth(r.PERIODE)) continue
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
      if (!isKorpBoth && matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) continue
      const j = txt(r.JENIS_DATA).toUpperCase()
      if (j === 'ALOKASI') alok += num(r.TONASE)
      else if (j === 'REALISASI') real += num(r.TONASE)
    }
    let aktual = 0
    let safety = 0
    for (const r of stockData) {
      if (qYear && yearOf(r.PERIODE) !== qYear) continue
      if (!matchesMonth(r.PERIODE)) continue
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) continue
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) continue
      if (matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) continue
      if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') safety += num(r.TONASE)
      else aktual += num(r.TONASE)
    }
    const pct = alok > 0 ? (real / alok) * 100 : 0
    const rasio = safety > 0 ? (aktual / safety) * 100 : 0
    return withCtx({
      headline: `Ringkasan Stok & Realisasi ${scopeLabel || qYear}: Realisasi ${fmtPct(pct)} (${fmt(real)} ton) · Stok Aktual ${fmt(aktual)} ton.`,
      metrics: [
        { label: 'Alokasi', value: `${fmt(alok)} ton` },
        { label: 'Realisasi', value: `${fmt(real)} ton (${fmtPct(pct)})` },
        { label: 'Stok Aktual', value: `${fmt(aktual)} ton` },
        { label: 'Safety Stok', value: `${fmt(safety)} ton (${fmtPct(rasio)})` },
      ],
      bullets: [
        `**Penjualan:** Tercatat realisasi ${fmt(real)} ton dari alokasi ${fmt(alok)} ton (${fmtPct(pct)}).`,
        `**Stok:** Posisi aktual ${fmt(aktual)} ton dibanding batas safety ${fmt(safety)} ton (${aktual >= safety ? 'di atas safety' : 'di bawah safety'}).`,
      ],
      notes: scoredNotes,
      sources: [`Penjualan ${qYear}`, `Stok ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: [
        matchedRegion ? `Saran agar realisasi ${toTitle(matchedRegion.name)} tercapai` : 'Saran agar realisasi tercapai',
        'Ringkasan distribusi truk dan kapal',
      ],
    })
  }

  if (isStock && !isSalesOrQuota) {
    const rows = stockData.filter((r) => {
      if (qYear && yearOf(r.PERIODE) !== qYear) return false
      if (!matchesMonth(r.PERIODE)) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) return false
      return true
    })
    let aktual = 0
    let safety = 0
    const byProv = new Map<string, { name: string; aktual: number; safety: number }>()
    for (const r of rows) {
      const wid = txt(r.WILAYAH_ID)
      const cur = byProv.get(wid) || { name: regionName(wid), aktual: 0, safety: 0 }
      if (txt(r.JENIS_STOK).toUpperCase() === 'SAFETY') {
        safety += num(r.TONASE)
        cur.safety += num(r.TONASE)
      } else {
        aktual += num(r.TONASE)
        cur.aktual += num(r.TONASE)
      }
      byProv.set(wid, cur)
    }
    const critical = [...byProv.values()].filter((v) => v.safety > 0 && v.aktual < v.safety)
    const rasio = safety > 0 ? (aktual / safety) * 100 : 0
    const bullets = critical
      .slice(0, 5)
      .map((c) => `  - **${toTitle(c.name)}:** Aktual ${fmt(c.aktual)} ton vs Safety ${fmt(c.safety)} ton`)
    return withCtx({
      headline: `Ringkasan Stok ${scopeLabel || qYear}: Aktual ${fmt(aktual)} ton dibanding Safety ${fmt(safety)} ton (${fmtPct(rasio)}).`,
      metrics: [
        { label: 'Stok Aktual', value: `${fmt(aktual)} ton` },
        { label: 'Safety Stok', value: `${fmt(safety)} ton` },
        { label: 'Rasio Aman', value: fmtPct(rasio) },
        { label: 'Wilayah Kritis', value: `${critical.length} prov` },
      ],
      bullets:
        bullets.length > 0
          ? ['**Wilayah dengan stok di bawah safety:**', ...bullets]
          : ['**Status Stok:** Semua wilayah pada filter ini berada di atas batas safety stok.'],
      notes: scoredNotes,
      sources: [`Data Stok ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: [
        matchedRegion ? `Berapa alokasi & realisasi ${toTitle(matchedRegion.name)}?` : 'Berapa alokasi subsidi Sumatera Barat?',
        'Ringkasan distribusi truk dan kapal',
      ],
    })
  }

  if (isDist) {
    const rows = distribusiData.filter((r) => {
      if (qYear && yearOf(r.PERIODE) !== qYear) return false
      if (!matchesMonth(r.PERIODE)) return false
      if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
      if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
      if (matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) return false
      return true
    })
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
    })
  }

  if (isLini1) {
    const rows = lini1Data.filter(
      (r) => (!qYear || yearOf(r.PERIODE) === qYear) && matchesMonth(r.PERIODE),
    )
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
    return withCtx({
      headline: `Ringkasan Lini 1 ${monthLabel ? monthLabel + ' ' : ''}${qYear}: Total produksi ${fmt(prod)} ton.`,
      metrics: [
        { label: 'Produksi', value: `${fmt(prod)} ton` },
        { label: 'Curah', value: `${fmt(curah)} ton` },
        { label: 'Subsidi', value: `${fmt(sub)} ton` },
        { label: 'Non Subsidi', value: `${fmt(nonsub)} ton` },
      ],
      notes: scoredNotes,
      sources: [`Data Lini 1 ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: ['Ringkasan distribusi truk dan kapal', 'Berapa alokasi subsidi Sumatera Barat?'],
    })
  }

  if (isHarga) {
    const rows = hargaGlobalData
      .filter((r) => (!qYear || yearOf(r.PERIODE) === qYear) && matchesMonth(r.PERIODE))
      .sort((a, b) => txt(b.PERIODE).localeCompare(txt(a.PERIODE)))
    const latest = rows[0]
    const prev = rows.find((r, i) => i > 0 && txt(r.PASAR) === txt(latest?.PASAR)) || rows[1]
    const deltaPct =
      latest && prev && num(prev.HARGA) > 0
        ? ((num(latest.HARGA) - num(prev.HARGA)) / num(prev.HARGA)) * 100
        : null
    return withCtx({
      headline: latest
        ? `Data Harga Global terbaru (${fmtPeriod(latest.PERIODE)}) untuk ${txt(latest.PASAR) || 'Pasar Global'}: USD ${fmt(num(latest.HARGA))}/ton${deltaPct !== null ? ` (${deltaPct >= 0 ? '+' : ''}${fmtPct(deltaPct)} MoM)` : ''}.`
        : `Belum ada data Harga Global untuk tahun ${qYear}.`,
      bullets: rows.slice(0, 4).map((r) => `**${fmtPeriod(r.PERIODE)} · ${txt(r.PASAR) || 'Global'}:** USD ${fmt(num(r.HARGA))}/ton`),
      notes: scoredNotes,
      sources: [`Harga Global ${qYear}`, ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : [])],
      followUps: ['Saran agar realisasi tercapai', 'Berapa alokasi subsidi Sumatera Barat?'],
    })
  }

  const isKorp = matchedSector?.name.toLowerCase().includes('korporasi')
  const sourceSales = isKorp ? korporasiData : salesData
  const filteredSales = sourceSales.filter((r) => {
    if (qYear && yearOf(r.PERIODE) !== qYear) return false
    if (!matchesMonth(r.PERIODE)) return false
    if (matchedRegion && txt(r.WILAYAH_ID) !== matchedRegion.id) return false
    if (matchedProductIds.size > 0 && !matchedProductIds.has(txt(r.PRODUK_ID))) return false
    if (!isKorp && matchedSector && txt(r.SEKTOR_ID) !== matchedSector.id) return false
    return true
  })

  if (isSalesOrQuota || isRanking || matchedRegion || matchedProduct || matchedSector) {
    let totalAlok = 0
    let totalReal = 0
    const bySector = new Map<string, { name: string; alok: number; real: number }>()
    const byProd = new Map<string, { name: string; alok: number; real: number }>()
    const bySectorProd = new Map<string, { sectorName: string; prodName: string; alok: number; real: number }>()
    const byProv = new Map<string, { name: string; alok: number; real: number }>()

    for (const r of filteredSales) {
      const jenis = txt(r.JENIS_DATA).toUpperCase()
      const val = num(r.TONASE)
      const alok = jenis === 'ALOKASI' ? val : 0
      const real = jenis === 'REALISASI' ? val : 0
      totalAlok += alok
      totalReal += real

      if (!isKorp) {
        const sid = txt(r.SEKTOR_ID)
        const sCur = bySector.get(sid) || { name: sectorName(sid), alok: 0, real: 0 }
        sCur.alok += alok
        sCur.real += real
        bySector.set(sid, sCur)
      }

      const pid = txt(r.PRODUK_ID)
      const pCur = byProd.get(pid) || { name: productName(pid), alok: 0, real: 0 }
      pCur.alok += alok
      pCur.real += real
      byProd.set(pid, pCur)

      const spSecId = isKorp ? 'KORPORASI' : txt(r.SEKTOR_ID)
      const spSecName = isKorp ? 'Korporasi' : sectorName(spSecId)
      const spKey = `${spSecId}|${pid}`
      const spCur = bySectorProd.get(spKey) || { sectorName: spSecName, prodName: productName(pid), alok: 0, real: 0 }
      spCur.alok += alok
      spCur.real += real
      bySectorProd.set(spKey, spCur)

      const wid = txt(r.WILAYAH_ID)
      if (wid || isKorp) {
        const key = wid || txt(r.PASAR) || 'KORPORASI'
        const wCur = byProv.get(key) || { name: wid ? regionName(wid) : txt(r.PASAR) || 'Korporasi', alok: 0, real: 0 }
        wCur.alok += alok
        wCur.real += real
        byProv.set(key, wCur)
      }
    }
    const sisa = totalAlok - totalReal
    const pct = totalAlok > 0 ? (totalReal / totalAlok) * 100 : 0

    const prodList = [...byProd.values()].sort((a, b) => b.alok - a.alok)
    const sectorList = [...bySector.values()].sort((a, b) => b.alok - a.alok)
    const sectorProdList = [...bySectorProd.values()]
      .filter((sp) => sp.alok > 0 || sp.real > 0)
      .sort((a, b) => a.sectorName.localeCompare(b.sectorName) || b.alok - a.alok)

    const showPerSectorProductCards = filteredSales.length > 0 && !isRanking && sectorProdList.length > 1

    const detailBullets: string[] = []
    if (showPerSectorProductCards) {
      if (sectorProdList.length > 4) {
        const rest = sectorProdList.slice(4)
        detailBullets.push('**Rincian Sektor & Produk Lainnya:**')
        for (const sp of rest) {
          const spPct = sp.alok > 0 ? (sp.real / sp.alok) * 100 : 0
          detailBullets.push(
            `  - ${toTitle(sp.sectorName)} — ${toTitle(sp.prodName)}: Alokasi ${fmt(sp.alok)} ton · Realisasi ${fmt(sp.real)} ton (${fmtPct(spPct)})`,
          )
        }
      }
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
    const missingYear = yearsMentioned.length === 0 && availableYears.length > 1
    const missingSector = !matchedSector && !isKorp && sectorList.length > 1
    const missingProduct = matchedProducts.length === 0 && prodList.length > 1

    const clarifyFollowUps: string[] = []
    if (!isRanking && (missingYear || missingSector || missingProduct)) {
      const regText = matchedRegion ? toTitle(matchedRegion.name) : ''
      const secText = matchedSector ? toTitle(matchedSector.name) : ''
      const cleanQ = (parts: string[]) => parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()

      if (missingSector) {
        for (const s of sectorList.slice(0, 3)) {
          clarifyFollowUps.push(cleanQ(['Alokasi', toTitle(s.name), regText, qYear]))
        }
      }
      if (missingProduct) {
        const pNames = prodList.map((pr) => toTitle(pr.name))
        for (const pName of pNames.slice(0, 2)) {
          clarifyFollowUps.push(cleanQ(['Alokasi', secText, regText, pName, qYear]))
        }
        if (pNames.length >= 2) {
          clarifyFollowUps.push(cleanQ(['Alokasi', secText, regText, `${pNames[0]} dan ${pNames[1]}`, qYear]))
        }
      }
      if (missingYear) {
        for (const yr of availableYears.filter((y) => y !== qYear).slice(0, 2)) {
          clarifyFollowUps.push(cleanQ(['Alokasi', secText, regText, yr]))
        }
      }
      const prodNamesHint = prodList.slice(0, 3).map((pr) => toTitle(pr.name)).join(' / ')
      const missingDims = [
        ...(missingYear ? ['tahun'] : []),
        ...(missingSector ? ['sektor'] : []),
        ...(missingProduct ? [`produk (${prodNamesHint})`] : []),
      ]
      if (missingDims.length > 0) {
        detailBullets.push(
          `**Persempit Jawaban:** Pertanyaan masih bersifat umum — pilih ${missingDims.join(', ')} di tombol bawah jika ingin data lebih spesifik.`,
        )
      }
    }

    const provSorted = [...byProv.values()]
      .filter((w) => w.alok > 0 || w.real > 0)
      .sort((a, b) => {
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

    const regionTransCheck = matchedRegion
      ? getRegionTransitionStatus(matchedRegion.id, matchedRegion.name, qYear, qMonths)
      : null
    const isSisaAlokasiOnly = filteredSales.length > 0 && totalAlok === 0 && totalReal > 0

    if (filteredSales.length === 0 && regionTransCheck && regionTransCheck.reason) {
      detailBullets.push(`**Status Wilayah:** ${toTitle(matchedRegion!.name)} ${regionTransCheck.reason}.`)
    }
    if (isSisaAlokasiOnly) {
      detailBullets.push(`**Catatan Transisi:** Pada ${scopeLabel || qYear} tercatat penyaluran sisa alokasi sebesar ${fmt(totalReal)} ton (tanpa alokasi baru di bulan ini).`)
    }
    detailBullets.push(...formatTransitionBullets([qYear]))

    const productGroups = showPerSectorProductCards
      ? sectorProdList.slice(0, 4).map((sp) => {
          const pSisa = sp.alok - sp.real
          const pPct = sp.alok > 0 ? (sp.real / sp.alok) * 100 : 0
          const pSisaAlok = sp.alok === 0 && sp.real > 0
          return {
            title: `${toTitle(sp.sectorName)} — ${toTitle(sp.prodName)}`,
            metrics: [
              { label: 'Alokasi', value: `${fmt(sp.alok)} ton` },
              { label: 'Realisasi', value: `${fmt(sp.real)} ton` },
              pSisa < 0
                ? { label: 'Kelebihan', value: `+${fmt(Math.abs(pSisa))} ton` }
                : { label: 'Sisa Alokasi', value: `${fmt(pSisa)} ton` },
              { label: 'Capaian', value: pSisaAlok ? 'Sisa Alokasi' : fmtPct(pPct) },
            ],
          }
        })
      : undefined

    const headline =
      filteredSales.length > 0
        ? isRanking && !matchedRegion
          ? `Peringkat ${isLowest ? 'capaian terendah' : 'capaian tertinggi'} ${scopeLabel || qYear}:`
          : showPerSectorProductCards
            ? `Rincian ${scopeLabel || `Alokasi & Realisasi ${qYear}`} per sektor & produk:`
            : isSisaAlokasiOnly
              ? `${scopeLabel || `Penjualan ${qYear}`}: Realisasi penyaluran tercatat ${fmt(totalReal)} ton (penyaluran sisa alokasi).`
              : `${scopeLabel || `Penjualan ${qYear}`}: Alokasi tercatat ${fmt(totalAlok)} ton dengan Realisasi ${fmt(totalReal)} ton (${fmtPct(pct)}).`
        : regionTransCheck && regionTransCheck.reason
          ? `Tidak ada data penyaluran untuk ${scopeLabel || qYear} karena ${toTitle(matchedRegion!.name)} ${regionTransCheck.reason}.`
          : `Belum ada angka penjualan/alokasi untuk ${scopeLabel || qYear}.`

    const baseFollowUps = [
      matchedRegion ? `Cek stok ${toTitle(matchedRegion.name)}` : 'Provinsi capaian terendah',
      matchedRegion ? `Distribusi ke ${toTitle(matchedRegion.name)}` : 'Cek stok di bawah safety',
    ]
    const mergedFollowUps = [...new Set([...clarifyFollowUps, ...baseFollowUps])].slice(0, 6)

    return withCtx({
      headline,
      metrics:
        filteredSales.length > 0 && !showPerSectorProductCards
          ? [
              { label: 'Alokasi', value: `${fmt(totalAlok)} ton` },
              { label: 'Realisasi', value: `${fmt(totalReal)} ton` },
              sisa < 0
                ? { label: 'Kelebihan', value: `+${fmt(Math.abs(sisa))} ton` }
                : { label: 'Sisa Alokasi', value: `${fmt(sisa)} ton` },
              { label: 'Capaian', value: isSisaAlokasiOnly ? 'Sisa Alokasi' : fmtPct(pct) },
            ]
          : undefined,
      productGroups,
      bullets: isRanking && !matchedRegion ? provSorted : detailBullets,
      notes: scoredNotes,
      sources: [
        `${isKorp ? 'Korporasi' : 'Penjualan'} ${qYear}`,
        ...(scoredNotes.length ? [`${scoredNotes.length} Catatan Informasi`] : []),
      ],
      followUps: mergedFollowUps,
    })
  }

  if (scoredNotes.length > 0) {
    return withCtx({
      headline: `Ditemukan ${scoredNotes.length} catatan di Informasi yang relevan dengan pertanyaan Anda:`,
      notes: scoredNotes,
      sources: ['Catatan Informasi'],
      followUps: ['Berapa alokasi subsidi Sumatera Barat?', 'Cek stok di bawah safety', 'Ringkasan distribusi truk dan kapal'],
    })
  }

  if (qMonths !== null || yearsMentioned.length > 0) {
    const pLabel = `${monthLabel ? monthLabel + ' ' : ''}${qYear}`
    const matchP = (r: DataRecord) =>
      (!qYear || yearOf(r.PERIODE) === qYear) && matchesMonth(r.PERIODE)
    let pAlok = 0
    let pReal = 0
    for (const r of salesData) {
      if (!matchP(r)) continue
      const j = txt(r.JENIS_DATA).toUpperCase()
      if (j === 'ALOKASI') pAlok += num(r.TONASE)
      else if (j === 'REALISASI') pReal += num(r.TONASE)
    }
    const pStok = stockData.filter((r) => matchP(r) && txt(r.JENIS_STOK).toUpperCase() !== 'SAFETY').reduce((s, r) => s + num(r.TONASE), 0)
    const pDist = distribusiData.filter(matchP).reduce((s, r) => s + num(r.TONASE), 0)
    return withCtx({
      headline: `Ringkasan Periode ${pLabel}: Realisasi ${fmt(pReal)} dari ${fmt(pAlok)} ton (${fmtPct(pAlok > 0 ? (pReal / pAlok) * 100 : 0)}).`,
      metrics: [
        { label: 'Alokasi', value: `${fmt(pAlok)} ton` },
        { label: 'Realisasi', value: `${fmt(pReal)} ton` },
        { label: 'Stok Aktual', value: `${fmt(pStok)} ton` },
        { label: 'Distribusi', value: `${fmt(pDist)} ton` },
      ],
      notes: scoredNotes,
      sources: [`Ringkasan ${pLabel}`],
      followUps: [`Data apa yang belum diinput ${pLabel}?`, 'Saran agar realisasi tercapai'],
    })
  }

  return withCtx({
    headline: `Saya belum menemukan metrik atau catatan spesifik untuk "${rawQuestion}". Coba sebutkan wilayah, produk, atau metrik (contoh: alokasi, realisasi, stok, distribusi).`,
    sources: ['Asisten Lokal APP Bisa'],
    followUps: ['Berapa alokasi subsidi Sumatera Barat?', 'Provinsi capaian terendah', 'Cek stok di bawah safety', 'Ringkasan distribusi truk dan kapal'],
  })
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
