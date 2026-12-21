import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Plus,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MoreVertical,
  Pencil,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import FilterSelect from './FilterSelect'
import {
  createDocumentCategory,
  deleteDocumentCategory,
  updateDocumentCategory,
  deleteDocument,
  getDocumentDownloadUrl,
  getDocumentExtract,
  getDocuments,
  reprocessDocument,
  syncDocumentsFromDrive,
  updateDocument,
  uploadDocument,
  type AuthUser,
  type DocumentCategory,
  type DocumentItem,
} from '../lib/api'

const MAX_PDF_BYTES = 20 * 1024 * 1024 // 20 MB

interface ArsipDokumenProps {
  user: AuthUser
  onDocumentsChanged?: (docs: DocumentItem[]) => void
}

type ViewMode = 'list' | 'grid'
type SortMode = 'newest' | 'title' | 'size'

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

function isPdfDoc(mime?: string, fileName?: string): boolean {
  const m = (mime || '').toLowerCase()
  const f = (fileName || '').toLowerCase()
  return m.includes('pdf') || f.endsWith('.pdf')
}

function DocIcon({
  mime,
  category,
  fileName,
  compact = false,
}: {
  mime?: string
  category: string
  fileName: string
  compact?: boolean
}) {
  const lower = `${mime || ''} ${category} ${fileName}`.toLowerCase()
  const iconSize = compact ? 22 : 28
  if (
    lower.includes('sheet') ||
    lower.includes('excel') ||
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv')
  ) {
    return <FileSpreadsheet size={iconSize} strokeWidth={1.75} className="shrink-0 text-emerald-600" />
  }
  if (
    lower.includes('presentasi') ||
    lower.includes('presentation') ||
    lower.endsWith('.pptx') ||
    lower.endsWith('.ppt')
  ) {
    return <Presentation size={iconSize} strokeWidth={1.75} className="shrink-0 text-amber-600" />
  }
  if (isImageDoc(mime, fileName)) {
    return <ImageIcon size={iconSize} strokeWidth={1.75} className="shrink-0 text-indigo-600" />
  }
  return <FileText size={iconSize} strokeWidth={1.75} className="shrink-0 text-[#204473]" />
}

interface ExtractPollStatus {
  extract_status?: string
  extract_error?: string
  extracted_chars?: number
  ocr_doc_ok?: boolean
  verified_manual?: boolean | number
  total_halaman?: number
  pages_with_text?: number
  unread_pages?: number[]
  is_truncated?: boolean
}

type DocWithManual = DocumentItem & {
  verified_manual?: number | boolean
}

function sanitizeDisplayNote(raw?: string): string {
  const txt = String(raw || '').trim()
  if (!txt) return ''
  return txt
    .replace(/OCR\s*AI/gi, 'Pembacaan')
    .replace(/OCR\s+PDF/gi, 'Pembacaan dokumen')
    .replace(/AI-Lite|AI-3\.8/gi, '')
    .replace(/Gemini\s*(API|OCR)?/gi, '')
    .replace(/BISAin/gi, 'sistem')
    .replace(/\bOCR\b/gi, 'pembacaan')
    .replace(/\bAI\b/gi, '')
    .replace(/Google\s*Drive|Drive\s*API/gi, 'penyimpanan arsip')
    .replace(/ekstraksi/gi, 'pembacaan')
    .replace(/di server/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,|\-–—]+|[\s,|\-–—]+$/g, '')
    .trim()
}

type PollExtractResult = {
  status: string
  chars: number
  detail: string
  pages: number
  pagesWithText: number
  unreadPages: number[]
  isTruncated: boolean
}

function formatExtractSummaryNotice(title: string, poll: PollExtractResult): string {
  const totalPages = poll.pages || poll.pagesWithText
  const readPages = poll.pagesWithText > 0 ? poll.pagesWithText : totalPages
  const isIncomplete =
    poll.isTruncated ||
    poll.unreadPages.length > 0 ||
    poll.status === 'empty_text' ||
    poll.status === 'error'

  if (isIncomplete) {
    return `Belum terbaca — "${title}" (${readPages}/${totalPages} hal)`
  }
  return `Terbaca penuh — "${title}" (${readPages}/${totalPages} hal)`
}

async function pollDocumentExtractStatus(
  docId: string,
  title: string,
  onProgress: (msg: string) => void,
  isCancelled?: () => boolean,
): Promise<PollExtractResult> {
  const maxPolls = 75 // ~300 detik (5 menit)
  for (let i = 1; i <= maxPolls; i++) {
    if (isCancelled?.()) {
      return {
        status: 'cancelled',
        chars: 0,
        detail: `Pembacaan "${title}" dibatalkan.`,
        pages: 0,
        pagesWithText: 0,
        unreadPages: [],
        isTruncated: false,
      }
    }
    onProgress(`Sedang membaca "${title}" (${i * 4}d)...`)
    await new Promise((r) => setTimeout(r, 4000))
    if (isCancelled?.()) {
      return {
        status: 'cancelled',
        chars: 0,
        detail: `Pembacaan "${title}" dibatalkan.`,
        pages: 0,
        pagesWithText: 0,
        unreadPages: [],
        isTruncated: false,
      }
    }
    try {
      const res = await getDocumentExtract(docId)
      const data = (res.data || {}) as ExtractPollStatus
      const status = String(data.extract_status || '').trim().toLowerCase()
      if (status && status !== 'processing') {
        const totalPages = Number(data.total_halaman || 0) || 0
        const unreadPages = Array.isArray(data.unread_pages)
          ? data.unread_pages.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
          : []
        const pagesWithText =
          typeof data.pages_with_text === 'number'
            ? data.pages_with_text
            : Math.max(0, totalPages - unreadPages.length)
        return {
          status,
          chars: Number(data.extracted_chars || 0) || 0,
          detail: sanitizeDisplayNote(data.extract_error),
          pages: totalPages,
          pagesWithText,
          unreadPages,
          isTruncated: Boolean(data.is_truncated),
        }
      }
    } catch {
      // abaikan gangguan jaringan sementara saat polling
    }
  }
  return {
    status: 'error',
    chars: 0,
    detail: 'Waktu pembacaan habis. Silakan klik Baca Ulang.',
    pages: 0,
    pagesWithText: 0,
    unreadPages: [],
    isTruncated: false,
  }
}

type DocBadgeIconType = 'ok' | 'warn' | 'loading' | 'error'

