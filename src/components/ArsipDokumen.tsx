import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Pencil,
  Presentation,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  createDocumentCategory,
  deleteDocument,
  getDocumentDownloadUrl,
  geminiOcrPage,
  getDocuments,
  reprocessDocument,
  saveExtractChunk,
  type ExtractedPagePayload,
  syncDocumentsFromDrive,
  updateDocument,
  uploadDocument,
  type AuthUser,
  type DocumentCategory,
  type DocumentItem,
} from '../lib/api'

interface ArsipDokumenProps {
  user: AuthUser
  onDocumentsChanged?: (docs: DocumentItem[]) => void
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`
}

function canPreviewInline(mime?: string, fileName?: string): boolean {
  const m = (mime || '').toLowerCase()
  const f = (fileName || '').toLowerCase()
  return (
    m.includes('pdf') ||
    m.startsWith('image/') ||
    m.includes('google-apps.document') ||
    m.includes('google-apps.presentation') ||
    f.endsWith('.pdf') ||
    f.endsWith('.png') ||
    f.endsWith('.jpg') ||
    f.endsWith('.jpeg') ||
    f.endsWith('.webp')
  )
}

function isImageDoc(mime?: string, fileName?: string): boolean {
  const m = (mime || '').toLowerCase()
  const f = (fileName || '').toLowerCase()
  return m.startsWith('image/') || /\.(png|jpe?g|webp)$/.test(f)
}

function DocIcon({ mime, category, fileName }: { mime?: string; category: string; fileName: string }) {
  const lower = `${mime || ''} ${category} ${fileName}`.toLowerCase()
  if (lower.includes('sheet') || lower.includes('excel') || lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
        <FileSpreadsheet size={18} />
      </div>
    )
  }
  if (lower.includes('presentasi') || lower.includes('presentation') || lower.endsWith('.pptx') || lower.endsWith('.ppt')) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
        <Presentation size={18} />
      </div>
    )
  }
  if (isImageDoc(mime, fileName)) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
        <ImageIcon size={18} />
      </div>
    )
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-[#204473]">
      <FileText size={18} />
    </div>
  )
}

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

function isPdfDoc(mime?: string, fileName?: string): boolean {
  const m = (mime || '').toLowerCase()
  const f = (fileName || '').toLowerCase()
  return m.includes('pdf') || f.endsWith('.pdf')
}

function inferDocumentType(fileName: string, category?: string): string {
  const hay = `${category || ''} ${fileName}`.toLowerCase()
  if (hay.includes('alokasi') || hay.includes('kepmentan') || hay.includes('permentan')) return 'alokasi'
  if (hay.includes('coa')) return 'coa'
  if (hay.includes('presentasi') || hay.includes('materi') || hay.endsWith('.pptx') || hay.endsWith('.ppt')) return 'materi'
  if (hay.includes('surat') || hay.includes('memo') || hay.includes('sk ')) return 'surat'
  return 'dokumen'
}

interface PositionedWord {
  x: number
  y: number
  width: number
  text: string
}

const HEADER_KEYWORD_RE = /\b(no|provinsi|kabupaten|kota|wilayah|nama|urea|npk|organik|za|jumlah|total|alokasi|formula|khusus)\b/i

function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function groupWordsIntoRows(words: PositionedWord[], yTolerance = 6): PositionedWord[][] {
  if (words.length === 0) return []
  const sorted = [...words].sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: PositionedWord[][] = []
  let current: PositionedWord[] = [sorted[0]]
  let currentY = sorted[0].y
  for (let i = 1; i < sorted.length; i++) {
    const w = sorted[i]
    if (Math.abs(w.y - currentY) <= yTolerance) {
      current.push(w)
    } else {
      rows.push(current.sort((a, b) => a.x - b.x))
      current = [w]
      currentY = w.y
    }
  }
  rows.push(current.sort((a, b) => a.x - b.x))
  return rows
}

function mergeWordsIntoColumns(row: PositionedWord[], gapThreshold = 14): Array<{ x: number; xEnd: number; text: string }> {
  const cols: Array<{ x: number; xEnd: number; text: string }> = []
  for (const w of row) {
    const txt = w.text.trim()
    if (!txt) continue
    const last = cols[cols.length - 1]
    if (last && w.x - last.xEnd <= gapThreshold) {
      last.text = `${last.text} ${txt}`.replace(/\s+/g, ' ').trim()
      last.xEnd = Math.max(last.xEnd, w.x + w.width)
    } else {
      cols.push({ x: w.x, xEnd: w.x + w.width, text: txt })
    }
  }
  return cols
}

function buildTablesFromPositionedRows(rows: PositionedWord[][]): Array<Record<string, string>> {
  if (rows.length < 2) return []

  // 1. Deteksi baris header berdasarkan kata kunci domain alokasi/wilayah
  let headerIdx = -1
  let headerCols: Array<{ key: string; center: number; start: number; end: number }> = []

  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const merged = mergeWordsIntoColumns(rows[i], 14)
    if (merged.length < 2) continue
    const hitCount = merged.filter((c) => HEADER_KEYWORD_RE.test(c.text)).length
    if (hitCount >= 2) {
      headerIdx = i
      const usedKeys = new Set<string>()
      headerCols = merged.map((c, idx) => {
        let key = normalizeHeaderKey(c.text) || `kol_${idx + 1}`
        if (usedKeys.has(key)) {
          let n = 2
          while (usedKeys.has(`${key}_${n}`)) n++
          key = `${key}_${n}`
        }
        usedKeys.add(key)
        return { key, center: (c.x + c.xEnd) / 2, start: c.x, end: c.xEnd }
      })
      break
    }
  }

  if (headerIdx === -1 || headerCols.length < 2) return []

  // 2. Hitung batas rentang X tiap kolom berdasarkan titik tengah antar header
  const bounds = headerCols.map((col, idx) => {
    const prevMid = idx === 0 ? -Infinity : (headerCols[idx - 1].end + col.start) / 2
    const nextMid = idx === headerCols.length - 1 ? Infinity : (col.end + headerCols[idx + 1].start) / 2
    return { key: col.key, minX: prevMid, maxX: nextMid }
  })

  // 3. Petakan setiap kata baris data ke kolom header terdekat (menjaga "Ogan Komering Ulu" tetap 1 nilai!)
  const tableRows: Array<Record<string, string>> = []
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i]
    const rowObj: Record<string, string> = {}
    let filled = 0
    for (const w of r) {
      const wCenter = w.x + w.width / 2
      const col = bounds.find((b) => wCenter >= b.minX && wCenter < b.maxX) || bounds[bounds.length - 1]
      if (!col) continue
      const cur = rowObj[col.key] || ''
      rowObj[col.key] = cur ? `${cur} ${w.text}`.trim() : w.text.trim()
    }
    for (const b of bounds) {
      if (rowObj[b.key]) filled++
    }
    const rowText = Object.values(rowObj).join(' ')
    const hasDigit = /\d/.test(rowText)
    if (filled >= 2 && hasDigit) {
      tableRows.push(rowObj)
      if (tableRows.length >= 400) break
    }
  }
  return tableRows
}

function cleanPageText(raw: string): string {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function extractDigitalPageWithCoords(
  page: Awaited<ReturnType<Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>['getPage']>>,
): Promise<{ text: string; rows: PositionedWord[][] }> {
  const tc = await page.getTextContent()
  const words: PositionedWord[] = []
  for (const item of tc.items as Array<{ str?: string; width?: number; transform?: number[] }>) {
    const str = String(item.str || '').trim()
    if (!str) continue
    const x = Array.isArray(item.transform) ? Number(item.transform[4] || 0) : 0
    const y = Array.isArray(item.transform) ? Number(item.transform[5] || 0) : 0
    const width = Math.max(1, Number(item.width || str.length * 4))
    words.push({ x, y, width, text: str })
  }
  const rows = groupWordsIntoRows(words, 4)
  const text = cleanPageText(
    rows.map((r) => mergeWordsIntoColumns(r, 10).map((c) => c.text).join('  ')).join('\n'),
  )
  return { text, rows }
}

const GEMINI_OCR_PROMPT =
  'Transkrip SELURUH teks (termasuk kop, nomor surat, Menimbang, Mengingat, diktum, dasar hukum) dan SEMUA tabel di gambar ini ke JSON {"text": "...", "tables": [{"headers": ["NO","PROVINSI","UREA","NPK","NPK FORMULA KHUSUS","ORGANIK","ZA","TOTAL"], "rows": [["..."]]}]}. Jangan kosongkan key text. Jangan buat baris kosong. Jangan ringkas angka. Pertahankan titik ribuan seperti 142.552, 214.153, 9.550.000. Sertakan semua baris provinsi termasuk nilai "-" dan baris JUMLAH.'

const DEFAULT_KEPMENTAN_HEADERS = [
  'NO',
  'PROVINSI',
  'UREA',
  'NPK',
  'NPK FORMULA KHUSUS',
  'ORGANIK',
  'ZA',
  'TOTAL',
]

function isValidDigitalPageText(text: string): boolean {
  const compact = String(text || '').replace(/\s+/g, '')
  if (compact.length < 300) return false
  const letters = (compact.match(/[a-zA-Z]/g) || []).length
  if (letters < 200) return false
  // Jika > 50% adalah simbol/angka acak (mis. "6 6 *6 ("), anggap halaman SCAN
  return letters / compact.length >= 0.5
}

function isHeaderLikeRow(values: string[]): boolean {
  const joined = values.join(' ').toUpperCase()
  const hits = ['PROVINSI', 'UREA', 'NPK', 'ORGANIK', 'TOTAL'].filter((k) => joined.includes(k)).length
  return hits >= 3 && !/\d{3,}/.test(joined)
}

function normalizeGeminiTables(
  tables: Array<{ headers?: unknown[]; rows?: Array<Record<string, unknown> | unknown[]> }>,
  useDefaultKepmentan = true,
): Array<Record<string, string>> {
  const out: Array<Record<string, string>> = []

  for (const tbl of tables || []) {
    const rawHeaders = Array.isArray(tbl?.headers)
      ? tbl.headers.map((h) => String(h ?? '').replace(/\s+/g, ' ').trim().toUpperCase()).filter(Boolean)
      : []
    const fallbackHeaders = rawHeaders.length >= 2
      ? rawHeaders
      : (useDefaultKepmentan ? DEFAULT_KEPMENTAN_HEADERS : [])

    const rows = Array.isArray(tbl?.rows) ? tbl.rows : []
    for (const r of rows) {
      if (!r) continue
      const obj: Record<string, string> = {}

      if (Array.isArray(r)) {
        const vals = r.map((v) => String(v ?? '').replace(/\s+/g, ' ').trim())
        const nonEmptyCount = vals.filter((v) => v && v !== '-').length
        if (nonEmptyCount < 2 || isHeaderLikeRow(vals)) continue
        vals.forEach((v, idx) => {
          const key = fallbackHeaders[idx] || (useDefaultKepmentan ? `KOLOM_${idx + 1}` : `FIELD_${idx + 1}`)
          obj[key] = v
        })
      } else if (typeof r === 'object') {
        const entries = Object.entries(r)
        const mappedEntries: Array<[string, string]> = []
        entries.forEach(([k, v], idx) => {
          const cleanKey = String(k || '').replace(/\s+/g, ' ').trim()
          const upperKey = cleanKey.toUpperCase()
          const finalKey =
            /^KOLOM_?\d+$/i.test(upperKey) && fallbackHeaders[idx]
              ? fallbackHeaders[idx]
              : (cleanKey ? upperKey : (fallbackHeaders[idx] || `FIELD_${idx + 1}`))
          const cleanVal = String(v ?? '').replace(/\s+/g, ' ').trim()
          mappedEntries.push([finalKey, cleanVal])
        })
        const nonEmptyCount = mappedEntries.filter(([, v]) => v && v !== '-').length
        if (nonEmptyCount < 2 || isHeaderLikeRow(mappedEntries.map(([, v]) => v))) continue
        for (const [k, v] of mappedEntries) {
          obj[k] = v
        }
      }

      if (Object.keys(obj).length >= 2) {
        out.push(obj)
      }
    }
  }
  return out
}

function flattenTableRowsToText(rows: Array<Record<string, string>>): string {
  const lines: string[] = []
  for (const row of rows) {
    const prov = row.PROVINSI || row.KABUPATEN || row.WILAYAH || ''
    const parts: string[] = []
    if (prov) parts.push(prov)
    for (const [k, v] of Object.entries(row)) {
      if (k === 'NO' || k === 'PROVINSI' || k === 'KABUPATEN' || k === 'WILAYAH') continue
      if (!v) continue
      parts.push(`${k} ${v}`)
    }
    if (parts.length >= 2) {
      lines.push(parts.join(' | '))
    }
  }
  return lines.join('\n')
}

function parseIndoNumber(raw: string): number | null {
  const cleaned = String(raw || '').replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.').trim()
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

function validateKepmentanTotal(
  docName: string,
  allTableRows: Array<Record<string, string>>,
): {
  applicable: boolean
  valid: boolean
  detectedTotal: number | null
  expected: number
  validProvinceRows: number
  hasSumsel: boolean
} {
  const isKepmentan = /kepmentan|alokasi/i.test(docName)
  const expected = 9550000
  if (!isKepmentan) {
    return { applicable: false, valid: true, detectedTotal: null, expected, validProvinceRows: 0, hasSumsel: false }
  }

  let grandTotalRowVal: number | null = null
  let sumProvinceTotals = 0
  let validProvinceRows = 0
  let hasSumsel = false

  for (const row of allTableRows) {
    const entries = Object.entries(row)
    const labelText = entries.map(([, v]) => v).join(' ').toUpperCase()
    const provVal = String(row.PROVINSI || '').trim()
    const isGrandRow = /\b(JUMLAH|GRAND TOTAL|TOTAL KESELURUHAN)\b/.test(labelText)
    if (!isGrandRow && provVal && provVal !== '-' && /[A-Z]{3,}/i.test(provVal)) {
      validProvinceRows += 1
      if (provVal.toUpperCase().includes('SUMATERA SELATAN')) {
        hasSumsel = true
      }
    }

    const totalEntry = entries.find(([k]) => /^(TOTAL|JUMLAH)$/i.test(k.trim()))
      || entries.find(([k]) => k.toUpperCase().includes('TOTAL'))
    if (!totalEntry) continue
    const val = parseIndoNumber(totalEntry[1])
    if (val === null) continue

    if (isGrandRow) {
      grandTotalRowVal = val
    } else if (val > 0) {
      sumProvinceTotals += val
    }
  }

  const detected = grandTotalRowVal !== null ? grandTotalRowVal : (validProvinceRows > 0 ? sumProvinceTotals : null)
  const valid = validProvinceRows > 0 && hasSumsel && detected === expected
  return { applicable: true, valid, detectedTotal: detected, expected, validProvinceRows, hasSumsel }
}

async function runPerPagePdfOcr(
  pdfData: ArrayBuffer,
  docId: string,
  baseName: string,
  onProgress: (msg: string) => void,
  category?: string,
  maxPages = 150,
): Promise<{ totalChars: number; pagesProcessed: number; pagesWithText: number; summary: string }> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfData) })
  const pdf = await loadingTask.promise
  const totalPages = Math.min(pdf.numPages, maxPages)
  const tipeDokumen = inferDocumentType(baseName, category)
  const isKepmentanDoc = /kepmentan|alokasi/i.test(`${category || ''} ${baseName}`)
  const CHUNK_SIZE = 5

  const pageDiag: string[] = []
  const allCollectedRows: Array<Record<string, string>> = []
  let chunk: ExtractedPagePayload[] = []
  let pagesWithText = 0
  let totalChars = 0
  let firstChunk = true

  for (let p = 1; p <= totalPages; p++) {
    const page = await pdf.getPage(p)

    // 1. Validasi ketat teks digital (>= 300 karakter, >= 200 huruf a-z, rasio huruf >= 50%)
    const digital = await extractDigitalPageWithCoords(page)
    let finalText = ''
    let tabel: Array<Record<string, string>> = []
    let metode: 'digital' | 'ocr' = 'digital'

    if (isValidDigitalPageText(digital.text)) {
      onProgress(`Membaca teks digital halaman ${p}/${totalPages}...`)
      finalText = digital.text
      tabel = buildTablesFromPositionedRows(digital.rows)
      metode = 'digital'
      pageDiag.push(`H${p}:DIG(${finalText.length}${tabel.length ? ',T' + tabel.length : ''})`)
    } else {
      // 2. Halaman scan / teks simbol sampah -> render JPEG jernih -> Worker POST /api/gemini-ocr
      onProgress(`Gemini OCR halaman ${p}/${totalPages}...`)
      const viewport = page.getViewport({ scale: 2.0 })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      let base64 = ''
      if (ctx) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        await page.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof page.render>[0]).promise
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
        const commaIdx = dataUrl.indexOf(',')
        base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : ''
        canvas.width = 0
        canvas.height = 0
      }

      if (base64) {
        const gRes = await geminiOcrPage({
          imageBase64: base64,
          mimeType: 'image/jpeg',
          prompt: GEMINI_OCR_PROMPT,
          pageNumber: p,
          onStatus: onProgress,
        })
        finalText = cleanPageText(gRes.text || '')
        tabel = normalizeGeminiTables(gRes.tables || [], isKepmentanDoc)

        // WAJIB flatten setiap baris tabel ke finalText agar langsung bisa dicari Chat Lokal AI
        if (tabel.length > 0) {
          const flattened = flattenTableRowsToText(tabel)
          if (flattened) {
            finalText = cleanPageText(`${finalText}\n\n${flattened}`)
          }
        }

        metode = 'ocr'
        const shortModel = (gRes.model_used || '').includes('3.8') ? '3.8' : 'Lite'
        pageDiag.push(`H${p}:AI-${shortModel}(${finalText.length}${tabel.length ? ',T' + tabel.length : ''})`)
      } else {
        pageDiag.push(`H${p}:kosong`)
      }
    }

    if (tabel.length > 0) {
      allCollectedRows.push(...tabel)
    }
    if (finalText.length > 0) {
      pagesWithText += 1
    }

    // Validasi ketat Kepmentan: cek jumlah baris provinsi valid + SUMATERA SELATAN + total 9.550.000
    if (p === totalPages) {
      const check = validateKepmentanTotal(`${category || ''} ${baseName}`, allCollectedRows)
      if (check.applicable && !check.valid) {
        const reasons: string[] = []
        if (check.validProvinceRows === 0) reasons.push('0 baris provinsi')
        if (!check.hasSumsel) reasons.push('SUMATERA SELATAN tidak ditemukan')
        if (check.detectedTotal !== check.expected) {
          reasons.push(`total ${check.detectedTotal?.toLocaleString('id-ID') ?? '-'} != ${check.expected.toLocaleString('id-ID')}`)
        }
        finalText = `${finalText}\n[PERLU VERIFIKASI MANUAL: ${reasons.join('; ')}]`.trim()
        pageDiag.push(`VAL:PERLU_VERIFIKASI(${check.validProvinceRows}p)`)
      } else if (check.applicable && check.valid) {
        pageDiag.push(`VAL:9.550.000_OK(${check.validProvinceRows}p)`)
      }
    }

    chunk.push({
      no_halaman: p,
      teks_bersih: finalText.slice(0, 50000),
      metode,
      tabel,
    })

    // 3. Simpan per chunk 5 halaman ke D1 (reset_existing=true pada chunk pertama agar data lama terhapus bersih)
    const isLastPage = p === totalPages
    if (chunk.length >= CHUNK_SIZE || isLastPage) {
      onProgress(`Menyimpan halaman ${p}/${totalPages} ke database...`)
      const saveRes = await saveExtractChunk({
        doc_id: docId,
        nama_file: baseName,
        tipe_dokumen: tipeDokumen,
        total_halaman: totalPages,
        halaman: chunk,
        is_final: isLastPage,
        reset_existing: firstChunk,
      })
      firstChunk = false
      chunk = []
      if (isLastPage && saveRes.data?.extracted_chars != null) {
        totalChars = Number(saveRes.data.extracted_chars) || 0
      }
    }
  }

  return {
    totalChars,
    pagesProcessed: totalPages,
    pagesWithText,
    summary: pageDiag.join(', '),
  }
}

function getOcrBadgeInfo(doc: DocumentItem): { label: string; className: string; detail?: string } {
  const status = String(doc.extract_status || '').trim().toLowerCase()
  const chars = Number(doc.extracted_chars ?? (doc.extracted_text ? doc.extracted_text.length : 0)) || 0
  const hasText = chars > 0
  const isOcrOk = Boolean(doc.ocr_doc_ok) || (status === 'ocr_doc_ok' && hasText)

  if (isOcrOk) {
    return {
      label: `OCR OK · ${chars.toLocaleString('id-ID')} kar.`,
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  }
  if ((status === 'plain_text' || status === 'slides_ok') && hasText) {
    return {
      label: `Teks OK · ${chars.toLocaleString('id-ID')} kar.`,
      className: 'bg-sky-50 text-[#204473] border-sky-200',
    }
  }
  if (hasText) {
    return {
      label: `Teks OK · ${chars.toLocaleString('id-ID')} kar.`,
      className: 'bg-sky-50 text-[#204473] border-sky-200',
    }
  }
  if (status === 'empty_text') {
    return {
      label: 'Tidak Ada Teks',
      className: 'bg-amber-50 text-amber-700 border-amber-200',
      detail: 'File berhasil dikonversi tetapi tidak ditemukan teks terbaca.',
    }
  }
  if (status === 'error' || status.startsWith('error:') || status === 'drive_service_disabled' || status === 'unsupported_drive_api') {
    return {
      label: 'Gagal Ekstrak',
      className: 'bg-rose-50 text-rose-700 border-rose-200',
      detail: doc.extract_error || (status === 'drive_service_disabled' ? 'Drive API belum diaktifkan di Apps Script.' : status),
    }
  }
  if (status === 'skipped_format') {
    return {
      label: 'Format Dilewati',
      className: 'bg-slate-100 text-slate-600 border-slate-200',
    }
  }
  return {
    label: 'Belum Diproses',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
    detail: 'Klik Ekstrak Ulang untuk membaca isi dokumen.',
  }
}

export default function ArsipDokumen({ user, onDocumentsChanged }: ArsipDokumenProps) {
  const isOwner = user.username?.toLowerCase() === 'admin' || user.is_super_admin === true
  const canManage = isOwner || (user.role === 'ADMIN' && user.tier !== 'EXECUTIVE')

  const [docs, setDocs] = useState<DocumentItem[]>([])
  const [categories, setCategories] = useState<DocumentCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [reprocessingId, setReprocessingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [selectedCat, setSelectedCat] = useState('ALL')
  const [search, setSearch] = useState('')

  // In-app Preview modal
  const [previewTarget, setPreviewTarget] = useState<DocumentItem | null>(null)

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [upFile, setUpFile] = useState<File | null>(null)
  const [upTitle, setUpTitle] = useState('')
  const [upFileName, setUpFileName] = useState('')
  const [upCategory, setUpCategory] = useState('')
  const [upDocNumber, setUpDocNumber] = useState('')
  const [upPeriode, setUpPeriode] = useState('')
  const [upKeywords, setUpKeywords] = useState('')
  const [upSummary, setUpSummary] = useState('')
  const [uploading, setUploading] = useState(false)

  // Add category modal
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [catSaving, setCatSaving] = useState(false)

  // Edit / Rename modal
  const [editTarget, setEditTarget] = useState<DocumentItem | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editFileName, setEditFileName] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editDocNumber, setEditDocNumber] = useState('')
  const [editPeriode, setEditPeriode] = useState('')
  const [editKeywords, setEditKeywords] = useState('')
  const [editSummary, setEditSummary] = useState('')
  const [editSaving, setEditSaving] = useState(false)

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function loadDocs() {
    setLoading(true)
    setError('')
    try {
      const res = await getDocuments()
      if (!res.success) throw new Error(res.message || 'Gagal memuat arsip dokumen.')
      const nextDocs = res.data || []
      setDocs(nextDocs)
      onDocumentsChanged?.(nextDocs)
      const cats = res.categories || []
      setCategories(cats)
      if (!upCategory && cats.length > 0) setUpCategory(cats[0].name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat arsip dokumen.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDocs()
  }, [])

  async function handleSyncFolder() {
    setSyncing(true)
    setError('')
    setNotice('')
    try {
      const res = await syncDocumentsFromDrive()
      if (!res.success) throw new Error(res.message || 'Gagal menyinkronkan arsip dokumen.')
      setNotice(res.message || 'Sinkronisasi arsip selesai.')
      await loadDocs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyinkronkan arsip dokumen.')
    } finally {
      setSyncing(false)
    }
  }

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return docs.filter((d) => {
      if (selectedCat !== 'ALL' && d.category !== selectedCat) return false
      if (!q) return true
      const hay = [
        d.title,
        d.category,
        d.doc_number,
        d.periode,
        d.keywords,
        d.summary_text,
        d.file_name,
        d.uploaded_name,
      ]
        .map((v) => String(v || '').toLowerCase())
        .join(' ')
      return hay.includes(q)
    })
  }, [docs, selectedCat, search])

  const countsByCat = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of docs) {
      map.set(d.category, (map.get(d.category) || 0) + 1)
    }
    return map
  }, [docs])

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault()
    const clean = newCatName.trim()
    if (!clean) return
    setCatSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await createDocumentCategory(clean)
      if (!res.success) throw new Error(res.message || 'Gagal menambah kategori.')
      setNotice(res.message || `Kategori "${clean}" ditambahkan.`)
      setNewCatName('')
      setCatModalOpen(false)
      await loadDocs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah kategori.')
    } finally {
      setCatSaving(false)
    }
  }

  function resetUploadForm() {
    setUpFile(null)
    setUpTitle('')
    setUpFileName('')
    setUpDocNumber('')
    setUpPeriode('')
    setUpKeywords('')
    setUpSummary('')
    if (categories.length > 0) setUpCategory(categories[0].name)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault()
    if (!upFile) {
      setError('Silakan pilih berkas dokumen terlebih dahulu.')
      return
    }
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const fd = new FormData()
      fd.append('file', upFile)
      fd.append('title', upTitle.trim() || upFile.name.replace(/\.[^.]+$/, ''))
      fd.append('category', upCategory || categories[0]?.name || 'Umum')
      if (upFileName.trim()) fd.append('file_name', upFileName.trim())
      if (upDocNumber.trim()) fd.append('doc_number', upDocNumber.trim())
      if (upPeriode.trim()) fd.append('periode', upPeriode.trim())
      if (upKeywords.trim()) fd.append('keywords', upKeywords.trim())
      if (upSummary.trim()) fd.append('summary_text', upSummary.trim())

      const res = await uploadDocument(fd)
      if (!res.success) throw new Error(res.message || 'Gagal mengunggah dokumen.')
      setUploadOpen(false)
      const uploadedId = res.data?.id || ''
      const uploadedChars = Number((res.data as { extracted_chars?: number } | undefined)?.extracted_chars || 0)
      const uploadedFile = upFile
      const uploadedCategory = upCategory
      resetUploadForm()
      await loadDocs()

      if (uploadedId && uploadedFile && isPdfDoc(uploadedFile.type, uploadedFile.name) && uploadedChars < 2000) {
        try {
          setReprocessingId(uploadedId)
          const buf = await uploadedFile.arrayBuffer()
          const ocrRes = await runPerPagePdfOcr(buf, uploadedId, uploadedFile.name, (msg) => setNotice(msg), uploadedCategory)
          setNotice(
            ocrRes.totalChars > 0
              ? `Unggah & OCR selesai (${ocrRes.pagesWithText}/${ocrRes.pagesProcessed} hal., ${ocrRes.totalChars.toLocaleString('id-ID')} kar.) [${ocrRes.summary}].`
              : (res.message || 'Dokumen berhasil diunggah.'),
          )
          await loadDocs()
        } catch (ocrErr) {
          setNotice(res.message || 'Dokumen berhasil diunggah (OCR lanjutan per halaman gagal dijalankan).')
          console.error('AUTO OCR ERROR:', ocrErr)
        } finally {
          setReprocessingId('')
        }
      } else {
        setNotice(res.message || 'Dokumen berhasil diunggah.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.')
    } finally {
      setUploading(false)
    }
  }

  function openEditModal(doc: DocumentItem) {
    setEditTarget(doc)
    setEditTitle(doc.title)
    setEditFileName(doc.file_name)
    setEditCategory(doc.category)
    setEditDocNumber(doc.doc_number || '')
    setEditPeriode(doc.periode || '')
    setEditKeywords(doc.keywords || '')
    setEditSummary(doc.summary_text || '')
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editTarget) return
    setEditSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await updateDocument({
        id: editTarget.id,
        title: editTitle.trim(),
        file_name: editFileName.trim(),
        category: editCategory,
        doc_number: editDocNumber.trim(),
        periode: editPeriode.trim(),
        keywords: editKeywords.trim(),
        summary_text: editSummary.trim(),
      })
      if (!res.success) throw new Error(res.message || 'Gagal memperbarui dokumen.')
      setNotice(res.message || 'Data dokumen berhasil diperbarui.')
      setEditTarget(null)
      await loadDocs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui dokumen.')
    } finally {
      setEditSaving(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setError('')
    setNotice('')
    try {
      const res = await deleteDocument(deleteTarget.id)
      if (!res.success) throw new Error(res.message || 'Gagal menghapus dokumen.')
      setNotice(res.message || 'Dokumen berhasil dihapus.')
      setDeleteTarget(null)
      await loadDocs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus dokumen.')
    } finally {
      setDeleting(false)
    }
  }

  async function handleReprocess(doc: DocumentItem) {
    if (!canManage || reprocessingId) return
    setReprocessingId(doc.id)
    setError('')
    setNotice('')
    try {
      if (isPdfDoc(doc.mime_type, doc.file_name)) {
        setNotice(`Mengunduh "${doc.title}" untuk OCR per halaman...`)
        const pdfRes = await fetch(getDocumentDownloadUrl(doc.id, true), {
          credentials: 'include',
        })
        if (!pdfRes.ok) {
          throw new Error('Gagal membaca berkas PDF untuk OCR per halaman.')
        }
        const pdfBuf = await pdfRes.arrayBuffer()
        const ocrRes = await runPerPagePdfOcr(pdfBuf, doc.id, doc.file_name, (msg) => setNotice(msg), doc.category)
        setNotice(
          ocrRes.totalChars > 0
            ? `OCR per halaman "${doc.title}" selesai (${ocrRes.pagesWithText}/${ocrRes.pagesProcessed} hal., ${ocrRes.totalChars.toLocaleString('id-ID')} kar.) [${ocrRes.summary}].`
            : `OCR per halaman selesai tetapi tidak ada teks terbaca pada "${doc.title}" [${ocrRes.summary}].`,
        )
        await loadDocs()
      } else {
        const res = await reprocessDocument(doc.id)
        if (!res.success) {
          setError(res.message || 'Gagal memproses ulang dokumen.')
          return
        }
        setNotice(res.message || `Ekstraksi ulang "${doc.title}" selesai.`)
        await loadDocs()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses ulang dokumen.')
    } finally {
      setReprocessingId('')
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Arsip Berkas Dokumen</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {docs.length} dokumen terindeks · Pratinjau & unduh langsung di dalam APP Bisa
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setCatModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <FolderPlus size={13} />
                  Kategori
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncFolder()}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                  {syncing ? 'Menyinkronkan...' : 'Sinkronkan'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetUploadForm()
                    setUploadOpen(true)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1a375e]"
                >
                  <Upload size={13} />
                  Unggah Dokumen
                </button>
              </>
            )}
          </div>
        </div>

        {/* Search + Category Pills */}
        <div className="mt-4 flex flex-col gap-3">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, nomor SK, nama file, periode, atau kata kunci..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-xs text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Hapus pencarian"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCat('ALL')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                selectedCat === 'ALL'
                  ? 'bg-[#204473] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Semua <span className="opacity-75">({docs.length})</span>
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.name)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                  selectedCat === cat.name
                    ? 'bg-[#204473] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat.name} <span className="opacity-75">({countsByCat.get(cat.name) || 0})</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
          <div className="flex items-center gap-2">
            <Check size={15} className="shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-700/70 hover:text-emerald-900">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Document List */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-400">Memuat arsip dokumen...</div>
        ) : filteredDocs.length === 0 ? (
          <div className="py-10 text-center">
            <FileText size={28} className="mx-auto text-slate-300" />
            <p className="mt-2 text-xs font-medium text-slate-500">
              {docs.length === 0 ? 'Belum ada dokumen terindeks.' : 'Tidak ada dokumen yang sesuai dengan filter.'}
            </p>
            {canManage && docs.length === 0 && (
              <button
                type="button"
                onClick={() => void handleSyncFolder()}
                disabled={syncing}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a375e] disabled:opacity-60"
              >
                <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                Sinkronkan Arsip Sekarang
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredDocs.map((doc) => {
              const previewable = canPreviewInline(doc.mime_type, doc.file_name)
              const sizeLabel = formatBytes(doc.size_bytes)
              return (
                <article
                  key={doc.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition hover:border-slate-300/80 hover:bg-white sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <DocIcon mime={doc.mime_type} category={doc.category} fileName={doc.file_name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-slate-900">{doc.title}</h3>
                        <span className="rounded-full bg-[#204473]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#204473]">
                          {doc.category}
                        </span>
                        {doc.periode && (
                          <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {doc.periode}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {doc.file_name}
                        {sizeLabel ? ` · ${sizeLabel}` : ''}
                        {doc.doc_number ? ` · No. ${doc.doc_number}` : ''}
                      </p>
                      {doc.summary_text && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{doc.summary_text}</p>
                      )}
                      {canManage && (() => {
                        const ocrBadge = getOcrBadgeInfo(doc)
                        return (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${ocrBadge.className}`}
                              title={ocrBadge.detail || ocrBadge.label}
                            >
                              {ocrBadge.label}
                            </span>
                            {doc.extracted_at && (
                              <span className="text-slate-400">
                                Ekstrak: {new Date(doc.extracted_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                              </span>
                            )}
                            {ocrBadge.detail && (ocrBadge.label === 'Gagal Ekstrak' || ocrBadge.label === 'Tidak Ada Teks') && (
                              <span className="truncate text-rose-600" title={ocrBadge.detail}>
                                {ocrBadge.detail}
                              </span>
                            )}
                          </div>
                        )
                      })()}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {previewable && (
                      <button
                        type="button"
                        onClick={() => setPreviewTarget(doc)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-[#25A6D9] hover:text-[#204473]"
                      >
                        <Eye size={13} />
                        Lihat
                      </button>
                    )}
                    <a
                      href={getDocumentDownloadUrl(doc.id, false)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#204473] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#1a375e]"
                    >
                      <Download size={13} />
                      Unduh
                    </a>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReprocess(doc)}
                          disabled={reprocessingId === doc.id}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50"
                          title="Ekstrak Ulang Isi Teks (OCR)"
                        >
                          <RefreshCw size={13} className={reprocessingId === doc.id ? 'animate-spin' : ''} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(doc)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-sky-300 hover:text-sky-700"
                          title="Edit / Ubah Nama"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(doc)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-rose-300 hover:text-rose-600"
                          title="Hapus Dokumen"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Modal Pratinjau Dokumen di Dalam Aplikasi */}
      {previewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-6">
          <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-slate-900">{previewTarget.title}</h3>
                <p className="truncate text-[11px] text-slate-500">
                  {previewTarget.category} · {previewTarget.file_name}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={getDocumentDownloadUrl(previewTarget.id, false)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#204473] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1a375e]"
                >
                  <Download size={13} />
                  Unduh
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewTarget(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                  aria-label="Tutup pratinjau"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100">
              {isImageDoc(previewTarget.mime_type, previewTarget.file_name) ? (
                <div className="flex h-full w-full items-center justify-center overflow-auto p-4">
                  <img
                    src={getDocumentDownloadUrl(previewTarget.id, true)}
                    alt={previewTarget.title}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                  />
                </div>
              ) : (
                <iframe
                  src={getDocumentDownloadUrl(previewTarget.id, true)}
                  title={previewTarget.title}
                  className="h-full w-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Unggah Dokumen */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Unggah Dokumen Baru</h3>
              <button type="button" onClick={() => setUploadOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleUpload(e)} className="flex min-h-0 flex-1 flex-col">
              <div className="space-y-3 overflow-y-auto px-5 py-4">
                <label className="block text-xs font-semibold text-slate-600">
                  Pilih Berkas (PDF, PPTX, XLSX, DOCX, CSV, Gambar · Maks 15 MB)
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.pptx,.ppt,.xlsx,.xls,.docx,.doc,.csv,.png,.jpg,.jpeg,.webp"
                    required
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null
                      setUpFile(f)
                      if (f) {
                        if (!upTitle) setUpTitle(f.name.replace(/\.[^.]+$/, ''))
                        if (!upFileName) setUpFileName(f.name)
                      }
                    }}
                    className="mt-1.5 block w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 file:mr-3 file:rounded-full file:border-0 file:bg-[#204473] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Judul Dokumen
                    <input
                      type="text"
                      value={upTitle}
                      onChange={(e) => setUpTitle(e.target.value)}
                      placeholder="Contoh: SK Re-Alokasi Urea 2026"
                      maxLength={160}
                      required
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Kategori
                    <select
                      value={upCategory}
                      onChange={(e) => setUpCategory(e.target.value)}
                      required
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block text-xs font-semibold text-slate-600">
                  Nama File Saat Diunduh (opsional)
                  <input
                    type="text"
                    value={upFileName}
                    onChange={(e) => setUpFileName(e.target.value)}
                    placeholder="Otomatis mengikuti nama file asli"
                    maxLength={140}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Nomor Surat / SK (opsional)
                    <input
                      type="text"
                      value={upDocNumber}
                      onChange={(e) => setUpDocNumber(e.target.value)}
                      placeholder="Contoh: 012/SK/2026"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Periode (opsional)
                    <input
                      type="text"
                      value={upPeriode}
                      onChange={(e) => setUpPeriode(e.target.value)}
                      placeholder="Contoh: 2026 atau 2026-12"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                    />
                  </label>
                </div>
                <label className="block text-xs font-semibold text-slate-600">
                  Kata Kunci Pencarian AI (opsional)
                  <input
                    type="text"
                    value={upKeywords}
                    onChange={(e) => setUpKeywords(e.target.value)}
                    placeholder="Contoh: urea, npk, sumsel, realokasi"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Ringkasan Singkat (opsional)
                  <textarea
                    value={upSummary}
                    onChange={(e) => setUpSummary(e.target.value)}
                    rows={2}
                    placeholder="Poin penting isi dokumen agar mudah dicari..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a375e] disabled:opacity-60"
                >
                  <Upload size={13} />
                  {uploading ? 'Mengunggah...' : 'Unggah'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Kategori */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Tambah Kategori Dokumen</h3>
              <button type="button" onClick={() => setCatModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleAddCategory(e)} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-600">
                Nama Kategori Baru
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Contoh: Surat Edaran"
                  maxLength={60}
                  required
                  autoFocus
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={catSaving}
                  className="rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a375e] disabled:opacity-60"
                >
                  {catSaving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit / Rename Dokumen */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-3xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Edit / Ubah Nama Dokumen</h3>
              <button type="button" onClick={() => setEditTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveEdit(e)} className="flex min-h-0 flex-1 flex-col">
              <div className="space-y-3 overflow-y-auto px-5 py-4">
                <label className="block text-xs font-semibold text-slate-600">
                  Judul Dokumen
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    maxLength={160}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Nama File Saat Diunduh (Rename)
                  <input
                    type="text"
                    value={editFileName}
                    onChange={(e) => setEditFileName(e.target.value)}
                    maxLength={140}
                    required
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    Kategori
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-600">
                    Periode
                    <input
                      type="text"
                      value={editPeriode}
                      onChange={(e) => setEditPeriode(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                    />
                  </label>
                </div>
                <label className="block text-xs font-semibold text-slate-600">
                  Nomor Surat / SK
                  <input
                    type="text"
                    value={editDocNumber}
                    onChange={(e) => setEditDocNumber(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Kata Kunci Pencarian AI
                  <input
                    type="text"
                    value={editKeywords}
                    onChange={(e) => setEditKeywords(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Ringkasan Singkat
                  <textarea
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    rows={2}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a375e] disabled:opacity-60"
                >
                  {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">Hapus dari Arsip?</h3>
            <p className="mt-1.5 text-xs text-slate-600">
              Dokumen <span className="font-semibold text-slate-900">{deleteTarget.title}</span> akan dihapus dari daftar arsip APP Bisa.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
