import { createPortal } from 'react-dom'
import type React from 'react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import * as XLSX from 'xlsx'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  MapPinPlus,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  ArrowRight,
  Upload,
  X,
} from 'lucide-react'
import {
  getMasters,
  getPenjualan,
  getStok,
  getKorporasi,
  getDistribusi,
  getLini1,
  getHargaGlobal,
  updatePenjualan,
  updateStok,
  updateKorporasi,
  updateDistribusi,
  updateLini1,
  updateHargaGlobal,
  deletePenjualan,
  deleteStok,
  deleteKorporasi,
  deleteDistribusi,
  deleteLini1,
  deleteHargaGlobal,
  createMasterWilayah,
  batchSaveClosing,
  getRegionTransitions,
  createRegionTransition,
  updateRegionTransition,
  deleteRegionTransition,
  createInfoAI,
  type DataRecord,
  type DataTabPermission,
  type RegionTransitionRule,
} from '../lib/api'

type TabName = 'Penjualan' | 'Stok' | 'Korporasi' | 'Distribusi' | 'Lini 1' | 'Harga Global'
type AllMgmtTab = TabName | 'Re-Rayon'
type UiTabName = 'Subsidi' | 'Non Subsidi' | 'Stok' | 'Distribusi' | 'Lini 1' | 'Harga Global' | 'Re-Rayon'
type ModeName = 'DAFTAR' | 'CLOSING'

const PAGE_SIZE = 20
const EXCEL_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']

const txt = (v: unknown) => String(v ?? '').trim()

function num(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  let s = txt(v)
  if (!s || s === '-') return 0
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.')
  else if (s.includes(',')) s = s.replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? n : 0
}

function toInputStr(v: unknown): string {
  const s = txt(v)
  if (!s || s === '-') return ''
  const n = num(s)
  return n === 0 && s !== '0' ? '' : String(n)
}

const fmt = (n: number, max = 2) =>
  new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: max }).format(n)

function fmtPeriod(p: unknown): string {
  const s = txt(p)
  if (!/^\d{4}-\d{2}$/.test(s)) return s || '—'
  const [y, m] = s.split('-')
  return new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' }).format(
    new Date(Number(y), Number(m) - 1, 1),
  )
}

function getMasterRows(masters: Record<string, DataRecord[]>, key: string): DataRecord[] {
  const found = Object.keys(masters).find((k) => k.trim().toUpperCase() === key.toUpperCase())
  return found ? masters[found] ?? [] : []
}