function getDocBadgeInfo(doc: DocWithManual): {
  label: string
  shortLabel: string
  className: string
  dotClass: string
  iconType: DocBadgeIconType
  detail?: string
} {
  const status = String(doc.extract_status || '').trim().toLowerCase()
  const chars = Number(doc.extracted_chars ?? (doc.extracted_text ? doc.extracted_text.length : 0)) || 0
  const hasText = chars > 0
  const isManualOk = Boolean(doc.verified_manual)
  const isReady = isManualOk || Boolean(doc.ocr_doc_ok) || (status === 'ocr_doc_ok' && hasText)

  if (status === 'processing') {
    return {
      label: 'Sedang membaca...',
      shortLabel: 'Membaca...',
      className: 'text-[#25A6D9]',
      dotClass: 'bg-[#25A6D9] animate-pulse',
      iconType: 'loading',
    }
  }
  if (isManualOk) {
    return {
      label: 'Terbaca penuh',
      shortLabel: 'Terbaca penuh',
      className: 'text-emerald-600',
      dotClass: 'bg-emerald-500',
      iconType: 'ok',
    }
  }
  if (status === 'needs_verification') {
    return {
      label: 'Perlu dicek',
      shortLabel: 'Perlu dicek',
      className: 'text-amber-500',
      dotClass: 'bg-amber-500',
      iconType: 'warn',
      detail: sanitizeDisplayNote(doc.extract_error),
    }
  }
  if (isReady) {
    return {
      label: 'Terbaca penuh',
      shortLabel: 'Terbaca penuh',
      className: 'text-emerald-600',
      dotClass: 'bg-emerald-500',
      iconType: 'ok',
    }
  }
  if ((status === 'plain_text' || status === 'slides_ok') && hasText) {
    return {
      label: 'Terbaca penuh',
      shortLabel: 'Terbaca penuh',
      className: 'text-emerald-600',
      dotClass: 'bg-emerald-500',
      iconType: 'ok',
    }
  }
  if (status === 'empty_text' || (status === 'ocr_doc_ok' && !hasText)) {
    return {
      label: 'Belum terbaca',
      shortLabel: 'Belum terbaca',
      className: 'text-amber-500',
      dotClass: 'bg-amber-400',
      iconType: 'warn',
    }
  }
  if (
    status === 'error' ||
    status.startsWith('error:') ||
    status === 'drive_service_disabled' ||
    status === 'unsupported_drive_api'
  ) {
    return {
      label: 'Belum terbaca',
      shortLabel: 'Belum terbaca',
      className: 'text-rose-500',
      dotClass: 'bg-rose-500',
      iconType: 'error',
      detail: sanitizeDisplayNote(doc.extract_error),
    }
  }
  if (status === 'skipped_format') {
    return {
      label: 'Format tidak didukung',
      shortLabel: 'Dilewati',
      className: 'text-slate-400',
      dotClass: 'bg-slate-400',
      iconType: 'warn',
    }
  }
  if (hasText) {
    return {
      label: 'Terbaca penuh',
      shortLabel: 'Terbaca penuh',
      className: 'text-emerald-600',
      dotClass: 'bg-emerald-500',
      iconType: 'ok',
    }
  }
  return {
    label: 'Belum terbaca',
    shortLabel: 'Belum terbaca',
    className: 'text-slate-400',
    dotClass: 'bg-slate-300',
    iconType: 'warn',
  }
}

function renderDocBadgeIcon(badge: ReturnType<typeof getDocBadgeInfo>) {
  const iconNode =
    badge.iconType === 'ok' ? (
      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label={badge.label} />
    ) : badge.iconType === 'loading' ? (
      <Loader2 className="h-4 w-4 animate-spin text-[#25A6D9]" aria-label={badge.label} />
    ) : badge.iconType === 'error' ? (
      <XCircle className="h-4 w-4 text-rose-500" aria-label={badge.label} />
    ) : (
      <AlertCircle className={`h-4 w-4 ${badge.className}`} aria-label={badge.label} />
    )
  return (
    <AppBisaTip label={badge.label}>
      <span className="inline-flex shrink-0 items-center justify-center">
        {iconNode}
      </span>
    </AppBisaTip>
  )
}

