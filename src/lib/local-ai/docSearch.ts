import { normalizeAiText } from './language/normalize'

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

export interface DocTableRow {
    [key: string]: unknown
}

export interface DocTableRecord {
    id?: string | number
    doc_id?: string | number
    doc_title?: string
    halaman?: number
    page?: number
    nama_tabel?: string
    title?: string
    headers?: string[] | string
    rows?: DocTableRow[] | unknown[][] | string
    data_json?: string
    table_json?: string
}

export interface SearchableDoc {
    id: string
    title: string
    category?: string
    doc_number?: string
    file_name?: string
    mime_type?: string
    keywords?: string
    summary_text?: string
    extracted_text?: string
    periode?: string
    tables_data?: DocTableRecord[] | string
}

export interface DocRouteDecision {
    hasNumericCue: boolean
    hasExplicitDocWord: boolean
    hasDocContext: boolean
    docCueExplicit: boolean
    isPureNumericWithoutDoc: boolean
    shouldTryDocPath: boolean
}

export interface TableAnswerResult {
    found: boolean
    headline?: string
    bullets: string[]
    sourceLine?: string
    metrics?: Array<{ label: string; value: string }>
}

const normSimple = (val: unknown): string =>
    String(val ?? '')
        .toLowerCase()
        .replace(/[-_]/g, ' ')
        .replace(/[^a-z0-9\s.,%]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

function parseIndoNumber(val: unknown): number | null {
    if (typeof val === 'number' && Number.isFinite(val)) return val
    const raw = String(val ?? '')
        .trim()
        .replace(/\s+/g, '')
        .replace(/(?:ton|t|kg|%)$/i, '')
    if (!raw || !/\d/.test(raw)) return null
    // Handle Indonesian 120.000,50 or plain 120000.50
    let normalized = raw
    if (raw.includes('.') && raw.includes(',')) {
        normalized = raw.replace(/\./g, '').replace(',', '.')
    } else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
        normalized = raw.replace(/\./g, '')
    } else if (raw.includes(',') && !raw.includes('.')) {
        normalized = raw.replace(',', '.')
    }
    const n = Number(normalized)
    return Number.isFinite(n) ? n : null
}

function fmtNumId(n: number, maxDec = 1): string {
    return new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: 0,
        maximumFractionDigits: maxDec,
    }).format(n)
}

/**
 * Tentukan jalur dokumen vs jalur angka (bisa dipanggil terpisah).
 */