function MgmtInteractiveButton({
  text,
  icon,
  loading = false,
  loadingText = 'Menyimpan...',
  className = '',
  dotClass = 'bg-[#204473]',
  fillClass = 'bg-[#204473]',
  hoverTextClass = 'text-white',
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  text: string
  icon?: React.ReactNode
  loading?: boolean
  loadingText?: string
  dotClass?: string
  fillClass?: string
  hoverTextClass?: string
}) {
  return (
    <button
      disabled={disabled || loading}
      className={`group relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-full font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    >
      {loading ? (
        <span className="relative z-10 inline-flex items-center gap-1.5">
          <LoaderCircle size={14} className="animate-spin" />
          <span>{loadingText}</span>
        </span>
      ) : (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[145%] -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full opacity-0 transition-[transform,opacity] duration-300 ease-out will-change-transform group-hover:scale-100 group-hover:opacity-100 group-active:scale-100 group-active:opacity-100 ${fillClass}`}
          />
          <span className="relative z-10 inline-flex items-center gap-2 transition-[transform,opacity] duration-250 ease-out group-hover:translate-x-6 group-hover:opacity-0 group-active:translate-x-6 group-active:opacity-0">
            <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
            {icon}
            <span>{text}</span>
          </span>
          <span className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-1.5 -translate-x-5 opacity-0 transition-[transform,opacity] duration-250 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-active:translate-x-0 group-active:opacity-100 ${hoverTextClass}`}>
            <span>{text}</span>
            <ArrowRight size={14} />
          </span>
        </>
      )}
    </button>
  )
}

function SlidingMgmtPill<T extends string>({
  items,
  activeId,
  onSelect,
  containerClass = '',
  buttonClass = '',
}: {
  items: { id: T; label: string }[]
  activeId: T
  onSelect: (id: T) => void
  containerClass?: string
  buttonClass?: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  })
  const itemsKey = items.map((i) => i.id).join('|')

  const updateIndicator = useCallback(() => {
    const activeBtn = btnRefs.current[activeId]
    if (!activeBtn) return
    setIndicator((prev) =>
      prev.left === activeBtn.offsetLeft && prev.width === activeBtn.offsetWidth && prev.ready
        ? prev
        : { left: activeBtn.offsetLeft, width: activeBtn.offsetWidth, ready: true },
    )
  }, [activeId])

  useLayoutEffect(() => {
    updateIndicator()
  }, [updateIndicator, itemsKey])

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => updateIndicator())
    ro.observe(el)
    return () => ro.disconnect()
  }, [updateIndicator, itemsKey])

  return (
    <div ref={containerRef} className={`relative ${containerClass}`}>
      {indicator.ready && indicator.width > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 bottom-1 rounded-full bg-[#204473] shadow-sm transition-[transform,width] duration-250 ease-out will-change-transform"
          style={{
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            width: `${indicator.width}px`,
            left: 0,
          }}
        />
      )}
      {items.map((item) => {
        const isActive = item.id === activeId
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el
            }}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`relative z-10 rounded-full transition-colors duration-200 ${buttonClass} ${isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

export interface ManajemenDataInitial {
  sectors?: DataRecord[]
  products?: DataRecord[]
  productSectors?: DataRecord[]
  regions?: DataRecord[]
  sales?: DataRecord[]
  stock?: DataRecord[]
  korporasi?: DataRecord[]
  distribusi?: DataRecord[]
  lini1?: DataRecord[]
  hargaGlobal?: DataRecord[]
  regionTransitions?: RegionTransitionRule[]
}

export default function ManajemenData({
  allowedTabs,
  onRegionTransitionsUpdated,
  initialData,
}: {
  allowedTabs?: DataTabPermission[]
  onRegionTransitionsUpdated?: () => void
  initialData?: ManajemenDataInitial
}) {
  const hasInitialData = Boolean(
    initialData &&
      ((initialData.sectors?.length ?? 0) > 0 ||
        (initialData.sales?.length ?? 0) > 0 ||
        (initialData.stock?.length ?? 0) > 0),
  )
  const canManageReRayon = !allowedTabs || allowedTabs.includes('Re-Rayon')
  const canPenjualan = !allowedTabs || allowedTabs.includes('Penjualan')
  const canKorporasi = !allowedTabs || allowedTabs.includes('Korporasi')
  const visibleTabs = useMemo<UiTabName[]>(() => {
    const list: UiTabName[] = []
    if (canPenjualan) list.push('Subsidi')
    if (canPenjualan || canKorporasi) list.push('Non Subsidi')
    const otherTabs: ('Stok' | 'Distribusi' | 'Lini 1' | 'Harga Global')[] = ['Stok', 'Distribusi', 'Lini 1', 'Harga Global']
    otherTabs.forEach((t) => {
      if (!allowedTabs || allowedTabs.includes(t)) list.push(t)
    })
    if (canManageReRayon) list.push('Re-Rayon')
    return list
  }, [allowedTabs, canPenjualan, canKorporasi, canManageReRayon])
  const [activeTab, setActiveTab] = useState<UiTabName>(() => visibleTabs[0] ?? 'Subsidi')
  const [nonSubsidiSubTab, setNonSubsidiSubTab] = useState<'Ritel' | 'Korporasi'>(() =>
    canPenjualan ? 'Ritel' : 'Korporasi',
  )

  if (visibleTabs.length > 0 && !visibleTabs.includes(activeTab)) {
    setActiveTab(visibleTabs[0])
  }

  if (nonSubsidiSubTab === 'Ritel' && !canPenjualan && canKorporasi) {
    setNonSubsidiSubTab('Korporasi')
  } else if (nonSubsidiSubTab === 'Korporasi' && !canKorporasi && canPenjualan) {
    setNonSubsidiSubTab('Ritel')
  }

  const [rrLoading, setRrLoading] = useState(false)

  const loadRegionTransitions = useCallback(async () => {
    if (!canManageReRayon) return
    setRrLoading(true)
    try {
      const res = await getRegionTransitions().catch(() => ({ success: false, data: [] as RegionTransitionRule[] }))
      setTransitions(Array.isArray(res.data) ? res.data : [])
    } finally {
      setRrLoading(false)
    }
  }, [canManageReRayon])

  useEffect(() => {
    void Promise.resolve().then(() => loadRegionTransitions())
  }, [loadRegionTransitions])

  function toggleRegionPick(
    regionName: string,
    list: string[],
    setter: (next: string[]) => void,
    otherList: string[],
    otherSetter: (next: string[]) => void
  ) {
    if (list.includes(regionName)) {
      setter(list.filter((item) => item !== regionName))
    } else {
      setter([...list, regionName])
      if (otherList.includes(regionName)) {
        otherSetter(otherList.filter((item) => item !== regionName))
      }
    }
  }

  const resolveListLabels = useCallback(
    (items: string[] | undefined, lookup: DataRecord[], idKey: string, nameKey: string) =>
      (Array.isArray(items) ? items : []).map((raw) => {
        const clean = raw.trim()
        const found = lookup.find(
          (row) =>
            txt(row[nameKey]).toLowerCase() === clean.toLowerCase() ||
            txt(row[idKey]).toLowerCase() === clean.toLowerCase(),
        )
        return found ? txt(found[nameKey]) || clean : clean
      }),
    [],
  )

  async function handleCreateTransition(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setRrError('')
    setRrNotice('')
    if (rrOutgoing.length === 0 && rrIncoming.length === 0) {
      setRrError('Pilih minimal satu provinsi keluar atau provinsi masuk.')
      return
    }
    setRrSaving(true)
    try {
      const payload = {
        effective_month: rrEffectiveMonth,
        transition_end_month: rrEndMonth || undefined,
        outgoing_regions: rrOutgoing,
        incoming_regions: rrIncoming,
        sectors: rrSectors,
        products: rrProducts,
        note: rrNote.trim() || undefined,
      }
      const res = editingRuleId
        ? await updateRegionTransition(editingRuleId, payload)
        : await createRegionTransition(payload)
      if (!res.success) throw new Error(res.message || 'Gagal menyimpan aturan re-rayon.')
      const savedProds = Array.isArray(res.data?.products) ? res.data.products : []
      const workerDroppedProducts = rrProducts.length > 0 && savedProds.length === 0
      const baseMsg = res.message || (editingRuleId ? 'Aturan re-rayon diperbarui.' : 'Aturan re-rayon berhasil disimpan.')
      setRrNotice(
        workerDroppedProducts
          ? `${baseMsg} (Catatan: filter produk [${rrProducts.join(', ')}] belum tersimpan di server karena Worker belum mendukung kolom products.)`
          : baseMsg,
      )
      setEditingRuleId(null)
      setMode('DAFTAR')
      setRrOutgoing([])
      setRrIncoming([])
      setRrSectors([])
      setRrProducts([])
      setRrEndMonth('')
      setRrNote('')
      await loadRegionTransitions()
      onRegionTransitionsUpdated?.()
    } catch (err) {
      setRrError(err instanceof Error ? err.message : 'Gagal menyimpan aturan re-rayon.')
    } finally {
      setRrSaving(false)
    }
  }

  function startEditTransition(rule: RegionTransitionRule) {
    setRrError('')
    setRrNotice('')
    setEditingRuleId(rule.id)
    setRrEffectiveMonth(rule.effective_month || '2026-04')
    setRrEndMonth(rule.transition_end_month || '')
    setRrOutgoing(resolveListLabels(rule.outgoing_regions, regions, 'WILAYAH_ID', 'NAMA_WILAYAH'))
    setRrIncoming(resolveListLabels(rule.incoming_regions, regions, 'WILAYAH_ID', 'NAMA_WILAYAH'))
    setRrSectors(resolveListLabels(rule.sectors, sectors, 'SEKTOR_ID', 'NAMA_SEKTOR'))
    setRrProducts(resolveListLabels(rule.products, products, 'PRODUK_ID', 'NAMA_PRODUK'))
    setRrNote(rule.note || '')
    setMode('CLOSING')
  }

  async function handleDeleteTransition(id: string) {
    setRrError('')
    setRrNotice('')
    try {
      const res = await deleteRegionTransition(id)
      if (!res.success) throw new Error(res.message || 'Gagal menghapus aturan re-rayon.')
      setRrNotice(res.message || 'Aturan re-rayon dihapus.')
      await loadRegionTransitions()
      onRegionTransitionsUpdated?.()
    } catch (err) {
      setRrError(err instanceof Error ? err.message : 'Gagal menghapus aturan re-rayon.')
    }
  }
  const [mode, setMode] = useState<ModeName>('DAFTAR')
  const [transitions, setTransitions] = useState<RegionTransitionRule[]>(() => initialData?.regionTransitions ?? [])
  const [rrSaving, setRrSaving] = useState(false)
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [rrError, setRrError] = useState('')
  const [rrNotice, setRrNotice] = useState('')
  const [rrEffectiveMonth, setRrEffectiveMonth] = useState('2026-04')
  const [rrEndMonth, setRrEndMonth] = useState('')
  const [rrOutgoing, setRrOutgoing] = useState<string[]>([])
  const [rrIncoming, setRrIncoming] = useState<string[]>([])
  const [rrSectors, setRrSectors] = useState<string[]>([])
  const [rrProducts, setRrProducts] = useState<string[]>([])
  const [rrNote, setRrNote] = useState('')

  const [loading, setLoading] = useState(() => !hasInitialData)
  const [saving, setSaving] = useState(false)
  const [addingMaster, setAddingMaster] = useState(false)
  const excelInputRef = useRef<HTMLInputElement>(null)
  const [excelSaving, setExcelSaving] = useState(false)
  const [excelPreview, setExcelPreview] = useState<{
    sheet: 'PENJUALAN' | 'STOK' | 'KORPORASI' | 'DISTRIBUSI' | 'LINI_1' | 'HARGA_GLOBAL'
    year: string
    items: DataRecord[]
    batches?: { sheet: 'PENJUALAN' | 'KORPORASI'; items: DataRecord[] }[]
    skippedUnknown: string[]
  } | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [previousToastInputs, setPreviousToastInputs] = useState({ success, error })

  if (previousToastInputs.success !== success || previousToastInputs.error !== error) {
    setPreviousToastInputs({ success, error })
    if (success) {
      setToast({ type: 'success', text: success })
    }
    if (error) {
      setToast({ type: 'error', text: error })
    }
  }

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])

  // Master & Data
  const [sectors, setSectors] = useState<DataRecord[]>(() => initialData?.sectors ?? [])
  const [products, setProducts] = useState<DataRecord[]>(() => initialData?.products ?? [])
  const [productSectors, setProductSectors] = useState<DataRecord[]>(() => initialData?.productSectors ?? [])
  const [regions, setRegions] = useState<DataRecord[]>(() => initialData?.regions ?? [])

  const rrAvailableProducts = (() => {
    if (rrSectors.length === 0 || productSectors.length === 0) return products
    const selectedSectorIds = new Set(
      sectors
        .filter((s) =>
          rrSectors.some(
            (rs) =>
              rs.toLowerCase() === txt(s.NAMA_SEKTOR).toLowerCase() ||
              rs.toLowerCase() === txt(s.SEKTOR_ID).toLowerCase(),
          ),
        )
        .map((s) => txt(s.SEKTOR_ID))
        .filter(Boolean),
    )
    if (selectedSectorIds.size === 0) return products
    const mappedProdIds = new Set(
      productSectors
        .filter((ps) => selectedSectorIds.has(txt(ps.SEKTOR_ID)))
        .map((ps) => txt(ps.PRODUK_ID))
        .filter(Boolean),
    )
    if (mappedProdIds.size === 0) return products
    const filtered = products.filter((p) => mappedProdIds.has(txt(p.PRODUK_ID)))
    return filtered.length > 0 ? filtered : products
  })()
  const [rowsByTab, setRowsByTab] = useState<Record<TabName, DataRecord[]>>(() => ({
    Penjualan: initialData?.sales ?? [],
    Stok: initialData?.stock ?? [],
    Korporasi: initialData?.korporasi ?? [],
    Distribusi: initialData?.distribusi ?? [],
    'Lini 1': initialData?.lini1 ?? [],
    'Harga Global': initialData?.hargaGlobal ?? [],
  }))

  // Header Closing Controls
  const [periode, setPeriode] = useState(new Date().toISOString().slice(0, 7))
  const [sektorId, setSektorId] = useState('SEC001')
  const dataTab: AllMgmtTab =
    activeTab === 'Subsidi'
      ? 'Penjualan'
      : activeTab === 'Non Subsidi'
        ? nonSubsidiSubTab === 'Ritel'
          ? 'Penjualan'
          : 'Korporasi'
        : activeTab
  const effectiveSektorId =
    activeTab === 'Subsidi'
      ? 'SEC001'
      : activeTab === 'Non Subsidi'
        ? nonSubsidiSubTab === 'Ritel'
          ? 'SEC002'
          : 'SEC003'
        : sektorId
  const [produkId, setProdukId] = useState('PRD001')
  const sektorIdRef = useRef(sektorId)
  const produkIdRef = useRef(produkId)

  useEffect(() => {
    sektorIdRef.current = sektorId
    produkIdRef.current = produkId
  }, [sektorId, produkId])
  const [jenisData, setJenisData] = useState<'REALISASI' | 'ALOKASI'>('REALISASI')
  const [jenisStok, setJenisStok] = useState('AKTUAL')
  const [kemasan, setKemasan] = useState('INBAG')
  const [transportasi, setTransportasi] = useState('TRUK')
  const [hargaProduk, setHargaProduk] = useState('UREA')

  // Input Grid States
  const [valueMap, setValueMap] = useState<Record<string, string>>({})
  const [lini1Map, setLini1Map] = useState<
    Record<string, { PRODUKSI: string; CURAH: string; SUBSIDI: string; NON_SUBSIDI: string }>
  >({})

  // Cari / Tambah Provinsi / Pasar di Input Closing
  const [entitySearch, setEntitySearch] = useState('')
  const [pinnedRegionIds, setPinnedRegionIds] = useState<string[]>([])
  const [customKorporasiPasar, setCustomKorporasiPasar] = useState<string[]>([])
  const [customHargaPasar, setCustomHargaPasar] = useState<string[]>([])

  // Daftar (Tabel + Search + Edit Modal + Hapus)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [deletingId, setDeletingId] = useState('')
  const [editingRow, setEditingRow] = useState<DataRecord | null>(null)
  const [editForm, setEditForm] = useState<Record<string, string>>({})
  const [editSaving, setEditSaving] = useState(false)
  const [closingRevisiChecked, setClosingRevisiChecked] = useState(false)
  const [closingRevisiNote, setClosingRevisiNote] = useState('')
  const [editOriginalTonase, setEditOriginalTonase] = useState(0)
  const [editRowRevisiChecked, setEditRowRevisiChecked] = useState(false)
  const [editRowRevisiNote, setEditRowRevisiNote] = useState('')
  const [previousClosingRevisiInputs, setPreviousClosingRevisiInputs] = useState({
    dataTab,
    periode,
    effectiveSektorId,
    produkId,
    jenisData,
  })

  if (
    previousClosingRevisiInputs.dataTab !== dataTab ||
    previousClosingRevisiInputs.periode !== periode ||
    previousClosingRevisiInputs.effectiveSektorId !== effectiveSektorId ||
    previousClosingRevisiInputs.produkId !== produkId ||
    previousClosingRevisiInputs.jenisData !== jenisData
  ) {
    setPreviousClosingRevisiInputs({ dataTab, periode, effectiveSektorId, produkId, jenisData })
    setClosingRevisiChecked(false)
    setClosingRevisiNote('')
  }

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [mRes, pRes, sRes, kRes, dRes, lRes, hRes] = await Promise.all([
        getMasters(),
        getPenjualan(),
        getStok(),
        getKorporasi(),
        getDistribusi(),
        getLini1(),
        getHargaGlobal(),
      ])
      const masters = (mRes.data ?? {}) as Record<string, DataRecord[]>
      const sec = getMasterRows(masters, 'MASTER_SEKTOR')
      const prd = getMasterRows(masters, 'MASTER_PRODUK')
      const prdSec = getMasterRows(masters, 'MASTER_PRODUK_SEKTOR')
      const reg = getMasterRows(masters, 'MASTER_WILAYAH')

      setSectors(sec)
      setProducts(prd)
      setProductSectors(prdSec)
      setRegions(reg)
      setRowsByTab({
        Penjualan: pRes.data ?? [],
        Stok: sRes.data ?? [],
        Korporasi: kRes.data ?? [],
        Distribusi: dRes.data ?? [],
        'Lini 1': lRes.data ?? [],
        'Harga Global': hRes.data ?? [],
      })

      if (sec.length > 0 && !sec.some((i) => txt(i.SEKTOR_ID) === sektorIdRef.current)) {
        setSektorId(txt(sec[0].SEKTOR_ID))
      }
      if (prd.length > 0 && !prd.some((i) => txt(i.PRODUK_ID) === produkIdRef.current)) {
        setProdukId(txt(prd[0].PRODUK_ID))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data manajemen.')
    } finally {
      setLoading(false)
    }
  }, [
    setLoading,
    setError,
    setSectors,
    setProducts,
    setProductSectors,
    setRegions,
    setRowsByTab,
    setSektorId,
    setProdukId,
  ])

  useEffect(() => {
    void Promise.resolve().then(() => loadAll())
  }, [loadAll])

  const sectorName = (id: unknown) =>
    txt(sectors.find((i) => txt(i.SEKTOR_ID) === txt(id))?.NAMA_SEKTOR) || txt(id) || '—'
  const productName = (id: unknown) =>
    txt(products.find((i) => txt(i.PRODUK_ID) === txt(id))?.NAMA_PRODUK) || txt(id) || '—'
  const regionName = (id: unknown) =>
    txt(regions.find((i) => txt(i.WILAYAH_ID) === txt(id))?.NAMA_WILAYAH) || txt(id) || '—'

  // Filter bertingkat Produk berdasarkan Sektor (untuk Penjualan, Stok, Distribusi, Korporasi)
  const closingProducts = (() => {
    const targetSector = dataTab === 'Korporasi' ? 'SEC003' : effectiveSektorId
    const mappedIds = new Set(
      productSectors
        .filter((ps) => txt(ps.SEKTOR_ID) === targetSector)
        .map((ps) => txt(ps.PRODUK_ID))
        .filter(Boolean),
    )
    const filtered = mappedIds.size > 0 ? products.filter((p) => mappedIds.has(txt(p.PRODUK_ID))) : products
    return filtered.length > 0 ? filtered : products
  })()

  if (
    ['Penjualan', 'Stok', 'Korporasi', 'Distribusi'].includes(dataTab) &&
    closingProducts.length > 0 &&
    !closingProducts.some((p) => txt(p.PRODUK_ID) === produkId)
  ) {
    setProdukId(txt(closingProducts[0].PRODUK_ID))
  }

  const stockHasSafetyForSector = useMemo(() => {
    if (effectiveSektorId === 'SEC001') return true
    return rowsByTab.Stok.some(
      (r) => txt(r.SEKTOR_ID) === effectiveSektorId && txt(r.JENIS_STOK).toUpperCase() === 'SAFETY',
    )
  }, [effectiveSektorId, rowsByTab.Stok])

  if (dataTab === 'Stok' && !stockHasSafetyForSector && jenisStok !== 'AKTUAL') {
    setJenisStok('AKTUAL')
  }

  const hargaGlobalProductOptions = useMemo(() => {
    const fromData = [...new Set(rowsByTab['Harga Global'].map((r) => txt(r.PRODUK).toUpperCase()).filter(Boolean))]
    return fromData.length > 0 ? fromData : ['UREA', 'AMMONIA']
  }, [rowsByTab])

  if (
    dataTab === 'Harga Global' &&
    hargaGlobalProductOptions.length > 0 &&
    !hargaGlobalProductOptions.includes(hargaProduk.toUpperCase())
  ) {
    setHargaProduk(hargaGlobalProductOptions[0])
  }

  // Tahun referensi untuk daftar provinsi/pasar di Input Closing (berdasarkan Sektor + Produk):
  // Pakai tahun berjalan (dari periode), jika belum ada data sama sekali, ambil tahun sebelumnya
  const closingReferenceInfo = useMemo(() => {
    const targetYear = periode.slice(0, 4)
    const rows: DataRecord[] = dataTab === 'Re-Rayon' ? [] : rowsByTab[dataTab]
    const matchesScope = (r: DataRecord) => {
      if (['Penjualan', 'Stok', 'Distribusi'].includes(dataTab)) {
        return (!effectiveSektorId || txt(r.SEKTOR_ID) === effectiveSektorId) && (!produkId || txt(r.PRODUK_ID) === produkId)
      }
      if (dataTab === 'Korporasi') {
        return !produkId || txt(r.PRODUK_ID) === produkId
      }
      if (dataTab === 'Harga Global') {
        return !hargaProduk || txt(r.PRODUK).toUpperCase() === hargaProduk.toUpperCase()
      }
      return true
    }

    const yearsAvailable = [
      ...new Set(
        rows
          .filter(matchesScope)
          .map((r) => txt(r.PERIODE).slice(0, 4))
          .filter((y) => /^\d{4}$/.test(y)),
      ),
    ].sort((a, b) => Number(b) - Number(a))

    if (yearsAvailable.includes(targetYear)) {
      return { refYear: targetYear, fallbackFromPrev: false }
    }
    const prevYear = String(Number(targetYear) - 1)
    if (yearsAvailable.includes(prevYear)) {
      return { refYear: prevYear, fallbackFromPrev: true }
    }
    return { refYear: yearsAvailable[0] ?? '', fallbackFromPrev: Boolean(yearsAvailable[0]) }
  }, [rowsByTab, dataTab, periode, effectiveSektorId, produkId, hargaProduk])

  // Daftar entitas (baris) untuk Form Closing sesuai tab aktif, sektor, produk, & tahun referensi
  const entityRows = (() => {
    const refYear = closingReferenceInfo.refYear
    if (dataTab === 'Penjualan' || dataTab === 'Stok' || dataTab === 'Distribusi') {
      const usedRegionIds = new Set(
        rowsByTab[dataTab]
          .filter(
            (r) =>
              (!refYear || txt(r.PERIODE).startsWith(refYear)) &&
              (!effectiveSektorId || txt(r.SEKTOR_ID) === effectiveSektorId) &&
              (!produkId || txt(r.PRODUK_ID) === produkId),
          )
          .map((r) => txt(r.WILAYAH_ID))
          .filter(Boolean),
      )

      pinnedRegionIds.forEach((id) => usedRegionIds.add(id))

      const baseRegions =
        usedRegionIds.size > 0
          ? regions.filter((r) => usedRegionIds.has(txt(r.WILAYAH_ID)))
          : regions

      return [...baseRegions]
        .sort((a, b) => txt(a.NAMA_WILAYAH).localeCompare(txt(b.NAMA_WILAYAH), 'id'))
        .map((r) => ({ key: txt(r.WILAYAH_ID), label: txt(r.NAMA_WILAYAH) || txt(r.WILAYAH_ID) }))
    }
    if (dataTab === 'Korporasi') {
      const fromData = rowsByTab.Korporasi
        .filter((r) => (!refYear || txt(r.PERIODE).startsWith(refYear)) && (!produkId || txt(r.PRODUK_ID) === produkId))
        .map((r) => txt(r.PASAR).toUpperCase())
        .filter(Boolean)
      const all = [...new Set([...fromData, ...customKorporasiPasar])]
      return all.sort((a, b) => a.localeCompare(b, 'id')).map((p) => ({ key: p, label: p }))
    }
    if (dataTab === 'Harga Global') {
      const fromData = rowsByTab['Harga Global']
        .filter(
          (r) =>
            (!refYear || txt(r.PERIODE).startsWith(refYear)) &&
            (!hargaProduk || txt(r.PRODUK).toUpperCase() === hargaProduk.toUpperCase()),
        )
        .map((r) => txt(r.WILAYAH_PASAR).toUpperCase())
        .filter(Boolean)
      const all = [...new Set([...fromData, ...customHargaPasar])]
      return all.sort((a, b) => a.localeCompare(b, 'id')).map((p) => ({ key: p, label: p }))
    }
    const lini1ProdIds = new Set(rowsByTab['Lini 1'].map((r) => txt(r.PRODUK_ID)).filter(Boolean))
    const lini1Prods = lini1ProdIds.size > 0 ? products.filter((p) => lini1ProdIds.has(txt(p.PRODUK_ID))) : products
    return lini1Prods.map((p) => ({
      key: txt(p.PRODUK_ID),
      label: txt(p.NAMA_PRODUK) || txt(p.PRODUK_ID),
    }))
  })()

  // Filter daftar input berdasarkan pencarian di Input Closing
  const visibleEntityRows = (() => {
    const q = entitySearch.trim().toLowerCase()
    if (!q) return entityRows
    return entityRows.filter((e) => e.label.toLowerCase().includes(q))
  })()

  // Cari di MASTER_WILAYAH database jika belum ada di daftar tahun berjalan
  const dbRegionMatches = (() => {
    if (!['Penjualan', 'Stok', 'Distribusi'].includes(dataTab)) return []
    const q = entitySearch.trim().toLowerCase()
    if (!q) return []
    const currentKeys = new Set(entityRows.map((e) => e.key))
    return regions.filter(
      (r) =>
        !currentKeys.has(txt(r.WILAYAH_ID)) &&
        txt(r.NAMA_WILAYAH).toLowerCase().includes(q),
    )
  })()

  const exactMatchInDb = (() => {
    const q = entitySearch.trim().toUpperCase()
    if (!q) return true
    if (dataTab === 'Korporasi' || dataTab === 'Harga Global') {
      return entityRows.some((e) => e.label.toUpperCase() === q)
    }
    return regions.some((r) => txt(r.NAMA_WILAYAH).toUpperCase() === q)
  })()

  // Cari data yang sudah tersimpan di Google Sheets untuk kombinasi header closing saat ini
  const existingRecordByKey = useMemo(() => {
    const map: Record<string, DataRecord> = {}
    const currentRows: DataRecord[] = dataTab === 'Re-Rayon' ? [] : rowsByTab[dataTab]

    if (dataTab === 'Penjualan') {
      currentRows.forEach((r) => {
        if (
          txt(r.PERIODE) === periode &&
          txt(r.SEKTOR_ID) === effectiveSektorId &&
          txt(r.PRODUK_ID) === produkId &&
          txt(r.JENIS_DATA).toUpperCase() === jenisData
        ) {
          map[txt(r.WILAYAH_ID)] = r
        }
      })
    } else if (dataTab === 'Stok') {
      currentRows.forEach((r) => {
        if (
          txt(r.PERIODE) === periode &&
          txt(r.SEKTOR_ID) === effectiveSektorId &&
          txt(r.PRODUK_ID) === produkId &&
          txt(r.JENIS_STOK).toUpperCase() === jenisStok.toUpperCase()
        ) {
          map[txt(r.WILAYAH_ID)] = r
        }
      })
    } else if (dataTab === 'Korporasi') {
      currentRows.forEach((r) => {
        if (
          txt(r.PERIODE) === periode &&
          txt(r.PRODUK_ID) === produkId &&
          txt(r.JENIS_DATA).toUpperCase() === jenisData
        ) {
          map[txt(r.PASAR).toUpperCase()] = r
        }
      })
    } else if (dataTab === 'Distribusi') {
      currentRows.forEach((r) => {
        if (
          txt(r.PERIODE) === periode &&
          txt(r.SEKTOR_ID) === effectiveSektorId &&
          txt(r.PRODUK_ID) === produkId &&
          (txt(r.KEMASAN).toUpperCase() === 'CURAH' ? 'CURAH' : 'INBAG') === kemasan.toUpperCase() &&
          txt(r.TRANSPORTASI).toUpperCase() === transportasi.toUpperCase()
        ) {
          map[txt(r.WILAYAH_ID)] = r
        }
      })
    } else if (dataTab === 'Lini 1') {
      currentRows.forEach((r) => {
        if (txt(r.PERIODE) === periode) {
          map[txt(r.PRODUK_ID)] = r
        }
      })
    } else if (dataTab === 'Harga Global') {
      currentRows.forEach((r) => {
        if (txt(r.PERIODE) === periode && txt(r.PRODUK).toUpperCase() === hargaProduk.toUpperCase()) {
          map[txt(r.WILAYAH_PASAR).toUpperCase()] = r
        }
      })
    }

    return map
  }, [
    dataTab,
    rowsByTab,
    periode,
    effectiveSektorId,
    produkId,
    jenisData,
    jenisStok,
    kemasan,
    transportasi,
    hargaProduk,
  ])

  const formSyncKey = `${dataTab}|${entityRows.map((e) => e.key).join(',')}|${Object.entries(existingRecordByKey).map(([k, r]) => `${k}:${r.TONASE ?? ''}:${r.HARGA ?? ''}:${r.PRODUKSI ?? ''}:${r.CURAH ?? ''}:${r.SUBSIDI ?? ''}:${r.NON_SUBSIDI ?? ''}`).join(',')}`

  // Sinkronkan isi form setiap kali header closing atau data berubah
  useEffect(() => {
    if (dataTab === 'Lini 1') {
      const next: Record<string, { PRODUKSI: string; CURAH: string; SUBSIDI: string; NON_SUBSIDI: string }> = {}
      entityRows.forEach((e) => {
        const rec = existingRecordByKey[e.key]
        next[e.key] = {
          PRODUKSI: rec ? toInputStr(rec.PRODUKSI) : '',
          CURAH: rec ? toInputStr(rec.CURAH) : '',
          SUBSIDI: rec ? toInputStr(rec.SUBSIDI) : '',
          NON_SUBSIDI: rec ? toInputStr(rec.NON_SUBSIDI) : '',
        }
      })
      setLini1Map(next)
    } else {
      const next: Record<string, string> = {}
      entityRows.forEach((e) => {
        const rec = existingRecordByKey[e.key]
        next[e.key] = rec ? toInputStr(dataTab === 'Harga Global' ? rec.HARGA : rec.TONASE) : ''
      })
      setValueMap(next)
    }
  }, [formSyncKey])

  async function handleAddNewEntity() {
    const name = entitySearch.trim().toUpperCase()
    if (!name) return
    setError('')
    setSuccess('')

    if (dataTab === 'Korporasi') {
      setCustomKorporasiPasar((prev) => (prev.includes(name) ? prev : [...prev, name]))
      setEntitySearch('')
      setSuccess(`Pasar ${name} ditambahkan ke daftar input.`)
      return
    }
    if (dataTab === 'Harga Global') {
      setCustomHargaPasar((prev) => (prev.includes(name) ? prev : [...prev, name]))
      setEntitySearch('')
      setSuccess(`Wilayah pasar ${name} ditambahkan ke daftar input.`)
      return
    }

    setAddingMaster(true)
    try {
      const res = await createMasterWilayah(name)
      if (!res.success) throw new Error(res.message || 'Gagal menambah provinsi.')
      const created = res.data
      if (created) {
        const newId = txt(created.WILAYAH_ID)
        setRegions((prev) => (prev.some((r) => txt(r.WILAYAH_ID) === newId) ? prev : [...prev, created]))
        setPinnedRegionIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]))
      }
      setEntitySearch('')
      setSuccess(res.message || `Provinsi ${name} berhasil ditambahkan ke MASTER_WILAYAH.`)
      onRegionTransitionsUpdated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan provinsi baru.')
    } finally {
      setAddingMaster(false)
    }
  }

  function getTargetSheetName(): 'PENJUALAN' | 'STOK' | 'KORPORASI' | 'DISTRIBUSI' | 'LINI_1' | 'HARGA_GLOBAL' {
    switch (dataTab) {
      case 'Penjualan':
        return 'PENJUALAN'
      case 'Stok':
        return 'STOK'
      case 'Korporasi':
        return 'KORPORASI'
      case 'Distribusi':
        return 'DISTRIBUSI'
      case 'Lini 1':
        return 'LINI_1'
      case 'Harga Global':
      default:
        return 'HARGA_GLOBAL'
    }
  }

  const CLOSING_RITEL_REGIONS: { label: string; fullName: string; aliases: string[] }[] = [
    { label: 'Sumut', fullName: 'Sumatera Utara', aliases: ['SUMUT', 'SUMATERA UTARA', 'SUMATRA UTARA'] },
    { label: 'Sumbar', fullName: 'Sumatera Barat', aliases: ['SUMBAR', 'SUMATERA BARAT', 'SUMATRA BARAT'] },
    { label: 'Riau', fullName: 'Riau', aliases: ['RIAU'] },
    { label: 'Kepri', fullName: 'Kepulauan Riau', aliases: ['KEPRI', 'KEPULAUAN RIAU', 'KEP. RIAU', 'KEP RIAU'] },
    { label: 'Jambi', fullName: 'Jambi', aliases: ['JAMBI'] },
    { label: 'Babel', fullName: 'Bangka Belitung', aliases: ['BABEL', 'BANGKA BELITUNG', 'KEPULAUAN BANGKA BELITUNG', 'KEP. BANGKA BELITUNG', 'KEP BANGKA BELITUNG'] },
    { label: 'Bengkulu', fullName: 'Bengkulu', aliases: ['BENGKULU'] },
    { label: 'Sumsel', fullName: 'Sumatera Selatan', aliases: ['SUMSEL', 'SUMATERA SELATAN', 'SUMATRA SELATAN'] },
    { label: 'Lampung', fullName: 'Lampung', aliases: ['LAMPUNG'] },
    { label: 'Kalbar', fullName: 'Kalimantan Barat', aliases: ['KALBAR', 'KALIMANTAN BARAT'] },
    { label: 'Kalteng', fullName: 'Kalimantan Tengah', aliases: ['KALTENG', 'KALIMANTAN TENGAH'] },
    { label: 'Kalsel', fullName: 'Kalimantan Selatan', aliases: ['KALSEL', 'KALIMANTAN SELATAN'] },
    { label: 'Banten', fullName: 'Banten', aliases: ['BANTEN'] },
    { label: 'Jabar', fullName: 'Jawa Barat', aliases: ['JABAR', 'JAWA BARAT'] },
    { label: 'Jateng', fullName: 'Jawa Tengah', aliases: ['JATENG', 'JAWA TENGAH'] },
    { label: 'DI Yogyakarta', fullName: 'DI Yogyakarta', aliases: ['DI YOGYAKARTA', 'D.I. YOGYAKARTA', 'D.I YOGYAKARTA', 'DAERAH ISTIMEWA YOGYAKARTA', 'YOGYAKARTA', 'DIY'] },
    { label: 'Jatim', fullName: 'Jawa Timur', aliases: ['JATIM', 'JAWA TIMUR'] },
    { label: 'Bali', fullName: 'Bali', aliases: ['BALI'] },
    { label: 'NTB', fullName: 'Nusa Tenggara Barat', aliases: ['NTB', 'NUSA TENGGARA BARAT'] },
  ]

  const resolveRegionByLabel = (rawLabel: string): DataRecord | undefined => {
    const up = rawLabel.trim().toUpperCase()
    if (!up) return undefined
    const direct = regions.find(
      (rg) => txt(rg.NAMA_WILAYAH).toUpperCase() === up || txt(rg.WILAYAH_ID).toUpperCase() === up,
    )
    if (direct) return direct
    const aliasGroup = CLOSING_RITEL_REGIONS.find((g) => g.aliases.includes(up))
    if (aliasGroup) {
      return regions.find((rg) => aliasGroup.aliases.includes(txt(rg.NAMA_WILAYAH).toUpperCase()))
    }
    const extraAliases: Record<string, string[]> = {
      NTT: ['NUSA TENGGARA TIMUR'],
      DKI: ['DKI JAKARTA'],
      JAKARTA: ['DKI JAKARTA'],
    }
    const extra = extraAliases[up]
    if (extra) {
      return regions.find((rg) => extra.includes(txt(rg.NAMA_WILAYAH).toUpperCase()))
    }
    return undefined
  }

  const toTitleCase = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .replace(/\bDi\b/g, 'DI')
      .replace(/\bDki\b/g, 'DKI')

  function handleDownloadExcelTemplate() {
    const targetYear = /^\d{4}$/.test(periode.slice(0, 4)) ? periode.slice(0, 4) : String(new Date().getFullYear())
    const refYear = closingReferenceInfo.refYear
    const wb = XLSX.utils.book_new()

    const getProductsForSector = (secId: string) => {
      const mapped = new Set(
        productSectors
          .filter((ps) => txt(ps.SEKTOR_ID) === secId)
          .map((ps) => txt(ps.PRODUK_ID))
          .filter(Boolean),
      )
      const list = mapped.size > 0 ? products.filter((p) => mapped.has(txt(p.PRODUK_ID))) : products
      return list.length > 0 ? list : products
    }

    const getRegionsForScope = (tab: 'Penjualan' | 'Stok' | 'Distribusi', secId: string, prodId: string) => {
      const used = new Set(
        rowsByTab[tab]
          .filter(
            (r) =>
              (!refYear || txt(r.PERIODE).startsWith(refYear)) &&
              txt(r.SEKTOR_ID) === secId &&
              txt(r.PRODUK_ID) === prodId,
          )
          .map((r) => txt(r.WILAYAH_ID))
          .filter(Boolean),
      )
      const base = used.size > 0 ? regions.filter((r) => used.has(txt(r.WILAYAH_ID))) : regions
      return [...base]
        .sort((a, b) => txt(a.NAMA_WILAYAH).localeCompare(txt(b.NAMA_WILAYAH), 'id'))
        .map((r) => txt(r.NAMA_WILAYAH) || txt(r.WILAYAH_ID))
    }

    const sectorHasSafety = (secId: string) =>
      secId === 'SEC001' ||
      rowsByTab.Stok.some((r) => txt(r.SEKTOR_ID) === secId && txt(r.JENIS_STOK).toUpperCase() === 'SAFETY')

    const nonKorporasiSectors = sectors.filter((s) => txt(s.SEKTOR_ID) !== 'SEC003')
    const targetSectors = nonKorporasiSectors.length > 0 ? nonKorporasiSectors : sectors

    const decorateSheet = (ws: XLSX.WorkSheet, colCount: number, rowCount: number) => {
      const lastCol = XLSX.utils.encode_col(Math.max(0, colCount - 1))
      ws['!autofilter'] = { ref: `A1:${lastCol}${Math.max(1, rowCount)}` }
      ws['!views'] = [{ state: 'frozen', ySplit: 1 }]
    }

    const regionIdByName = new Map(
      regions.map((r) => [(txt(r.NAMA_WILAYAH) || txt(r.WILAYAH_ID)).toUpperCase(), txt(r.WILAYAH_ID)]),
    )
    const prefillCell = (val: unknown): string | number => {
      const s = txt(val)
      if (!s || s === '-') return ''
      const n = num(val)
      return Number.isFinite(n) && (n > 0 || s === '0') ? n : ''
    }

    if (activeTab === 'Lini 1') {
      const aoa: (string | number)[][] = [['PERIODE', 'PRODUK', 'PRODUKSI', 'CURAH', 'SUBSIDI', 'NON_SUBSIDI']]
      for (let m = 1; m <= 12; m++) {
        const p = `${targetYear}-${String(m).padStart(2, '0')}`
        entityRows.forEach((ent) => {
          const ex = rowsByTab['Lini 1'].find((r) => txt(r.PERIODE) === p && txt(r.PRODUK_ID) === ent.key)
          aoa.push([
            p,
            ent.label,
            ex ? prefillCell(ex.PRODUKSI) : '',
            ex ? prefillCell(ex.CURAH) : '',
            ex ? prefillCell(ex.SUBSIDI) : '',
            ex ? prefillCell(ex.NON_SUBSIDI) : '',
          ])
        })
      }
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = [{ wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }]
      decorateSheet(ws, 6, aoa.length)
      XLSX.utils.book_append_sheet(wb, ws, 'Lini 1')
    } else if (activeTab === 'Subsidi') {
      const targetPeriod = /^\d{4}-\d{2}$/.test(periode)
        ? periode
        : `${targetYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
      const findProdId = (kw: string[], fallbackId: string) =>
        txt(
          products.find((pr) => kw.some((k) => txt(pr.NAMA_PRODUK).toUpperCase().includes(k)))?.PRODUK_ID,
        ) || fallbackId
      const ureaId = findProdId(['UREA'], 'PRD001')
      const npkId = findProdId(['NPK'], 'PRD002')

      const getSubsidiVal = (wId: string, pId: string, jenis: 'REALISASI' | 'ALOKASI'): string | number => {
        if (!wId) return ''
        const ex = rowsByTab.Penjualan.find(
          (r) =>
            txt(r.PERIODE) === targetPeriod &&
            txt(r.SEKTOR_ID) === 'SEC001' &&
            txt(r.WILAYAH_ID) === wId &&
            txt(r.PRODUK_ID) === pId &&
            txt(r.JENIS_DATA).toUpperCase() === jenis,
        )
        return ex ? prefillCell(ex.TONASE) : ''
      }

      const defaultSubsidiProvs = [
        'Sumatera Barat',
        'Riau',
        'Jambi',
        'Sumatera Selatan',
        'Bengkulu',
        'Lampung',
        'Bangka Belitung',
        'Jawa Tengah',
        'DI Yogyakarta',
        'Bali',
        'Jawa Timur',
      ]
      const usedSubIds = new Set(
        rowsByTab.Penjualan.filter(
          (r) => (!refYear || txt(r.PERIODE).startsWith(refYear)) && txt(r.SEKTOR_ID) === 'SEC001',
        )
          .map((r) => txt(r.WILAYAH_ID))
          .filter(Boolean),
      )
      const defaultMatchedIds = new Set(
        defaultSubsidiProvs.map((name) => txt(resolveRegionByLabel(name)?.WILAYAH_ID)).filter(Boolean),
      )
      const extraProvs = regions
        .filter((r) => usedSubIds.has(txt(r.WILAYAH_ID)) && !defaultMatchedIds.has(txt(r.WILAYAH_ID)))
        .map((r) => txt(r.NAMA_WILAYAH))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, 'id'))

      const aoa: (string | number)[][] = [
        ['No', 'Provinsi', 'Urea', '', 'NPK', ''],
        ['', '', 'Urea', 'Alokasi', 'NPK', 'Alokasi'],
      ]
        ;[...defaultSubsidiProvs, ...extraProvs].forEach((provName, idx) => {
          const reg = resolveRegionByLabel(provName)
          const wId = txt(reg?.WILAYAH_ID)
          const displayProv = toTitleCase(txt(reg?.NAMA_WILAYAH) || provName)
          aoa.push([
            idx + 1,
            displayProv,
            getSubsidiVal(wId, ureaId, 'REALISASI'),
            getSubsidiVal(wId, ureaId, 'ALOKASI'),
            getSubsidiVal(wId, npkId, 'REALISASI'),
            getSubsidiVal(wId, npkId, 'ALOKASI'),
          ])
        })

      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
        { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
        { s: { r: 0, c: 2 }, e: { r: 0, c: 3 } },
        { s: { r: 0, c: 4 }, e: { r: 0, c: 5 } },
      ]
      ws['!cols'] = [{ wch: 5 }, { wch: 22 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }]
      ws['!views'] = [{ state: 'frozen', ySplit: 2 }]
      XLSX.utils.book_append_sheet(wb, ws, targetPeriod)

      const guideAoa: (string | number)[][] = [
        ['PANDUAN FORM CLOSING SUBSIDI - APP BISA V2'],
        [''],
        ['1. Periode di Nama Sheet', `Nama sheet menunjukkan periode YYYY-MM (saat ini: ${targetPeriod}). Ubah nama sheet (atau tambah sheet baru) untuk periode lain.`],
        ['2. Kolom Realisasi & Alokasi', 'Kolom Urea/NPK di bawah grup masing-masing adalah Realisasi, sedangkan kolom Alokasi adalah pagu Alokasi.'],
        ['3. Sel Kosong & Tanda Strip (-)', 'Biarkan kosong atau isi "-" untuk sel yang tidak ada datanya; sel kosong tidak menimpa data lama.'],
        ['4. Aturan Angka', 'Gunakan format Number murni (tanpa satuan ton). Desimal titik (.) maupun koma (,) didukung penuh.'],
      ]
      const guideWs = XLSX.utils.aoa_to_sheet(guideAoa)
      guideWs['!cols'] = [{ wch: 34 }, { wch: 95 }]
      XLSX.utils.book_append_sheet(wb, guideWs, 'Panduan')

      XLSX.writeFile(wb, `template-closing-subsidi-${targetPeriod}.xlsx`)
      return
    } else if (activeTab === 'Non Subsidi') {
      const targetPeriod = /^\d{4}-\d{2}$/.test(periode)
        ? periode
        : `${targetYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
      const findProdId = (kw: string[], fallbackId: string) =>
        txt(
          products.find((pr) => kw.some((k) => txt(pr.NAMA_PRODUK).toUpperCase().includes(k)))?.PRODUK_ID,
        ) || fallbackId
      const ureaId = findProdId(['UREA'], 'PRD001')
      const npkId = findProdId(['NPK'], 'PRD002')
      const nh3Id = findProdId(['AMON', 'NH3'], 'PRD003')

      const getRitelVal = (wId: string, pId: string, jenis: 'REALISASI' | 'ALOKASI'): string | number => {
        if (!wId) return ''
        const ex = rowsByTab.Penjualan.find(
          (r) =>
            txt(r.PERIODE) === targetPeriod &&
            txt(r.SEKTOR_ID) === 'SEC002' &&
            txt(r.WILAYAH_ID) === wId &&
            txt(r.PRODUK_ID) === pId &&
            txt(r.JENIS_DATA).toUpperCase() === jenis,
        )
        return ex ? prefillCell(ex.TONASE) : ''
      }
      const getKorpVal = (pasar: string, pId: string, jenis: 'REALISASI' | 'ALOKASI'): string | number => {
        const ex = rowsByTab.Korporasi.find(
          (r) =>
            txt(r.PERIODE) === targetPeriod &&
            txt(r.PASAR).toUpperCase() === pasar.toUpperCase() &&
            txt(r.PRODUK_ID) === pId &&
            txt(r.JENIS_DATA).toUpperCase() === jenis,
        )
        return ex ? prefillCell(ex.TONASE) : ''
      }

      const aoa: (string | number)[][] = [
        ['No', 'Wilayah', 'Sektor', 'Urea', '', 'NPK', '', 'NH3', ''],
        ['', '', '', 'Realisasi', 'RKAP', 'Realisasi', 'RKAP', 'Realisasi', 'RKAP'],
      ]

      let rowNo = 1
      CLOSING_RITEL_REGIONS.forEach((item) => {
        const reg = resolveRegionByLabel(item.label)
        const wId = txt(reg?.WILAYAH_ID)
        const displayProv = toTitleCase(txt(reg?.NAMA_WILAYAH) || item.fullName)
        const noNpk = item.label === 'Bali' || item.label === 'NTB'
        aoa.push([
          rowNo++,
          displayProv,
          'Ritel',
          getRitelVal(wId, ureaId, 'REALISASI'),
          getRitelVal(wId, ureaId, 'ALOKASI'),
          noNpk ? '' : getRitelVal(wId, npkId, 'REALISASI'),
          noNpk ? '' : getRitelVal(wId, npkId, 'ALOKASI'),
          '',
          '',
        ])
      })

      const korpFromData = rowsByTab.Korporasi.filter((r) => !refYear || txt(r.PERIODE).startsWith(refYear))
        .map((r) => txt(r.PASAR).toUpperCase())
        .filter(Boolean)
      const baseMarkets = ['Dalam Negeri', 'Ekspor']
      const extraMarkets = [...new Set([...korpFromData, ...customKorporasiPasar])]
        .filter((m) => m !== 'DALAM NEGERI' && m !== 'EKSPOR')
        .sort((a, b) => a.localeCompare(b, 'id'))
        ;[...baseMarkets, ...extraMarkets].forEach((pasarLabel) => {
          const isEkspor = pasarLabel.toUpperCase() === 'EKSPOR'
          aoa.push([
            rowNo++,
            toTitleCase(pasarLabel),
            'Korporasi',
            getKorpVal(pasarLabel, ureaId, 'REALISASI'),
            getKorpVal(pasarLabel, ureaId, 'ALOKASI'),
            isEkspor ? '' : getKorpVal(pasarLabel, npkId, 'REALISASI'),
            isEkspor ? '' : getKorpVal(pasarLabel, npkId, 'ALOKASI'),
            getKorpVal(pasarLabel, nh3Id, 'REALISASI'),
            getKorpVal(pasarLabel, nh3Id, 'ALOKASI'),
          ])
        })

      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
        { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
        { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
        { s: { r: 0, c: 3 }, e: { r: 0, c: 4 } },
        { s: { r: 0, c: 5 }, e: { r: 0, c: 6 } },
        { s: { r: 0, c: 7 }, e: { r: 0, c: 8 } },
      ]
      ws['!cols'] = [
        { wch: 5 },
        { wch: 24 },
        { wch: 12 },
        { wch: 13 },
        { wch: 13 },
        { wch: 13 },
        { wch: 13 },
        { wch: 13 },
        { wch: 13 },
      ]
      ws['!views'] = [{ state: 'frozen', ySplit: 2 }]
      XLSX.utils.book_append_sheet(wb, ws, targetPeriod)

      const guideAoa: (string | number)[][] = [
        ['PANDUAN FORM CLOSING NON SUBSIDI (RITEL & KORPORASI) - APP BISA V2'],
        [''],
        ['1. Periode di Nama Sheet', `Nama sheet menunjukkan periode YYYY-MM (saat ini: ${targetPeriod}). Ubah nama sheet (atau tambah sheet baru) untuk periode lain.`],
        ['2. Satu Form untuk Ritel & Korporasi', 'Baris Ritel otomatis masuk ke data Penjualan (Ritel) dan baris Korporasi otomatis masuk ke data Korporasi.'],
        ['3. Sel Kosong & Tanda Strip (-)', 'Biarkan kosong atau isi "-" untuk sel yang tidak ada datanya; sel kosong tidak menimpa data lama.'],
        ['4. Aturan Angka', 'Gunakan format Number murni (tanpa satuan ton). Desimal titik (.) maupun koma (,) didukung penuh.'],
      ]
      const guideWs = XLSX.utils.aoa_to_sheet(guideAoa)
      guideWs['!cols'] = [{ wch: 34 }, { wch: 95 }]
      XLSX.utils.book_append_sheet(wb, guideWs, 'Panduan')

      XLSX.writeFile(wb, `template-closing-non-subsidi-${targetPeriod}.xlsx`)
      return
    } else if (dataTab === 'Penjualan') {
      const buildSalesSheet = (sheetName: string, jenis: 'REALISASI' | 'ALOKASI') => {
        const aoa: (string | number)[][] = [['TAHUN', 'SEKTOR', 'PRODUK', 'PROVINSI', ...EXCEL_MONTHS]]
        targetSectors.forEach((sec) => {
          const secId = txt(sec.SEKTOR_ID)
          const secLabel = txt(sec.NAMA_SEKTOR) || secId
          getProductsForSector(secId).forEach((prod) => {
            const pId = txt(prod.PRODUK_ID)
            const pLabel = txt(prod.NAMA_PRODUK) || pId
            getRegionsForScope('Penjualan', secId, pId).forEach((prov) => {
              const wId = regionIdByName.get(prov.toUpperCase()) || ''
              const months = EXCEL_MONTHS.map((_, mIdx) => {
                const per = `${targetYear}-${String(mIdx + 1).padStart(2, '0')}`
                const ex = rowsByTab.Penjualan.find(
                  (r) =>
                    txt(r.PERIODE) === per &&
                    txt(r.SEKTOR_ID) === secId &&
                    txt(r.PRODUK_ID) === pId &&
                    txt(r.WILAYAH_ID) === wId &&
                    txt(r.JENIS_DATA).toUpperCase() === jenis,
                )
                return ex ? prefillCell(ex.TONASE) : ''
              })
              aoa.push([targetYear, secLabel, pLabel, prov, ...months])
            })
          })
        })
        const ws = XLSX.utils.aoa_to_sheet(aoa)
        ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 12 }, { wch: 24 }, ...EXCEL_MONTHS.map(() => ({ wch: 11 }))]
        decorateSheet(ws, 16, aoa.length)
        XLSX.utils.book_append_sheet(wb, ws, sheetName)
      }
      const isRitelOnlyTemplate =
        targetSectors.length > 0 &&
        targetSectors.every((sec) => txt(sec.NAMA_SEKTOR).toUpperCase().includes('RITEL') || txt(sec.SEKTOR_ID) === 'SEC002')
      buildSalesSheet('Realisasi', 'REALISASI')
      buildSalesSheet(isRitelOnlyTemplate ? 'RKAP' : 'Alokasi', 'ALOKASI')
    } else if (activeTab === 'Stok') {
      const buildStockSheet = (sheetName: string, onlySafety: boolean, jenis: 'AKTUAL' | 'SAFETY') => {
        const aoa: (string | number)[][] = [['TAHUN', 'SEKTOR', 'PRODUK', 'PROVINSI', ...EXCEL_MONTHS]]
        targetSectors.forEach((sec) => {
          const secId = txt(sec.SEKTOR_ID)
          if (onlySafety && !sectorHasSafety(secId)) return
          const secLabel = txt(sec.NAMA_SEKTOR) || secId
          getProductsForSector(secId).forEach((prod) => {
            const pId = txt(prod.PRODUK_ID)
            const pLabel = txt(prod.NAMA_PRODUK) || pId
            getRegionsForScope('Stok', secId, pId).forEach((prov) => {
              const wId = regionIdByName.get(prov.toUpperCase()) || ''
              const months = EXCEL_MONTHS.map((_, mIdx) => {
                const per = `${targetYear}-${String(mIdx + 1).padStart(2, '0')}`
                const ex = rowsByTab.Stok.find(
                  (r) =>
                    txt(r.PERIODE) === per &&
                    txt(r.SEKTOR_ID) === secId &&
                    txt(r.PRODUK_ID) === pId &&
                    txt(r.WILAYAH_ID) === wId &&
                    txt(r.JENIS_STOK).toUpperCase() === jenis,
                )
                return ex ? prefillCell(ex.TONASE) : ''
              })
              aoa.push([targetYear, secLabel, pLabel, prov, ...months])
            })
          })
        })
        const ws = XLSX.utils.aoa_to_sheet(aoa)
        ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 12 }, { wch: 24 }, ...EXCEL_MONTHS.map(() => ({ wch: 11 }))]
        decorateSheet(ws, 16, aoa.length)
        XLSX.utils.book_append_sheet(wb, ws, sheetName)
      }
      buildStockSheet('Aktual', false, 'AKTUAL')
      if (targetSectors.some((s) => sectorHasSafety(txt(s.SEKTOR_ID)))) {
        buildStockSheet('Safety', true, 'SAFETY')
      }

    } else if (activeTab === 'Distribusi') {
      const buildDistSheet = (sheetName: string, trans: 'TRUK' | 'KAPAL') => {
        const aoa: (string | number)[][] = [['TAHUN', 'SEKTOR', 'PRODUK', 'KEMASAN', 'PROVINSI', ...EXCEL_MONTHS]]
        targetSectors.forEach((sec) => {
          const secId = txt(sec.SEKTOR_ID)
          const secLabel = txt(sec.NAMA_SEKTOR) || secId
          getProductsForSector(secId).forEach((prod) => {
            const pId = txt(prod.PRODUK_ID)
            const pLabel = txt(prod.NAMA_PRODUK) || pId
            const distProvs = getRegionsForScope('Distribusi', secId, pId)
              ;['INBAG', 'CURAH'].forEach((kemOpt) => {
                distProvs.forEach((prov) => {
                  const wId = regionIdByName.get(prov.toUpperCase()) || ''
                  const months = EXCEL_MONTHS.map((_, mIdx) => {
                    const per = `${targetYear}-${String(mIdx + 1).padStart(2, '0')}`
                    const ex = rowsByTab.Distribusi.find(
                      (r) =>
                        txt(r.PERIODE) === per &&
                        txt(r.SEKTOR_ID) === secId &&
                        txt(r.PRODUK_ID) === pId &&
                        txt(r.WILAYAH_ID) === wId &&
                        txt(r.TRANSPORTASI).toUpperCase() === trans &&
                        (txt(r.KEMASAN).toUpperCase() === 'CURAH' ? 'CURAH' : 'INBAG') === kemOpt,
                    )
                    return ex ? prefillCell(ex.TONASE) : ''
                  })
                  aoa.push([targetYear, secLabel, pLabel, kemOpt, prov, ...months])
                })
              })
          })
        })
        const ws = XLSX.utils.aoa_to_sheet(aoa)
        ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 24 }, ...EXCEL_MONTHS.map(() => ({ wch: 11 }))]
        decorateSheet(ws, 17, aoa.length)
        XLSX.utils.book_append_sheet(wb, ws, sheetName)
      }
      buildDistSheet('Truk', 'TRUK')
      buildDistSheet('Kapal', 'KAPAL')
    } else {
      const aoa: (string | number)[][] = [['TAHUN', 'PRODUK', 'WILAYAH_PASAR', ...EXCEL_MONTHS]]
      hargaGlobalProductOptions.forEach((hp) => {
        const fromData = rowsByTab['Harga Global']
          .filter((r) => (!refYear || txt(r.PERIODE).startsWith(refYear)) && txt(r.PRODUK).toUpperCase() === hp.toUpperCase())
          .map((r) => txt(r.WILAYAH_PASAR).toUpperCase())
          .filter(Boolean)
        const markets = [...new Set([...fromData, ...customHargaPasar])]
        markets
          .sort((a, b) => a.localeCompare(b, 'id'))
          .forEach((pasar) => {
            const months = EXCEL_MONTHS.map((_, mIdx) => {
              const per = `${targetYear}-${String(mIdx + 1).padStart(2, '0')}`
              const ex = rowsByTab['Harga Global'].find(
                (r) =>
                  txt(r.PERIODE) === per &&
                  txt(r.PRODUK).toUpperCase() === hp.toUpperCase() &&
                  txt(r.WILAYAH_PASAR).toUpperCase() === pasar.toUpperCase(),
              )
              return ex ? prefillCell(ex.HARGA) : ''
            })
            aoa.push([targetYear, hp, pasar, ...months])
          })
      })
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 22 }, ...EXCEL_MONTHS.map(() => ({ wch: 11 }))]
      decorateSheet(ws, 15, aoa.length)
      XLSX.utils.book_append_sheet(wb, ws, 'Harga Global')
    }

    const guideAoa: (string | number)[][] = [
      ['PANDUAN PENGISIAN TEMPLATE EXCEL - APP BISA V2'],
      [''],
      ['1. Data Existing Otomatis Terisi', `Sel bulan untuk tahun ${targetYear} yang sudah ada di database otomatis terisi. Cukup isi bulan yang kosong atau ubah angka yang ingin direvisi.`],
      ['2. Jangan Ubah Nama Sheet & Header', 'Biarkan nama sheet (misalnya Realisasi, Alokasi, Truk, Kapal) dan baris judul kolom tetap seperti aslinya.'],
      ['3. Aturan Angka (Titik & Koma)', 'Isi sel sebagai format Number murni tanpa satuan "ton" dan tanpa mengetik pemisah ribuan secara manual.'],
      ['   - Format Number Excel', 'Aman 100% baik regional Indonesia (4.631,06) maupun Inggris (4,631.06) selama tipe sel di Excel adalah Number.'],
      ['   - Hindari Format Text', 'Jangan mengetik/paste pemisah ribuan sebagai Text tanpa desimal seperti "1.500" atau "1,500" karena dapat terbaca 1.5. Untuk desimal aman, ketik angka polos misal 4631.06.'],
      ['4. Sel Kosong', 'Biarkan kosong (atau "-") untuk bulan yang belum ada datanya; sel kosong tidak akan menimpa data yang sudah tersimpan.'],
      ['5. Huruf Besar / Kecil & Bulan', 'Penulisan Sektor, Produk, Kemasan (INBAG/CURAH), dan Provinsi bebas huruf kecil/kapital selama ejaannya sesuai Master. Header bulan mendukung format Indonesia (MEI/AGU/OKT/DES) maupun Inggris (MAY/AUG/OCT/DEC).'],
    ]
    const guideWs = XLSX.utils.aoa_to_sheet(guideAoa)
    guideWs['!cols'] = [{ wch: 34 }, { wch: 95 }]
    XLSX.utils.book_append_sheet(wb, guideWs, 'Panduan')

    const slug = activeTab.toLowerCase().replace(/\s+/g, '-')
    XLSX.writeFile(wb, `template-${slug}-${targetYear}.xlsx`)
  }

  async function handleUploadExcel(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError('')
    setSuccess('')
    setExcelPreview(null)

    if (dataTab === 'Re-Rayon') return

    try {
      const buf = await file.arrayBuffer()
      const wb = XLSX.read(buf, { type: 'array' })
      if (wb.SheetNames.length === 0) throw new Error('File Excel kosong.')

      const targetYear = /^\d{4}$/.test(periode.slice(0, 4)) ? periode.slice(0, 4) : String(new Date().getFullYear())
      const sheet = getTargetSheetName()
      const existingRows = rowsByTab[dataTab]
      const items: DataRecord[] = []
      const skippedUnknown: string[] = []

      const parseExcelCell = (v: unknown): number | null => {
        if (v === '' || v === null || v === undefined) return null
        if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null
        const s = txt(v)
        if (!s || s === '-') return null
        const parsed = num(s)
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
      }

      if (dataTab === 'Lini 1') {
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' })
        if (rawRows.length < 2) throw new Error('File Excel tidak memiliki baris data.')
        const headers = (rawRows[0] ?? []).map((h) => txt(h).toUpperCase())
        const idxPer = headers.indexOf('PERIODE')
        const idxPrd = headers.indexOf('PRODUK')
        const idxProd = headers.indexOf('PRODUKSI')
        const idxCur = headers.indexOf('CURAH')
        const idxSub = headers.indexOf('SUBSIDI')
        const idxNon = headers.indexOf('NON_SUBSIDI')
        if (idxPer < 0 || idxPrd < 0 || idxProd < 0) {
          throw new Error('Upload ditolak: Format file tidak sesuai untuk input Lini 1. Wajib memiliki kolom PERIODE, PRODUK, dan PRODUKSI.')
        }

        for (let r = 1; r < rawRows.length; r++) {
          const row = rawRows[r] ?? []
          const per = txt(row[idxPer])
          const prdLabel = txt(row[idxPrd]).toUpperCase()
          if (!per || !prdLabel) continue
          const matchedProd = products.find(
            (p) => txt(p.NAMA_PRODUK).toUpperCase() === prdLabel || txt(p.PRODUK_ID).toUpperCase() === prdLabel,
          )
          if (!matchedProd) {
            if (!skippedUnknown.includes(prdLabel)) skippedUnknown.push(prdLabel)
            continue
          }
          const vProd = idxProd >= 0 ? parseExcelCell(row[idxProd]) : null
          const vCur = idxCur >= 0 ? parseExcelCell(row[idxCur]) : null
          const vSub = idxSub >= 0 ? parseExcelCell(row[idxSub]) : null
          const vNon = idxNon >= 0 ? parseExcelCell(row[idxNon]) : null
          if (vProd === null && vCur === null && vSub === null && vNon === null) continue

          const pId = txt(matchedProd.PRODUK_ID)
          const existing = existingRows.find((ex) => txt(ex.PERIODE) === per && txt(ex.PRODUK_ID) === pId)
          items.push({
            ...(existing?.RECORD_ID ? { RECORD_ID: txt(existing.RECORD_ID) } : {}),
            PERIODE: per,
            PRODUK_ID: pId,
            PRODUKSI: vProd ?? num(existing?.PRODUKSI),
            CURAH: vCur ?? num(existing?.CURAH),
            SUBSIDI: vSub ?? num(existing?.SUBSIDI),
            NON_SUBSIDI: vNon ?? num(existing?.NON_SUBSIDI),
          })
        }
      } else {
        let foundAnyMonthHeader = false
        let foundClosingForm = false
        let foundSubsidiForm = false
        const subsidiClosingItems: DataRecord[] = []
        const ritelClosingItems: DataRecord[] = []
        const korpClosingItems: DataRecord[] = []

        const parsePeriodToken = (v: unknown): string => {
          if (typeof v === 'number' && Number.isFinite(v) && v > 20000) {
            const d = XLSX.SSF.parse_date_code(v)
            if (d && d.y && d.m) return `${d.y}-${String(d.m).padStart(2, '0')}`
          }
          const s = txt(v).replace('/', '-')
          const m = s.match(/\b(20\d{2})-(0?[1-9]|1[0-2])\b/)
          if (m) return `${m[1]}-${m[2].padStart(2, '0')}`
          return ''
        }

        const monthAliases: string[][] = [
          ['JAN'],
          ['FEB'],
          ['MAR'],
          ['APR'],
          ['MEI', 'MAY'],
          ['JUN'],
          ['JUL'],
          ['AGU', 'AUG'],
          ['SEP'],
          ['OKT', 'OCT'],
          ['NOV'],
          ['DES', 'DEC'],
        ]
        wb.SheetNames.forEach((tabSheetName) => {
          if (tabSheetName.trim().toUpperCase() === 'PANDUAN') return
          const ws = wb.Sheets[tabSheetName]
          const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' })
          if (rawRows.length < 2) return

          // Deteksi Form Closing Subsidi (header 2 baris: Provinsi, Urea/NPK -> Urea/NPK & Alokasi)
          let subsidiHdrIdx = -1
          for (let r = 0; r < Math.min(6, rawRows.length - 1); r++) {
            const rowUp = (rawRows[r] ?? []).map((c) => txt(c).toUpperCase())
            const nextUp = (rawRows[r + 1] ?? []).map((c) => txt(c).toUpperCase())
            if (
              rowUp.includes('PROVINSI') &&
              !rowUp.includes('SEKTOR') &&
              !rowUp.includes('JAN') &&
              nextUp.includes('ALOKASI')
            ) {
              subsidiHdrIdx = r
              break
            }
          }

          if (subsidiHdrIdx >= 0) {
            if (activeTab !== 'Subsidi') {
              throw new Error(
                'Upload ditolak: File Form Closing Subsidi hanya bisa diunggah di tab Subsidi.',
              )
            }
            foundSubsidiForm = true
            const hdrRow = (rawRows[subsidiHdrIdx] ?? []).map((c) => txt(c).toUpperCase())
            const subRow = (rawRows[subsidiHdrIdx + 1] ?? []).map((c) => txt(c).toUpperCase())
            const idxProv = hdrRow.indexOf('PROVINSI')

            let detectedPeriod = parsePeriodToken(tabSheetName)
            if (!detectedPeriod) {
              for (let r = 0; r <= subsidiHdrIdx && !detectedPeriod; r++) {
                for (const cell of rawRows[r] ?? []) {
                  const pt = parsePeriodToken(cell)
                  if (pt) {
                    detectedPeriod = pt
                    break
                  }
                }
              }
            }
            const rowPeriod =
              detectedPeriod ||
              (/^\d{4}-\d{2}$/.test(periode) ? periode : `${targetYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)

            const normProd = (s: string) => s.trim().toUpperCase().replace('AMMONIA', 'AMONIA').replace('NH3', 'AMONIA')
            const colMappings: { colIdx: number; produkId: string; jenisData: 'REALISASI' | 'ALOKASI' }[] = []
            let activeProdLabel = ''
            const maxCols = Math.max(hdrRow.length, subRow.length)
            for (let c = 0; c < maxCols; c++) {
              if (c === idxProv || hdrRow[c] === 'NO') continue
              if (hdrRow[c]) activeProdLabel = hdrRow[c]
              const sub = subRow[c]
              if (!sub) continue
              const matchedProd = products.find(
                (pr) =>
                  normProd(txt(pr.NAMA_PRODUK)) === normProd(activeProdLabel) ||
                  txt(pr.PRODUK_ID).toUpperCase() === activeProdLabel,
              )
              if (!matchedProd) continue
              const isAlok = sub === 'ALOKASI' || sub === 'RKAP'
              const isReal =
                sub === 'REALISASI' ||
                normProd(sub) === normProd(activeProdLabel) ||
                normProd(sub) === normProd(txt(matchedProd.NAMA_PRODUK))
              if (isAlok || isReal) {
                colMappings.push({
                  colIdx: c,
                  produkId: txt(matchedProd.PRODUK_ID),
                  jenisData: isAlok ? 'ALOKASI' : 'REALISASI',
                })
              }
            }

            for (let r = subsidiHdrIdx + 2; r < rawRows.length; r++) {
              const row = rawRows[r] ?? []
              const provLabel = txt(row[idxProv])
              if (!provLabel || provLabel.toUpperCase() === 'TOTAL' || provLabel.toUpperCase() === 'JUMLAH') continue
              const reg = resolveRegionByLabel(provLabel)
              if (!reg) {
                if (!skippedUnknown.includes(provLabel)) skippedUnknown.push(provLabel)
                continue
              }
              const wId = txt(reg.WILAYAH_ID)
              colMappings.forEach(({ colIdx, produkId: pId, jenisData: jData }) => {
                const val = parseExcelCell(row[colIdx])
                if (val === null) return
                const ex = rowsByTab.Penjualan.find(
                  (x) =>
                    txt(x.PERIODE) === rowPeriod &&
                    txt(x.SEKTOR_ID) === 'SEC001' &&
                    txt(x.PRODUK_ID) === pId &&
                    txt(x.JENIS_DATA).toUpperCase() === jData &&
                    txt(x.WILAYAH_ID) === wId,
                )
                subsidiClosingItems.push({
                  ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                  PERIODE: rowPeriod,
                  SEKTOR_ID: 'SEC001',
                  PRODUK_ID: pId,
                  WILAYAH_ID: wId,
                  JENIS_DATA: jData,
                  TONASE: val,
                })
              })
            }
            return
          }

          // Deteksi Form Closing Non Subsidi: Ritel & Korporasi (header 2 baris: Wilayah, Sektor, Urea/NPK/NH3 -> Realisasi/RKAP)
          let closingHdrIdx = -1
          for (let r = 0; r < Math.min(6, rawRows.length - 1); r++) {
            const rowUp = (rawRows[r] ?? []).map((c) => txt(c).toUpperCase())
            const nextUp = (rawRows[r + 1] ?? []).map((c) => txt(c).toUpperCase())
            if (
              rowUp.includes('WILAYAH') &&
              rowUp.includes('SEKTOR') &&
              (nextUp.includes('REALISASI') || nextUp.includes('RKAP'))
            ) {
              closingHdrIdx = r
              break
            }
          }

          if (closingHdrIdx >= 0) {
            if (activeTab !== 'Non Subsidi') {
              throw new Error(
                'Upload ditolak: File Form Closing Non Subsidi (Ritel & Korporasi) hanya bisa diunggah di tab Non Subsidi.',
              )
            }
            foundClosingForm = true
            const hdrRow = (rawRows[closingHdrIdx] ?? []).map((c) => txt(c).toUpperCase())
            const subRow = (rawRows[closingHdrIdx + 1] ?? []).map((c) => txt(c).toUpperCase())
            const idxWil = hdrRow.indexOf('WILAYAH')
            const idxSek = hdrRow.indexOf('SEKTOR')

            let detectedPeriod = parsePeriodToken(tabSheetName)
            if (!detectedPeriod) {
              for (let r = 0; r <= closingHdrIdx && !detectedPeriod; r++) {
                for (const cell of rawRows[r] ?? []) {
                  const pt = parsePeriodToken(cell)
                  if (pt) {
                    detectedPeriod = pt
                    break
                  }
                }
              }
            }
            const rowPeriod =
              detectedPeriod ||
              (/^\d{4}-\d{2}$/.test(periode) ? periode : `${targetYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)

            const normProd = (s: string) => s.trim().toUpperCase().replace('AMMONIA', 'AMONIA').replace('NH3', 'AMONIA')
            const colMappings: { colIdx: number; produkId: string; jenisData: 'REALISASI' | 'ALOKASI' }[] = []
            let activeProdLabel = ''
            const maxCols = Math.max(hdrRow.length, subRow.length)
            for (let c = 0; c < maxCols; c++) {
              if (c === idxWil || c === idxSek || hdrRow[c] === 'NO') continue
              if (hdrRow[c]) activeProdLabel = hdrRow[c]
              const sub = subRow[c]
              if (sub === 'REALISASI' || sub === 'RKAP' || sub === 'ALOKASI') {
                const matchedProd = products.find(
                  (pr) =>
                    normProd(txt(pr.NAMA_PRODUK)) === normProd(activeProdLabel) ||
                    txt(pr.PRODUK_ID).toUpperCase() === activeProdLabel,
                )
                if (matchedProd) {
                  colMappings.push({
                    colIdx: c,
                    produkId: txt(matchedProd.PRODUK_ID),
                    jenisData: sub === 'REALISASI' ? 'REALISASI' : 'ALOKASI',
                  })
                }
              }
            }

            for (let r = closingHdrIdx + 2; r < rawRows.length; r++) {
              const row = rawRows[r] ?? []
              const wilLabel = txt(row[idxWil])
              const sekLabel = txt(row[idxSek]).toUpperCase()
              if (!wilLabel || wilLabel.toUpperCase() === 'TOTAL' || wilLabel.toUpperCase() === 'JUMLAH') continue
              if (!sekLabel) continue

              if (sekLabel.includes('RITEL')) {
                const reg = resolveRegionByLabel(wilLabel)
                if (!reg) {
                  if (!skippedUnknown.includes(wilLabel)) skippedUnknown.push(wilLabel)
                  continue
                }
                const wId = txt(reg.WILAYAH_ID)
                colMappings.forEach(({ colIdx, produkId: pId, jenisData: jData }) => {
                  const val = parseExcelCell(row[colIdx])
                  if (val === null) return
                  const ex = rowsByTab.Penjualan.find(
                    (x) =>
                      txt(x.PERIODE) === rowPeriod &&
                      txt(x.SEKTOR_ID) === 'SEC002' &&
                      txt(x.PRODUK_ID) === pId &&
                      txt(x.JENIS_DATA).toUpperCase() === jData &&
                      txt(x.WILAYAH_ID) === wId,
                  )
                  ritelClosingItems.push({
                    ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                    PERIODE: rowPeriod,
                    SEKTOR_ID: 'SEC002',
                    PRODUK_ID: pId,
                    WILAYAH_ID: wId,
                    JENIS_DATA: jData,
                    TONASE: val,
                  })
                })
              } else if (sekLabel.includes('KORPORASI')) {
                const pasarKey = wilLabel.toUpperCase()
                colMappings.forEach(({ colIdx, produkId: pId, jenisData: jData }) => {
                  const val = parseExcelCell(row[colIdx])
                  if (val === null) return
                  const ex = rowsByTab.Korporasi.find(
                    (x) =>
                      txt(x.PERIODE) === rowPeriod &&
                      txt(x.PRODUK_ID) === pId &&
                      txt(x.JENIS_DATA).toUpperCase() === jData &&
                      txt(x.PASAR).toUpperCase() === pasarKey,
                  )
                  korpClosingItems.push({
                    ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                    PERIODE: rowPeriod,
                    SEKTOR_ID: 'SEC003',
                    PASAR: pasarKey,
                    PRODUK_ID: pId,
                    JENIS_DATA: jData,
                    TONASE: val,
                  })
                })
              }
            }
            return
          }

          const headers = (rawRows[0] ?? []).map((h) => txt(h).toUpperCase())
          const monthCols = monthAliases.map((aliases) => headers.findIndex((h) => aliases.includes(h)))
          if (monthCols.every((c) => c < 0)) return

          const upperTabCheck = tabSheetName.trim().toUpperCase()
          const hasProv = headers.includes('PROVINSI')
          const hasPasar = headers.includes('PASAR')
          const hasWilPasar = headers.includes('WILAYAH_PASAR')
          const hasKemasan = headers.includes('KEMASAN')

          if (dataTab === 'Penjualan') {
            if (!hasProv || hasPasar || hasWilPasar || hasKemasan || upperTabCheck.includes('AKTUAL') || upperTabCheck.includes('SAFETY') || upperTabCheck.includes('TRUK') || upperTabCheck.includes('KAPAL')) {
              throw new Error('Upload ditolak: Format file tidak sesuai untuk input Penjualan. Gunakan template resmi Penjualan (sheet Realisasi / Alokasi / RKAP dengan kolom PROVINSI).')
            }
          } else if (dataTab === 'Stok') {
            if (!hasProv || hasPasar || hasWilPasar || hasKemasan || upperTabCheck.includes('REALISASI') || upperTabCheck.includes('ALOKASI') || upperTabCheck.includes('RKAP') || upperTabCheck.includes('TRUK') || upperTabCheck.includes('KAPAL')) {
              throw new Error('Upload ditolak: Format file tidak sesuai untuk input Stok. Gunakan template resmi Stok (sheet Aktual / Safety dengan kolom PROVINSI).')
            }
          } else if (dataTab === 'Korporasi') {
            if (!hasPasar || hasProv || hasWilPasar || hasKemasan || upperTabCheck.includes('AKTUAL') || upperTabCheck.includes('SAFETY') || upperTabCheck.includes('TRUK') || upperTabCheck.includes('KAPAL')) {
              throw new Error('Upload ditolak: Format file tidak sesuai untuk input Korporasi. Gunakan template resmi Korporasi (sheet Realisasi / RKAP dengan kolom PASAR).')
            }
          } else if (dataTab === 'Distribusi') {
            if (!hasProv || hasPasar || hasWilPasar || upperTabCheck.includes('REALISASI') || upperTabCheck.includes('ALOKASI') || upperTabCheck.includes('RKAP') || upperTabCheck.includes('AKTUAL') || upperTabCheck.includes('SAFETY')) {
              throw new Error('Upload ditolak: Format file tidak sesuai untuk input Distribusi. Gunakan template resmi Distribusi (sheet Truk / Kapal dengan kolom PROVINSI).')
            }
          } else if (dataTab === 'Harga Global') {
            if (!hasWilPasar || hasProv || hasPasar || hasKemasan || upperTabCheck.includes('REALISASI') || upperTabCheck.includes('ALOKASI') || upperTabCheck.includes('RKAP') || upperTabCheck.includes('AKTUAL') || upperTabCheck.includes('SAFETY') || upperTabCheck.includes('TRUK') || upperTabCheck.includes('KAPAL')) {
              throw new Error('Upload ditolak: Format file tidak sesuai untuk input Harga Global. Gunakan template resmi Harga Global (kolom WILAYAH_PASAR).')
            }
          }

          foundAnyMonthHeader = true

          const upperTab = tabSheetName.trim().toUpperCase()
          const sheetJenisData =
            upperTab.includes('ALOKASI') || upperTab.includes('RKAP') ? 'ALOKASI' : upperTab.includes('REALISASI') ? 'REALISASI' : jenisData
          const sheetJenisStok =
            upperTab.includes('SAFETY') ? 'SAFETY' : upperTab.includes('AKTUAL') ? 'AKTUAL' : jenisStok
          const sheetTrans =
            upperTab.includes('KAPAL') ? 'KAPAL' : upperTab.includes('TRUK') ? 'TRUK' : transportasi

          const idxYear = headers.indexOf('TAHUN')
          const idxSektor = headers.indexOf('SEKTOR')
          const idxProduk = headers.indexOf('PRODUK')
          const idxKemasan = headers.indexOf('KEMASAN')
          const idxEntityHeader = headers.findIndex((h) => ['PROVINSI', 'PASAR', 'WILAYAH_PASAR', 'WILAYAH'].includes(h))
          const idxLabel = idxEntityHeader >= 0 ? idxEntityHeader : idxYear === 0 ? 1 : 0
          const normProd = (s: string) => s.trim().toUpperCase().replace('AMMONIA', 'AMONIA')

          for (let r = 1; r < rawRows.length; r++) {
            const row = rawRows[r] ?? []
            const rawYr = idxYear >= 0 ? txt(row[idxYear]) : ''
            const rowYear = /^\d{4}$/.test(rawYr) ? rawYr : targetYear
            const label = txt(row[idxLabel])
            if (!label || label.toUpperCase() === 'TOTAL') continue

            let rowSektorId = effectiveSektorId
            if (idxSektor >= 0 && txt(row[idxSektor])) {
              const sRaw = txt(row[idxSektor]).toUpperCase()
              const sec = sectors.find(
                (s) => txt(s.NAMA_SEKTOR).toUpperCase() === sRaw || txt(s.SEKTOR_ID).toUpperCase() === sRaw,
              )
              if (!sec) {
                if (!skippedUnknown.includes(txt(row[idxSektor]))) skippedUnknown.push(txt(row[idxSektor]))
                continue
              }
              rowSektorId = txt(sec.SEKTOR_ID)
            }

            let rowProdukId = produkId
            let rowHargaProduk = hargaProduk
            if (idxProduk >= 0 && txt(row[idxProduk])) {
              const pRaw = txt(row[idxProduk])
              if (dataTab === 'Harga Global') {
                rowHargaProduk = pRaw.toUpperCase()
              } else {
                const prd = products.find(
                  (p) => normProd(txt(p.NAMA_PRODUK)) === normProd(pRaw) || txt(p.PRODUK_ID).toUpperCase() === pRaw.toUpperCase(),
                )
                if (!prd) {
                  if (!skippedUnknown.includes(pRaw)) skippedUnknown.push(pRaw)
                  continue
                }
                rowProdukId = txt(prd.PRODUK_ID)
              }
            }

            const rawKem = idxKemasan >= 0 && txt(row[idxKemasan]) ? txt(row[idxKemasan]).toUpperCase() : kemasan
            const rowKemasan = rawKem === 'KANTONG' ? 'INBAG' : rawKem
            const rowHasSafety =
              rowSektorId === 'SEC001' ||
              rowsByTab.Stok.some(
                (x) => txt(x.SEKTOR_ID) === rowSektorId && txt(x.JENIS_STOK).toUpperCase() === 'SAFETY',
              )

            let entityKey = label.toUpperCase()
            if (dataTab === 'Penjualan' || dataTab === 'Stok' || dataTab === 'Distribusi') {
              const reg = regions.find(
                (rg) =>
                  txt(rg.NAMA_WILAYAH).toUpperCase() === label.toUpperCase() ||
                  txt(rg.WILAYAH_ID).toUpperCase() === label.toUpperCase(),
              )
              if (!reg) {
                if (!skippedUnknown.includes(label)) skippedUnknown.push(label)
                continue
              }
              entityKey = txt(reg.WILAYAH_ID)
            }

            monthCols.forEach((colIdx, mIdx) => {
              if (colIdx < 0) return
              const val = parseExcelCell(row[colIdx])
              if (val === null) return
              const per = `${rowYear}-${String(mIdx + 1).padStart(2, '0')}`

              if (dataTab === 'Penjualan') {
                const ex = existingRows.find(
                  (x) =>
                    txt(x.PERIODE) === per &&
                    txt(x.SEKTOR_ID) === rowSektorId &&
                    txt(x.PRODUK_ID) === rowProdukId &&
                    txt(x.JENIS_DATA).toUpperCase() === sheetJenisData &&
                    txt(x.WILAYAH_ID) === entityKey,
                )
                items.push({
                  ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                  PERIODE: per,
                  SEKTOR_ID: rowSektorId,
                  PRODUK_ID: rowProdukId,
                  WILAYAH_ID: entityKey,
                  JENIS_DATA: sheetJenisData,
                  TONASE: val,
                })
              } else if (dataTab === 'Stok') {
                if (sheetJenisStok === 'SAFETY' && !rowHasSafety) return
                const ex = existingRows.find(
                  (x) =>
                    txt(x.PERIODE) === per &&
                    txt(x.SEKTOR_ID) === rowSektorId &&
                    txt(x.PRODUK_ID) === rowProdukId &&
                    txt(x.JENIS_STOK).toUpperCase() === sheetJenisStok &&
                    txt(x.WILAYAH_ID) === entityKey,
                )
                items.push({
                  ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                  PERIODE: per,
                  SEKTOR_ID: rowSektorId,
                  PRODUK_ID: rowProdukId,
                  WILAYAH_ID: entityKey,
                  JENIS_STOK: sheetJenisStok,
                  TONASE: val,
                })
              } else if (dataTab === 'Korporasi') {
                const ex = existingRows.find(
                  (x) =>
                    txt(x.PERIODE) === per &&
                    txt(x.PRODUK_ID) === rowProdukId &&
                    txt(x.JENIS_DATA).toUpperCase() === sheetJenisData &&
                    txt(x.PASAR).toUpperCase() === entityKey,
                )
                items.push({
                  ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                  PERIODE: per,
                  SEKTOR_ID: 'SEC003',
                  PASAR: entityKey,
                  PRODUK_ID: rowProdukId,
                  JENIS_DATA: sheetJenisData,
                  TONASE: val,
                })
              } else if (dataTab === 'Distribusi') {
                const ex = existingRows.find(
                  (x) =>
                    txt(x.PERIODE) === per &&
                    txt(x.SEKTOR_ID) === rowSektorId &&
                    txt(x.PRODUK_ID) === rowProdukId &&
                    txt(x.KEMASAN).toUpperCase() === rowKemasan &&
                    txt(x.TRANSPORTASI).toUpperCase() === sheetTrans &&
                    txt(x.WILAYAH_ID) === entityKey,
                )
                items.push({
                  ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                  PERIODE: per,
                  WILAYAH_ID: entityKey,
                  SEKTOR_ID: rowSektorId,
                  PRODUK_ID: rowProdukId,
                  KEMASAN: rowKemasan,
                  TRANSPORTASI: sheetTrans,
                  TONASE: val,
                })
              } else if (dataTab === 'Harga Global') {
                const ex = existingRows.find(
                  (x) =>
                    txt(x.PERIODE) === per &&
                    txt(x.PRODUK).toUpperCase() === rowHargaProduk.toUpperCase() &&
                    txt(x.WILAYAH_PASAR).toUpperCase() === entityKey,
                )
                items.push({
                  ...(ex?.RECORD_ID ? { RECORD_ID: txt(ex.RECORD_ID) } : {}),
                  PERIODE: per,
                  PRODUK: rowHargaProduk,
                  WILAYAH_PASAR: entityKey,
                  HARGA: val,
                })
              }
            })
          }
        })

        if (foundSubsidiForm) {
          if (subsidiClosingItems.length === 0) {
            throw new Error('Tidak ada sel angka yang terbaca dari Form Closing Subsidi.')
          }
          const itemPeriods = [...new Set(subsidiClosingItems.map((it) => txt(it.PERIODE)).filter(Boolean))].sort()
          setExcelPreview({
            sheet: 'PENJUALAN',
            year: itemPeriods.length > 0 ? itemPeriods.join(', ') : targetYear,
            items: subsidiClosingItems,
            skippedUnknown,
          })
          return
        }

        if (foundClosingForm) {
          const combined = [...ritelClosingItems, ...korpClosingItems]
          if (combined.length === 0) {
            throw new Error('Tidak ada sel angka yang terbaca dari Form Closing Ritel & Korporasi.')
          }
          const batches: { sheet: 'PENJUALAN' | 'KORPORASI'; items: DataRecord[] }[] = []
          if (ritelClosingItems.length > 0) batches.push({ sheet: 'PENJUALAN', items: ritelClosingItems })
          if (korpClosingItems.length > 0) batches.push({ sheet: 'KORPORASI', items: korpClosingItems })
          const itemPeriods = [...new Set(combined.map((it) => txt(it.PERIODE)).filter(Boolean))].sort()
          setExcelPreview({
            sheet: ritelClosingItems.length > 0 ? 'PENJUALAN' : 'KORPORASI',
            year: itemPeriods.length > 0 ? itemPeriods.join(', ') : targetYear,
            items: combined,
            batches,
            skippedUnknown,
          })
          return
        }

        if (!foundAnyMonthHeader) {
          throw new Error(`Upload ditolak: Format file tidak sesuai untuk input ${activeTab}. Gunakan template Excel resmi ${activeTab}.`)
        }
      }

      if (items.length === 0) {
        throw new Error('Tidak ada sel angka yang terbaca dari file Excel.')
      }

      const itemYears = [...new Set(items.map((it) => txt(it.PERIODE).slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort()
      setExcelPreview({ sheet, year: itemYears.length > 0 ? itemYears.join(', ') : targetYear, items, skippedUnknown })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file Excel.')
    }
  }

  async function handleConfirmExcelSave() {
    if (!excelPreview || excelPreview.items.length === 0) return
    setExcelSaving(true)
    setError('')
    setSuccess('')
    try {
      const chunkSize = 100
      const batchesToSave =
        excelPreview.batches && excelPreview.batches.length > 0
          ? excelPreview.batches
          : [{ sheet: excelPreview.sheet, items: excelPreview.items }]
      for (const batch of batchesToSave) {
        for (let i = 0; i < batch.items.length; i += chunkSize) {
          const chunk = batch.items.slice(i, i + chunkSize)
          const res = await batchSaveClosing(batch.sheet, chunk)
          if (!res.success) throw new Error(res.message || 'Gagal menyimpan data Excel.')
        }
      }
      setSuccess(`${excelPreview.items.length} data dari Excel (tahun ${excelPreview.year}) berhasil disimpan.`)
      setExcelPreview(null)
      await loadAll()
      onRegionTransitionsUpdated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data Excel.')
    } finally {
      setExcelSaving(false)
    }
  }

  async function handleSaveClosing(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!/^\d{4}-\d{2}$/.test(periode)) {
      setError('Format periode harus YYYY-MM.')
      return
    }
    setError('')
    setSuccess('')

    const sheetMap: Record<TabName, 'PENJUALAN' | 'STOK' | 'KORPORASI' | 'DISTRIBUSI' | 'LINI_1' | 'HARGA_GLOBAL'> = {
      Penjualan: 'PENJUALAN',
      Stok: 'STOK',
      Korporasi: 'KORPORASI',
      Distribusi: 'DISTRIBUSI',
      'Lini 1': 'LINI_1',
      'Harga Global': 'HARGA_GLOBAL',
    }

    const items: DataRecord[] = []

    if (dataTab === 'Lini 1') {
      entityRows.forEach((ent) => {
        const vals = lini1Map[ent.key]
        if (!vals) return
        const hasAny = vals.PRODUKSI !== '' || vals.CURAH !== '' || vals.SUBSIDI !== '' || vals.NON_SUBSIDI !== ''
        if (!hasAny) return
        const existing = existingRecordByKey[ent.key]
        items.push({
          ...(existing?.RECORD_ID ? { RECORD_ID: txt(existing.RECORD_ID) } : {}),
          PERIODE: periode,
          PRODUK_ID: ent.key,
          PRODUKSI: vals.PRODUKSI === '' ? 0 : num(vals.PRODUKSI),
          CURAH: vals.CURAH === '' ? 0 : num(vals.CURAH),
          SUBSIDI: vals.SUBSIDI === '' ? 0 : num(vals.SUBSIDI),
          NON_SUBSIDI: vals.NON_SUBSIDI === '' ? 0 : num(vals.NON_SUBSIDI),
        })
      })
    } else {
      entityRows.forEach((ent) => {
        const rawVal = valueMap[ent.key] ?? ''
        if (rawVal.trim() === '') return
        const val = num(rawVal)
        const existing = existingRecordByKey[ent.key]
        const baseId = existing?.RECORD_ID ? { RECORD_ID: txt(existing.RECORD_ID) } : {}

        if (dataTab === 'Penjualan') {
          items.push({
            ...baseId,
            PERIODE: periode,
            SEKTOR_ID: effectiveSektorId,
            PRODUK_ID: produkId,
            WILAYAH_ID: ent.key,
            JENIS_DATA: jenisData,
            TONASE: val,
          })
        } else if (dataTab === 'Stok') {
          items.push({
            ...baseId,
            PERIODE: periode,
            SEKTOR_ID: effectiveSektorId,
            PRODUK_ID: produkId,
            WILAYAH_ID: ent.key,
            JENIS_STOK: jenisStok,
            TONASE: val,
          })
        } else if (dataTab === 'Korporasi') {
          items.push({
            ...baseId,
            PERIODE: periode,
            SEKTOR_ID: 'SEC003',
            PASAR: ent.key,
            PRODUK_ID: produkId,
            JENIS_DATA: jenisData,
            TONASE: val,
          })
        } else if (dataTab === 'Distribusi') {
          items.push({
            ...baseId,
            PERIODE: periode,
            WILAYAH_ID: ent.key,
            SEKTOR_ID: effectiveSektorId,
            PRODUK_ID: produkId,
            KEMASAN: kemasan,
            TRANSPORTASI: transportasi,
            TONASE: val,
          })
        } else if (dataTab === 'Harga Global') {
          items.push({
            ...baseId,
            PERIODE: periode,
            PRODUK: hargaProduk,
            WILAYAH_PASAR: ent.key,
            HARGA: val,
          })
        }
      })
    }

    if (items.length === 0) {
      setError('Isi minimal satu baris angka sebelum menyimpan.')
      return
    }

    if (dataTab === 'Re-Rayon') return
    setSaving(true)
    try {
      const res = await batchSaveClosing(sheetMap[dataTab], items)
      if (!res.success) throw new Error(res.message || 'Gagal menyimpan closing.')
      if ((dataTab === 'Penjualan' || dataTab === 'Korporasi') && jenisData === 'ALOKASI' && closingRevisiChecked && closingAlokChanges.length > 0) {
        const secLabel = dataTab === 'Korporasi' ? 'Korporasi' : sectorName(effectiveSektorId)
        const prodLabel = productName(produkId)
        const details = closingAlokChanges
          .map((c) => `${c.label} ${c.diff > 0 ? `+${fmt(c.diff)}` : `-${fmt(Math.abs(c.diff))}`} ton (dari ${fmt(c.orig)} menjadi ${fmt(c.val)})`)
          .join('; ')
        const extra = closingRevisiNote.trim()
        const infoText = `Revisi ${dataTab === 'Korporasi' || secLabel.toUpperCase().includes('RITEL') ? 'RKAP' : 'alokasi'} ${secLabel} ${prodLabel} (TMT ${fmtPeriod(periode)}): ${details}${extra ? ` — ${extra}` : '.'}`
        await createInfoAI({
          PERIODE: periode,
          KATEGORI: 'Revisi Alokasi',
          SEKTOR_ID: dataTab === 'Korporasi' ? 'SEC003' : effectiveSektorId,
          PRODUK_ID: produkId,
          WILAYAH_ID: closingAlokChanges.length === 1 && dataTab === 'Penjualan' ? closingAlokChanges[0].key : 'ALL',
          INFORMASI: infoText,
        }).catch(() => null)
        setClosingRevisiChecked(false)
        setClosingRevisiNote('')
      }
      setSuccess(res.message || 'Data closing berhasil disimpan.')
      await loadAll()
      onRegionTransitionsUpdated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data closing.')
    } finally {
      setSaving(false)
    }
  }

  const closingStats = useMemo(() => {
    if (dataTab === 'Lini 1') {
      let filled = 0
      let totalProd = 0
      Object.values(lini1Map).forEach((v) => {
        if (v.PRODUKSI !== '' || v.CURAH !== '' || v.SUBSIDI !== '' || v.NON_SUBSIDI !== '') filled++
        totalProd += num(v.PRODUKSI)
      })
      return { filled, total: totalProd, unit: 'ton produksi' }
    }
    let filled = 0
    let total = 0
    Object.values(valueMap).forEach((v) => {
      if (v.trim() !== '') {
        filled++
        total += num(v)
      }
    })
    return { filled, total, unit: dataTab === 'Harga Global' ? 'USD akumulasi' : 'ton' }
  }, [dataTab, valueMap, lini1Map])

  const closingAlokChanges = (() => {
    if ((dataTab !== 'Penjualan' && dataTab !== 'Korporasi') || jenisData !== 'ALOKASI') return []
    const changes: Array<{ key: string; label: string; orig: number; val: number; diff: number; isHuge: boolean }> = []
    entityRows.forEach((ent) => {
      const rawVal = valueMap[ent.key] ?? ''
      if (rawVal.trim() === '') return
      const val = num(rawVal)
      const existing = existingRecordByKey[ent.key]
      const orig = existing ? num(existing.TONASE) : 0
      const diff = val - orig
      if (diff !== 0) {
        changes.push({
          key: ent.key,
          label: ent.label,
          orig,
          val,
          diff,
          isHuge: orig > 0 && Math.abs(diff) / orig > 0.5,
        })
      }
    })
    return changes
  })()

  // Daftar + Edit + Hapus
  const historyRows = (() => {
    const q = search.trim().toLowerCase()
    let list: DataRecord[] = dataTab === 'Re-Rayon' ? [] : rowsByTab[dataTab]
    if (activeTab === 'Subsidi') list = list.filter((r) => txt(r.SEKTOR_ID) === 'SEC001')
    else if (activeTab === 'Non Subsidi' && nonSubsidiSubTab === 'Ritel') list = list.filter((r) => txt(r.SEKTOR_ID) === 'SEC002')
    const filtered = q
      ? list.filter((r) =>
        [
          ...Object.values(r).map(txt),
          sectorName(r.SEKTOR_ID),
          productName(r.PRODUK_ID),
          regionName(r.WILAYAH_ID),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      : list
    return [...filtered].sort((a, b) => txt(b.PERIODE).localeCompare(txt(a.PERIODE)))
  })()

  const totalPages = Math.max(1, Math.ceil(historyRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visibleHistory = historyRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  function openEditModal(row: DataRecord) {
    setEditingRow(row)
    setEditOriginalTonase(num(row.TONASE))
    setEditRowRevisiChecked(false)
    setEditRowRevisiNote('')
    setEditForm({
      PERIODE: txt(row.PERIODE),
      SEKTOR_ID: txt(row.SEKTOR_ID),
      PRODUK_ID: txt(row.PRODUK_ID),
      WILAYAH_ID: txt(row.WILAYAH_ID),
      JENIS_DATA: txt(row.JENIS_DATA) || 'REALISASI',
      JENIS_STOK: txt(row.JENIS_STOK) || 'AKTUAL',
      PASAR: txt(row.PASAR),
      KEMASAN: txt(row.KEMASAN).toUpperCase() === 'CURAH' ? 'CURAH' : 'INBAG',
      TRANSPORTASI: txt(row.TRANSPORTASI) || 'TRUK',
      PRODUK: txt(row.PRODUK) || 'UREA',
      WILAYAH_PASAR: txt(row.WILAYAH_PASAR),
      TONASE: toInputStr(row.TONASE),
      PRODUKSI: toInputStr(row.PRODUKSI),
      CURAH: toInputStr(row.CURAH),
      SUBSIDI: toInputStr(row.SUBSIDI),
      NON_SUBSIDI: toInputStr(row.NON_SUBSIDI),
      HARGA: toInputStr(row.HARGA),
    })
  }

  async function handleSaveEdit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editingRow) return
    const id = txt(editingRow.RECORD_ID)
    if (!id) return
    setEditSaving(true)
    setError('')
    setSuccess('')
    try {
      if (dataTab === 'Penjualan') {
        const newTonase = num(editForm.TONASE)
        await updatePenjualan(id, {
          PERIODE: editForm.PERIODE,
          SEKTOR_ID: editForm.SEKTOR_ID,
          PRODUK_ID: editForm.PRODUK_ID,
          WILAYAH_ID: editForm.WILAYAH_ID,
          JENIS_DATA: editForm.JENIS_DATA as 'ALOKASI' | 'REALISASI',
          TONASE: newTonase,
        })
        if (editForm.JENIS_DATA === 'ALOKASI' && editRowRevisiChecked && newTonase !== editOriginalTonase) {
          const diffVal = newTonase - editOriginalTonase
          const actionWord = diffVal > 0 ? 'Penambahan' : 'Pengurangan'
          const signStr = diffVal > 0 ? `+${fmt(diffVal)}` : `-${fmt(Math.abs(diffVal))}`
          const extra = editRowRevisiNote.trim()
          const infoText = `${actionWord} ${sectorName(editForm.SEKTOR_ID).toUpperCase().includes('RITEL') || editForm.SEKTOR_ID === 'SEC002' ? 'RKAP' : 'alokasi'} ${sectorName(editForm.SEKTOR_ID)} ${productName(editForm.PRODUK_ID)} di ${regionName(editForm.WILAYAH_ID)} sebesar ${signStr} ton (dari ${fmt(editOriginalTonase)} menjadi ${fmt(newTonase)} ton, TMT ${fmtPeriod(editForm.PERIODE)})${extra ? ` — ${extra}` : '.'}`
          await createInfoAI({
            PERIODE: editForm.PERIODE,
            KATEGORI: 'Revisi Alokasi',
            SEKTOR_ID: editForm.SEKTOR_ID,
            PRODUK_ID: editForm.PRODUK_ID,
            WILAYAH_ID: editForm.WILAYAH_ID,
            INFORMASI: infoText,
          }).catch(() => null)
        }
      } else if (dataTab === 'Stok') {
        await updateStok(id, {
          PERIODE: editForm.PERIODE,
          SEKTOR_ID: editForm.SEKTOR_ID,
          PRODUK_ID: editForm.PRODUK_ID,
          WILAYAH_ID: editForm.WILAYAH_ID,
          JENIS_STOK: (editForm.JENIS_STOK === 'SAFETY' ? 'SAFETY' : 'AKTUAL'),
          TONASE: num(editForm.TONASE),
        })
      } else if (dataTab === 'Korporasi') {
        const newTonase = num(editForm.TONASE)
        await updateKorporasi(id, {
          PERIODE: editForm.PERIODE,
          SEKTOR_ID: 'SEC003',
          PASAR: editForm.PASAR,
          PRODUK_ID: editForm.PRODUK_ID,
          JENIS_DATA: editForm.JENIS_DATA as 'ALOKASI' | 'REALISASI',
          TONASE: newTonase,
        })
        if (editForm.JENIS_DATA === 'ALOKASI' && editRowRevisiChecked && newTonase !== editOriginalTonase) {
          const diffVal = newTonase - editOriginalTonase
          const actionWord = diffVal > 0 ? 'Penambahan' : 'Pengurangan'
          const signStr = diffVal > 0 ? `+${fmt(diffVal)}` : `-${fmt(Math.abs(diffVal))}`
          const extra = editRowRevisiNote.trim()
          const infoText = `${actionWord} RKAP Korporasi ${productName(editForm.PRODUK_ID)} di ${editForm.PASAR || 'Korporasi'} sebesar ${signStr} ton (dari ${fmt(editOriginalTonase)} menjadi ${fmt(newTonase)} ton, TMT ${fmtPeriod(editForm.PERIODE)})${extra ? ` — ${extra}` : '.'}`
          await createInfoAI({
            PERIODE: editForm.PERIODE,
            KATEGORI: 'Revisi Alokasi',
            SEKTOR_ID: 'SEC003',
            PRODUK_ID: editForm.PRODUK_ID,
            WILAYAH_ID: 'ALL',
            INFORMASI: infoText,
          }).catch(() => null)
        }
      } else if (dataTab === 'Distribusi') {
        await updateDistribusi(id, {
          PERIODE: editForm.PERIODE,
          WILAYAH_ID: editForm.WILAYAH_ID,
          SEKTOR_ID: editForm.SEKTOR_ID,
          PRODUK_ID: editForm.PRODUK_ID,
          KEMASAN: editForm.KEMASAN,
          TRANSPORTASI: editForm.TRANSPORTASI,
          TONASE: num(editForm.TONASE),
        })
      } else if (dataTab === 'Lini 1') {
        await updateLini1(id, {
          PERIODE: editForm.PERIODE,
          PRODUK_ID: editForm.PRODUK_ID,
          PRODUKSI: num(editForm.PRODUKSI),
          CURAH: num(editForm.CURAH),
          SUBSIDI: num(editForm.SUBSIDI),
          NON_SUBSIDI: num(editForm.NON_SUBSIDI),
        })
      } else {
        await updateHargaGlobal(id, {
          PERIODE: editForm.PERIODE,
          PRODUK: editForm.PRODUK,
          WILAYAH_PASAR: editForm.WILAYAH_PASAR,
          HARGA: num(editForm.HARGA),
        })
      }
      setEditingRow(null)
      setSuccess('Perubahan data berhasil disimpan.')
      await loadAll()
      onRegionTransitionsUpdated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui data.')
    } finally {
      setEditSaving(false)
    }
  }

  async function handleDeleteRow(recordId: string) {
    if (!recordId || !window.confirm('Hapus baris data ini?')) return
    setDeletingId(recordId)
    setError('')
    setSuccess('')
    try {
      if (dataTab === 'Penjualan') await deletePenjualan(recordId)
      else if (dataTab === 'Stok') await deleteStok(recordId)
      else if (dataTab === 'Korporasi') await deleteKorporasi(recordId)
      else if (dataTab === 'Distribusi') await deleteDistribusi(recordId)
      else if (dataTab === 'Lini 1') await deleteLini1(recordId)
      else await deleteHargaGlobal(recordId)
      setSuccess('Data berhasil dihapus.')
      await loadAll()
      onRegionTransitionsUpdated?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.')
    } finally {
      setDeletingId('')
    }
  }

  const nonCorporateSectors = sectors.filter((s) => txt(s.SEKTOR_ID) !== 'SEC003')

  if (visibleTabs.length === 0) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
        Akun Anda belum memiliki akses input atau edit data. Hubungi <span className="font-bold text-[#204473]">@admin</span> untuk mengatur hak akses.
      </div>
    )
  }

  return (
    <div className="appbisa-enter space-y-5">
      {/* Tab Sheet (1-baris geser di HP) + Segmented Toggle ala Android */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center">
        <div className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
          <SlidingMgmtPill
            items={visibleTabs.map((t) => ({ id: t, label: t }))}
            activeId={activeTab}
            onSelect={(tab) => {
              setActiveTab(tab)
              setPage(1)
              setExcelPreview(null)
              setEntitySearch('')
              setPinnedRegionIds([])
              setError('')
              setSuccess('')
            }}
            containerClass="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-white/95 p-1 shadow-xs"
            buttonClass="shrink-0 snap-start px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
          />
        </div>

        <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
          <SlidingMgmtPill
            items={[
              { id: 'DAFTAR', label: 'Data' },
              { id: 'CLOSING', label: 'Input' },
            ]}
            activeId={mode}
            onSelect={setMode}
            containerClass="grid flex-1 grid-cols-2 rounded-full border border-slate-200/80 bg-white/95 p-1 shadow-xs sm:inline-flex sm:flex-none"
            buttonClass="px-4 py-1.5 text-center text-xs font-semibold"
          />
          <button
            type="button"
            onClick={() => (activeTab === 'Re-Rayon' ? void loadRegionTransitions() : void loadAll())}
            disabled={activeTab === 'Re-Rayon' ? rrLoading : loading}
            title="Muat ulang data"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={15} className={(activeTab === 'Re-Rayon' ? rrLoading : loading) ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <section
          aria-busy="true"
          aria-label="Memuat data manajemen"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
            <div className="appbisa-shimmer h-5 w-48 rounded-lg" />
            <div className="appbisa-shimmer h-9 w-full rounded-xl sm:w-64" />
          </div>

          <div className="space-y-2.5 p-3 md:hidden">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="appbisa-shimmer h-4 w-36 rounded-md" />
                    <div className="appbisa-shimmer h-3 w-24 rounded-md" />
                  </div>
                  <div className="appbisa-shimmer h-6 w-16 rounded-full" />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5">
                  <div className="appbisa-shimmer h-5 w-24 rounded-md" />
                  <div className="flex gap-1.5">
                    <div className="appbisa-shimmer h-7 w-14 rounded-lg" />
                    <div className="appbisa-shimmer h-7 w-14 rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3">
              <div className="grid grid-cols-6 gap-4">
                {[0, 1, 2, 3, 4, 5].map((c) => (
                  <div key={c} className="appbisa-shimmer h-3.5 w-20 rounded-md" />
                ))}
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {[0, 1, 2, 3, 4, 5, 6].map((r) => (
                <div key={r} className="grid grid-cols-6 items-center gap-4 px-4 py-3.5">
                  <div className="appbisa-shimmer h-4 w-20 rounded-md" />
                  <div className="appbisa-shimmer h-4 w-28 rounded-md" />
                  <div className="appbisa-shimmer h-4 w-24 rounded-md" />
                  <div className="appbisa-shimmer h-4 w-20 rounded-md" />
                  <div className="appbisa-shimmer h-4 w-16 rounded-md" />
                  <div className="flex justify-end gap-1.5">
                    <div className="appbisa-shimmer h-7 w-14 rounded-lg" />
                    <div className="appbisa-shimmer h-7 w-14 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : activeTab === 'Re-Rayon' ? (
        <section>
          {canManageReRayon && mode === 'DAFTAR' && (
            <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="flex flex-col gap-1 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Aturan Re-Rayon Wilayah ({transitions.length})</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Daftar aturan perpindahan provinsi rayon yang aktif. Gunakan switch <span className="font-semibold text-slate-700">Input</span> di atas untuk menambah aturan baru.
                  </p>
                </div>
              </div>

              <div className="space-y-3 p-4 sm:p-5">
                {rrError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                    <AlertCircle size={15} className="mt-0.5 shrink-0" />
                    <span>{rrError}</span>
                  </div>
                )}
                {rrNotice && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                    <span>{rrNotice}</span>
                  </div>
                )}

                {rrLoading ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                    <LoaderCircle size={15} className="animate-spin" /> Memuat aturan re-rayon...
                  </div>
                ) : transitions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                    Belum ada aturan re-rayon tersimpan. Pindah ke tab <span className="font-semibold text-slate-700">Input</span> untuk menambahkan aturan baru.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3">
                    {transitions.map((rule) => (
                      <div key={rule.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#204473]/10 px-2.5 py-1 text-[11px] font-bold text-[#204473]">
                              <Calendar size={12} />
                              <span>Efektif: {rule.effective_month}</span>
                            </div>
                            {Array.isArray(rule.sectors) && rule.sectors.length > 0 ? (
                              <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-semibold text-sky-800">
                                Sektor: {resolveListLabels(rule.sectors, sectors, 'SEKTOR_ID', 'NAMA_SEKTOR').join(', ')}
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                                Semua Sektor
                              </span>
                            )}
                            {Array.isArray(rule.products) && rule.products.length > 0 ? (
                              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
                                Produk: {resolveListLabels(rule.products, products, 'PRODUK_ID', 'NAMA_PRODUK').join(', ')}
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                                Semua Produk
                              </span>
                            )}
                            {rule.transition_end_month && (
                              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                                Sisa Alokasi s.d. {rule.transition_end_month}
                              </span>
                            )}
                          </div>

                          {rule.outgoing_regions.length > 0 && (
                            <div>
                              <div className="mb-1 text-[11px] font-semibold text-slate-500">Provinsi Keluar</div>
                              <div className="flex flex-wrap gap-1.5">
                                {rule.outgoing_regions.map((reg) => (
                                  <span key={reg} className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                    {reg}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {rule.incoming_regions.length > 0 && (
                            <div>
                              <div className="mb-1 text-[11px] font-semibold text-slate-500">Provinsi Masuk</div>
                              <div className="flex flex-wrap gap-1.5">
                                {rule.incoming_regions.map((reg) => (
                                  <span key={reg} className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                    {reg}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {rule.note && (
                            <p className="rounded-lg border border-slate-100 bg-white px-3 py-2 text-xs text-slate-600">
                              {rule.note}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-400">
                          <span>Oleh: {rule.created_by || 'admin'}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditTransition(rule)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-[#204473] transition hover:bg-[#204473]/10"
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTransition(rule.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-rose-600 transition hover:bg-rose-50"
                            >
                              <Trash2 size={13} /> Hapus
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {canManageReRayon && mode === 'CLOSING' && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-5 py-4">
                <div className="text-sm font-bold text-slate-900">
                  {editingRuleId ? 'Edit Aturan Re-Rayon Wilayah' : 'Tambah Aturan Re-Rayon Wilayah'}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">Tap nama provinsi untuk memilih (nyaman di HP &amp; desktop)</div>
              </div>

              <form onSubmit={handleCreateTransition} className="flex flex-col">
                <div className="space-y-4 p-5">
                  {rrError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                      <AlertCircle size={15} className="mt-0.5 shrink-0" />
                      <span>{rrError}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-600">
                      Bulan Efektif Re-Rayon
                      <input
                        type="month"
                        required
                        value={rrEffectiveMonth}
                        onChange={(e) => setRrEffectiveMonth(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-slate-600">
                      Batas Sisa Alokasi (Opsional)
                      <input
                        type="month"
                        value={rrEndMonth}
                        onChange={(e) => setRrEndMonth(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                      />
                    </label>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-600">
                      Sektor Berlaku ({rrSectors.length === 0 ? 'Semua Sektor' : `${rrSectors.length} dipilih`})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sectors.map((s) => {
                        const sName = String(s.NAMA_SEKTOR ?? '').trim()
                        if (!sName) return null
                        const active = rrSectors.some((x) => x.toLowerCase() === sName.toLowerCase())
                        return (
                          <button
                            key={`sec-${String(s.SEKTOR_ID ?? sName)}`}
                            type="button"
                            onClick={() => {
                              const nextSectors = active
                                ? rrSectors.filter((x) => x.toLowerCase() !== sName.toLowerCase())
                                : [...rrSectors, sName]
                              setRrSectors(nextSectors)
                              if (nextSectors.length > 0 && productSectors.length > 0) {
                                const nextSecIds = new Set(
                                  sectors
                                    .filter((secRow) =>
                                      nextSectors.some(
                                        (ns) =>
                                          ns.toLowerCase() === txt(secRow.NAMA_SEKTOR).toLowerCase() ||
                                          ns.toLowerCase() === txt(secRow.SEKTOR_ID).toLowerCase(),
                                      ),
                                    )
                                    .map((secRow) => txt(secRow.SEKTOR_ID)),
                                )
                                const allowedPidSet = new Set(
                                  productSectors
                                    .filter((ps) => nextSecIds.has(txt(ps.SEKTOR_ID)))
                                    .map((ps) => txt(ps.PRODUK_ID)),
                                )
                                if (allowedPidSet.size > 0) {
                                  const allowedProdNames = new Set(
                                    products
                                      .filter((pr) => allowedPidSet.has(txt(pr.PRODUK_ID)))
                                      .map((pr) => txt(pr.NAMA_PRODUK).toLowerCase()),
                                  )
                                  setRrProducts((prev) => prev.filter((pn) => allowedProdNames.has(pn.toLowerCase())))
                                }
                              }
                            }}
                            className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition ${active
                              ? 'border-[#204473] bg-[#204473] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            {sName}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-600">
                      Produk Berlaku ({rrProducts.length === 0 ? 'Semua Produk' : `${rrProducts.length} dipilih`})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rrAvailableProducts.map((p) => {
                        const pName = String(p.NAMA_PRODUK ?? '').trim()
                        if (!pName) return null
                        const active = rrProducts.some((x) => x.toLowerCase() === pName.toLowerCase())
                        return (
                          <button
                            key={`prd-${String(p.PRODUK_ID ?? pName)}`}
                            type="button"
                            onClick={() =>
                              setRrProducts((prev) =>
                                active ? prev.filter((x) => x.toLowerCase() !== pName.toLowerCase()) : [...prev, pName]
                              )
                            }
                            className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition ${active
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            {pName}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-600">
                      Provinsi Keluar ({rrOutgoing.length} dipilih)
                    </div>
                    <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
                      {regions.map((r) => {
                        const name = String(r.NAMA_WILAYAH ?? '').trim()
                        if (!name) return null
                        const active = rrOutgoing.includes(name)
                        return (
                          <button
                            key={`out-${String(r.WILAYAH_ID ?? name)}`}
                            type="button"
                            onClick={() => toggleRegionPick(name, rrOutgoing, setRrOutgoing, rrIncoming, setRrIncoming)}
                            className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition ${active
                              ? 'border-rose-300 bg-rose-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            {name}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-600">
                      Provinsi Masuk ({rrIncoming.length} dipilih)
                    </div>
                    <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
                      {regions.map((r) => {
                        const name = String(r.NAMA_WILAYAH ?? '').trim()
                        if (!name) return null
                        const active = rrIncoming.includes(name)
                        return (
                          <button
                            key={`in-${String(r.WILAYAH_ID ?? name)}`}
                            type="button"
                            onClick={() => toggleRegionPick(name, rrIncoming, setRrIncoming, rrOutgoing, setRrOutgoing)}
                            className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition ${active
                              ? 'border-emerald-300 bg-emerald-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                          >
                            {name}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <label className="block text-xs font-semibold text-slate-600">
                    Catatan Kebijakan (Opsional)
                    <input
                      type="text"
                      maxLength={300}
                      value={rrNote}
                      onChange={(e) => setRrNote(e.target.value)}
                      placeholder="Contoh: Bali & Jatim selesai sisa alokasi Mei 2026; Riau mulai realisasi Mei 2026"
                      className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                    />
                  </label>
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
                  <button type="button" onClick={() => { setEditingRuleId(null); setMode('DAFTAR') }} disabled={rrSaving} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                    Kembali ke Data
                  </button>
                  <button type="submit" disabled={rrSaving} className="inline-flex items-center gap-2 rounded-xl bg-[#204473] px-5 py-2 text-xs font-bold text-white hover:bg-[#19365c] disabled:opacity-50">
                    {rrSaving && <LoaderCircle size={14} className="animate-spin" />} Simpan Aturan
                  </button>
                </div>
              </form>
            </div>
          )}

        </section>
      ) : mode === 'DAFTAR' ? (
        /* MODE DAFTAR (DEFAULT) + EDIT & HAPUS */
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2.5 border-b border-slate-100 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-3 sm:px-5 sm:py-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-bold text-slate-800">
                  {activeTab === 'Non Subsidi' ? `Data Non Subsidi` : `Daftar Data ${activeTab}`}{' '}
                  <span className="font-semibold text-slate-400">({historyRows.length.toLocaleString('id-ID')})</span>
                </div>
              </div>
              {activeTab === 'Non Subsidi' && canPenjualan && canKorporasi && (
                <SlidingMgmtPill
                  items={[
                    { id: 'Ritel' as const, label: 'Ritel' },
                    { id: 'Korporasi' as const, label: 'Korporasi' },
                  ]}
                  activeId={nonSubsidiSubTab}
                  onSelect={(sub) => {
                    setNonSubsidiSubTab(sub)
                    setPage(1)
                    setEntitySearch('')
                    setPinnedRegionIds([])
                  }}
                  containerClass="grid w-full grid-cols-2 rounded-full border border-slate-200/80 bg-slate-50 p-0.5 sm:inline-flex sm:w-auto"
                  buttonClass="px-3 py-1.5 text-center text-xs font-semibold sm:py-1 sm:text-[11px]"
                />
              )}
            </div>
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Cari periode, wilayah, produk..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-8 text-xs outline-none focus:border-[#25A6D9]"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => {
                    setSearch('')
                    setPage(1)
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* TAMPILAN ANDROID (HP): CARD LIST TANPA GESER SAMPING */}
          <div className="space-y-2.5 p-3 md:hidden">
            {visibleHistory.map((r, i) => {
              const id = txt(r.RECORD_ID)
              const primaryTitle =
                dataTab === 'Harga Global'
                  ? txt(r.WILAYAH_PASAR) || 'GLOBAL'
                  : dataTab === 'Korporasi'
                    ? txt(r.PASAR) || 'KORPORASI'
                    : dataTab === 'Lini 1'
                      ? productName(r.PRODUK_ID)
                      : regionName(r.WILAYAH_ID)
              const prodLabel = dataTab === 'Harga Global' ? txt(r.PRODUK) : productName(r.PRODUK_ID)
              const mainValue =
                dataTab === 'Lini 1'
                  ? `${fmt(num(r.PRODUKSI), 0)}`
                  : dataTab === 'Harga Global'
                    ? `$${fmt(num(r.HARGA))}`
                    : `${fmt(num(r.TONASE), 0)}`
              return (
                <div
                  key={id || i}
                  className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs transition active:scale-[0.995]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#25A6D9]/15 px-2 py-0.5 text-[10px] font-bold text-[#204473]">
                          {fmtPeriod(r.PERIODE)}
                        </span>
                        {dataTab !== 'Lini 1' && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {prodLabel}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 truncate text-sm font-bold text-slate-900">{primaryTitle}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        {['Penjualan', 'Stok', 'Distribusi'].includes(dataTab) && (
                          <span>{sectorName(r.SEKTOR_ID)}</span>
                        )}
                        {['Penjualan', 'Korporasi'].includes(dataTab) && (
                          <>
                            {dataTab === 'Penjualan' && <span>·</span>}
                            <span className="font-medium text-slate-600">{txt(r.JENIS_DATA)}</span>
                          </>
                        )}
                        {dataTab === 'Stok' && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-slate-600">{txt(r.JENIS_STOK)}</span>
                          </>
                        )}
                        {dataTab === 'Distribusi' && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-slate-600">
                              {txt(r.KEMASAN)} · {txt(r.TRANSPORTASI)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <div className="text-right">
                        <div className="font-['Plus_Jakarta_Sans'] text-base font-extrabold tabular-nums text-[#204473]">
                          {mainValue}
                        </div>
                        <div className="text-[10px] font-medium text-slate-400">
                          {dataTab === 'Harga Global' ? 'USD / ton' : dataTab === 'Lini 1' ? 'Produksi (t)' : 'ton'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(r)}
                          disabled={!id}
                          aria-label="Edit data"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRow(id)}
                          disabled={!id || deletingId === id}
                          aria-label="Hapus data"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-red-50/70 text-red-600 transition hover:bg-red-100 disabled:opacity-40"
                        >
                          {deletingId === id ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {dataTab === 'Lini 1' && (
                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2.5 text-center">
                      <div className="rounded-xl bg-slate-50 px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Curah</div>
                        <div className="text-xs font-bold tabular-nums text-slate-700">{fmt(num(r.CURAH), 0)}</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Subsidi</div>
                        <div className="text-xs font-bold tabular-nums text-slate-700">{fmt(num(r.SUBSIDI), 0)}</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-2 py-1.5">
                        <div className="text-[10px] text-slate-400">Non-Sub</div>
                        <div className="text-xs font-bold tabular-nums text-slate-700">{fmt(num(r.NON_SUBSIDI), 0)}</div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
            {visibleHistory.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-400">Tidak ada data yang cocok.</div>
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Periode</th>
                  {['Penjualan', 'Stok', 'Distribusi'].includes(dataTab) && <th className="px-4 py-3">Sektor</th>}
                  <th className="px-4 py-3">Produk</th>
                  {['Penjualan', 'Stok', 'Distribusi'].includes(dataTab) && <th className="px-4 py-3">Provinsi</th>}
                  {dataTab === 'Korporasi' && <th className="px-4 py-3">Pasar</th>}
                  {dataTab === 'Harga Global' && <th className="px-4 py-3">Wilayah Pasar</th>}
                  {['Penjualan', 'Korporasi'].includes(dataTab) && <th className="px-4 py-3">Jenis</th>}
                  {dataTab === 'Stok' && <th className="px-4 py-3">Jenis Stok</th>}
                  {dataTab === 'Distribusi' && <th className="px-4 py-3">Kemasan / Trans</th>}
                  <th className="px-4 py-3 text-right">
                    {dataTab === 'Lini 1' ? 'Produksi' : dataTab === 'Harga Global' ? 'Harga' : 'Tonase'}
                  </th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleHistory.map((r, i) => {
                  const id = txt(r.RECORD_ID)
                  return (
                    <tr key={id || i} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-700">{fmtPeriod(r.PERIODE)}</td>
                      {['Penjualan', 'Stok', 'Distribusi'].includes(dataTab) && (
                        <td className="px-4 py-3">{sectorName(r.SEKTOR_ID)}</td>
                      )}
                      <td className="px-4 py-3 font-medium">
                        {dataTab === 'Harga Global' ? txt(r.PRODUK) : productName(r.PRODUK_ID)}
                      </td>
                      {['Penjualan', 'Stok', 'Distribusi'].includes(dataTab) && (
                        <td className="px-4 py-3">{regionName(r.WILAYAH_ID)}</td>
                      )}
                      {dataTab === 'Korporasi' && <td className="px-4 py-3">{txt(r.PASAR)}</td>}
                      {dataTab === 'Harga Global' && <td className="px-4 py-3">{txt(r.WILAYAH_PASAR)}</td>}
                      {['Penjualan', 'Korporasi'].includes(dataTab) && (
                        <td className="px-4 py-3">{txt(r.JENIS_DATA)}</td>
                      )}
                      {dataTab === 'Stok' && <td className="px-4 py-3">{txt(r.JENIS_STOK)}</td>}
                      {dataTab === 'Distribusi' && (
                        <td className="px-4 py-3">
                          {txt(r.KEMASAN)} · {txt(r.TRANSPORTASI)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {dataTab === 'Lini 1'
                          ? fmt(num(r.PRODUKSI))
                          : dataTab === 'Harga Global'
                            ? `$${fmt(num(r.HARGA))}`
                            : fmt(num(r.TONASE))}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            disabled={!id}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            <Pencil size={12} />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteRow(id)}
                            disabled={!id || deletingId === id}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            {deletingId === id ? <LoaderCircle size={12} className="animate-spin" /> : <Trash2 size={12} />}
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {visibleHistory.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-400">
                      Tidak ada data yang cocok.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>
              Halaman {safePage} dari {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40"
              >
                <ChevronLeft size={14} /> Sebelumnya
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40"
              >
                Berikutnya <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* MODE INPUT CLOSING BULANAN (PROPORTIONAL & CASCADING) */
        <div className="mx-auto max-w-4xl space-y-4">
          {/* Kartu Parameter Closing */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-bold text-slate-800">
                  Parameter Closing · {activeTab}
                </h2>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  Atur periode & parameter data closing.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0 sm:items-center">
                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => void handleUploadExcel(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleDownloadExcelTemplate}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#204473] transition hover:bg-slate-100"
                >
                  <Download size={14} />
                  <span>Unduh Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#25A6D9]/40 bg-[#25A6D9]/10 px-3 py-2 text-xs font-semibold text-[#204473] transition hover:bg-[#25A6D9]/20"
                >
                  <Upload size={14} />
                  <span>Upload Excel</span>
                </button>
              </div>
            </div>

            <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#25A6D9]/25 bg-[#25A6D9]/10 px-3.5 py-2.5 text-xs text-[#204473]">
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-[#25A6D9]" />
              <span>
                <span className="font-bold">Khusus Template {activeTab}:</span> Sel kosong tidak menimpa data lama dan bebas memakai (.) atau (,) untuk desimal.
              </span>
            </div>

            {excelPreview && (
              <div className="mb-4 flex flex-col justify-between gap-3 rounded-2xl border border-[#55A63F]/40 bg-[#55A63F]/10 p-3.5 sm:flex-row sm:items-center">
                <div className="flex items-start gap-2.5">
                  <FileSpreadsheet size={18} className="mt-0.5 shrink-0 text-[#3f832d]" />
                  <div className="text-xs">
                    <div className="font-bold text-[#204473]">
                      Siap simpan {excelPreview.items.length} data dari Excel (Tahun {excelPreview.year})
                    </div>
                    <div className="mt-0.5 text-slate-600">
                      Sel kosong di Excel otomatis dilewati agar data lama tetap aman.
                    </div>
                    {excelPreview.skippedUnknown.length > 0 && (
                      <div className="mt-1 text-[11px] font-medium text-amber-700">
                        Dilewati (tidak ada di master): {excelPreview.skippedUnknown.join(', ')}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExcelPreview(null)}
                    disabled={excelSaving}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <MgmtInteractiveButton
                    type="button"
                    text="Simpan Data Excel"
                    loading={excelSaving}
                    loadingText="Menyimpan..."
                    icon={<Save size={13} />}
                    onClick={() => void handleConfirmExcelSave()}
                    dotClass="bg-white"
                    fillClass="bg-white"
                    hoverTextClass="text-[#3f832d]"
                    className="border border-[#55A63F] bg-[#55A63F] px-4 py-1.5 text-xs font-bold text-white shadow-xs"
                  />
                </div>
              </div>
            )}

            <div
              className={`grid grid-cols-2 gap-2.5 sm:gap-3.5 ${activeTab === 'Non Subsidi' || dataTab === 'Stok'
                ? 'lg:grid-cols-4'
                : dataTab === 'Penjualan'
                  ? 'lg:grid-cols-3'
                  : dataTab === 'Distribusi'
                    ? 'lg:grid-cols-5'
                    : 'lg:grid-cols-2'
                }`}
            >
              <div className={activeTab !== 'Non Subsidi' && ['Distribusi', 'Lini 1'].includes(dataTab) ? 'col-span-2 sm:col-span-1' : ''}>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Periode Closing
                </label>
                <input
                  type="month"
                  value={periode}
                  onChange={(e) => setPeriode(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                />
              </div>

              {activeTab === 'Non Subsidi' && (
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sektor
                  </label>
                  <div className="relative">
                    <select
                      value={nonSubsidiSubTab}
                      onChange={(e) => {
                        setNonSubsidiSubTab(e.target.value as 'Ritel' | 'Korporasi')
                        setPage(1)
                        setEntitySearch('')
                        setPinnedRegionIds([])
                      }}
                      className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                    >
                      {canPenjualan && <option value="Ritel">Ritel</option>}
                      {canKorporasi && <option value="Korporasi">Korporasi</option>}
                    </select>
                    <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              )}

              {['Stok', 'Distribusi'].includes(dataTab) && (
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Sektor
                  </label>
                  <div className="relative">
                    <select
                      value={sektorId}
                      onChange={(e) => {
                        setSektorId(e.target.value)
                        setPinnedRegionIds([])
                      }}
                      className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                    >
                      {(nonCorporateSectors.length > 0 ? nonCorporateSectors : sectors).map((s) => (
                        <option key={txt(s.SEKTOR_ID)} value={txt(s.SEKTOR_ID)}>
                          {txt(s.NAMA_SEKTOR)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              )}

              {['Penjualan', 'Stok', 'Korporasi', 'Distribusi'].includes(dataTab) && (
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Produk
                  </label>
                  <div className="relative">
                    <select
                      value={produkId}
                      onChange={(e) => {
                        setProdukId(e.target.value)
                        setPinnedRegionIds([])
                      }}
                      className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                    >
                      {closingProducts.map((p) => (
                        <option key={txt(p.PRODUK_ID)} value={txt(p.PRODUK_ID)}>
                          {txt(p.NAMA_PRODUK)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              )}

              {['Penjualan', 'Korporasi'].includes(dataTab) && (
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Jenis Data
                  </label>
                  <div className="relative">
                    <select
                      value={jenisData}
                      onChange={(e) => setJenisData(e.target.value as 'REALISASI' | 'ALOKASI')}
                      className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                    >
                      <option value="REALISASI">REALISASI</option>
                      <option value="ALOKASI">
                        {dataTab === 'Korporasi' || sectorName(effectiveSektorId).toUpperCase().includes('RITEL') || effectiveSektorId === 'SEC002'
                          ? 'RKAP'
                          : sektorId === 'SEC001' || sectorName(effectiveSektorId).toUpperCase().includes('SUBSIDI')
                            ? 'ALOKASI'
                            : 'ALOKASI / RKAP'}
                      </option>
                    </select>
                    <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              )}

              {dataTab === 'Stok' && (
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Jenis Stok
                  </label>
                  <div className="relative">
                    <select
                      value={jenisStok}
                      onChange={(e) => setJenisStok(e.target.value)}
                      className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                    >
                      <option value="AKTUAL">AKTUAL</option>
                      {stockHasSafetyForSector && <option value="SAFETY">SAFETY</option>}
                    </select>
                    <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              )}

              {dataTab === 'Distribusi' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Kemasan
                    </label>
                    <div className="relative">
                      <select
                        value={kemasan}
                        onChange={(e) => setKemasan(e.target.value)}
                        className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                      >
                        <option value="INBAG">INBAG</option>
                        <option value="CURAH">CURAH</option>
                      </select>
                      <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Transportasi
                    </label>
                    <div className="relative">
                      <select
                        value={transportasi}
                        onChange={(e) => setTransportasi(e.target.value)}
                        className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                      >
                        <option value="TRUK">TRUK</option>
                        <option value="KAPAL">KAPAL</option>
                      </select>
                      <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    </div>
                  </div>
                </>
              )}

              {dataTab === 'Harga Global' && (
                <div>
                  <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Produk
                  </label>
                  <div className="relative">
                    <select
                      value={hargaProduk}
                      onChange={(e) => setHargaProduk(e.target.value)}
                      className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white"
                    >
                      {hargaGlobalProductOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Bar Cari di Database sebelum Tambah Provinsi / Pasar */}
          {dataTab !== 'Lini 1' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    value={entitySearch}
                    onChange={(e) => setEntitySearch(e.target.value)}
                    placeholder={
                      dataTab === 'Korporasi'
                        ? 'Cari atau tambah pasar baru (contoh: EKSPOR)...'
                        : dataTab === 'Harga Global'
                          ? 'Cari atau tambah wilayah pasar baru...'
                          : 'Cari provinsi di database sebelum menambah baru...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-9 text-xs font-medium text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                  />
                  {entitySearch && (
                    <button
                      type="button"
                      aria-label="Hapus pencarian"
                      onClick={() => setEntitySearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <div className="text-xs font-medium text-slate-500">
                  Menampilkan <strong className="text-slate-800">{visibleEntityRows.length}</strong> baris
                </div>
              </div>

              {/* Jika ditemukan di MASTER_WILAYAH database tapi belum masuk daftar tahun ini */}
              {dbRegionMatches.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
                  <span className="font-semibold text-slate-500">Ditemukan di MASTER_WILAYAH:</span>
                  {dbRegionMatches.slice(0, 5).map((r) => (
                    <button
                      key={txt(r.WILAYAH_ID)}
                      type="button"
                      onClick={() => {
                        setPinnedRegionIds((prev) => [...prev, txt(r.WILAYAH_ID)])
                        setEntitySearch('')
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Plus size={12} />
                      Masukkan {txt(r.NAMA_WILAYAH)}
                    </button>
                  ))}
                </div>
              )}

              {/* Jika tidak ada di database sama sekali -> tawarkan Tambah ke MASTER_WILAYAH */}
              {entitySearch.trim() !== '' && !exactMatchInDb && dbRegionMatches.length === 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 font-medium text-emerald-900">
                    <MapPinPlus size={15} className="text-emerald-700" />
                    <span>
                      "<strong>{entitySearch.trim().toUpperCase()}</strong>" belum terdaftar di database.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleAddNewEntity()}
                    disabled={addingMaster}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#204473] px-3.5 py-1.5 font-semibold text-white hover:bg-[#19365c] disabled:opacity-50"
                  >
                    {addingMaster ? <LoaderCircle size={13} className="animate-spin" /> : <Plus size={13} />}
                    Tambah ke {dataTab === 'Korporasi' || dataTab === 'Harga Global' ? 'Daftar' : 'MASTER_WILAYAH'}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Form Input Massal Closing (Card List di HP + Tabel di Desktop) */}
          <form onSubmit={handleSaveClosing} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* TAMPILAN ANDROID (HP): KARTU INPUT RAMAH JEMPOL */}
            <div className="space-y-2.5 p-3 md:hidden">
              {dataTab === 'Lini 1' ? (
                visibleEntityRows.map((ent) => {
                  const existing = Boolean(existingRecordByKey[ent.key])
                  const rowVals = lini1Map[ent.key] ?? {
                    PRODUKSI: '',
                    CURAH: '',
                    SUBSIDI: '',
                    NON_SUBSIDI: '',
                  }
                  return (
                    <div key={ent.key} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{ent.label}</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${existing ? 'bg-[#55A63F]/15 text-[#3f832d]' : 'bg-slate-100 text-slate-500'
                            }`}
                        >
                          {existing ? 'Tersimpan' : 'Baru'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            ['PRODUKSI', 'Produksi (t)'],
                            ['CURAH', 'Curah (t)'],
                            ['SUBSIDI', 'Subsidi (t)'],
                            ['NON_SUBSIDI', 'Non-Sub (t)'],
                          ] as const
                        ).map(([field, lbl]) => (
                          <div key={field}>
                            <label className="mb-1 block text-[10px] font-semibold text-slate-500">{lbl}</label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              min="0"
                              placeholder="0"
                              value={rowVals[field]}
                              onChange={(e) =>
                                setLini1Map((prev) => ({
                                  ...prev,
                                  [ent.key]: { ...rowVals, [field]: e.target.value },
                                }))
                              }
                              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-right text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-[#25A6D9] focus:bg-white [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })
              ) : (
                visibleEntityRows.map((ent, idx) => {
                  const existing = Boolean(existingRecordByKey[ent.key])
                  return (
                    <div
                      key={ent.key}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[10px] font-bold tabular-nums text-slate-500">
                            {idx + 1}
                          </span>
                          <span className="truncate text-sm font-bold text-slate-900">{ent.label}</span>
                        </div>
                        <span
                          className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${existing ? 'bg-[#55A63F]/15 text-[#3f832d]' : 'bg-slate-100 text-slate-500'
                            }`}
                        >
                          {existing ? 'Tersimpan' : 'Baru'}
                        </span>
                      </div>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        placeholder="0"
                        value={valueMap[ent.key] ?? ''}
                        onChange={(e) =>
                          setValueMap((prev) => ({ ...prev, [ent.key]: e.target.value }))
                        }
                        className="w-32 shrink-0 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2.5 text-right text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-[#25A6D9] focus:bg-white [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </div>
                  )
                })
              )}
              {visibleEntityRows.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-400">Tidak ada baris yang sesuai pencarian.</div>
              )}
            </div>

            <div className="hidden overflow-x-auto md:block">
              {dataTab === 'Lini 1' ? (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/90 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">Produk</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-3 py-3.5 text-right">Produksi (ton)</th>
                      <th className="px-3 py-3.5 text-right">Curah (ton)</th>
                      <th className="px-3 py-3.5 text-right">Subsidi (ton)</th>
                      <th className="px-4 py-3.5 text-right">Non-Subsidi (ton)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleEntityRows.map((ent) => {
                      const existing = Boolean(existingRecordByKey[ent.key])
                      const rowVals = lini1Map[ent.key] ?? {
                        PRODUKSI: '',
                        CURAH: '',
                        SUBSIDI: '',
                        NON_SUBSIDI: '',
                      }
                      return (
                        <tr key={ent.key} className="even:bg-[#F2F2F2]/60 hover:bg-[#25A6D9]/10">
                          <td className="px-4 py-3 font-bold text-slate-800">{ent.label}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${existing ? 'bg-[#55A63F]/15 text-[#3f832d]' : 'bg-slate-100 text-slate-500'
                                }`}
                            >
                              {existing ? 'Tersimpan' : 'Baru'}
                            </span>
                          </td>
                          {(['PRODUKSI', 'CURAH', 'SUBSIDI', 'NON_SUBSIDI'] as const).map((field) => (
                            <td key={field} className="px-3 py-2 text-right">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                placeholder="0"
                                value={rowVals[field]}
                                onChange={(e) =>
                                  setLini1Map((prev) => ({
                                    ...prev,
                                    [ent.key]: { ...rowVals, [field]: e.target.value },
                                  }))
                                }
                                className="w-28 rounded-xl border border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums text-slate-800 outline-none focus:border-[#25A6D9] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                              />
                            </td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/90 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="w-14 px-4 py-3.5 text-center">No</th>
                      <th className="px-4 py-3.5">
                        {dataTab === 'Korporasi'
                          ? 'Pasar'
                          : dataTab === 'Harga Global'
                            ? 'Wilayah Pasar'
                            : 'Provinsi'}
                      </th>
                      <th className="w-28 px-4 py-3.5">Status</th>
                      <th className="w-56 px-4 py-3.5 text-right">
                        {dataTab === 'Harga Global' ? 'Harga (USD / ton)' : 'Tonase (ton)'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleEntityRows.map((ent, idx) => {
                      const existing = Boolean(existingRecordByKey[ent.key])
                      return (
                        <tr key={ent.key} className="even:bg-[#F2F2F2]/60 hover:bg-[#25A6D9]/10">
                          <td className="px-4 py-2.5 text-center font-semibold tabular-nums text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-2.5 text-sm font-semibold text-slate-800">{ent.label}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${existing ? 'bg-[#55A63F]/15 text-[#3f832d]' : 'bg-slate-100 text-slate-500'
                                }`}
                            >
                              {existing ? 'Tersimpan' : 'Baru'}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              placeholder="0"
                              value={valueMap[ent.key] ?? ''}
                              onChange={(e) =>
                                setValueMap((prev) => ({ ...prev, [ent.key]: e.target.value }))
                              }
                              className="w-full max-w-[190px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-right text-sm font-bold tabular-nums text-slate-800 outline-none focus:border-[#25A6D9] focus:ring-2 focus:ring-emerald-500/15 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </td>
                        </tr>
                      )
                    })}
                    {visibleEntityRows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-400">
                          Tidak ada provinsi yang cocok dengan pencarian Anda.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>

            {(dataTab === 'Penjualan' || dataTab === 'Korporasi') && jenisData === 'ALOKASI' && (
              <div className="space-y-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3.5">
                {closingAlokChanges.some((c) => c.isHuge) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                    Perubahan cukup besar (&gt;50%) terdeteksi pada:{' '}
                    {closingAlokChanges
                      .filter((c) => c.isHuge)
                      .map((c) => `${c.label} (${c.diff > 0 ? `+${fmt(c.diff)}` : `-${fmt(Math.abs(c.diff))}`} ton)`)
                      .join(', ')}
                    . Pastikan bukan salah ketik.
                  </div>
                )}
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={closingRevisiChecked}
                    onChange={(e) => setClosingRevisiChecked(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#204473]"
                  />
                  <span>
                    Catat sebagai <strong>Revisi Alokasi</strong> ke Informasi{' '}
                    {closingAlokChanges.length > 0 ? (
                      <span className="text-slate-600">
                        ({closingAlokChanges.map((c) => `${c.label} ${c.diff > 0 ? `+${fmt(c.diff)}` : `-${fmt(Math.abs(c.diff))}`} ton`).join(', ')})
                      </span>
                    ) : (
                      <span className="text-slate-400">(ubah angka untuk hitung selisih)</span>
                    )}
                  </span>
                </label>
                {closingRevisiChecked && (
                  <input
                    type="text"
                    value={closingRevisiNote}
                    onChange={(e) => setClosingRevisiNote(e.target.value)}
                    placeholder="Keterangan tambahan, misal: SK TMT Nov 2026 (opsional)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#25A6D9]"
                  />
                )}
              </div>
            )}

            <div className="flex flex-col justify-between gap-3 border-t border-slate-200 bg-slate-50/90 px-5 py-4 sm:flex-row sm:items-center">
              <div className="text-xs text-slate-600">
                <strong className="text-slate-900">{closingStats.filled}</strong> baris terisi · Total:{' '}
                <strong className="text-[#204473]">
                  {fmt(closingStats.total)} {closingStats.unit}
                </strong>
              </div>
              <button
                type="submit"
                disabled={saving || closingStats.filled === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#204473] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#19365c] disabled:opacity-50"
              >
                {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
                {saving ? 'Menyimpan data...' : `Simpan Closing ${activeTab}`}
              </button>
            </div>
          </form>

        </div>
      )}

      {/* MODAL EDIT BARIS (DARI TABEL DAFTAR) */}
      {editingRow && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !saving) setEditingRow(null) }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/5 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveEdit}
            className="appbisa-modal max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-6 shadow-lg shadow-slate-900/10"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Edit Data {activeTab}</h3>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Periode</label>
                <input
                  type="month"
                  required
                  value={editForm.PERIODE ?? ''}
                  onChange={(e) => setEditForm((f) => ({ ...f, PERIODE: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                />
              </div>

              {['Penjualan', 'Stok', 'Distribusi'].includes(dataTab) && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Sektor</label>
                  <select
                    value={editForm.SEKTOR_ID ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, SEKTOR_ID: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  >
                    {sectors.map((s) => (
                      <option key={txt(s.SEKTOR_ID)} value={txt(s.SEKTOR_ID)}>
                        {txt(s.NAMA_SEKTOR)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {dataTab !== 'Harga Global' ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Produk</label>
                  <select
                    value={editForm.PRODUK_ID ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, PRODUK_ID: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  >
                    {products.map((p) => (
                      <option key={txt(p.PRODUK_ID)} value={txt(p.PRODUK_ID)}>
                        {txt(p.NAMA_PRODUK)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Produk</label>
                  <select
                    value={editForm.PRODUK ?? 'UREA'}
                    onChange={(e) => setEditForm((f) => ({ ...f, PRODUK: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  >
                    <option value="UREA">UREA</option>
                    <option value="AMMONIA">AMMONIA</option>
                  </select>
                </div>
              )}

              {['Penjualan', 'Stok', 'Distribusi'].includes(dataTab) && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Provinsi</label>
                  <select
                    value={editForm.WILAYAH_ID ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, WILAYAH_ID: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  >
                    {regions.map((w) => (
                      <option key={txt(w.WILAYAH_ID)} value={txt(w.WILAYAH_ID)}>
                        {txt(w.NAMA_WILAYAH)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {dataTab === 'Korporasi' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Pasar</label>
                  <input
                    required
                    value={editForm.PASAR ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, PASAR: e.target.value.toUpperCase() }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  />
                </div>
              )}

              {dataTab === 'Harga Global' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Wilayah Pasar</label>
                  <input
                    required
                    value={editForm.WILAYAH_PASAR ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, WILAYAH_PASAR: e.target.value.toUpperCase() }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  />
                </div>
              )}

              {['Penjualan', 'Korporasi'].includes(dataTab) && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Jenis Data</label>
                  <select
                    value={editForm.JENIS_DATA ?? 'REALISASI'}
                    onChange={(e) => setEditForm((f) => ({ ...f, JENIS_DATA: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  >
                    <option value="REALISASI">REALISASI</option>
                    <option value="ALOKASI">
                      {dataTab === 'Korporasi' || sectorName(editForm.SEKTOR_ID).toUpperCase().includes('RITEL') || editForm.SEKTOR_ID === 'SEC002'
                        ? 'RKAP'
                        : 'ALOKASI'}
                    </option>
                  </select>
                </div>
              )}

              {dataTab === 'Stok' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Jenis Stok</label>
                  <select
                    value={editForm.JENIS_STOK ?? 'AKTUAL'}
                    onChange={(e) => setEditForm((f) => ({ ...f, JENIS_STOK: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                  >
                    <option value="AKTUAL">AKTUAL</option>
                    <option value="SAFETY">SAFETY</option>
                  </select>
                </div>
              )}

              {dataTab === 'Distribusi' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Kemasan</label>
                    <select
                      value={editForm.KEMASAN ?? 'INBAG'}
                      onChange={(e) => setEditForm((f) => ({ ...f, KEMASAN: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                    >
                      <option value="INBAG">INBAG</option>
                      <option value="CURAH">CURAH</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Transportasi</label>
                    <select
                      value={editForm.TRANSPORTASI ?? 'TRUK'}
                      onChange={(e) => setEditForm((f) => ({ ...f, TRANSPORTASI: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#25A6D9]"
                    >
                      <option value="TRUK">TRUK</option>
                      <option value="KAPAL">KAPAL</option>
                    </select>
                  </div>
                </>
              )}

              {dataTab === 'Lini 1' ? (
                <>
                  {(['PRODUKSI', 'CURAH', 'SUBSIDI', 'NON_SUBSIDI'] as const).map((fKey) => (
                    <div key={fKey}>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">{fKey}</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={editForm[fKey] ?? ''}
                        onChange={(e) => setEditForm((f) => ({ ...f, [fKey]: e.target.value }))}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[#25A6D9] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </div>
                  ))}
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {dataTab === 'Harga Global' ? 'Harga (USD)' : 'Tonase'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={dataTab === 'Harga Global' ? editForm.HARGA ?? '' : editForm.TONASE ?? ''}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        [dataTab === 'Harga Global' ? 'HARGA' : 'TONASE']: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold tabular-nums outline-none focus:border-[#25A6D9] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </div>
              )}
            </div>

            {(dataTab === 'Penjualan' || dataTab === 'Korporasi') && editForm.JENIS_DATA === 'ALOKASI' && (() => {
              const parsedEdit = num(editForm.TONASE)
              const diff = parsedEdit - editOriginalTonase
              const isHuge = diff !== 0 && editOriginalTonase > 0 && Math.abs(diff) / editOriginalTonase > 0.5
              const sign = diff > 0 ? `+${fmt(diff)}` : `-${fmt(Math.abs(diff))}`
              return (
                <div className="mt-4 space-y-2">
                  {isHuge && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                      Perubahan cukup besar ({sign} ton). Pastikan bukan salah ketik.
                    </div>
                  )}
                  <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={editRowRevisiChecked}
                      onChange={(e) => setEditRowRevisiChecked(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#204473]"
                    />
                    <span>
                      Catat sebagai <strong>Revisi Alokasi</strong> ke Informasi{' '}
                      {diff !== 0 ? (
                        <span>({sign} ton)</span>
                      ) : (
                        <span className="text-slate-400">(ubah angka untuk hitung selisih)</span>
                      )}
                    </span>
                  </label>
                  {editRowRevisiChecked && (
                    <input
                      type="text"
                      value={editRowRevisiNote}
                      onChange={(e) => setEditRowRevisiNote(e.target.value)}
                      placeholder="Keterangan tambahan, misal: SK TMT Nov 2026 (opsional)"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#25A6D9]"
                    />
                  )}
                </div>
              )
            })()}

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#204473] px-5 py-2 text-xs font-bold text-white hover:bg-[#19365c] disabled:opacity-50"
              >
                {editSaving ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {toast && (
        <div
          className={`appbisa-toast fixed bottom-5 right-5 z-[110] flex max-w-sm items-center gap-2.5 rounded-2xl border bg-white px-4 py-3 text-xs font-semibold shadow-xl ${toast.type === 'success'
            ? 'border-[#55A63F]/30 text-slate-800'
            : 'border-rose-200 text-rose-700'
            }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={17} className="shrink-0 text-[#55A63F]" />
          ) : (
            <AlertCircle size={17} className="shrink-0 text-rose-600" />
          )}
          <span className="leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}