function AppBisaTip({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute -top-9 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#204473] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-150 group-hover/tip:-translate-y-0.5 group-hover/tip:opacity-100"
      >
        {label}
        <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[#204473]" />
      </span>
    </span>
  )
}

export default function ArsipDokumen({ user, onDocumentsChanged }: ArsipDokumenProps) {
  const isOwner = user.username?.toLowerCase() === 'admin' || user.is_super_admin === true
  const isExecutive = user.role === 'ADMIN' && user.tier === 'EXECUTIVE'
  const canManage = isOwner || (user.role === 'ADMIN' && !isExecutive)

  const [docs, setDocs] = useState<DocumentItem[]>([])
  const [categories, setCategories] = useState<DocumentCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [reprocessingId, setReprocessingId] = useState('')
  const pollCancelRef = useRef(false)

  // Filter, sort, view state
  const [search, setSearch] = useState('')
  const [selectedCat, setSelectedCat] = useState<string>('ALL')
  const [selectedPeriode, setSelectedPeriode] = useState<string>('ALL')
  const [sortMode, setSortMode] = useState<SortMode>('newest')
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [sortMenuOpen, setSortMenuOpen] = useState(false)

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [upFile, setUpFile] = useState<File | null>(null)
  const [upTitle, setUpTitle] = useState('')
  const [upFileName, setUpFileName] = useState('')
  const [upCategory, setUpCategory] = useState('')
  const [upDocNumber, setUpDocNumber] = useState('')
  const [upPeriode, setUpPeriode] = useState('')
  const [upKeywords, setUpKeywords] = useState('')
  const [upSummary, setUpSummary] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [catSaving, setCatSaving] = useState(false)
  const [editingCatId, setEditingCatId] = useState<string | null>(null)
  const [editingCatName, setEditingCatName] = useState('')
  const [catBusyId, setCatBusyId] = useState<string | null>(null)
  const [catError, setCatError] = useState<string | null>(null)
  const [catDeleteTarget, setCatDeleteTarget] = useState<DocumentCategory | null>(null)

  // Preview & detail modal state
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null)
  const [detailDoc, setDetailDoc] = useState<DocWithManual | null>(null)
  const [verifyingId, setVerifyingId] = useState('')

  // Edit modal state
  const [editTarget, setEditTarget] = useState<DocumentItem | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editFileName, setEditFileName] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editDocNumber, setEditDocNumber] = useState('')
  const [editPeriode, setEditPeriode] = useState('')
  const [editKeywords, setEditKeywords] = useState('')
  const [editSummary, setEditSummary] = useState('')
  const [editSaving, setEditSaving] = useState(false)

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function loadDocs() {
    setLoading(true)
    setError('')
    try {
      const res = await getDocuments()
      if (!res.success) {
        setError(res.message || 'Gagal memuat arsip dokumen.')
        return
      }
      const list = Array.isArray(res.data) ? res.data : []
      const cats = Array.isArray(res.categories) ? res.categories : []
      setDocs(list)
      setCategories(cats)
      if (!upCategory && cats.length > 0) setUpCategory(cats[0].name)
      onDocumentsChanged?.(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat arsip dokumen.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDocs()
  }, [])

  // Close card/sort menus on outside click
  useEffect(() => {
    if (!openMenuId && !sortMenuOpen) return
    const handleClick = () => {
      setOpenMenuId(null)
      setSortMenuOpen(false)
    }
    window.addEventListener('click', handleClick)
    return () => window.removeEventListener('click', handleClick)
  }, [openMenuId, sortMenuOpen])

  const latestDocIdsByCat = useMemo(() => {
    const grouped = new Map<string, DocumentItem[]>()
    for (const d of docs) {
      const cat = d.category || 'Lainnya'
      const arr = grouped.get(cat) || []
      arr.push(d)
      grouped.set(cat, arr)
    }
    const latest = new Set<string>()
    grouped.forEach((arr) => {
      if (arr.length < 2) return
      const sorted = [...arr].sort((a, b) => {
        const pa = String(a.periode || '')
        const pb = String(b.periode || '')
        if (pa !== pb) return pb.localeCompare(pa)
        const ta = new Date(a.updated_at || a.created_at || 0).getTime()
        const tb = new Date(b.updated_at || b.created_at || 0).getTime()
        return tb - ta
      })
      if (sorted[0]?.id) latest.add(sorted[0].id)
    })
    return latest
  }, [docs])

  const hasActiveFilter =
    search.trim() !== '' || selectedCat !== 'ALL' || selectedPeriode !== 'ALL' || sortMode !== 'newest'

  const handleResetFilters = () => {
    setSearch('')
    setSelectedCat('ALL')
    setSelectedPeriode('ALL')
    setSortMode('newest')
  }

  const countsByCat = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of docs) {
      const k = d.category || 'Umum'
      map.set(k, (map.get(k) || 0) + 1)
    }
    return map
  }, [docs])

  const availablePeriodes = useMemo(() => {
    const set = new Set<string>()
    for (const d of docs) {
      const p = String(d.periode || '').trim()
      if (p) set.add(p)
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [docs])

  const kpiStats = useMemo(() => {
    let readyCount = 0
    let checkCount = 0
    for (const d of docs) {
      const dm = d as DocWithManual
      const st = String(dm.extract_status || '').trim().toLowerCase()
      const chars = Number(dm.extracted_chars ?? (dm.extracted_text ? dm.extracted_text.length : 0)) || 0
      if (Boolean(dm.verified_manual)) readyCount += 1
      else if (st === 'needs_verification' || st === 'error') checkCount += 1
      else if (Boolean(dm.ocr_doc_ok) || chars > 0) readyCount += 1
    }
    return {
      total: docs.length,
      ready: readyCount,
      needsCheck: checkCount,
      categories: categories.filter((c) => !/persentasi\)/i.test(c.name)).length || countsByCat.size,
    }
  }, [docs, categories.length, countsByCat.size])

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = docs.filter((d) => {
      if (selectedCat !== 'ALL' && d.category !== selectedCat) return false
      if (selectedPeriode !== 'ALL' && String(d.periode || '').trim() !== selectedPeriode) return false
      if (!q) return true
      const hay = `${d.title} ${d.file_name} ${d.category} ${d.doc_number || ''} ${d.periode || ''} ${d.keywords || ''} ${d.summary_text || ''}`.toLowerCase()
      return hay.includes(q)
    })
    return [...base].sort((a, b) => {
      if (sortMode === 'title') return (a.title || '').localeCompare(b.title || '', 'id')
      if (sortMode === 'size') return (Number(b.size_bytes) || 0) - (Number(a.size_bytes) || 0)
      return String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''))
    })
  }, [docs, search, selectedCat, selectedPeriode, sortMode])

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

  async function handleSyncFolder() {
    setSyncing(true)
    setError('')
    setNotice('')
    try {
      const res = await syncDocumentsFromDrive()
      if (!res.success) {
        setError(res.message || 'Gagal menyinkronkan arsip dokumen.')
        return
      }
      setNotice(sanitizeDisplayNote(res.message) || 'Sinkronisasi arsip selesai.')
      await loadDocs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyinkronkan arsip dokumen.')
    } finally {
      setSyncing(false)
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault()
    const name = newCatName.trim()
    if (!name) {
      setCatError('Nama kategori tidak boleh kosong.')
      return
    }
    setCatSaving(true)
    setCatError(null)
    setNotice('')
    try {
      const res = await createDocumentCategory(name)
      if (!res.success) {
        setCatError(res.message || 'Gagal menambah kategori.')
        return
      }
      setNewCatName('')
      setCatError(null)
      setCatModalOpen(false)
      setNotice(`Kategori "${name}" berhasil ditambahkan.`)
      await loadDocs()
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Gagal menambah kategori.')
    } finally {
      setCatSaving(false)
    }
  }

  async function handleRenameCategory(cat: DocumentCategory) {
    const nextName = editingCatName.trim()
    if (!nextName) {
      setCatError('Nama kategori tidak boleh kosong.')
      return
    }
    if (nextName === cat.name) {
      setEditingCatId(null)
      setCatError(null)
      return
    }
    setCatBusyId(cat.id)
    setCatError(null)
    try {
      const res = await updateDocumentCategory(cat.id, nextName)
      if (!res.success) {
        setCatError(res.message || 'Gagal mengubah nama kategori.')
        return
      }
      if (selectedCat === cat.name) setSelectedCat(nextName)
      if (upCategory === cat.name) setUpCategory(nextName)
      if (editCategory === cat.name) setEditCategory(nextName)
      setEditingCatId(null)
      setEditingCatName('')
      setNotice(`Kategori diubah menjadi "${nextName}".`)
      await loadDocs()
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Gagal mengubah nama kategori.')
    } finally {
      setCatBusyId(null)
    }
  }

  function requestDeleteCategory(cat: DocumentCategory) {
    const usedCount = countsByCat.get(cat.name) || 0
    if (usedCount > 0) {
      setCatError(`Kategori "${cat.name}" masih dipakai oleh ${usedCount} dokumen. Pindahkan dokumen terlebih dahulu.`)
      return
    }
    setCatError(null)
    setCatDeleteTarget(cat)
  }

  async function handleDeleteCategory(cat: DocumentCategory) {
    setCatBusyId(cat.id)
    setCatError(null)
    try {
      const res = await deleteDocumentCategory(cat.id)
      if (!res.success) {
        setCatError(res.message || 'Gagal menghapus kategori.')
        setCatDeleteTarget(null)
        return
      }
      if (selectedCat === cat.name) setSelectedCat('ALL')
      setCatDeleteTarget(null)
      setNotice(`Kategori "${cat.name}" berhasil dihapus.`)
      await loadDocs()
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Gagal menghapus kategori.')
      setCatDeleteTarget(null)
    } finally {
      setCatBusyId(null)
    }
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault()
    if (!upFile) {
      setError('Silakan pilih berkas dokumen terlebih dahulu.')
      return
    }
    if (isPdfDoc(upFile.type, upFile.name) && upFile.size > MAX_PDF_BYTES) {
      setError('File terlalu besar (maksimal 20 MB untuk dokumen PDF).')
      return
    }
    setUploading(true)
    setError('')
    setNotice('')
    try {
      const titleToUpload = upTitle.trim() || upFile.name.replace(/\.[^.]+$/, '')
      const fd = new FormData()
      fd.append('file', upFile)
      fd.append('title', titleToUpload)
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
      const extractStatus = String((res.data as { extract_status?: string } | undefined)?.extract_status || '')
      resetUploadForm()
      await loadDocs()

      if (uploadedId && extractStatus === 'processing') {
        pollCancelRef.current = false
        setReprocessingId(uploadedId)
        setNotice(`Sedang membaca "${titleToUpload}"...`)
        try {
          const poll = await pollDocumentExtractStatus(uploadedId, titleToUpload, (msg) => setNotice(msg), () => pollCancelRef.current)
          if (poll.status === 'error') {
            setError(`Belum terbaca — "${titleToUpload}" (${poll.pagesWithText}/${poll.pages || poll.pagesWithText} hal)`)
          } else {
            setNotice(formatExtractSummaryNotice(titleToUpload, poll))
          }
          await loadDocs()
        } finally {
          setReprocessingId('')
        }
      } else {
        setNotice(sanitizeDisplayNote(res.message) || 'Dokumen berhasil diunggah.')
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
      setNotice(sanitizeDisplayNote(res.message) || 'Data dokumen berhasil diperbarui.')
      setEditTarget(null)
      await loadDocs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui dokumen.')
    } finally {
      setEditSaving(false)
    }
  }

  async function handleVerifyManual(doc: DocWithManual) {
    if (!canManage || verifyingId) return
    setVerifyingId(doc.id)
    setError('')
    setNotice('')
    try {
      const payload = {
        id: doc.id,
        title: doc.title,
        file_name: doc.file_name,
        category: doc.category,
        doc_number: doc.doc_number || '',
        periode: doc.periode || '',
        keywords: doc.keywords || '',
        summary_text: doc.summary_text || '',
        verified_manual: true,
      } as Parameters<typeof updateDocument>[0]
      const res = await updateDocument(payload)
      if (!res.success) throw new Error(res.message || 'Gagal menandai dokumen terverifikasi.')
      setDocs((prev) =>
        prev.map((item) =>
          item.id === doc.id
            ? ({ ...item, verified_manual: true, ocr_doc_ok: 1, extract_status: 'ocr_doc_ok' } as DocWithManual)
            : item,
        ),
      )
      setDetailDoc((prev) =>
        prev && prev.id === doc.id
          ? { ...prev, verified_manual: true, ocr_doc_ok: 1, extract_status: 'ocr_doc_ok' }
          : prev,
      )
      setNotice(`Terverifikasi manual — "${doc.title}"`)
      await loadDocs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menandai dokumen terverifikasi.')
    } finally {
      setVerifyingId('')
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
      setNotice(sanitizeDisplayNote(res.message) || 'Dokumen berhasil dihapus.')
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
    if (isPdfDoc(doc.mime_type, doc.file_name) && Number(doc.size_bytes || 0) > MAX_PDF_BYTES) {
      setError('File terlalu besar (maksimal 20 MB untuk dokumen PDF).')
      return
    }
    setReprocessingId(doc.id)
    setError('')
    setNotice('')
    try {
      const res = await reprocessDocument(doc.id)
      if (!res.success) {
        setError(sanitizeDisplayNote(res.message) || 'Belum dapat membaca ulang dokumen.')
        return
      }
      if (res.data?.extract_status === 'processing') {
        await loadDocs()
        pollCancelRef.current = false
        const poll = await pollDocumentExtractStatus(doc.id, doc.title, (msg) => setNotice(msg), () => pollCancelRef.current)
        if (poll.status === 'error') {
          setError(`Belum terbaca — "${doc.title}" (${poll.pagesWithText}/${poll.pages || poll.pagesWithText} hal)`)
        } else {
          setNotice(formatExtractSummaryNotice(doc.title, poll))
        }
        await loadDocs()
      } else {
        const readInfo = sanitizeDisplayNote(res.message)
        setNotice(readInfo || `Terbaca penuh — "${doc.title}"`)
        await loadDocs()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Belum dapat membaca ulang dokumen.')
    } finally {
      setReprocessingId('')
    }
  }

  return (
    <div className="space-y-4">
      {/* Header + KPI Strip */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        {/* Mini KPI Strip */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2.5 transition hover:bg-slate-50">
            <FileText size={20} strokeWidth={1.85} className="shrink-0 text-[#204473]" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Dokumen</div>
              <div className="text-sm font-bold text-slate-900">{kpiStats.total}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/60 bg-emerald-50/40 px-3.5 py-2.5 transition hover:bg-emerald-50/70">
            <Sparkles size={20} strokeWidth={1.85} className="shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-emerald-700/80">Terbaca Penuh</div>
              <div className="text-sm font-bold text-emerald-800">{kpiStats.ready}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-amber-200/60 bg-amber-50/40 px-3.5 py-2.5 transition hover:bg-amber-50/70">
            <AlertTriangle size={20} strokeWidth={1.85} className="shrink-0 text-amber-600" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-amber-700/80">Belum Terbaca</div>
              <div className="text-sm font-bold text-amber-800">{kpiStats.needsCheck}</div>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-sky-200/60 bg-sky-50/40 px-3.5 py-2.5 transition hover:bg-sky-50/70">
            <Layers size={20} strokeWidth={1.85} className="shrink-0 text-[#25A6D9]" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Kategori</div>
              <div className="text-sm font-bold text-slate-900">{kpiStats.categories}</div>
            </div>
          </div>
        </div>

        {/* Search + Filter + Actions + View Toggle */}
        <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, nomor surat, nama file, periode, atau kata kunci..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-xs text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white focus:ring-2 focus:ring-[#25A6D9]/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors duration-150 hover:text-[#204473]"
                aria-label="Hapus pencarian"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center">
            <FilterSelect
              value={selectedCat}
              onChange={setSelectedCat}
              ariaLabel="Filter kategori"
              options={[
                { value: 'ALL', label: `Semua Kategori (${docs.length})` },
                ...categories
                  .filter((cat) => !/persentasi\)/i.test(cat.name))
                  .map((cat) => ({
                    value: cat.name,
                    label: `${cat.name} (${countsByCat.get(cat.name) || 0})`,
                  })),
              ]}
              buttonClassName="w-full min-w-0 justify-between gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white lg:w-auto lg:min-w-[164px] lg:gap-3 lg:px-3.5"
            />

            {availablePeriodes.length > 0 && (
              <FilterSelect
                value={selectedPeriode}
                onChange={setSelectedPeriode}
                ariaLabel="Filter periode"
                options={[
                  { value: 'ALL', label: 'Semua Periode' },
                  ...availablePeriodes.map((p) => ({ value: p, label: `Periode ${p}` })),
                ]}
                buttonClassName="w-full min-w-0 justify-between gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white lg:w-auto lg:min-w-[144px] lg:gap-3 lg:px-3.5"
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-1 lg:justify-start">
            <div className="flex items-center gap-0.5">
              {canManage && (
                <>
                  <AppBisaTip label="Tambah Kategori">
                    <button
                      type="button"
                      onClick={() => setCatModalOpen(true)}
                      aria-label="Tambah Kategori"
                      className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                    >
                      <Plus size={18} strokeWidth={2.2} />
                    </button>
                  </AppBisaTip>
                  <AppBisaTip label="Unggah Dokumen">
                    <button
                      type="button"
                      onClick={() => {
                        resetUploadForm()
                        setUploadOpen(true)
                      }}
                      aria-label="Unggah Dokumen"
                      className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                    >
                      <Upload size={16} strokeWidth={2} />
                    </button>
                  </AppBisaTip>
                  <AppBisaTip label={syncing ? 'Menyinkronkan...' : 'Sinkronkan Arsip'}>
                    <button
                      type="button"
                      onClick={() => void handleSyncFolder()}
                      disabled={syncing}
                      aria-label="Sinkronkan Arsip"
                      className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90 disabled:opacity-40"
                    >
                      <RefreshCw size={15} strokeWidth={2} className={syncing ? 'animate-spin text-[#204473]' : ''} />
                    </button>
                  </AppBisaTip>
                </>
              )}

              <div className="relative">
                <AppBisaTip label="Urutkan">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setSortMenuOpen((cur) => !cur)
                    }}
                    aria-label="Urutkan dokumen"
                    className={`relative inline-flex h-8 w-8 items-center justify-center transition-colors duration-150 active:scale-90 ${sortMode !== 'newest'
                        ? 'text-[#204473] hover:text-[#25A6D9]'
                        : 'text-slate-400 hover:text-[#204473]'
                      }`}
                  >
                    <ArrowUpDown size={16} strokeWidth={2} />
                    {sortMode !== 'newest' && (
                      <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#25A6D9]" />
                    )}
                  </button>
                </AppBisaTip>
                {sortMenuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute left-0 top-10 z-30 w-44 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl lg:left-auto lg:right-0"
                  >
                    {(
                      [
                        { value: 'newest', label: 'Terbaru' },
                        { value: 'title', label: 'Judul A–Z' },
                        { value: 'size', label: 'Ukuran Terbesar' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setSortMode(opt.value)
                          setSortMenuOpen(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${sortMode === opt.value
                            ? 'bg-sky-50 text-[#204473]'
                            : 'text-slate-700 hover:bg-slate-50'
                          }`}
                      >
                        <span>{opt.label}</span>
                        {sortMode === opt.value && <Check size={13} className="text-[#25A6D9]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex h-8 items-center gap-1 px-2 text-xs font-semibold text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-95"
                >
                  <X size={13} />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5 lg:ml-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center justify-center rounded-full p-1.5 transition ${viewMode === 'list'
                    ? 'bg-white text-[#204473] shadow-sm'
                    : 'text-slate-400 hover:text-slate-700'
                  }`}
                aria-label="Tampilan daftar"
                title="Tampilan daftar"
              >
                <List size={14} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center justify-center rounded-full p-1.5 transition ${viewMode === 'grid'
                    ? 'bg-white text-[#204473] shadow-sm'
                    : 'text-slate-400 hover:text-slate-700'
                  }`}
                aria-label="Tampilan kartu"
                title="Tampilan kartu"
              >
                <LayoutGrid size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Feedback Alerts */}
      {error && (
        <div className="flex items-start justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 shadow-xs">
          <div className="flex items-start gap-2">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError('')} className="text-rose-500 hover:text-rose-800">
            <X size={14} />
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-3 text-xs font-semibold text-[#204473] shadow-xs">
          <div className="flex items-center gap-2">
            {reprocessingId ? (
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#25A6D9] animate-pulse" />
            ) : (
              <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
            )}
            <span>{notice}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {reprocessingId && (
              <button
                type="button"
                onClick={() => {
                  pollCancelRef.current = true
                  setReprocessingId('')
                  setNotice('Pembacaan dibatalkan. Silakan klik Baca Ulang bila ingin mencoba lagi.')
                }}
                className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-100"
              >
                Batalkan
              </button>
            )}
            <button type="button" onClick={() => setNotice('')} className="text-slate-400 hover:text-slate-700">
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Document List / Grid */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        {loading ? (
          <div className={viewMode === 'grid' ? 'grid gap-3 md:grid-cols-2 xl:grid-cols-3' : 'space-y-2.5'}>
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="flex animate-pulse items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4"
              >
                <div className="h-11 w-11 shrink-0 rounded-2xl bg-slate-200/70" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded-full bg-slate-200/80" />
                  <div className="h-2.5 w-1/2 rounded-full bg-slate-200/60" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <FileText size={24} />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-700">
              {docs.length === 0 ? 'Belum ada dokumen di arsip' : 'Tidak ada dokumen yang cocok'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {docs.length === 0
                ? 'Unggah berkas baru atau sinkronkan arsip untuk memulai.'
                : 'Coba ubah kata kunci pencarian, kategori, atau filter periode.'}
            </p>
            {canManage && docs.length === 0 && (
              <button
                type="button"
                onClick={() => void handleSyncFolder()}
                disabled={syncing}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1a375e] disabled:opacity-60"
              >
                <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
                <span>Sinkronkan Arsip Sekarang</span>
              </button>
            )}
            {docs.length > 0 && hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#204473]/30 bg-white px-4 py-2 text-xs font-semibold text-[#204473] transition-colors duration-150 hover:bg-sky-50/70 active:scale-95"
              >
                <X size={13} />
                <span>Reset Filter</span>
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredDocs.map((doc) => {
              const previewable = canPreviewInline(doc.mime_type, doc.file_name)
              const sizeLabel = formatBytes(doc.size_bytes)
              const docManual = doc as DocWithManual
              const badge = getDocBadgeInfo(docManual)
              const isBusy = reprocessingId === doc.id
              return (
                <article
                  key={doc.id}
                  className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:bg-white hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2.5">
                      <DocIcon mime={doc.mime_type} category={doc.category} fileName={doc.file_name} />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailDoc(docManual)}
                          className="inline-flex shrink-0 items-center justify-center rounded-full p-0.5 transition hover:bg-slate-100"
                          aria-label={`Detail status ${doc.title}`}
                        >
                          {renderDocBadgeIcon(badge)}
                        </button>
                        {canManage && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setOpenMenuId((cur) => (cur === doc.id ? null : doc.id))
                              }}
                              className="inline-flex h-7 w-7 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                              aria-label="Opsi dokumen"
                            >
                              <MoreVertical size={14} />
                            </button>
                            {openMenuId === doc.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-8 z-20 w-40 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg"
                              >
                                <button
                                  type="button"
                                  disabled={Boolean(reprocessingId)}
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    void handleReprocess(doc)
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#204473] transition hover:bg-sky-50 disabled:opacity-50"
                                >
                                  <RefreshCw size={13} className={isBusy ? 'animate-spin' : ''} />
                                  <span>{isBusy ? 'Membaca...' : 'Baca Ulang'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    openEditModal(doc)
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                                >
                                  <Pencil size={13} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null)
                                    setDeleteTarget(doc)
                                  }}
                                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                                >
                                  <Trash2 size={13} />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDetailDoc(docManual)}
                      className="mt-3 block w-full text-left"
                    >
                      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 hover:text-[#204473]">
                        {doc.title}
                      </h3>
                    </button>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#204473]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#204473]">
                        {doc.category}
                      </span>
                      {latestDocIdsByCat.has(doc.id) && (
                        <span className="rounded-full border border-emerald-200/70 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Terbaru
                        </span>
                      )}
                      {doc.periode && (
                        <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {doc.periode}
                        </span>
                      )}
                      {sizeLabel && (
                        <span className="text-[10px] font-medium text-slate-400">{sizeLabel}</span>
                      )}
                    </div>

                    <div className="mt-2 truncate text-[11px] text-slate-500">{doc.file_name}</div>
                    {doc.summary_text && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                        {doc.summary_text}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-1 border-t border-slate-200/60 pt-2.5">
                    {previewable && (
                      <AppBisaTip label="Pratinjau">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          aria-label="Pratinjau"
                          className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                        >
                          <Eye size={17} />
                        </button>
                      </AppBisaTip>
                    )}
                    <AppBisaTip label="Unduh">
                      <button
                        type="button"
                        onClick={() => window.open(getDocumentDownloadUrl(doc.id, false), '_blank', 'noopener,noreferrer')}
                        aria-label="Unduh"
                        className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                      >
                        <Download size={17} />
                      </button>
                    </AppBisaTip>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredDocs.map((doc) => {
              const previewable = canPreviewInline(doc.mime_type, doc.file_name)
              const sizeLabel = formatBytes(doc.size_bytes)
              const docManual = doc as DocWithManual
              const badge = getDocBadgeInfo(docManual)
              const isBusy = reprocessingId === doc.id
              return (
                <article
                  key={doc.id}
                  className="group flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:bg-white hover:shadow-md sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <DocIcon mime={doc.mime_type} category={doc.category} fileName={doc.file_name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailDoc(docManual)}
                          className="min-w-0 text-left"
                        >
                          <h3 className="truncate text-sm font-bold text-slate-900 hover:text-[#204473]">{doc.title}</h3>
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#204473]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#204473]">
                            {doc.category}
                          </span>
                          {latestDocIdsByCat.has(doc.id) && (
                            <span className="rounded-full border border-emerald-200/70 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Terbaru
                            </span>
                          )}
                          {doc.periode && (
                            <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              {doc.periode}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailDoc(docManual)}
                            className="inline-flex shrink-0 items-center justify-center rounded-full p-0.5 transition hover:bg-slate-100"
                            aria-label={`Detail status ${doc.title}`}
                          >
                            {renderDocBadgeIcon(badge)}
                          </button>
                        </div>
                      </div>
                      <div className="mt-1 flex min-w-0 flex-nowrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="min-w-0 truncate">{doc.file_name}</span>
                        {doc.doc_number && <span className="shrink-0 whitespace-nowrap">· No: {doc.doc_number}</span>}
                        {sizeLabel && <span className="shrink-0 whitespace-nowrap">· {sizeLabel}</span>}
                      </div>
                      {doc.summary_text && (
                        <p className="mt-1 line-clamp-1 text-[11px] text-slate-600">{doc.summary_text}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1">
                    {previewable && (
                      <AppBisaTip label="Pratinjau">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          aria-label="Pratinjau"
                          className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                        >
                          <Eye size={17} />
                        </button>
                      </AppBisaTip>
                    )}
                    <AppBisaTip label="Unduh">
                      <button
                        type="button"
                        onClick={() => window.open(getDocumentDownloadUrl(doc.id, false), '_blank', 'noopener,noreferrer')}
                        aria-label="Unduh"
                        className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                      >
                        <Download size={17} />
                      </button>
                    </AppBisaTip>

                    {canManage && (
                      <>
                        <AppBisaTip label={isBusy ? 'Sedang membaca...' : 'Baca Ulang'}>
                          <button
                            type="button"
                            onClick={() => void handleReprocess(doc)}
                            disabled={Boolean(reprocessingId)}
                            aria-label="Baca Ulang"
                            className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90 disabled:opacity-40"
                          >
                            <RefreshCw size={16} className={isBusy ? 'animate-spin' : ''} />
                          </button>
                        </AppBisaTip>
                        <AppBisaTip label="Edit">
                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            aria-label="Edit"
                            className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                          >
                            <Pencil size={16} />
                          </button>
                        </AppBisaTip>
                        <AppBisaTip label="Hapus">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(doc)}
                            aria-label="Hapus"
                            className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-rose-600 active:scale-90"
                          >
                            <Trash2 size={16} />
                          </button>
                        </AppBisaTip>
                      </>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">Unggah Dokumen Baru</h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleUpload} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Pilih Berkas *</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null
                    setUpFile(f)
                    if (f && !upTitle) setUpTitle(f.name.replace(/\.[^.]+$/, ''))
                    if (f && !upFileName) setUpFileName(f.name)
                  }}
                  className="block w-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 file:mr-3 file:rounded-full file:border-0 file:bg-[#204473] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  PDF maksimal 20 MB. Setelah diunggah, isi dokumen akan dibaca otomatis.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Dokumen</label>
                  <input
                    type="text"
                    value={upTitle}
                    onChange={(e) => setUpTitle(e.target.value)}
                    placeholder="Contoh: SK Alokasi 2027"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori</label>
                  <FilterSelect
                    value={upCategory}
                    onChange={setUpCategory}
                    ariaLabel="Pilih kategori dokumen"
                    options={categories.map((cat) => ({ value: cat.name, label: cat.name }))}
                    buttonClassName="w-full justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor Surat / Dokumen</label>
                  <input
                    type="text"
                    value={upDocNumber}
                    onChange={(e) => setUpDocNumber(e.target.value)}
                    placeholder="Opsional"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Periode / Tahun</label>
                  <input
                    type="text"
                    value={upPeriode}
                    onChange={(e) => setUpPeriode(e.target.value)}
                    placeholder="Contoh: 2027"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Nama File Simpan</label>
                <input
                  type="text"
                  value={upFileName}
                  onChange={(e) => setUpFileName(e.target.value)}
                  placeholder="Otomatis dari berkas yang dipilih"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kata Kunci Pencarian</label>
                <input
                  type="text"
                  value={upKeywords}
                  onChange={(e) => setUpKeywords(e.target.value)}
                  placeholder="Pisahkan dengan spasi atau koma"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Ringkasan Singkat</label>
                <textarea
                  rows={2}
                  value={upSummary}
                  onChange={(e) => setUpSummary(e.target.value)}
                  placeholder="Opsional — catatan singkat tentang isi dokumen"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#204473] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#1a375e] disabled:opacity-60"
                >
                  <Upload size={13} />
                  <span>{uploading ? 'Mengunggah...' : 'Unggah'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Manager Modal (Tambah, Rename, Hapus) */}
      {catModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => {
            setCatModalOpen(false)
            setEditingCatId(null)
            setCatError(null)
          }}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">Kelola Kategori</h3>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => {
                  setCatModalOpen(false)
                  setEditingCatId(null)
                  setCatError(null)
                }}
                className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => {
                  setNewCatName(e.target.value)
                  if (catError) setCatError(null)
                }}
                placeholder="Tambah kategori baru (mis. SK Re-Alokasi)"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
              />
              <button
                type="submit"
                disabled={catSaving}
                className="shrink-0 rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1a375e] disabled:opacity-60"
              >
                {catSaving ? '...' : 'Tambah'}
              </button>
            </form>

            {catError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
                <span>{catError}</span>
              </div>
            )}

            <div className="mt-4 max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
              {categories.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">Belum ada kategori.</p>
              ) : (
                categories.map((cat) => {
                  const usedCount = countsByCat.get(cat.name) || 0
                  const isEditing = editingCatId === cat.id
                  const isBusy = catBusyId === cat.id
                  return (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2"
                    >
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              void handleRenameCategory(cat)
                            } else if (e.key === 'Escape') {
                              setEditingCatId(null)
                              setCatError(null)
                            }
                          }}
                          autoFocus
                          className="min-w-0 flex-1 rounded-lg border border-[#25A6D9] bg-white px-2.5 py-1 text-xs font-medium text-slate-800 outline-none"
                        />
                      ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="truncate text-xs font-semibold text-slate-700">{cat.name}</span>
                          <span className="shrink-0 text-[10px] font-medium text-slate-400">
                            {usedCount} berkas
                          </span>
                        </div>
                      )}

                      <div className="flex shrink-0 items-center gap-1">
                        {isEditing ? (
                          <>
                            <AppBisaTip label="Simpan">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRenameCategory(cat)}
                                aria-label="Simpan nama kategori"
                                className="inline-flex h-7 w-7 items-center justify-center text-emerald-600 transition-colors duration-150 hover:text-emerald-700 active:scale-90 disabled:opacity-40"
                              >
                                <Check size={15} />
                              </button>
                            </AppBisaTip>
                            <AppBisaTip label="Batal">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(null)
                                  setCatError(null)
                                }}
                                aria-label="Batal ubah kategori"
                                className="inline-flex h-7 w-7 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                              >
                                <X size={15} />
                              </button>
                            </AppBisaTip>
                          </>
                        ) : (
                          <>
                            <AppBisaTip label="Ubah nama">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setEditingCatId(cat.id)
                                  setEditingCatName(cat.name)
                                  setCatError(null)
                                }}
                                aria-label={`Ubah nama ${cat.name}`}
                                className="inline-flex h-7 w-7 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90 disabled:opacity-40"
                              >
                                <Pencil size={14} />
                              </button>
                            </AppBisaTip>
                            <AppBisaTip label={usedCount > 0 ? 'Masih dipakai dokumen' : 'Hapus'}>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => requestDeleteCategory(cat)}
                                aria-label={`Hapus ${cat.name}`}
                                className={`inline-flex h-7 w-7 items-center justify-center transition-colors duration-150 active:scale-90 disabled:opacity-40 ${usedCount > 0
                                    ? 'text-slate-300 hover:text-slate-400'
                                    : 'text-slate-400 hover:text-rose-600'
                                  }`}
                              >
                                <Trash2 size={14} />
                              </button>
                            </AppBisaTip>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Detail Dokumen Modal */}
      {detailDoc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailDoc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {renderDocBadgeIcon(getDocBadgeInfo(detailDoc))}
                  <span className="text-xs font-semibold text-slate-500">
                    {getDocBadgeInfo(detailDoc).label}
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">{detailDoc.title}</h3>
                <p className="mt-0.5 truncate text-xs text-slate-500">{detailDoc.file_name}</p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setDetailDoc(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Kategori</span>
                <span className="font-semibold text-slate-800">{detailDoc.category}</span>
              </div>
              {detailDoc.periode && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Periode</span>
                  <span className="font-semibold text-slate-800">{detailDoc.periode}</span>
                </div>
              )}
              {detailDoc.doc_number && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Nomor Surat</span>
                  <span className="font-semibold text-slate-800">{detailDoc.doc_number}</span>
                </div>
              )}
              {detailDoc.verified_manual && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Status Verifikasi</span>
                  <span className="font-semibold text-emerald-700">Terverifikasi Manual</span>
                </div>
              )}
            </div>

            {sanitizeDisplayNote(detailDoc.extract_error) && (
              <div className="mt-3 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3.5 text-xs leading-relaxed text-amber-900">
                <div className="mb-1 text-[11px] font-bold text-amber-800">Detail Validasi</div>
                <p>{sanitizeDisplayNote(detailDoc.extract_error)}</p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              {canManage &&
                !detailDoc.verified_manual &&
                String(detailDoc.extract_status || '').trim().toLowerCase() === 'needs_verification' && (
                  <button
                    type="button"
                    disabled={verifyingId === detailDoc.id}
                    onClick={() => void handleVerifyManual(detailDoc)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 size={14} />
                    <span>{verifyingId === detailDoc.id ? 'Menyimpan...' : 'Tandai Terverifikasi Manual'}</span>
                  </button>
                )}
              <button
                type="button"
                onClick={() => setDetailDoc(null)}
                className="inline-flex h-9 items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-slate-900">{previewDoc.title}</h3>
                <p className="truncate text-[11px] text-slate-500">{previewDoc.file_name}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <AppBisaTip label="Unduh">
                  <button
                    type="button"
                    onClick={() => window.open(getDocumentDownloadUrl(previewDoc.id, false), '_blank', 'noopener,noreferrer')}
                    aria-label="Unduh"
                    className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                  >
                    <Download size={18} />
                  </button>
                </AppBisaTip>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100">
              {isImageDoc(previewDoc.mime_type, previewDoc.file_name) ? (
                <div className="flex h-full items-center justify-center overflow-auto p-4">
                  <img
                    src={getDocumentDownloadUrl(previewDoc.id, true)}
                    alt={previewDoc.title}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                  />
                </div>
              ) : canPreviewInline(previewDoc.mime_type, previewDoc.file_name) ? (
                <iframe
                  title={previewDoc.title}
                  src={getDocumentDownloadUrl(previewDoc.id, true)}
                  className="h-full w-full border-0 bg-white"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <FileText size={40} strokeWidth={1.6} className="text-[#204473]/70" />
                  <div className="max-w-sm space-y-1">
                    <p className="text-sm font-semibold text-slate-800">
                      Pratinjau langsung tersedia untuk berkas PDF dan gambar
                    </p>
                    <p className="truncate text-xs text-slate-500">{previewDoc.file_name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.open(getDocumentDownloadUrl(previewDoc.id, false), '_blank', 'noopener,noreferrer')}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#204473]/30 bg-white px-4 py-2 text-xs font-semibold text-[#204473] transition-colors duration-150 hover:bg-sky-50/70 active:scale-95"
                  >
                    <Download size={14} />
                    <span>Unduh Berkas</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">Edit Dokumen</h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Dokumen</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori</label>
                  <FilterSelect
                    value={editCategory}
                    onChange={setEditCategory}
                    ariaLabel="Pilih kategori dokumen"
                    options={categories.map((cat) => ({ value: cat.name, label: cat.name }))}
                    buttonClassName="w-full justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Periode</label>
                  <input
                    type="text"
                    value={editPeriode}
                    onChange={(e) => setEditPeriode(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor Surat</label>
                  <input
                    type="text"
                    value={editDocNumber}
                    onChange={(e) => setEditDocNumber(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Nama File</label>
                  <input
                    type="text"
                    value={editFileName}
                    onChange={(e) => setEditFileName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kata Kunci</label>
                <input
                  type="text"
                  value={editKeywords}
                  onChange={(e) => setEditKeywords(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Ringkasan</label>
                <textarea
                  rows={2}
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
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
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#204473] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1a375e] disabled:opacity-60"
                >
                  <Check size={13} />
                  <span>{editSaving ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-doc-title"
          onClick={() => !deleting && setDeleteTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle size={24} className="mt-0.5 shrink-0 text-rose-600" />
              <div className="min-w-0 flex-1">
                <h3 id="delete-doc-title" className="text-base font-bold text-slate-900">
                  Konfirmasi Hapus Dokumen
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Tindakan ini tidak dapat dibatalkan. Berkas berikut akan dihapus permanen dari arsip APP Bisa:
                </p>
                <div className="mt-3 rounded-2xl border border-rose-100 bg-rose-50/60 px-3.5 py-2.5 text-xs">
                  <div className="font-bold text-slate-900">{deleteTarget.title}</div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500">
                    {deleteTarget.category} · {deleteTarget.file_name}
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="inline-flex h-9 items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-rose-600 px-5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 size={14} />
                <span>{deleting ? 'Menghapus...' : 'Ya, Hapus'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category Delete Confirmation Modal */}
      {catDeleteTarget && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-cat-title"
          onClick={() => !catBusyId && setCatDeleteTarget(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle size={22} className="mt-0.5 shrink-0 text-rose-600" />
              <div className="min-w-0 flex-1">
                <h3 id="delete-cat-title" className="text-base font-bold text-slate-900">
                  Konfirmasi Hapus Kategori
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Kategori berikut akan dihapus permanen dari daftar arsip dokumen:
                </p>
                <div className="mt-3 rounded-2xl border border-rose-100 bg-rose-50/60 px-3.5 py-2.5 text-xs font-bold text-slate-900">
                  {catDeleteTarget.name}
                </div>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={catBusyId === catDeleteTarget.id}
                onClick={() => setCatDeleteTarget(null)}
                className="inline-flex h-9 items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={catBusyId === catDeleteTarget.id}
                onClick={() => void handleDeleteCategory(catDeleteTarget)}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-rose-600 px-5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 size={14} />
                <span>{catBusyId === catDeleteTarget.id ? 'Menghapus...' : 'Ya, Hapus'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}