export function detectDocRoute(
    qNorm: string,
    isDocFollowUp = false,
): DocRouteDecision {
    const hasNumericCue =
        /\b(rkap|realisasi|penjualan|stok|distribusi|lini 1|harga global|margin|persen|grafik|tren|saran)\b/.test(qNorm)
    const hasExplicitDocWord =
        /\b(dokumen|arsip|berkas|lampiran|surat|pdf|pptx|ppt|coa|certificate of analysis|presentasi|kepmentan|permentan|keputusan menteri|skep|selindo|peraturan|aturan|regulasi|pasal|tabel)\b/.test(qNorm) ||
        /\bsk\s+(?:alokasi|re-?alokasi|realokasi|penyaluran|terbaru|nomor)\b/.test(qNorm)
    const hasDocContext =
        /\b(kepmentan|permentan|skep|selindo|coa|sk|pasal|alokasi|re-?alokasi|realokasi|penyaluran|nomor|no|202\d|januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/.test(qNorm)
    const docCueExplicit =
        (hasExplicitDocWord && hasDocContext) ||
        hasExplicitDocWord ||
        /\b(?:cari|carikan|tampilkan|lihat|cek|mana|ada|rangkum|ringkas|daftar|list)\s+(?:file|dokumen|arsip|berkas|surat|sk|coa|presentasi|peraturan|aturan|regulasi|tabel)\b/.test(qNorm) ||
        /\b(?:daftar|list|jumlah|total)\s+(?:file|dokumen|arsip|berkas|sk|coa|presentasi|peraturan|aturan|tabel)\b/.test(qNorm) ||
        isDocFollowUp
    const hasAnyDocOrAlokasiWord = hasExplicitDocWord || /\balokasi\b/.test(qNorm)
    const isPureNumericWithoutDoc = !hasAnyDocOrAlokasiWord && !isDocFollowUp && hasNumericCue
    const shouldTryDocPath = docCueExplicit && !isPureNumericWithoutDoc

    return {
        hasNumericCue,
        hasExplicitDocWord,
        hasDocContext,
        docCueExplicit,
        isPureNumericWithoutDoc,
        shouldTryDocPath,
    }
}

/**
 * Cari dokumen yang cocok dari daftar dokumen (bisa dipanggil terpisah).
 */
export function searchDocuments<T extends SearchableDoc>(
    docs: T[],
    qNorm: string,
    tokens: string[],
    wantsAllDocs = false,
): T[] {
    if (!Array.isArray(docs) || docs.length === 0) return []
    if (wantsAllDocs || (tokens.length === 0 && !/\bsk\s+(?:alokasi|re-?alokasi|realokasi)\b/.test(qNorm))) {
        return docs
    }

    const queryYears = Array.from(new Set(qNorm.match(/\b20\d{2}\b/g) || []))

    const scored = docs
        .map((d) => {
            const titleN = normSimple(d.title)
            const catN = normSimple(d.category)
            const numN = normSimple(d.doc_number)
            const fileN = normSimple(d.file_name)
            const kwN = normSimple(d.keywords)
            const sumN = normSimple(d.summary_text)
            const extN = normSimple(d.extracted_text)
            const perN = normSimple(d.periode)
            const combined = `${titleN} ${catN} ${numN} ${fileN} ${kwN} ${sumN} ${extN} ${perN}`
            let score = 0

            // Prioritaskan kecocokan tahun/periode dokumen terhadap tahun yang ditanyakan
            if (queryYears.length > 0) {
                const docMetaYears = Array.from(new Set(`${perN} ${titleN} ${fileN} ${numN}`.match(/\b20\d{2}\b/g) || []))
                const hasExactYear = queryYears.some((y) => docMetaYears.includes(y))
                if (hasExactYear) {
                    score += 18
                } else if (docMetaYears.length > 0) {
                    score -= 10
                }
            }

            if (qNorm.includes('sk re alokasi') || qNorm.includes('sk realokasi') || qNorm.includes('sk re-alokasi')) {
                if (catN.includes('re alokasi') || catN.includes('realokasi') || titleN.includes('re alokasi') || titleN.includes('realokasi')) {
                    score += 6
                }
            } else if (qNorm.includes('sk alokasi')) {
                if ((catN.includes('alokasi') && !catN.includes('re')) || (titleN.includes('alokasi') && !titleN.includes('re'))) {
                    score += 6
                }
            }

            for (const tok of tokens) {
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
            if (tokens.length > 1 && tokens.every((tok) => metaOnly.includes(tok))) {
                score += 12
            } else if (tokens.length > 1 && tokens.every((tok) => combined.includes(tok))) {
                score += 4
            }
            return { doc: d, score }
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)

    const topScore = scored[0]?.score || 0
    const filtered = topScore >= 8
        ? scored.filter((item) => item.score >= Math.max(4, topScore * 0.45))
        : scored
    return filtered.map((item) => item.doc)
}

function safeJsonParse<T>(raw: unknown): T | null {
    if (typeof raw !== 'string') return null
    try {
        return JSON.parse(raw) as T
    } catch {
        return null
    }
}

function normalizeTableRows(table: DocTableRecord): { headers: string[]; rows: DocTableRow[] } {
    let headers: string[] = []
    if (Array.isArray(table.headers)) {
        headers = table.headers.map((h) => String(h ?? '').trim())
    } else if (typeof table.headers === 'string') {
        const parsed = safeJsonParse<unknown[]>(table.headers)
        if (Array.isArray(parsed)) headers = parsed.map((h) => String(h ?? '').trim())
    }

    let rawRows: unknown = table.rows
    if (!rawRows && table.data_json) rawRows = safeJsonParse<unknown>(table.data_json)
    if (!rawRows && table.table_json) rawRows = safeJsonParse<unknown>(table.table_json)
    if (typeof rawRows === 'string') rawRows = safeJsonParse<unknown>(rawRows)

    const rows: DocTableRow[] = []
    if (Array.isArray(rawRows)) {
        for (const item of rawRows) {
            if (Array.isArray(item)) {
                const obj: DocTableRow = {}
                item.forEach((cell, idx) => {
                    const key = headers[idx] || `col_${idx + 1}`
                    obj[key] = cell
                })
                rows.push(obj)
            } else if (item && typeof item === 'object') {
                rows.push(item as DocTableRow)
            }
        }
    }
    if (headers.length === 0 && rows.length > 0) {
        headers = Object.keys(rows[0])
    }
    return { headers, rows }
}

/**
 * Baca & hitung jawaban dari tables_data (JSON) SEBELUM fallback ke teks dokumen.
 * Mendukung pencarian angka, perbandingan (selisih), dan peringkat terbesar.
 */
export function answerFromTablesData(
    tablesInput: DocTableRecord[] | undefined,
    question: string,
    docTitle?: string,
    regionHint?: string,
): TableAnswerResult {
    if (!Array.isArray(tablesInput) || tablesInput.length === 0) {
        return { found: false, bullets: [] }
    }

    const qNorm = normSimple(question)
    const wantsCompare = /\b(banding|bandingkan|selisih|beda|bedanya|vs|versus|lebih besar|lebih tinggi)\b/.test(qNorm)
    const wantsRank = /\b(terbesar|tertinggi|terkecil|terendah|peringkat|ranking|top|paling besar|paling tinggi)\b/.test(qNorm)

    // Tentukan kolom produk/nilai target
    const valueCandidates = qNorm.includes('npk')
        ? ['npk']
        : qNorm.includes('urea')
            ? ['urea']
            : qNorm.includes('amonia') || qNorm.includes('ammonia')
                ? ['amonia', 'ammonia']
                : qNorm.includes('realisasi')
                    ? ['realisasi', 'jumlah', 'total', 'tonase']
                    : ['alokasi', 'total', 'jumlah', 'tonase', 'urea', 'npk']

    for (const tbl of tablesInput) {
        const { headers, rows } = normalizeTableRows(tbl)
        if (rows.length === 0) continue

        const labelKey =
            headers.find((h) => /provinsi|wilayah|region|daerah|nama|uraian|pasar/i.test(h)) ||
            headers[0]
        const valueKey =
            headers.find((h) => valueCandidates.some((vc) => normSimple(h).includes(vc))) ||
            headers.find((h) => {
                if (h === labelKey) return false
                return rows.some((r) => parseIndoNumber(r[h]) !== null)
            })

        if (!labelKey || !valueKey) continue

        const items = rows
            .map((r) => ({
                label: String(r[labelKey] ?? '').trim(),
                value: parseIndoNumber(r[valueKey]),
            }))
            .filter((it): it is { label: string; value: number } => Boolean(it.label) && it.value !== null)

        if (items.length === 0) continue

        const title = docTitle || tbl.doc_title || tbl.title || tbl.nama_tabel || 'Tabel Dokumen'
        const pageNo = tbl.halaman || tbl.page
        const sourceLine = pageNo ? `Sumber: ${title}, Hal. ${pageNo}` : `Sumber: ${title}`

        // 1. Mode perbandingan (selisih dihitung dari angka tabel)
        if (wantsCompare && items.length >= 2) {
            const matched = items.filter((it) => {
                const ln = normSimple(it.label)
                return ln.length >= 3 && (qNorm.includes(ln) || (ln.includes('sumatera selatan') && qNorm.includes('sumsel')) || (ln.includes('jawa timur') && qNorm.includes('jatim')) || (ln.includes('jawa barat') && qNorm.includes('jabar')) || (ln.includes('jawa tengah') && qNorm.includes('jateng')))
            })
            const pair = matched.length >= 2 ? matched.slice(0, 2) : [...items].sort((a, b) => b.value - a.value).slice(0, 2)
            const [a, b] = pair
            const diff = a.value - b.value
            const absDiff = Math.abs(diff)
            const higher = diff >= 0 ? a : b
            const lower = diff >= 0 ? b : a
            return {
                found: true,
                headline: `Perbandingan ${valueKey} dari tabel: ${higher.label} lebih besar ${fmtNumId(absDiff)} ton dibanding ${lower.label}.`,
                metrics: [
                    { label: a.label, value: `${fmtNumId(a.value)} ton` },
                    { label: b.label, value: `${fmtNumId(b.value)} ton` },
                    { label: 'Selisih', value: `${fmtNumId(absDiff)} ton` },
                ],
                bullets: [
                    `${a.label}: ${fmtNumId(a.value)} ton`,
                    `${b.label}: ${fmtNumId(b.value)} ton`,
                    `Selisih: ${higher.label} unggul ${fmtNumId(absDiff)} ton dari ${lower.label}.`,
                    sourceLine,
                ],
                sourceLine,
            }
        }

        // 2. Mode peringkat terbesar / terkecil
        if (wantsRank) {
            const asc = /\b(terkecil|terendah|paling kecil|paling rendah)\b/.test(qNorm)
            const sorted = [...items].sort((a, b) => (asc ? a.value - b.value : b.value - a.value))
            const top = sorted.slice(0, 5)
            return {
                found: true,
                headline: `Berdasarkan tabel (${valueKey}), ${asc ? 'terendah' : 'terbesar'} adalah ${top[0].label} (${fmtNumId(top[0].value)} ton).`,
                metrics: [
                    { label: top[0].label, value: `${fmtNumId(top[0].value)} ton` },
                    { label: 'Total Baris', value: `${items.length}` },
                ],
                bullets: [
                    ...top.map((it, idx) => `${idx + 1}. ${it.label}: ${fmtNumId(it.value)} ton`),
                    sourceLine,
                ],
                sourceLine,
            }
        }

        // 3. Filter spesifik wilayah kalau disebut
        if (regionHint) {
            const rh = normSimple(regionHint)
            const hit = items.find((it) => normSimple(it.label).includes(rh) || rh.includes(normSimple(it.label)))
            if (hit) {
                return {
                    found: true,
                    headline: `Dari tabel (${valueKey}), angka ${hit.label} sebesar ${fmtNumId(hit.value)} ton.`,
                    metrics: [{ label: hit.label, value: `${fmtNumId(hit.value)} ton` }],
                    bullets: [`${hit.label} (${valueKey}): ${fmtNumId(hit.value)} ton`, sourceLine],
                    sourceLine,
                }
            }
        }

        // 4. Ringkasan total dari tabel
        const total = items.reduce((s, it) => s + it.value, 0)
        const preview = [...items].sort((a, b) => b.value - a.value).slice(0, 3)
        return {
            found: true,
            headline: `Ringkasan tabel (${valueKey}): total ${fmtNumId(total)} ton dari ${items.length} baris.`,
            metrics: [
                { label: 'Total', value: `${fmtNumId(total)} ton` },
                { label: 'Baris Data', value: `${items.length}` },
            ],
            bullets: [
                ...preview.map((it) => `${it.label}: ${fmtNumId(it.value)} ton`),
                sourceLine,
            ],
            sourceLine,
        }
    }

    return { found: false, bullets: [] }
}

// --- Helper parsing halaman, cuplikan & ringkasan dokumen ---
export const extractRelevantDocChunks = (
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
        const pageMatch = /^(?:\[Halaman\s+(\d+)\]|===\s*HALAMAN\s+(\d+)\s*===)$/i.exec(line)
        if (pageMatch) {
            flushBuf()
            const pn = Number(pageMatch[1] || pageMatch[2] || 0)
            currentPage = pn >= 1 ? `Hal. ${pn}` : ''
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

export const findDocSourcePageLine = (
    doc: { title?: string; extracted_text?: string },
    queryTokens: string[],
    focusRegionName = '',
    matchedSnippet = '',
    rawQuestionText = '',
): string => {
    const raw = String(doc.extracted_text || '').replace(/\r\n/g, '\n')
    const title = String(doc.title || '').trim()
    if (!raw || !title) return ''

    const findNearestPageBefore = (index: number): number => {
        if (index < 0) return 0
        const before = raw.slice(0, index)
        const markerRe = /(?:^|\n)\s*(?:\[Halaman\s+(\d+)\]|===\s*HALAMAN\s+(\d+)\s*===|-\s*(\d+)\s*-)\s*(?:\n|$)|(?<!\S)-\s*(\d+)\s*-(?!\S)/gi
        let lastPage = 0
        let m: RegExpExecArray | null
        while ((m = markerRe.exec(before)) !== null) {
            const pn = Number(m[1] || m[2] || m[3] || m[4] || 0)
            if (Number.isInteger(pn) && pn >= 1 && pn < 2000) {
                lastPage = pn
            }
        }
        return lastPage
    }

    // 1. Jika user menanyakan Pasal tertentu (mis. "Pasal 15"), cari heading asli Pasal (bukan rujukan silang di pasal lain)
    const pasalReq = /\bpasal\s+(\d+[a-z]?)\b/i.exec(rawQuestionText || '')
    if (pasalReq) {
        const pNum = pasalReq[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        // Prioritas utama: "Pasal N" diikuti baris baru / spasi lalu "(1)" (heading resmi pasal)
        const strictHeadingRe = new RegExp(`(?:^|\\n|(?:-\\s*\\d+\\s*-))\\s*Pasal\\s+${pNum}\\b\\s*(?:\\n+|\\s+)\\(1\\)`, 'i')
        const strictMatch = strictHeadingRe.exec(raw)
        if (strictMatch && strictMatch.index !== undefined) {
            const pasalOffset = strictMatch[0].search(/Pasal/i)
            const headingPos = strictMatch.index + (pasalOffset > 0 ? pasalOffset : 0)
            const page = findNearestPageBefore(headingPos)
            if (page >= 1) return `Sumber: ${title}, Hal. ${page}`
            return ''
        }
        // Fallback: baris heading berdiri sendiri "Pasal N" (bukan di tengah kalimat "Pasal 13, Pasal 14, Pasal 15")
        const lineHeadingRe = new RegExp(`(?:^|\\n)\\s*Pasal\\s+${pNum}\\s*(?:\\n|$)`, 'i')
        const lineMatch = lineHeadingRe.exec(raw)
        if (lineMatch && lineMatch.index !== undefined) {
            const page = findNearestPageBefore(lineMatch.index)
            if (page >= 1) return `Sumber: ${title}, Hal. ${page}`
        }
        return ''
    }

    // 2. Untuk pencarian dokumen umum / wilayah: bagi berdasarkan penanda halaman yang tersedia (- N -, [Halaman N], === HALAMAN N ===)
    const pageRe = /(?:^|\n)\s*(?:\[Halaman\s+(\d+)\]|===\s*HALAMAN\s+(\d+)\s*===|-\s*(\d+)\s*-)\s*(?:\n|$)/gi
    const matches = [...raw.matchAll(pageRe)]
    if (matches.length === 0) return ''

    const sections: Array<{ pageNum: number; textNorm: string }> = []
    for (let i = 0; i < matches.length; i++) {
        const m = matches[i]
        const pageNum = Number(m[1] || m[2] || m[3] || 0)
        if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum >= 2000) continue
        const start = (m.index ?? 0) + m[0].length
        const end = i + 1 < matches.length ? (matches[i + 1].index ?? raw.length) : raw.length
        const body = raw.slice(start, end).trim()
        if (!body) continue
        sections.push({ pageNum, textNorm: normalizeAiText(body) })
    }
    if (sections.length === 0) return ''

    const regionNorm = focusRegionName ? normalizeAiText(focusRegionName) : ''
    const snippetTokens = matchedSnippet
        ? normalizeAiText(matchedSnippet).split(/\s+/).filter((t) => t.length >= 4).slice(0, 8)
        : []
    const generic = /^(alokasi|kepmentan|permentan|skep|selindo|202\d|tahun|anggaran|berapa|apa|cek|lihat|cari|rincikan|detail|dokumen|arsip|berkas|sebutkan|nya|pasal)$/
    let bestPage = 0
    let bestScore = 0
    for (const sec of sections) {
        let score = 0
        if (regionNorm && sec.textNorm.includes(regionNorm)) score += 30
        for (const tok of queryTokens) {
            if (tok.length >= 2 && !generic.test(tok) && sec.textNorm.includes(tok)) {
                score += tok.length >= 4 ? 7 : 3
            }
        }
        for (const st of snippetTokens) {
            if (!generic.test(st) && sec.textNorm.includes(st)) score += 2
        }
        if (score > bestScore) {
            bestScore = score
            bestPage = sec.pageNum
        }
    }
    // Jangan pernah default ke Hal. 1 tanpa kecocokan bermakna
    if (bestPage >= 1 && bestScore > 0) {
        return `Sumber: ${title}, Hal. ${bestPage}`
    }
    return ''
}

export interface ParsedAllocationRow {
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

export const parseIndoNumLocal = (raw: string): number => {
    const t = String(raw || '').trim()
    if (!t || t === '-' || t === '–') return 0
    const n = Number(t.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.'))
    return Number.isFinite(n) ? n : 0
}

export const parseFlattenedAllocationRows = (rawText: string | undefined): ParsedAllocationRow[] => {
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

export const formatAllocationRowBullet = (r: ParsedAllocationRow): string => {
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

export interface SemulaMenjadiItem {
    label: string
    semula: string
    menjadi: string
    selisih: number
    selisihText: string
}

export interface ParsedSemulaMenjadiRow {
    provinsi: string
    items: SemulaMenjadiItem[]
    isGrandTotal: boolean
}

const fmtSignedId = (n: number): string => {
    if (!Number.isFinite(n) || n === 0) return '0'
    const absStr = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.abs(n))
    return n > 0 ? `+${absStr}` : `-${absStr}`
}

const normalizeProductLabel = (rawKey: string): string => {
    // Hapus suffix duplikat seperti _2, _3, dst.
    const clean = rawKey
        .replace(/_\d+$/g, '')
        .replace(/\b(SEMULA|MENJADI|AWAL|AKHIR)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
    if (/^UREA$/.test(clean)) return 'UREA'
    if (/^NPK\s*(?:FORMULA\s*KHUSUS|FK)$|^KHUSUS$|^FK$/.test(clean)) return 'FK'
    if (/^NPK$/.test(clean)) return 'NPK'
    if (/^ORGANIK$/.test(clean)) return 'Organik'
    if (/^ZA$/.test(clean)) return 'ZA'
    if (/^TOTAL$/.test(clean)) return 'Total'
    return toTitle(clean)
}

const PRODUCT_DISPLAY_ORDER = ['UREA', 'NPK', 'FK', 'Organik', 'ZA', 'Total']

/**
 * Parse baris SEMULA vs MENJADI dari teks flattened hasil parser/OCR,
 * menggabungkan kolom duplikat (_2, _3, dst.) menjadi 1 tabel bersih.
 */
export const parseSemulaMenjadiRows = (rawText: string | undefined): ParsedSemulaMenjadiRow[] => {
    if (!rawText) return []
    const rows: ParsedSemulaMenjadiRow[] = []
    const seen = new Set<string>()
    const lines = rawText.replace(/\r\n/g, '\n').split(/\n+/)

    for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line) continue

        // Deteksi apakah baris ini mengandung pola SEMULA vs MENJADI atau suffix _2
        const hasSemulaMenjadiCue =
            (/\bSEMULA\b/i.test(line) && /\bMENJADI\b/i.test(line)) ||
            /(?:NPK\s+FORMULA\s+KHUSUS|ORGANIK|ZA|UREA|NPK)_\d+\s+[\d.,-]+/i.test(line)
        if (!hasSemulaMenjadiCue) continue

        // Ambil pasangan (key, value) dari baris berpipa atau teks spasi
        const pairRe = /((?:SEMULA|MENJADI)\s+)?(NPK\s+FORMULA\s+KHUSUS(?:_\d+)?|UREA(?:_\d+)?|NPK(?:_\d+)?|ORGANIK(?:_\d+)?|ZA(?:_\d+)?|TOTAL(?:_\d+)?)\s+(-?[\d.,]+|-|–|—)/gi
        const matches: Array<{ group: 'SEMULA' | 'MENJADI' | ''; rawKey: string; label: string; isDupSuffix: boolean; valStr: string }> = []
        let m: RegExpExecArray | null
        while ((m = pairRe.exec(line)) !== null) {
            const grpRaw = String(m[1] || '').trim().toUpperCase()
            const rawKey = String(m[2] || '').trim().toUpperCase()
            const valStr = String(m[3] || '').trim()
            const isDupSuffix = /_\d+$/.test(rawKey)
            const group: 'SEMULA' | 'MENJADI' | '' =
                grpRaw === 'SEMULA' ? 'SEMULA' : grpRaw === 'MENJADI' ? 'MENJADI' : ''
            matches.push({
                group,
                rawKey,
                label: normalizeProductLabel(rawKey),
                isDupSuffix,
                valStr,
            })
        }
        if (matches.length < 4) continue

        // Ambil nama provinsi dari segmen sebelum keyword pertama
        const firstIdx = line.search(/\b(?:SEMULA|MENJADI|UREA|NPK|ORGANIK|ZA)\b/i)
        const rawPrefix = firstIdx > 0 ? line.slice(0, firstIdx) : ''
        const prov = rawPrefix
            .replace(/\|/g, ' ')
            .replace(/^\d+\s*/, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toUpperCase()
        if (!prov || prov.length < 3) continue
        if (seen.has(prov)) continue

        // Kelompokkan nilai per jenis pupuk: pertama = SEMULA, kedua = MENJADI
        const byLabel = new Map<string, { semula?: string; menjadi?: string }>()
        let currentGroup: 'SEMULA' | 'MENJADI' | '' = ''
        const seenFirst = new Set<string>()
        for (const item of matches) {
            if (item.group) currentGroup = item.group
            const entry = byLabel.get(item.label) || {}
            if (item.isDupSuffix || (currentGroup === 'MENJADI' && seenFirst.has(item.label))) {
                entry.menjadi = item.valStr
            } else if (currentGroup === 'SEMULA') {
                if (!entry.semula) {
                    entry.semula = item.valStr
                    seenFirst.add(item.label)
                } else {
                    entry.menjadi = item.valStr
                }
            } else if (!seenFirst.has(item.label)) {
                entry.semula = item.valStr
                seenFirst.add(item.label)
            } else if (!entry.menjadi) {
                entry.menjadi = item.valStr
            }
            byLabel.set(item.label, entry)
        }

        // Bentuk daftar item terurut & hanya yang punya keduanya (atau minimal satu terisi)
        const orderedLabels = [
            ...PRODUCT_DISPLAY_ORDER.filter((lbl) => byLabel.has(lbl)),
            ...Array.from(byLabel.keys()).filter((lbl) => !PRODUCT_DISPLAY_ORDER.includes(lbl)),
        ]
        const items: SemulaMenjadiItem[] = []
        let pairedCount = 0
        for (const lbl of orderedLabels) {
            const pair = byLabel.get(lbl)!
            const semulaStr = pair.semula || '-'
            const menjadiStr = pair.menjadi || pair.semula || '-'
            if (pair.semula && pair.menjadi) pairedCount += 1
            const sNum = parseIndoNumLocal(semulaStr)
            const mNum = parseIndoNumLocal(menjadiStr)
            const diff = mNum - sNum
            items.push({
                label: lbl,
                semula: semulaStr,
                menjadi: menjadiStr,
                selisih: diff,
                selisihText: fmtSignedId(diff),
            })
        }
        if (pairedCount === 0) continue

        seen.add(prov)
        rows.push({
            provinsi: prov,
            items,
            isGrandTotal: /\b(JUMLAH|GRAND TOTAL|TOTAL KESELURUHAN)\b/i.test(prov),
        })
    }
    return rows
}

export const buildReadableDocAnswer = (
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
    semulaMenjadiTable?: { title: string; rows: SemulaMenjadiItem[] }
    bullets: string[]
    hasStructured: boolean
} => {
    // 1. Cek varian SEMULA vs MENJADI terlebih dahulu agar tampil sebagai 1 tabel bersih tanpa suffix _2
    const smRows = parseSemulaMenjadiRows(doc.extracted_text)
    if (smRows.length > 0) {
        const qNorm = normalizeAiText(queryText)
        const regNorm = focusRegionName ? normalizeAiText(focusRegionName) : ''
        const matchedProvRows = smRows.filter((r) => {
            if (r.isGrandTotal) return false
            const pn = normalizeAiText(r.provinsi)
            return (regNorm && pn.includes(regNorm)) || (pn.length >= 4 && qNorm.includes(pn))
        })
        const grandRow = smRows.find((r) => r.isGrandTotal)
        const targetRow = matchedProvRows[0] || (!regNorm ? grandRow || smRows[0] : undefined)
        const docMeta = [
            doc.doc_number ? `No: ${doc.doc_number}` : '',
            doc.periode ? `Periode: ${doc.periode}` : '',
        ].filter(Boolean).join(' · ')

        if (targetRow) {
            const label = targetRow.isGrandTotal ? 'Total Nasional' : toTitle(targetRow.provinsi)
            const bullets = [
                `Sumber dokumen: **${doc.title}**${docMeta ? ` (${docMeta})` : ''}.`,
            ]
            return {
                hasStructured: true,
                semulaMenjadiTable: {
                    title: `${label} — SEMULA vs MENJADI`,
                    rows: targetRow.items,
                },
                bullets,
            }
        }
    }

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

export const describeDocExtractStatus = (d: {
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