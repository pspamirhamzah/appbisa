import { createPortal } from 'react-dom'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState, type FormEvent, useRef, useCallback } from 'react'
import ReactECharts from 'echarts-for-react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  RotateCcw,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Database,
  Eye,
  EyeOff,
  Factory,
  Globe2,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  MessageSquare,
  Package,
  MapPin,
  Maximize2,
  Mic,
  Minimize2,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Warehouse,
  UserCircle,
  TrendingUp,
  AlertCircle,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  ImageDown,
  Moon,
  Share2,
  Square,
  Sun,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react'
import {
  login,
  logout,
  setUnauthorizedHandler,
  getCurrentUser,
  getMasters,
  getPenjualan,
  getStok,
  getKorporasi,
  getDistribusi,
  getLini1,
  getHargaGlobal,
  getInfoAI,
  getRegionTransitions,
  getDocuments,
  fetchAdminDiscussions,
  changeOwnPassword,
  updateOwnProfile,
  getBrandingSettings,
  updateBrandingSettings,
  ALL_DATA_TABS,
  type AuthUser,
  type DataRecord,
  type DataTabPermission,
  type RegionTransitionRule,
  getDocumentDownloadUrl,
  type DocumentItem,
} from './lib/api'
import FilterSelect from './components/FilterSelect'
import type { ModulType, ChartTheme, ColorMode } from './components/ModulOperasional'
type PillTheme = 'default' | 'kuning-lembut' | 'kuning-korporat' | 'biru-korporat'
const ManajemenData = lazy(() => import('./components/ManajemenData'))
const ModulOperasional = lazy(() => import('./components/ModulOperasional'))
const LogAktivitas = lazy(() => import('./components/LogAktivitas'))
const ArsipDokumen = lazy(() => import('./components/ArsipDokumen'))
const Pengaturan = lazy(() => import('./components/Pengaturan'))
const IndonesiaHeatmap = lazy(() => import('./components/IndonesiaHeatmap'))
import type { HeatmapMarketRow, HeatmapRegionRow } from './components/IndonesiaHeatmap'

function PageFallback() {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-2.5 rounded-3xl border border-slate-200/80 bg-white/80 p-8 text-center">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#204473]" />
      <p className="text-xs font-medium text-slate-500">Memuat halaman...</p>
    </div>
  )
}
import type { LocalAiMessage } from './lib/local-ai'

function MarqueePromptChip({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
  variant?: 'followup' | 'quick'
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-slate-50/90 px-3 py-1.5 text-xs font-semibold leading-tight text-[#204473] transition hover:border-[#25A6D9]/60 hover:bg-[#25A6D9]/8 active:scale-95"
    >
      <span>{label}</span>
      <span className="text-[#25A6D9]" aria-hidden="true">→</span>
    </button>
  )
}

function GeminiStarIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 1.5C12.35 7.45 16.55 11.65 22.5 12C16.55 12.35 12.35 16.55 12 22.5C11.65 16.55 7.45 12.35 1.5 12C7.45 11.65 11.65 7.45 12 1.5Z" />
    </svg>
  )
}

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard, group: 'UTAMA' },
  { label: 'Penjualan', icon: ShoppingCart, group: 'DATA OPERASIONAL' },
  { label: 'Stok', icon: Warehouse, group: 'DATA OPERASIONAL' },
  { label: 'Distribusi', icon: Package, group: 'DATA OPERASIONAL' },
  { label: 'Lini 1', icon: Factory, group: 'DATA OPERASIONAL' },
  { label: 'Harga Global', icon: Globe2, group: 'DATA OPERASIONAL' },
  { label: 'Informasi', icon: GeminiStarIcon, group: 'ANALISIS' },
  { label: 'Arsip Dokumen', icon: FileText, group: 'ANALISIS' },
  { label: 'Manajemen Data', icon: Database, group: 'SISTEM' },
  { label: 'Log Aktivitas', icon: ClipboardList, group: 'SISTEM' },
  { label: 'Pengaturan', icon: Settings, group: 'SISTEM' },
]

const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTH_FULL_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const OPERATIONAL_MODULES: ModulType[] = ['Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Informasi']

function parseNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (value === null || value === undefined || value === '') return 0
  let text = String(value).trim()
  if (text.includes(',') && text.includes('.')) text = text.replace(/\./g, '').replace(',', '.')
  else if (text.includes(',')) text = text.replace(',', '.')
  const result = Number(text)
  return Number.isFinite(result) ? result : 0
}

function formatTon(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 3 }).format(value)
}

function formatTonRounded(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value)
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value) + '%'
}

function toTitleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatProductLabel(s: string): string {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => (w.toUpperCase() === 'NPK' ? 'NPK' : toTitleCase(w)))
    .join(' ')
}

function getText(value: unknown): string {
  return String(value ?? '').trim()
}

function isRowActive(row: DataRecord): boolean {
  const status = getText(row.STATUS).toUpperCase()
  return !status || status === 'AKTIF'
}

function getMasterRows(masters: Record<string, DataRecord[]>, keyword: string): DataRecord[] {
  const normalizedKeyword = keyword.trim().toUpperCase()
  const key = Object.keys(masters).find((name) => name.trim().toUpperCase() === normalizedKeyword)
  return key ? masters[key] ?? [] : []
}

function getYearFromPeriod(period: string): string {
  const match = /^(\d{4})-(\d{1,2})$/.exec(period)
  return match ? match[1] : ''
}

function getMonthFromPeriod(period: string): number {
  const match = /^(\d{4})-(\d{1,2})$/.exec(period)
  return match ? Number(match[2]) : 0
}

interface CategoryKPI {
  category: string
  available: boolean
  realisasi: number
  alokasi: number
  achievement: number
  growth: number | null
  previousRealization: number
  monthlySeries: number[]
}

function createDiagonalHatchPattern(strokeColor: string, bgColor = 'transparent') {
  if (typeof document === 'undefined') return strokeColor
  const size = 10
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return strokeColor
  if (bgColor !== 'transparent') {
    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, size, size)
  }
  ctx.strokeStyle = strokeColor
  ctx.lineWidth = 1.35
  ctx.beginPath()
  ctx.moveTo(-2, size + 2)
  ctx.lineTo(size + 2, -2)
  ctx.moveTo(-2, 2)
  ctx.lineTo(2, -2)
  ctx.moveTo(size - 2, size + 2)
  ctx.lineTo(size + 2, size - 2)
  ctx.stroke()
  return { image: canvas, repeat: 'repeat' as const }
}

function InteractiveHoverButton({
  text,
  loading = false,
  loadingText = 'Memproses...',
  className = '',
  fillClass = 'bg-[#204473]',
  hoverTextClass = 'text-white',
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  text: string
  loading?: boolean
  loadingText?: string
  dotClass?: string
  fillClass?: string
  hoverTextClass?: string
  icon?: React.ReactNode
}) {
  return (
    <button
      disabled={disabled || loading}
      className={`group relative cursor-pointer overflow-hidden rounded-full text-center font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    >
      {loading ? (
        <span className="relative z-10 inline-flex items-center justify-center gap-2">
          <LoaderCircle size={16} className="animate-spin" />
          <span>{loadingText}</span>
        </span>
      ) : (
        <>
          <span className="inline-block translate-x-1 transition-all duration-300 group-hover:translate-x-12 group-hover:opacity-0 group-active:translate-x-12 group-active:opacity-0">
            {text}
          </span>
          <div
            className={`absolute left-0 top-0 z-10 flex h-full w-full translate-x-12 items-center justify-center gap-2 opacity-0 transition-all duration-300 group-hover:-translate-x-1 group-hover:opacity-100 group-active:-translate-x-1 group-active:opacity-100 ${hoverTextClass}`}
          >
            <span>{text}</span>
            <ArrowRight size={16} />
          </div>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-[26%] top-[40%] h-2 w-2 scale-[1] rounded-lg transition-all duration-300 group-hover:left-[0%] group-hover:top-[0%] group-hover:h-full group-hover:w-full group-hover:scale-[1.8] group-active:left-[0%] group-active:top-[0%] group-active:h-full group-active:w-full group-active:scale-[1.8] ${fillClass}`}
          />
        </>
      )}
    </button>
  )
}

interface SlidingPillItem {
  id: string
  label: string
}

function SlidingPill({
  items,
  activeId,
  onSelect,
  indicatorClass,
  activeTextClass = 'text-white',
  inactiveTextClass = 'text-slate-600 hover:text-slate-900',
  containerClass = '',
  buttonClass = '',
}: {
  items: SlidingPillItem[]
  activeId: string
  onSelect: (id: string) => void
  indicatorClass: string
  activeTextClass?: string
  inactiveTextClass?: string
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

  const prevActiveRef = useRef(activeId)
  const [stretchKey, setStretchKey] = useState(0)

  const itemsKey = items.map((i) => i.id).join('|')

  useEffect(() => {
    if (prevActiveRef.current !== activeId) {
      prevActiveRef.current = activeId
      setStretchKey((k) => k + 1)
    }
  }, [activeId])

  const updateIndicator = () => {
    const activeBtn = btnRefs.current[activeId]
    if (!activeBtn) return
    setIndicator((prev) =>
      prev.left === activeBtn.offsetLeft && prev.width === activeBtn.offsetWidth && prev.ready
        ? prev
        : { left: activeBtn.offsetLeft, width: activeBtn.offsetWidth, ready: true },
    )
  }

  useLayoutEffect(() => {
    updateIndicator()
  }, [activeId, itemsKey])

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => updateIndicator())
    ro.observe(el)
    return () => ro.disconnect()
  }, [activeId, itemsKey])

  return (
    <div ref={containerRef} className={`relative ${containerClass}`}>
      {indicator.ready && indicator.width > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 bottom-1.5 appbisa-rubber-pill will-change-transform"
          style={{
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            width: `${indicator.width}px`,
            left: 0,
          }}
        >
          <span
            key={stretchKey}
            className={`block h-full w-full rounded-full ${indicatorClass} ${stretchKey > 0 ? 'appbisa-rubber-pill-stretch' : ''
              }`}
          />
        </span>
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
            className={`relative z-10 transition-colors duration-200 ${buttonClass} ${isActive ? activeTextClass : inactiveTextClass
              }`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

function KpiMiniVisual({
  variant,
  data,
  ytdMonth,
  isEditorial,
  isHero,
  isDark,
}: {
  variant: 0 | 1 | 2 | 3
  data: CategoryKPI
  ytdMonth: number
  isEditorial: boolean
  isHero: boolean
  isDark: boolean
}) {
  if (!data.available) return null

  const primary = isHero
    ? '#ffffff'
    : isEditorial
      ? isDark
        ? '#f4f4f5'
        : '#111111'
      : isDark
        ? '#F2CE16'
        : '#204473'
  const secondary = isHero
    ? 'rgba(255,255,255,0.28)'
    : isEditorial
      ? isDark
        ? 'rgba(244,244,245,0.2)'
        : 'rgba(17,17,17,0.16)'
      : isDark
        ? 'rgba(242,206,22,0.22)'
        : 'rgba(37,166,217,0.25)'
  const accent = isHero ? '#e4e4e7' : isEditorial ? (isDark ? '#a1a1aa' : '#52525b') : isDark ? '#F2CE16' : '#25A6D9'

  // Variant 0: Mini 3-bar comparison (Realisasi vs Alokasi vs Tahun Lalu)
  if (variant === 0) {
    const vals = [data.realisasi, data.alokasi, data.previousRealization]
    const maxVal = Math.max(...vals, 1)
    const heights = vals.map((v) => Math.max(22, Math.round((v / maxVal) * 100)))
    return (
      <div className="flex h-9 items-end gap-1.5 sm:h-10" aria-hidden="true" title="Realisasi · Alokasi · Tahun Lalu">
        <span className="w-2.5 rounded-sm transition-all duration-300" style={{ height: `${heights[0]}%`, backgroundColor: primary }} />
        <span className="w-2.5 rounded-sm transition-all duration-300" style={{ height: `${heights[1]}%`, backgroundColor: accent, opacity: 0.72 }} />
        <span className="w-2.5 rounded-sm transition-all duration-300" style={{ height: `${heights[2]}%`, backgroundColor: secondary }} />
      </div>
    )
  }

  // Variant 1: Mini Area Sparkline (monthly trend)
  if (variant === 1) {
    const raw = data.monthlySeries.slice(0, Math.max(ytdMonth, 2))
    const hasData = raw.some((v) => v > 0)
    const pts = hasData ? raw : [20, 35, 30, 52, 48, 65]
    const min = Math.min(...pts)
    const max = Math.max(...pts)
    const span = max - min || 1
    const w = 68
    const h = 32
    const coords = pts.map((v, idx) => {
      const x = pts.length === 1 ? w : (idx / (pts.length - 1)) * (w - 6) + 3
      const y = h - 5 - ((v - min) / span) * (h - 10)
      return [x, y] as const
    })
    const linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${h} L${coords[0][0].toFixed(1)},${h} Z`
    const lastPt = coords[coords.length - 1]
    return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block shrink-0 overflow-visible" aria-hidden="true">
        <path d={areaPath} fill={secondary} />
        <path d={linePath} fill="none" stroke={primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={lastPt[0]} cy={lastPt[1]} r="2.75" fill={accent} stroke={isHero ? '#111111' : isDark ? '#141416' : '#ffffff'} strokeWidth="1.2" />
      </svg>
    )
  }

  // Variant 2: Mini Radial Ring (tanpa angka % di dalam)
  if (variant === 2) {
    const pct = Math.max(0, Math.min(data.achievement, 100))
    const size = 38
    const stroke = 4
    const r = (size - stroke) / 2
    const circ = 2 * Math.PI * r
    const dashOffset = circ - (pct / 100) * circ
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block -rotate-90 shrink-0" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={secondary} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={primary}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
        />
      </svg>
    )
  }

  // Variant 3: Mini 6-bar capsule spark
  const activeMonths = data.monthlySeries.slice(0, Math.max(ytdMonth, 1))
  const recent = (activeMonths.length >= 6 ? activeMonths.slice(-6) : [...Array(6 - activeMonths.length).fill(0), ...activeMonths])
  const maxB = Math.max(...recent, 1)
  return (
    <div className="flex h-8 items-end gap-1 sm:h-9" aria-hidden="true">
      {recent.map((v, idx) => {
        const pctH = v > 0 ? Math.max(20, Math.round((v / maxB) * 100)) : 18
        const isLast = idx === recent.length - 1
        return (
          <span
            key={idx}
            className="w-1.5 rounded-full transition-all duration-300"
            style={{
              height: `${pctH}%`,
              backgroundColor: isLast ? primary : secondary,
            }}
          />
        )
      })}
    </div>
  )
}

function createDashboardDotPattern(color: string, radius: number, spacing: number, hollow = false) {
  if (typeof document === 'undefined') return color
  const canvas = document.createElement('canvas')
  canvas.width = spacing
  canvas.height = spacing
  const ctx = canvas.getContext('2d')
  if (!ctx) return color
  ctx.beginPath()
  ctx.arc(spacing / 2, spacing / 2, radius, 0, Math.PI * 2)
  if (hollow) {
    ctx.strokeStyle = color
    ctx.lineWidth = 1.1
    ctx.stroke()
  } else {
    ctx.fillStyle = color
    ctx.fill()
  }
  return { image: canvas, repeat: 'repeat' as const }
}

function applyDashboardChartTheme(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  option: any,
  chartTheme: ChartTheme,
  colorMode: ColorMode,
  chartAnimation: boolean,
) {
  if (!option) return option
  const isDark = colorMode === 'dark'
  const axisLabelColor = isDark ? '#9e9e9e' : '#64748b'
  const axisLineColor = isDark ? 'rgba(255,255,255,0.10)' : '#e2e8f0'
  const splitLineColor = isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9'
  const trackBg = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(148,163,184,0.16)'

  const isEditorial = chartTheme === 'klasik'
  const editorialHighlight = isDark
    ? { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: '#ffffff' }, { offset: 1, color: '#a1a1aa' }] }
    : { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: '#111111' }, { offset: 1, color: '#3f3f46' }] }
  const editorialHatch = createDiagonalHatchPattern(isDark ? 'rgba(244,244,245,0.22)' : 'rgba(17,17,17,0.18)', isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)')

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const series = (option.series || []).map((s: any) => {
    if (s.type === 'pie') {
      return {
        ...s,
        ...(isEditorial
          ? { color: isDark ? ['#f4f4f5', '#a1a1aa', '#52525b', '#27272a'] : ['#111111', '#52525b', '#a1a1aa', '#e4e4e7'] }
          : isDark
            ? { color: ['#F2CE16', '#38bdf8', '#4ade80', '#fb923c', '#a3a3a3'] }
            : {}),
        itemStyle: { ...s.itemStyle, borderColor: isEditorial ? (isDark ? '#141416' : '#ffffff') : (isDark ? '#2a2a2a' : '#ffffff') },
      }
    }
    const rawBaseColor = s.itemStyle?.color || s.lineStyle?.color || '#25A6D9'
    const rawBaseStr = typeof rawBaseColor === 'string' ? rawBaseColor : '#25A6D9'
    const baseColor =
      !isEditorial && isDark
        ? rawBaseStr === '#25A6D9'
          ? '#F2CE16'
          : rawBaseStr === '#204473'
            ? '#a3a3a3'
            : rawBaseStr
        : rawBaseStr
    const resolvedBarColor =
      !isEditorial && isDark
        ? typeof rawBaseColor === 'object' && rawBaseColor !== null && rawBaseColor.type === 'linear' && Array.isArray(rawBaseColor.colorStops)
          ? {
            ...rawBaseColor,
            colorStops: rawBaseColor.colorStops.map((stop: { offset: number; color: string }) => ({
              ...stop,
              color:
                stop.color === '#204473'
                  ? '#a16207'
                  : stop.color === '#25A6D9'
                    ? '#F2CE16'
                    : stop.color,
            })),
          }
          : baseColor
        : s.itemStyle?.color
    const isTargetLine = s.name === 'Alokasi' || s.name === 'RKAP'
    if (s.type === 'bar') {
      if (isEditorial) {
        const rawData = Array.isArray(s.data) ? s.data : []
        let highlightIdx = -1
        for (let i = rawData.length - 1; i >= 0; i--) {
          const val = typeof rawData[i] === 'object' && rawData[i] !== null ? Number(rawData[i].value ?? 0) : Number(rawData[i] ?? 0)
          if (val > 0) {
            highlightIdx = i
            break
          }
        }
        if (highlightIdx === -1 && rawData.length > 0) highlightIdx = rawData.length - 1
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const styledData = rawData.map((d: any, idx: number) => {
          const val = typeof d === 'object' && d !== null ? d.value : d
          const baseObj = typeof d === 'object' && d !== null ? d : { value: val }
          return {
            ...baseObj,
            itemStyle: {
              ...(baseObj.itemStyle || {}),
              color: idx === highlightIdx ? editorialHighlight : editorialHatch,
              borderRadius: [8, 8, 8, 8],
            },
          }
        })
        return {
          ...s,
          barWidth: '52%',
          data: styledData,
          itemStyle: { ...s.itemStyle, borderRadius: [8, 8, 8, 8] },
        }
      }
      if (chartTheme === 'dot-matrix') {
        const hollowColor = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(100, 116, 139, 0.2)'
        return {
          ...s,
          type: 'bar',
          barWidth: '72%',
          showBackground: true,
          backgroundStyle: {
            color: createDashboardDotPattern(hollowColor, 2.2, 9, true),
            borderRadius: [6, 6, 0, 0],
          },
          itemStyle: {
            ...s.itemStyle,
            color: createDashboardDotPattern(baseColor, 3.1, 9, false),
            borderRadius: [6, 6, 0, 0],
          },
        }
      }
      if (chartTheme === 'kapsul') {
        return {
          ...s,
          barWidth: '44%',
          showBackground: true,
          backgroundStyle: { color: trackBg, borderRadius: 999 },
          itemStyle: { ...s.itemStyle, ...(resolvedBarColor ? { color: resolvedBarColor } : {}), borderRadius: 999 },
        }
      }
      if (chartTheme === 'minimalis') {
        return {
          name: s.name,
          type: 'line',
          smooth: true,
          showSymbol: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2.5, color: baseColor },
          itemStyle: { color: baseColor },
          areaStyle: { color: baseColor, opacity: isDark ? 0.16 : 0.12 },
          data: s.data,
        }
      }
      if (!isEditorial && isDark && resolvedBarColor) {
        return {
          ...s,
          itemStyle: { ...s.itemStyle, color: resolvedBarColor },
        }
      }
      return s
    }
    if (s.type === 'line') {
      if (chartTheme === 'dot-matrix') {
        return {
          ...s,
          smooth: 0.2,
          showSymbol: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { ...s.lineStyle, width: 2, ...(isTargetLine ? { type: 'dashed' } : {}) },
          areaStyle: undefined,
        }
      }
      const resolvedLineColor = baseColor
      const resolvedAreaStyle =
        !isEditorial && isDark && s.areaStyle
          ? {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: resolvedLineColor === '#F2CE16' ? 'rgba(242, 206, 22, 0.20)' : 'rgba(163, 163, 163, 0.16)' },
                { offset: 1, color: 'rgba(0, 0, 0, 0.0)' },
              ],
            },
          }
          : s.areaStyle
      if (chartTheme === 'kapsul') {
        return {
          ...s,
          smooth: true,
          showSymbol: false,
          lineStyle: { ...s.lineStyle, color: resolvedLineColor, width: s.lineStyle?.width ?? 2.5 },
          itemStyle: { ...s.itemStyle, color: resolvedLineColor },
          areaStyle: resolvedAreaStyle,
        }
      }
      if (chartTheme === 'minimalis') {
        return {
          ...s,
          smooth: true,
          showSymbol: !isTargetLine,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { ...s.lineStyle, color: resolvedLineColor, width: isTargetLine ? 2 : 2.5, ...(isTargetLine ? { type: 'dotted' } : {}) },
          itemStyle: { ...s.itemStyle, color: resolvedLineColor },
          areaStyle: resolvedAreaStyle,
        }
      }
      if (isEditorial) {
        const monoColor = isTargetLine
          ? (isDark ? '#71717a' : '#71717a')
          : (isDark ? '#f4f4f5' : '#111111')
        return {
          ...s,
          smooth: 0.25,
          showSymbol: !isTargetLine,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { ...s.lineStyle, color: monoColor, width: isTargetLine ? 1.8 : 2.4, ...(isTargetLine ? { type: 'dashed' } : {}) },
          itemStyle: { ...s.itemStyle, color: monoColor },
          areaStyle: isTargetLine
            ? undefined
            : {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: isDark ? 'rgba(244,244,245,0.14)' : 'rgba(17,17,17,0.10)' },
                  { offset: 1, color: 'rgba(17,17,17,0.0)' },
                ],
              },
            },
        }
      }
      return {
        ...s,
        lineStyle: { ...s.lineStyle, color: resolvedLineColor },
        itemStyle: { ...s.itemStyle, color: resolvedLineColor },
        areaStyle: resolvedAreaStyle,
      }
    }
    return s
  })

  return {
    ...option,
    animation: chartAnimation,
    tooltip: {
      ...option.tooltip,
      confine: true,
      backgroundColor: isEditorial ? '#111111' : (isDark ? '#1c1c1c' : '#ffffff'),
      borderColor: isEditorial ? '#27272a' : (isDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0'),
      borderRadius: isEditorial ? 12 : 8,
      textStyle: { color: isEditorial ? '#ffffff' : (isDark ? '#ececec' : '#0f172a'), fontSize: 12 },
      extraCssText: `${option.tooltip?.extraCssText ? `${option.tooltip.extraCssText}; ` : ''}z-index: 20 !important;`,
    },
    legend: option.legend
      ? { ...option.legend, textStyle: { ...option.legend.textStyle, color: axisLabelColor } }
      : undefined,
    xAxis: option.xAxis
      ? {
        ...option.xAxis,
        axisLabel: { ...option.xAxis.axisLabel, color: axisLabelColor },
        axisLine: { ...option.xAxis.axisLine, lineStyle: { ...option.xAxis.axisLine?.lineStyle, color: axisLineColor } },
      }
      : undefined,
    yAxis: option.yAxis
      ? {
        ...option.yAxis,
        axisLabel: { ...option.yAxis.axisLabel, color: axisLabelColor },
        splitLine: { ...option.yAxis.splitLine, lineStyle: { ...option.yAxis.splitLine?.lineStyle, color: splitLineColor } },
      }
      : undefined,
    series,
  }
}

function AnimatedNumber({
  value,
  formatter,
  duration = 180,
}: {
  value: number
  formatter: (n: number) => string
  duration?: number
}) {
  const [display, setDisplay] = useState(value)
  const prevRef = useRef(value)

  useEffect(() => {
    const from = prevRef.current
    const to = Number.isFinite(value) ? value : 0
    if (Math.abs(to - from) < 0.001) {
      setDisplay(to)
      prevRef.current = to
      return
    }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(from + (to - from) * eased)
      if (progress < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        prevRef.current = to
      }
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      prevRef.current = to
    }
  }, [value, duration])

  return <>{formatter(display)}</>
}

function App() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loginUsername, setLoginUsername] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [logoutLoading, setLogoutLoading] = useState(false)

  const [activePage, setActivePage] = useState('Dashboard')
  const [infoInitialTab, setInfoInitialTab] = useState<'CATATAN' | 'DISKUSI' | 'FEEDBACK'>('CATATAN')
  const [diskusiIds, setDiskusiIds] = useState<number[]>([])
  const [feedbackIds, setFeedbackIds] = useState<number[]>([])
  const [lastSeenDiskusiId, setLastSeenDiskusiId] = useState<number>(0)
  const [lastSeenFeedbackId, setLastSeenFeedbackId] = useState<number>(0)
  const [ownPwdCurrent, setOwnPwdCurrent] = useState('')
  const [ownPwdNext, setOwnPwdNext] = useState('')
  const [ownPwdConfirm, setOwnPwdConfirm] = useState('')
  const [ownPwdShow, setOwnPwdShow] = useState(false)
  const [ownPwdSaving, setOwnPwdSaving] = useState(false)
  const [ownPwdMsg, setOwnPwdMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [ownDisplayName, setOwnDisplayName] = useState('')
  const [ownProfileSaving, setOwnProfileSaving] = useState(false)
  const [ownProfileMsg, setOwnProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [freshnessReminderDismissed, setFreshnessReminderDismissed] = useState(false)
  const [settingsTab, setSettingsTab] = useState<'TEMA' | 'AKUN'>('TEMA')
  const settingsTabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [settingsTabIndicator, setSettingsTabIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  })

  useLayoutEffect(() => {
    if (activePage !== 'Pengaturan') return
    const btn = settingsTabBtnRefs.current[settingsTab]
    if (!btn) return
    setSettingsTabIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true })
  }, [activePage, settingsTab])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  useEffect(() => {
    if (!sidebarOpen || typeof window === 'undefined' || window.innerWidth >= 1024) return
    const prevBodyOverflow = document.body.style.overflow
    const prevHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevBodyOverflow
      document.documentElement.style.overflow = prevHtmlOverflow
    }
  }, [sidebarOpen])
  const sidebarNavRef = useRef<HTMLElement | null>(null)
  const sidebarBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [sidebarIndicator, setSidebarIndicator] = useState<{ top: number; height: number; ready: boolean }>({
    top: 0,
    height: 0,
    ready: false,
  })
  const [sectorExpanded, setSectorExpanded] = useState(false)
  const [productExpanded, setProductExpanded] = useState(false)
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false)
  const [localAiMod, setLocalAiMod] = useState<typeof import('./lib/localAi') | null>(null)
  const localAiModRef = useRef<typeof import('./lib/localAi') | null>(null)
  const localAiPromiseRef = useRef<Promise<typeof import('./lib/localAi')> | null>(null)
  const loadLocalAi = useCallback((): Promise<typeof import('./lib/localAi')> => {
    if (localAiModRef.current) return Promise.resolve(localAiModRef.current)
    if (!localAiPromiseRef.current) {
      localAiPromiseRef.current = import('./lib/localAi').then((mod) => {
        localAiModRef.current = mod
        setLocalAiMod(mod)
        return mod
      })
    }
    return localAiPromiseRef.current
  }, [])
  const [aiDrawerExpanded, setAiDrawerExpanded] = useState(false)
  const [aiDrawerDragY, setAiDrawerDragY] = useState(0)
  const [aiDrawerDragging, setAiDrawerDragging] = useState(false)
  const aiDrawerTouchStartY = useRef<number | null>(null)
  const [aiDrawerInput, setAiDrawerInput] = useState('')
  const [aiDrawerThinking, setAiDrawerThinking] = useState(false)
  const [aiDrawerStream, setAiDrawerStream] = useState<{ msgId: string; wordCount: number; done: boolean } | null>(null)
  const [aiCollapsedOverrides, setAiCollapsedOverrides] = useState<Record<string, boolean>>({})
  const aiDrawerStreamTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (aiDrawerStreamTimerRef.current) window.clearInterval(aiDrawerStreamTimerRef.current)
    }
  }, [])

  // Preload chunk halaman berat secara diam-diam saat browser idle setelah login
  useEffect(() => {
    if (!user) return
    const isAdminUser = user.username?.toLowerCase() === 'admin' || user.is_super_admin === true
    const runPreload = () => {
      void import('./components/ModulOperasional').catch(() => { })
      void import('./components/ManajemenData').catch(() => { })
      void import('./components/ArsipDokumen').catch(() => { })
      if (isAdminUser) {
        void import('./components/LogAktivitas').catch(() => { })
        void import('./components/Pengaturan').catch(() => { })
      }
    }
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void })
    if (typeof ric.requestIdleCallback === 'function') {
      const idleId = ric.requestIdleCallback(runPreload, { timeout: 2500 })
      return () => {
        if (typeof ric.cancelIdleCallback === 'function') ric.cancelIdleCallback(idleId)
      }
    }
    const timerId = window.setTimeout(runPreload, 1500)
    return () => window.clearTimeout(timerId)
  }, [user?.id, user?.username, user?.is_super_admin])
  const [aiDrawerMessages, setAiDrawerMessages] = useState<LocalAiMessage[]>(() => {
    try {
      const raw = localStorage.getItem('appbisa_ai_chat_drawer_v1')
      return raw ? (JSON.parse(raw) as LocalAiMessage[]) : []
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      if (aiDrawerMessages.length === 0) localStorage.removeItem('appbisa_ai_chat_drawer_v1')
      else localStorage.setItem('appbisa_ai_chat_drawer_v1', JSON.stringify(aiDrawerMessages.slice(-40)))
    } catch {
      // ignore storage quota errors
    }
  }, [aiDrawerMessages])
  const [aiDrawerCopiedId, setAiDrawerCopiedId] = useState<string | null>(null)
  const [aiPreviewDoc, setAiPreviewDoc] = useState<{ id: string; title: string; file_name: string; mime_type?: string } | null>(null)
  const [shareMenuOpen, setShareMenuOpen] = useState(false)
  const [shareFeedback, setShareFeedback] = useState<string | null>(null)
  const [shareBusy, setShareBusy] = useState(false)
  const shareMenuRef = useRef<HTMLDivElement | null>(null)
  const shareFeedbackTimerRef = useRef<number | null>(null)
  const captureAreaRef = useRef<HTMLDivElement | null>(null)

  const triggerShareFeedback = (label: string) => {
    setShareFeedback(label)
    if (shareFeedbackTimerRef.current !== null) {
      window.clearTimeout(shareFeedbackTimerRef.current)
    }
    shareFeedbackTimerRef.current = window.setTimeout(() => {
      setShareFeedback(null)
      shareFeedbackTimerRef.current = null
    }, 2200)
  }

  const capturePageAsDataUrl = async (): Promise<string | null> => {
    const el = captureAreaRef.current
    if (!el) return null
    const restoreList: Array<{
      node: HTMLElement
      overflow: string
      maxWidth: string
      width: string
      padding: string
      boxSizing: string
      backgroundColor: string
    }> = []
    try {
      const scrollables = Array.from(el.querySelectorAll<HTMLElement>('.overflow-x-auto'))
      scrollables.forEach((node) => {
        if (node.scrollWidth > node.clientWidth) {
          restoreList.push({
            node,
            overflow: node.style.overflow,
            maxWidth: node.style.maxWidth,
            width: node.style.width,
            padding: node.style.padding,
            boxSizing: node.style.boxSizing,
            backgroundColor: node.style.backgroundColor,
          })
          node.style.overflow = 'visible'
          node.style.maxWidth = 'none'
          node.style.width = `${node.scrollWidth}px`
        }
      })
      const outerPad = 32
      const contentWidth = Math.max(el.scrollWidth, el.clientWidth, 1080)
      const targetWidth = contentWidth + outerPad * 2
      const bgColor =
        colorMode === 'dark'
          ? isEditorial
            ? '#0b0b0b'
            : '#0f172a'
          : isEditorial
            ? '#f6f6f4'
            : '#f4f7fb'
      restoreList.push({
        node: el,
        overflow: el.style.overflow,
        maxWidth: el.style.maxWidth,
        width: el.style.width,
        padding: el.style.padding,
        boxSizing: el.style.boxSizing,
        backgroundColor: el.style.backgroundColor,
      })
      const exportHeaders = Array.from(el.querySelectorAll<HTMLElement>('[data-export-header="true"]'))
      exportHeaders.forEach((hdr) => {
        restoreList.push({
          node: hdr,
          overflow: hdr.style.display,
          maxWidth: '',
          width: '',
          padding: '',
          boxSizing: '',
          backgroundColor: '',
        })
        hdr.style.display = 'flex'
      })
      el.style.boxSizing = 'border-box'
      el.style.padding = `${outerPad}px`
      el.style.backgroundColor = bgColor
      el.style.width = `${targetWidth}px`
      el.style.maxWidth = 'none'
      el.style.overflow = 'visible'
      const { toPng } = await import('html-to-image')
      return await toPng(el, {
        pixelRatio: 2,
        backgroundColor: bgColor,
        cacheBust: true,
        width: targetWidth,
      })
    } finally {
      restoreList.forEach(({ node, overflow, maxWidth, width, padding, boxSizing, backgroundColor }) => {
        if (node.dataset.exportHeader === 'true') {
          node.style.display = overflow
          return
        }
        node.style.overflow = overflow
        node.style.maxWidth = maxWidth
        node.style.width = width
        node.style.padding = padding
        node.style.boxSizing = boxSizing
        node.style.backgroundColor = backgroundColor
      })
    }
  }

  useEffect(() => {
    if (!shareMenuOpen) return
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target as Node)) {
        setShareMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShareMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown, { passive: true })
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [shareMenuOpen])
  const [mgmtDirty, setMgmtDirty] = useState(false)
  const [pendingPageNav, setPendingPageNav] = useState<string | null>(null)
  const [aiDrawerShowScrollDown, setAiDrawerShowScrollDown] = useState(false)
  const aiDrawerScrollRef = useRef<HTMLDivElement | null>(null)
  const aiDrawerInputRef = useRef<HTMLTextAreaElement | null>(null)
  useEffect(() => {
    const el = aiDrawerInputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [aiDrawerInput, aiDrawerOpen])

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toUpperCase()
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target?.isContentEditable)

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setAiDrawerOpen((prev) => {
          const next = !prev
          if (next) window.setTimeout(() => aiDrawerInputRef.current?.focus(), 60)
          return next
        })
        return
      }

      if (e.key === '/' && !isTyping && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        setAiDrawerOpen(true)
        window.setTimeout(() => aiDrawerInputRef.current?.focus(), 60)
        return
      }

      if (e.key === 'Escape' && aiDrawerOpen) {
        setAiDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onGlobalKey)
    return () => window.removeEventListener('keydown', onGlobalKey)
  }, [aiDrawerOpen])
  const aiDrawerEndRef = useRef<HTMLDivElement | null>(null)
  const [aiDrawerListening, setAiDrawerListening] = useState(false)
  const [aiDrawerVoiceError, setAiDrawerVoiceError] = useState('')
  const aiDrawerStopVoiceRef = useRef<(() => void) | null>(null)
  const sectorPillRef = useRef<HTMLDivElement>(null)
  const productDockRef = useRef<HTMLDivElement>(null)
  const [selectedYear, setSelectedYear] = useState('')
  const [sector, setSector] = useState('SEC001')
  const [selectedProduct, setSelectedProduct] = useState('')
  const [selectedProvince, setSelectedProvince] = useState('NASIONAL')
  const [chartTheme, setChartTheme] = useState<ChartTheme>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('appbisa_chart_theme') : null
    return saved === 'klasik' || saved === 'dot-matrix' || saved === 'minimalis' ? saved : 'kapsul'
  })
  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('appbisa_color_mode') : null
    return saved === 'dark' ? 'dark' : 'light'
  })
  const [chartAnimation, setChartAnimation] = useState<boolean>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('appbisa_chart_animation') : null
    return saved !== 'false'
  })
  const [pillTheme, setPillTheme] = useState<PillTheme>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('appbisa_pill_theme') : null
    return saved === 'kuning-lembut' || saved === 'kuning-korporat' || saved === 'biru-korporat' ? saved : 'default'
  })
  const [ownerLabel, setOwnerLabel] = useState<string>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('appbisa_owner_label') : null
    return saved && saved.trim() ? saved : 'Owner'
  })
  const [ownerLabelDraft, setOwnerLabelDraft] = useState<string>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('appbisa_owner_label') : null
    return saved && saved.trim() ? saved : 'Owner'
  })
  const [ownerLabelSaving, setOwnerLabelSaving] = useState(false)
  const [ownerLabelMsg, setOwnerLabelMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [userLabels, setUserLabels] = useState<Record<string, string>>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('appbisa_user_labels') : null
      const parsed = raw ? JSON.parse(raw) : null
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  })

  useEffect(() => {
    window.localStorage.setItem('appbisa_chart_theme', chartTheme)
  }, [chartTheme])

  useLayoutEffect(() => {
    const navEl = sidebarNavRef.current
    const activeBtn = sidebarBtnRefs.current[activePage]
    if (!navEl || !activeBtn) return
    const nextTop = activeBtn.getBoundingClientRect().top - navEl.getBoundingClientRect().top + navEl.scrollTop
    const nextHeight = activeBtn.offsetHeight
    setSidebarIndicator((prev) =>
      Math.abs(prev.top - nextTop) < 0.5 && prev.height === nextHeight && prev.ready
        ? prev
        : { top: nextTop, height: nextHeight, ready: true },
    )
  }, [activePage, sidebarOpen, user?.role])

  useEffect(() => {
    window.localStorage.setItem('appbisa_color_mode', colorMode)
    document.documentElement.dataset.theme = colorMode
    document.documentElement.dataset.style = chartTheme === 'klasik' ? 'editorial' : 'default'
    document.documentElement.classList.toggle('dark', colorMode === 'dark')
  }, [colorMode, chartTheme])

  useEffect(() => {
    window.localStorage.setItem('appbisa_chart_animation', String(chartAnimation))
  }, [chartAnimation])

  useEffect(() => {
    window.localStorage.setItem('appbisa_pill_theme', pillTheme)
    document.documentElement.dataset.pillTheme = pillTheme
  }, [pillTheme])

  useEffect(() => {
    const clean = ownerLabel.trim()
    if (!clean || clean === 'Owner') {
      window.localStorage.removeItem('appbisa_owner_label')
    } else {
      window.localStorage.setItem('appbisa_owner_label', clean)
    }
  }, [ownerLabel])

  useEffect(() => {
    let active = true
    void getBrandingSettings()
      .then((res) => {
        if (!active || !res?.success) return
        const next = String(res.owner_label || '').trim() || 'Owner'
        setOwnerLabel(next)
        setOwnerLabelDraft(next)
        if (res.user_labels && typeof res.user_labels === 'object') {
          setUserLabels(res.user_labels)
          try {
            window.localStorage.setItem('appbisa_user_labels', JSON.stringify(res.user_labels))
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {
        // Keep local cache if offline
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSaveOwnerLabel(targetValue?: string) {
    const next = (targetValue !== undefined ? targetValue : ownerLabelDraft).trim().slice(0, 24) || 'Owner'
    setOwnerLabelSaving(true)
    setOwnerLabelMsg(null)
    try {
      const res = await updateBrandingSettings(next)
      if (!res?.success) throw new Error(res?.message || 'Gagal menyimpan label emblem.')
      const saved = String(res.owner_label || next).trim() || 'Owner'
      setOwnerLabel(saved)
      setOwnerLabelDraft(saved)
      setOwnerLabelMsg({ type: 'success', text: 'Tersimpan untuk semua user.' })
    } catch (err) {
      setOwnerLabelMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan ke server.',
      })
    } finally {
      setOwnerLabelSaving(false)
    }
  }

  async function handleSaveUserBadge(username: string, label: string, oldUsername?: string) {
    const key = username.trim().toLowerCase()
    const oldKey = oldUsername ? oldUsername.trim().toLowerCase() : key
    const val = label.trim().slice(0, 24)
    const nextMap: Record<string, string> = { ...userLabels }
    if (oldKey && oldKey !== key) delete nextMap[oldKey]
    if (val) nextMap[key] = val
    else delete nextMap[key]
    const res = await updateBrandingSettings(undefined, nextMap)
    if (!res?.success) throw new Error(res?.message || 'Gagal menyimpan label badge.')
    const finalMap = res.user_labels && typeof res.user_labels === 'object' ? res.user_labels : nextMap
    setUserLabels(finalMap)
    try {
      window.localStorage.setItem('appbisa_user_labels', JSON.stringify(finalMap))
    } catch {
      // ignore storage errors
    }
  }

  const [salesData, setSalesData] = useState<DataRecord[]>([])
  const [stockData, setStockData] = useState<DataRecord[]>([])
  const [korporasiData, setKorporasiData] = useState<DataRecord[]>([])
  const [distribusiData, setDistribusiData] = useState<DataRecord[]>([])
  const [lini1Data, setLini1Data] = useState<DataRecord[]>([])
  const [hargaGlobalData, setHargaGlobalData] = useState<DataRecord[]>([])
  const [infoAiData, setInfoAiData] = useState<DataRecord[]>([])

  const [sectorData, setSectorData] = useState<DataRecord[]>([])
  const [productData, setProductData] = useState<DataRecord[]>([])
  const [regionData, setRegionData] = useState<DataRecord[]>([])
  const [productSectorData, setProductSectorData] = useState<DataRecord[]>([])
  const [regionTransitions, setRegionTransitions] = useState<RegionTransitionRule[]>([])
  const [archiveDocuments, setArchiveDocuments] = useState<DocumentItem[]>([])

  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState('')
  const loadDashboardSeqRef = useRef(0)

  async function loadDashboardData() {
    const requestSeq = ++loadDashboardSeqRef.current
    setDataLoading(true)
    setDataError('')

    try {
      const [
        masterResponse,
        salesResponse,
        stockResponse,
        korporasiResponse,
        distribusiResponse,
        lini1Response,
        hargaGlobalResponse,
        infoAiResponse,
        regionTransitionsResponse,
        documentsResponse,
      ] = await Promise.all([
        getMasters(),
        getPenjualan(),
        getStok(),
        getKorporasi().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getDistribusi().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getLini1().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getHargaGlobal().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getInfoAI().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getRegionTransitions().catch(() => ({ success: false, data: [] as RegionTransitionRule[] })),
        getDocuments().catch(() => ({ success: false, data: [] as DocumentItem[] })),
      ])

      if (requestSeq !== loadDashboardSeqRef.current) return

      if (!masterResponse.success) throw new Error('Gagal mengambil master data.')
      if (!salesResponse.success) throw new Error('Gagal mengambil data penjualan.')
      if (!stockResponse.success) throw new Error('Gagal mengambil data stok.')

      const masters = (masterResponse.data ?? {}) as Record<string, DataRecord[]>
      const sectors = getMasterRows(masters, 'MASTER_SEKTOR')
      const products = getMasterRows(masters, 'MASTER_PRODUK')
      const regions = getMasterRows(masters, 'MASTER_WILAYAH')
      const productSectors = getMasterRows(masters, 'MASTER_PRODUK_SEKTOR')

      const sales = salesResponse.data ?? []
      const stocks = stockResponse.data ?? []
      const korporasi = korporasiResponse.success ? korporasiResponse.data ?? [] : []
      const distribusi = distribusiResponse.success ? distribusiResponse.data ?? [] : []
      const lini1 = lini1Response.success ? lini1Response.data ?? [] : []
      const hargaGlobal = hargaGlobalResponse.success ? hargaGlobalResponse.data ?? [] : []
      const infoAi = infoAiResponse.success ? infoAiResponse.data ?? [] : []

      setSectorData(sectors)
      setProductData(products)
      setRegionData(regions)
      setProductSectorData(productSectors)
      setSalesData(sales)
      setStockData(stocks)
      setKorporasiData(korporasi)
      setDistribusiData(distribusi)
      setLini1Data(lini1)
      setHargaGlobalData(hargaGlobal)
      setInfoAiData(infoAi)
      setRegionTransitions(regionTransitionsResponse.success ? regionTransitionsResponse.data ?? [] : [])
      setArchiveDocuments(documentsResponse.success ? documentsResponse.data ?? [] : [])

      if (sectors.length > 0 && !sectors.some((s) => getText(s.SEKTOR_ID) === sector)) {
        setSector(getText(sectors[0].SEKTOR_ID))
      }


    } catch (error) {
      if (requestSeq !== loadDashboardSeqRef.current) return
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat mengambil data API.'
      setDataError(message)
    } finally {
      if (requestSeq === loadDashboardSeqRef.current) {
        setDataLoading(false)
      }
    }
  }

  function resetClientSessionState() {
    loadDashboardSeqRef.current += 1
    setUser(null)
    setLoginUsername('')
    setLoginPassword('')
    setLoginError('')
    setSalesData([])
    setStockData([])
    setKorporasiData([])
    setDistribusiData([])
    setLini1Data([])
    setHargaGlobalData([])
    setInfoAiData([])
    setSectorData([])
    setProductData([])
    setRegionData([])
    setProductSectorData([])
    setRegionTransitions([])
    setArchiveDocuments([])
    setDataError('')
    setDataLoading(false)
    setSelectedYear('')
    setSector('SEC001')
    setSelectedProduct('')
    setActivePage('Dashboard')
  }

  useEffect(() => {
    setUnauthorizedHandler(() => {
      resetClientSessionState()
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  useEffect(() => {
    let mounted = true
    async function checkSession() {
      try {
        const response = await getCurrentUser()
        if (mounted && response.authenticated) setUser(response.user)
      } catch {
        if (mounted) setUser(null)
      } finally {
        if (mounted) setAuthLoading(false)
      }
    }
    void checkSession()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (!aiDrawerOpen) return
    void loadLocalAi()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [aiDrawerOpen])

  const unreadDiskusiCount = useMemo(
    () => diskusiIds.filter((id) => id > lastSeenDiskusiId).length,
    [diskusiIds, lastSeenDiskusiId],
  )
  const unreadFeedbackCount = useMemo(
    () => feedbackIds.filter((id) => id > lastSeenFeedbackId).length,
    [feedbackIds, lastSeenFeedbackId],
  )
  const unreadDiscussionCount = unreadDiskusiCount + unreadFeedbackCount

  const markDiscussionsSeen = (channel: 'DISKUSI' | 'FEEDBACK', latestId: number) => {
    if (!user?.username || !latestId) return
    if (channel === 'FEEDBACK') {
      setLastSeenFeedbackId((prev) => {
        const next = Math.max(prev, latestId)
        try {
          localStorage.setItem(`appbisa_last_seen_feedback_${user.username}`, String(next))
        } catch {
          // ignore storage quota errors
        }
        return next
      })
    } else {
      setLastSeenDiskusiId((prev) => {
        const next = Math.max(prev, latestId)
        try {
          localStorage.setItem(`appbisa_last_seen_diskusi_${user.username}`, String(next))
        } catch {
          // ignore storage quota errors
        }
        return next
      })
    }
  }

  async function loadUnreadDiscussions() {
    try {
      const res = await fetchAdminDiscussions()
      if (res.success && Array.isArray(res.data)) {
        setDiskusiIds(res.data.filter((d) => (d.channel || 'DISKUSI') !== 'FEEDBACK').map((d) => d.id))
        setFeedbackIds(res.data.filter((d) => d.channel === 'FEEDBACK').map((d) => d.id))
      }
    } catch {
      // silent fallback
    }
  }

  useEffect(() => {
    if (!user) {
      loadDashboardSeqRef.current += 1
      setDiskusiIds([])
      setFeedbackIds([])
      setLastSeenDiskusiId(0)
      setLastSeenFeedbackId(0)
      return
    }
    try {
      const rawD = localStorage.getItem(`appbisa_last_seen_diskusi_${user.username}`)
      const rawF = localStorage.getItem(`appbisa_last_seen_feedback_${user.username}`)
      const parsedD = rawD ? Number(rawD) : 0
      const parsedF = rawF ? Number(rawF) : 0
      setLastSeenDiskusiId(Number.isFinite(parsedD) ? parsedD : 0)
      setLastSeenFeedbackId(Number.isFinite(parsedF) ? parsedF : 0)
    } catch {
      setLastSeenDiskusiId(0)
      setLastSeenFeedbackId(0)
    }
    if (user.role !== 'ADMIN' && user.username?.toLowerCase() !== 'admin' && user.is_super_admin !== true) {
      const allowedView: DataTabPermission[] = Array.isArray(user.allowed_tabs)
        ? user.allowed_tabs
        : ['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Catatan']
      const firstAllowed =
        navigation.find((item) => {
          if (item.label === 'Log Aktivitas' || item.label === 'Manajemen Data' || item.label === 'Pengaturan') return false
          if (item.label === 'Informasi') {
            return allowedView.includes('Catatan') || allowedView.includes('Diskusi') || allowedView.includes('Feedback')
          }
          return allowedView.includes(item.label as DataTabPermission)
        })?.label || 'Pengaturan'
      setActivePage(firstAllowed)
    }
    void loadDashboardData()
    void loadUnreadDiscussions()
  }, [user])

  async function handleChangeOwnPassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setOwnPwdMsg(null)
    if (!ownPwdCurrent) {
      setOwnPwdMsg({ type: 'error', text: 'Password saat ini wajib diisi.' })
      return
    }
    if (ownPwdNext.length < 6) {
      setOwnPwdMsg({ type: 'error', text: 'Password baru minimal 6 karakter.' })
      return
    }
    if (ownPwdNext !== ownPwdConfirm) {
      setOwnPwdMsg({ type: 'error', text: 'Konfirmasi password baru tidak cocok.' })
      return
    }
    setOwnPwdSaving(true)
    try {
      const res = await changeOwnPassword(ownPwdCurrent, ownPwdNext)
      if (!res.success) {
        setOwnPwdMsg({ type: 'error', text: res.message || 'Gagal mengubah password.' })
        return
      }
      setOwnPwdCurrent('')
      setOwnPwdNext('')
      setOwnPwdConfirm('')
      setOwnPwdMsg({ type: 'success', text: res.message || 'Password berhasil diperbarui.' })
    } catch (err) {
      setOwnPwdMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah password.',
      })
    } finally {
      setOwnPwdSaving(false)
    }
  }

  async function handleUpdateOwnProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!user) return
    setOwnProfileMsg(null)
    const trimmed = ownDisplayName.trim()
    if (!trimmed) {
      setOwnProfileMsg({ type: 'error', text: 'Nama tampilan wajib diisi.' })
      return
    }
    setOwnProfileSaving(true)
    try {
      const res = await updateOwnProfile(trimmed)
      if (!res.success) {
        setOwnProfileMsg({ type: 'error', text: res.message || 'Gagal memperbarui nama tampilan.' })
        return
      }
      const nextName = res.display_name || trimmed
      setUser((prev) => (prev ? { ...prev, display_name: nextName } : prev))
      setOwnDisplayName(nextName)
      setOwnProfileMsg({ type: 'success', text: res.message || 'Nama tampilan berhasil diperbarui.' })
    } catch (err) {
      setOwnProfileMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui nama tampilan.',
      })
    } finally {
      setOwnProfileSaving(false)
    }
  }

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoginError('')
    setLoginLoading(true)
    try {
      const response = await login(loginUsername.trim(), loginPassword)
      if (!response.success || !response.user) throw new Error(response.message || 'Login gagal.')
      setUser(response.user)
      setLoginPassword('')
      setActivePage('Dashboard')
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Terjadi kesalahan saat login.')
    } finally {
      setLoginLoading(false)
    }
  }

  async function handleLogout() {
    if (logoutLoading) return
    setLogoutLoading(true)
    try {
      await logout()
    } catch {
      // Tetap sinkronkan state client meskipun request logout ke server gagal / sesi sudah habis
    } finally {
      resetClientSessionState()
      setLogoutLoading(false)
    }
  }

  const combinedSalesData = useMemo(() => [...salesData, ...korporasiData], [salesData, korporasiData])

  const availableYears = useMemo(() => {
    const allRows = [
      ...combinedSalesData,
      ...stockData,
      ...distribusiData,
      ...lini1Data,
      ...hargaGlobalData,
      ...infoAiData,
    ]
    const years = allRows.map((row) => getYearFromPeriod(getText(row.PERIODE))).filter(Boolean)
    return [...new Set(years)].sort((a, b) => Number(b) - Number(a))
  }, [combinedSalesData, stockData, distribusiData, lini1Data, hargaGlobalData, infoAiData])

  const activeYear = availableYears.includes(selectedYear) ? selectedYear : availableYears[0] ?? ''

  function handleAskDrawerAi(questionText: string) {
    const clean = questionText.trim()
    if (!clean || aiDrawerThinking) return
    const scrollLatestQuestionToTop = () => {
      const container = aiDrawerScrollRef.current
      if (!container) return
      const latestUser = container.querySelector('[data-ai-latest-user="true"]') as HTMLElement | null
      const target = latestUser || (container.querySelector('[data-ai-latest-bot="true"]') as HTMLElement | null)
      if (target) {
        const top = target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 12
        container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
      } else {
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
      }
    }
    const userMsg: LocalAiMessage = { id: `du-${Date.now()}`, role: 'user', text: clean, timestamp: new Date().toISOString() }
    setAiDrawerMessages((prev) => [...prev, userMsg])
    setAiDrawerInput('')
    setAiDrawerThinking(true)
    setTimeout(scrollLatestQuestionToTop, 40)
    setTimeout(async () => {
      const mod = await loadLocalAi()
      const lastAssistant = [...aiDrawerMessages].reverse().find((m) => m.role === 'assistant' && m.reply?.resolvedContext)
      const reply = mod.answerLocalAi(clean, {
        salesData,
        stockData,
        korporasiData,
        distribusiData,
        lini1Data,
        hargaGlobalData,
        infoAiData,
        sectors: sectorData,
        products: productData,
        regions: regionData,
        activeYear,
        regionTransitions,
        documents: archiveDocuments,
        lastContext: lastAssistant?.reply?.resolvedContext,
      })
      const auditId = mod.appendChatAuditEntry({
        username: user?.username || 'unknown',
        userRole: user?.role,
        page: activePage,
        activeYear,
        question: clean,
        reply,
      })
      const botMsg: LocalAiMessage = {
        id: `da-${Date.now()}`,
        role: 'assistant',
        text: reply.headline,
        reply,
        timestamp: new Date().toISOString(),
        auditId,
      }
      const totalStreamWords = [botMsg.text, ...(botMsg.reply?.bullets ?? [])]
        .join(' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
      if (aiDrawerStreamTimerRef.current) {
        window.clearInterval(aiDrawerStreamTimerRef.current)
        aiDrawerStreamTimerRef.current = null
      }
      if (totalStreamWords > 3) {
        const stepSize = Math.max(2, Math.ceil(totalStreamWords / 24))
        let currentCount = stepSize
        setAiDrawerStream({ msgId: botMsg.id, wordCount: currentCount, done: false })
        aiDrawerStreamTimerRef.current = window.setInterval(() => {
          currentCount += stepSize
          if (currentCount >= totalStreamWords) {
            if (aiDrawerStreamTimerRef.current) {
              window.clearInterval(aiDrawerStreamTimerRef.current)
              aiDrawerStreamTimerRef.current = null
            }
            setAiDrawerStream({ msgId: botMsg.id, wordCount: totalStreamWords, done: true })
          } else {
            setAiDrawerStream({ msgId: botMsg.id, wordCount: currentCount, done: false })
          }
        }, 22)
      } else {
        setAiDrawerStream(null)
      }
      setAiDrawerMessages((prev) => [...prev, botMsg])
      setAiDrawerThinking(false)
      setTimeout(scrollLatestQuestionToTop, 60)
    }, 260)
  }

  function toggleDrawerVoice() {
    setAiDrawerVoiceError('')
    if (aiDrawerListening) {
      aiDrawerStopVoiceRef.current?.()
      aiDrawerStopVoiceRef.current = null
      setAiDrawerListening(false)
      return
    }
    let lastTranscript = ''
    setAiDrawerListening(true)
    void loadLocalAi().then((mod) => {
      const stop = mod.startVoiceRecognition({
        onTranscript: (text, isFinal) => {
          lastTranscript = text
          setAiDrawerInput(text)
          if (isFinal && text) {
            aiDrawerStopVoiceRef.current?.()
            aiDrawerStopVoiceRef.current = null
            setAiDrawerListening(false)
            handleAskDrawerAi(text)
            lastTranscript = ''
          }
        },
        onEnd: () => {
          setAiDrawerListening(false)
          aiDrawerStopVoiceRef.current = null
          if (lastTranscript.trim()) {
            handleAskDrawerAi(lastTranscript.trim())
          }
        },
        onError: (msg) => {
          setAiDrawerVoiceError(msg)
          setAiDrawerListening(false)
          aiDrawerStopVoiceRef.current = null
        },
      })
      if (!stop) {
        setAiDrawerListening(false)
      } else {
        aiDrawerStopVoiceRef.current = stop
      }
    })
  }

  const availableProducts = useMemo(() => {
    const normProd = (s: string) => s.trim().toUpperCase().replace('AMMONIA', 'AMONIA')

    if (activePage === 'Lini 1') {
      const lini1ProdIds = new Set(lini1Data.map((r) => getText(r.PRODUK_ID)).filter(Boolean))
      const filtered = productData.filter((p) => isRowActive(p) && (lini1ProdIds.size === 0 || lini1ProdIds.has(getText(p.PRODUK_ID))))
      return filtered.sort((a, b) => {
        const aUrea = getText(a.NAMA_PRODUK).toUpperCase().includes('UREA') ? 0 : 1
        const bUrea = getText(b.NAMA_PRODUK).toUpperCase().includes('UREA') ? 0 : 1
        if (aUrea !== bUrea) return aUrea - bUrea
        return getText(a.NAMA_PRODUK).localeCompare(getText(b.NAMA_PRODUK), 'id')
      })
    }

    if (activePage === 'Harga Global') {
      const hgProds = new Set(hargaGlobalData.map((r) => normProd(getText(r.PRODUK))).filter(Boolean))
      const filtered = productData.filter((p) => isRowActive(p) && (hgProds.size === 0 || hgProds.has(normProd(getText(p.NAMA_PRODUK)))))
      return filtered.sort((a, b) => {
        const aUrea = getText(a.NAMA_PRODUK).toUpperCase().includes('UREA') ? 0 : 1
        const bUrea = getText(b.NAMA_PRODUK).toUpperCase().includes('UREA') ? 0 : 1
        if (aUrea !== bUrea) return aUrea - bUrea
        return getText(a.NAMA_PRODUK).localeCompare(getText(b.NAMA_PRODUK), 'id')
      })
    }

    const productIds = productSectorData
      .filter((item) => getText(item.SEKTOR_ID) === sector)
      .map((item) => getText(item.PRODUK_ID))

    const filtered = productData.filter((product) => {
      if (!isRowActive(product)) return false
      if (productIds.length === 0) return true
      return productIds.includes(getText(product.PRODUK_ID))
    })

    return filtered.sort((a, b) => {
      const aUrea = getText(a.NAMA_PRODUK).toUpperCase().includes('UREA') ? 0 : 1
      const bUrea = getText(b.NAMA_PRODUK).toUpperCase().includes('UREA') ? 0 : 1
      if (aUrea !== bUrea) return aUrea - bUrea
      return getText(a.NAMA_PRODUK).localeCompare(getText(b.NAMA_PRODUK), 'id')
    })
  }, [productSectorData, productData, sector, activePage, lini1Data, hargaGlobalData])

  useEffect(() => {
    setSectorExpanded(false)
    setProductExpanded(false)
  }, [activePage])

  useEffect(() => {
    function handleOutside(e: PointerEvent) {
      if (sectorExpanded && sectorPillRef.current && !sectorPillRef.current.contains(e.target as Node)) {
        setSectorExpanded(false)
      }
      if (productExpanded && productDockRef.current && !productDockRef.current.contains(e.target as Node)) {
        setProductExpanded(false)
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    return () => document.removeEventListener('pointerdown', handleOutside)
  }, [sectorExpanded, productExpanded])

  useEffect(() => {
    if (availableProducts.length === 0) return setSelectedProduct('')
    if (!availableProducts.some((p) => getText(p.PRODUK_ID) === selectedProduct)) {
      setSelectedProduct(getText(availableProducts[0].PRODUK_ID))
    }
  }, [availableProducts, selectedProduct])

  const activeProduct = useMemo(() => {
    if (availableProducts.some((p) => getText(p.PRODUK_ID) === selectedProduct)) return selectedProduct
    return availableProducts.length > 0 ? getText(availableProducts[0].PRODUK_ID) : ''
  }, [availableProducts, selectedProduct])

  const filteredSales = useMemo(
    () =>
      combinedSalesData.filter(
        (row) =>
          activeYear !== '' &&
          getYearFromPeriod(getText(row.PERIODE)) === activeYear &&
          getText(row.SEKTOR_ID) === sector &&
          activeProduct !== '' &&
          getText(row.PRODUK_ID) === activeProduct,
      ),
    [combinedSalesData, activeYear, sector, activeProduct],
  )

  const filteredSalesBySector = useMemo(
    () =>
      combinedSalesData.filter(
        (row) =>
          activeYear !== '' &&
          getYearFromPeriod(getText(row.PERIODE)) === activeYear &&
          getText(row.SEKTOR_ID) === sector,
      ),
    [combinedSalesData, activeYear, sector],
  )

  const filteredStock = useMemo(
    () =>
      stockData.filter(
        (row) =>
          activeYear !== '' &&
          getYearFromPeriod(getText(row.PERIODE)) === activeYear &&
          getText(row.SEKTOR_ID) === sector &&
          activeProduct !== '' &&
          getText(row.PRODUK_ID) === activeProduct &&
          getText(row.JENIS_STOK).toUpperCase() === 'AKTUAL',
      ),
    [stockData, activeYear, sector, activeProduct],
  )

  const isKorporasiSector = useMemo(
    () =>
      sector === 'SEC003' ||
      (!filteredSalesBySector.some((r) => getText(r.WILAYAH_ID)) && filteredSalesBySector.some((r) => getText(r.PASAR))),
    [sector, filteredSalesBySector],
  )

  const isSubsidiSector = useMemo(() => {
    const secName = getText(sectorData.find((s) => getText(s.SEKTOR_ID) === sector)?.NAMA_SEKTOR).toUpperCase()
    return secName ? secName.includes('SUBSIDI') : sector === 'SEC001'
  }, [sector, sectorData])
  const targetLabel = isSubsidiSector ? 'Alokasi' : 'RKAP'
  const targetLabelLower = isSubsidiSector ? 'alokasi' : 'RKAP'

  const availableScopeOptions = useMemo(() => {
    if (isKorporasiSector) {
      const markets = [
        ...new Set(filteredSalesBySector.map((r) => getText(r.PASAR).toUpperCase()).filter(Boolean)),
      ].sort((a, b) => {
        if (a === 'DALAM NEGERI') return -1
        if (b === 'DALAM NEGERI') return 1
        return a.localeCompare(b, 'id')
      })
      return markets.map((m) => ({ value: m, label: toTitleCase(m) }))
    }
    const presentIds = new Set([
      ...filteredSales.map((r) => getText(r.WILAYAH_ID)).filter(Boolean),
      ...filteredStock.map((r) => getText(r.WILAYAH_ID)).filter(Boolean),
    ])
    const base = regionData.filter((r) => isRowActive(r) && (presentIds.size === 0 || presentIds.has(getText(r.WILAYAH_ID))))
    return base
      .sort((a, b) => getText(a.NAMA_WILAYAH).localeCompare(getText(b.NAMA_WILAYAH), 'id'))
      .map((r) => ({ value: getText(r.WILAYAH_ID), label: toTitleCase(getText(r.NAMA_WILAYAH)) }))
  }, [isKorporasiSector, regionData, filteredSales, filteredSalesBySector, filteredStock])

  const defaultScopeValue = isKorporasiSector ? 'ALL' : 'NASIONAL'

  const activeProvince = useMemo(() => {
    if (selectedProvince !== defaultScopeValue && availableScopeOptions.some((o) => o.value === selectedProvince)) {
      return selectedProvince
    }
    return defaultScopeValue
  }, [defaultScopeValue, selectedProvince, availableScopeOptions])

  const isAllScope = activeProvince === 'NASIONAL' || activeProvince === 'ALL'

  const ytdMonth = useMemo(() => {
    if (!activeYear) return 0
    const months = combinedSalesData
      .filter(
        (row) =>
          getYearFromPeriod(getText(row.PERIODE)) === activeYear &&
          getText(row.SEKTOR_ID) === sector &&
          (isAllScope
            ? true
            : isKorporasiSector
              ? getText(row.PASAR).toUpperCase() === activeProvince.toUpperCase()
              : getText(row.WILAYAH_ID) === activeProvince) &&
          getText(row.JENIS_DATA).toUpperCase() === 'REALISASI' &&
          parseNumber(row.TONASE) > 0,
      )
      .map((row) => getMonthFromPeriod(getText(row.PERIODE)))
      .filter((m) => m >= 1 && m <= 12)
    return months.length > 0 ? Math.max(...months) : 12
  }, [combinedSalesData, activeYear, sector, isKorporasiSector, isAllScope, activeProvince])

  const categoryProductIds = useMemo(() => {
    const sectorProductIds = new Set(
      productSectorData.filter((i) => getText(i.SEKTOR_ID) === sector).map((i) => getText(i.PRODUK_ID)),
    )
    const matchCategory = (product: DataRecord, keywords: string[]) => {
      const nameOrCat = (getText(product.KATEGORI) || getText(product.NAMA_PRODUK)).toUpperCase()
      const inSector = sectorProductIds.size === 0 || sectorProductIds.has(getText(product.PRODUK_ID))
      return inSector && isRowActive(product) && keywords.some((kw) => nameOrCat.includes(kw))
    }
    const allActiveInSector = productData
      .filter((p) => {
        const mappedSectorIds = productSectorData
          .filter((ps) => getText(ps.PRODUK_ID) === getText(p.PRODUK_ID))
          .map((ps) => getText(ps.SEKTOR_ID))
        const inSector = mappedSectorIds.length === 0 || mappedSectorIds.includes(sector)
        return inSector && isRowActive(p)
      })
      .map((p) => getText(p.PRODUK_ID))
    return {
      ALL: allActiveInSector,
      UREA: productData.filter((p) => matchCategory(p, ['UREA'])).map((p) => getText(p.PRODUK_ID)),
      NPK: productData.filter((p) => matchCategory(p, ['NPK'])).map((p) => getText(p.PRODUK_ID)),
      AMONIA: productData.filter((p) => matchCategory(p, ['AMONIA', 'AMMONIA'])).map((p) => getText(p.PRODUK_ID)),
    }
  }, [productData, productSectorData, sector])

  function calculateCategoryKPI(category: 'ALL' | 'UREA' | 'NPK' | 'AMONIA'): CategoryKPI {
    const productIds = categoryProductIds[category]
    const available = productIds.length > 0
    const matchesMarket = (row: DataRecord) =>
      isAllScope
        ? true
        : isKorporasiSector
          ? getText(row.PASAR).toUpperCase() === activeProvince.toUpperCase()
          : getText(row.WILAYAH_ID) === activeProvince
    const currentYearRows = combinedSalesData.filter((row) => {
      const year = getYearFromPeriod(getText(row.PERIODE))
      return (
        year === activeYear &&
        getText(row.SEKTOR_ID) === sector &&
        productIds.includes(getText(row.PRODUK_ID)) &&
        matchesMarket(row)
      )
    })
    const previousYear = String(Number(activeYear) - 1)
    const previousRows = combinedSalesData.filter((row) => {
      const year = getYearFromPeriod(getText(row.PERIODE))
      const month = getMonthFromPeriod(getText(row.PERIODE))
      return (
        year === previousYear &&
        month >= 1 &&
        month <= ytdMonth &&
        getText(row.SEKTOR_ID) === sector &&
        productIds.includes(getText(row.PRODUK_ID)) &&
        matchesMarket(row) &&
        getText(row.JENIS_DATA).toUpperCase() === 'REALISASI'
      )
    })

    let realisasi = 0
    let alokasi = 0
    let previousRealization = 0
    const monthlySeries = Array.from({ length: 12 }, () => 0)
    currentYearRows.forEach((row) => {
      const jenis = getText(row.JENIS_DATA).toUpperCase()
      const tonase = parseNumber(row.TONASE)
      const month = getMonthFromPeriod(getText(row.PERIODE))
      if (jenis === 'REALISASI' && month >= 1 && month <= ytdMonth) {
        realisasi += tonase
        monthlySeries[month - 1] += tonase
      }
      if (jenis === 'ALOKASI' && month >= 1 && month <= 12) alokasi += tonase
    })
    previousRows.forEach((row) => { previousRealization += parseNumber(row.TONASE) })

    return {
      category,
      available,
      realisasi,
      alokasi,
      achievement: alokasi > 0 ? (realisasi / alokasi) * 100 : 0,
      growth: previousRealization > 0 ? (realisasi / previousRealization - 1) * 100 : null,
      previousRealization,
      monthlySeries,
    }
  }

  const kpiTotalPenjualan = useMemo(() => calculateCategoryKPI('ALL'), [combinedSalesData, activeYear, sector, ytdMonth, categoryProductIds, isKorporasiSector, isAllScope, activeProvince])
  const kpiUrea = useMemo(() => calculateCategoryKPI('UREA'), [combinedSalesData, activeYear, sector, ytdMonth, categoryProductIds, isKorporasiSector, isAllScope, activeProvince])
  const kpiNpk = useMemo(() => calculateCategoryKPI('NPK'), [combinedSalesData, activeYear, sector, ytdMonth, categoryProductIds, isKorporasiSector, isAllScope, activeProvince])
  const kpiAmonia = useMemo(() => calculateCategoryKPI('AMONIA'), [combinedSalesData, activeYear, sector, ytdMonth, categoryProductIds, isKorporasiSector, isAllScope, activeProvince])
  const productName = (id: string) => getText(productData.find((i) => getText(i.PRODUK_ID) === id)?.NAMA_PRODUK) || id

  const activeProvinceName = useMemo(() => {
    if (activeProvince === 'NASIONAL') return 'NASIONAL'
    if (activeProvince === 'ALL') return 'SEMUA PASAR'
    return availableScopeOptions.find((o) => o.value === activeProvince)?.label || 'Provinsi'
  }, [availableScopeOptions, activeProvince])

  const activeSectorLabel = useMemo(() => {
    if (isKorporasiSector) return 'Korporasi'
    return toTitleCase(getText(sectorData.find((s) => getText(s.SEKTOR_ID) === sector)?.NAMA_SEKTOR) || sector)
  }, [isKorporasiSector, sectorData, sector])

  const heatmapRegionRows = useMemo<HeatmapRegionRow[]>(() => {
    if (isKorporasiSector) return []
    const byId = new Map<string, HeatmapRegionRow>()
    const getOrCreate = (wilayahId: string) => {
      let cur = byId.get(wilayahId)
      if (!cur) {
        const reg = regionData.find((r) => getText(r.WILAYAH_ID) === wilayahId)
        cur = {
          wilayahId,
          namaWilayah: toTitleCase(getText(reg?.NAMA_WILAYAH) || wilayahId),
          alokasi: 0,
          realisasi: 0,
          stokAkhir: null,
        }
        byId.set(wilayahId, cur)
      }
      return cur
    }
    for (const r of filteredSales) {
      const wid = getText(r.WILAYAH_ID)
      if (!wid) continue
      const row = getOrCreate(wid)
      const jenis = getText(r.JENIS_DATA).toUpperCase()
      const ton = parseNumber(r.TONASE)
      if (jenis === 'ALOKASI') row.alokasi += ton
      else if (jenis === 'REALISASI') row.realisasi += ton
    }
    const latestStockByRegion = new Map<string, { periode: string; total: number }>()
    for (const s of filteredStock) {
      const wid = getText(s.WILAYAH_ID)
      if (!wid) continue
      const per = getText(s.PERIODE)
      const ton = parseNumber(s.TONASE)
      const prev = latestStockByRegion.get(wid)
      if (!prev || per > prev.periode) {
        latestStockByRegion.set(wid, { periode: per, total: ton })
      } else if (per === prev.periode) {
        prev.total += ton
      }
    }
    for (const [wid, st] of latestStockByRegion.entries()) {
      const row = getOrCreate(wid)
      row.stokAkhir = st.total
    }
    return [...byId.values()].filter((r) => r.alokasi > 0 || r.realisasi > 0 || r.stokAkhir !== null)
  }, [isKorporasiSector, filteredSales, filteredStock, regionData])

  const heatmapMarketRows = useMemo<HeatmapMarketRow[]>(() => {
    if (!isKorporasiSector) return []
    const dn: HeatmapMarketRow = { pasar: 'DALAM NEGERI', alokasi: 0, realisasi: 0 }
    const ek: HeatmapMarketRow = { pasar: 'EKSPOR', alokasi: 0, realisasi: 0 }
    for (const r of filteredSales) {
      const pasar = getText(r.PASAR).toUpperCase()
      const target = pasar.includes('EKSPOR') ? ek : pasar.includes('DALAM NEGERI') ? dn : null
      if (!target) continue
      const jenis = getText(r.JENIS_DATA).toUpperCase()
      const ton = parseNumber(r.TONASE)
      if (jenis === 'ALOKASI') target.alokasi += ton
      else if (jenis === 'REALISASI') target.realisasi += ton
    }
    return [dn, ek]
  }, [isKorporasiSector, filteredSales])

  const scopedSales = useMemo(() => {
    if (isAllScope) return filteredSales
    if (isKorporasiSector) {
      return filteredSales.filter((r) => getText(r.PASAR).toUpperCase() === activeProvince.toUpperCase())
    }
    return filteredSales.filter((r) => getText(r.WILAYAH_ID) === activeProvince)
  }, [filteredSales, isAllScope, activeProvince, isKorporasiSector])

  const scopedStock = useMemo(() => {
    if (isKorporasiSector) return []
    if (isAllScope) return filteredStock
    return filteredStock.filter((r) => getText(r.WILAYAH_ID) === activeProvince)
  }, [filteredStock, isAllScope, activeProvince, isKorporasiSector])

  const scopedSalesBySector = useMemo(() => {
    if (isAllScope) return filteredSalesBySector
    if (isKorporasiSector) {
      return filteredSalesBySector.filter((r) => getText(r.PASAR).toUpperCase() === activeProvince.toUpperCase())
    }
    return filteredSalesBySector.filter((r) => getText(r.WILAYAH_ID) === activeProvince)
  }, [filteredSalesBySector, isAllScope, activeProvince, isKorporasiSector])

  const dashboardTrendOption = useMemo(() => {
    const monthly = Array.from({ length: 12 }, () => ({ alokasi: 0, realisasi: 0, stok: 0 }))
    scopedSales.forEach((row) => {
      const match = /^(\d{4})-(\d{1,2})$/.exec(getText(row.PERIODE))
      if (!match || match[1] !== activeYear) return
      const m = Number(match[2])
      if (m < 1 || m > 12) return
      const jenis = getText(row.JENIS_DATA).toUpperCase()
      if (jenis === 'ALOKASI') monthly[m - 1].alokasi += parseNumber(row.TONASE)
      if (jenis === 'REALISASI') monthly[m - 1].realisasi += parseNumber(row.TONASE)
    })
    scopedStock.forEach((row) => {
      const match = /^(\d{4})-(\d{1,2})$/.exec(getText(row.PERIODE))
      if (!match || match[1] !== activeYear) return
      const m = Number(match[2])
      if (m >= 1 && m <= 12) monthly[m - 1].stok += parseNumber(row.TONASE)
    })

    return {
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${formatTon(v)} ton` },
      legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
      grid: { left: 15, right: 20, top: 20, bottom: 45, containLabel: true },
      xAxis: { type: 'category', data: MONTH_SHORT_NAMES, axisLabel: { color: '#64748b', fontSize: 10 }, axisLine: { lineStyle: { color: '#e2e8f0' } } },
      yAxis: {
        type: 'value',
        axisLabel: {
          color: '#64748b',
          fontSize: 10,
          formatter: (v: number) => new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(v),
        },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      series: isKorporasiSector
        ? [
          {
            name: 'Realisasi',
            type: 'bar',
            barWidth: '48%',
            data: monthly.map((i) => i.realisasi),
            itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
          },
          {
            name: targetLabel,
            type: 'line',
            smooth: true,
            showSymbol: false,
            lineStyle: { width: 3, color: '#25A6D9' },
            itemStyle: { color: '#25A6D9' },
            areaStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: 'rgba(37, 166, 217, 0.20)' },
                  { offset: 1, color: 'rgba(37, 166, 217, 0.0)' },
                ],
              },
            },
            data: monthly.map((i) => i.alokasi),
          },
        ]
        : [
          {
            name: 'Stok',
            type: 'bar',
            barWidth: '48%',
            data: monthly.map((i) => i.stok),
            itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
          },
          {
            name: targetLabel,
            type: 'line',
            smooth: true,
            showSymbol: false,
            lineStyle: { width: 2.5, color: '#204473' },
            itemStyle: { color: '#204473' },
            areaStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: 'rgba(32, 68, 115, 0.16)' },
                  { offset: 1, color: 'rgba(32, 68, 115, 0.0)' },
                ],
              },
            },
            data: monthly.map((i) => i.alokasi),
          },
          {
            name: 'Realisasi',
            type: 'line',
            smooth: true,
            showSymbol: false,
            lineStyle: {
              width: 3,
              color: '#25A6D9',
            },
            itemStyle: { color: '#25A6D9' },
            areaStyle: {
              color: {
                type: 'linear',
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: 'rgba(37, 166, 217, 0.22)' },
                  { offset: 1, color: 'rgba(37, 166, 217, 0.0)' },
                ],
              },
            },
            data: monthly.map((i) => i.realisasi),
          },
        ],
    }
  }, [scopedSales, scopedStock, activeYear, isKorporasiSector, targetLabel])

  const dashboardProductOption = useMemo(() => {
    const totals: Record<string, number> = {}
    scopedSalesBySector.forEach((row) => {
      if (getText(row.JENIS_DATA).toUpperCase() !== 'REALISASI') return
      const id = getText(row.PRODUK_ID)
      if (id) totals[id] = (totals[id] ?? 0) + parseNumber(row.TONASE)
    })
    const data = Object.entries(totals)
      .map(([id, value]) => {
        const name = productName(id)
        const isAmonia = name.toUpperCase().includes('AMONIA') || name.toUpperCase().includes('AMMONIA')
        return isAmonia ? { name, value, itemStyle: { color: '#F2CE16' } } : { name, value }
      })
      .filter((i) => i.value > 0)
    return {
      color: ['#204473', '#25A6D9', '#55A63F', '#F2A341', '#94a3b8'],
      tooltip: {
        trigger: 'item',
        formatter: (p: { name: string; value: number; percent: number }) => `${p.name}<br/>${formatTon(p.value)} ton (${p.percent}%)`,
      },
      legend: { orient: 'horizontal', bottom: 0, textStyle: { color: '#64748b', fontSize: 10 } },
      series: [
        {
          name: 'Realisasi Produk',
          type: 'pie',
          radius: ['43%', '70%'],
          center: ['50%', '43%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 5, borderColor: '#fff', borderWidth: 2 },
          label: { show: false },
          data,
        },
      ],
    }
  }, [scopedSalesBySector, productData])

  // Snapshot Ringkasan Lintas Modul untuk Dashboard (Stok, Distribusi, Lini 1, Harga Global)
  const operationalSnapshots = useMemo(() => {
    // 1. Stok (bulan terakhir posisi tahun aktif)
    const aktByMonth = Array.from({ length: 12 }, () => 0)
    const safByMonth = Array.from({ length: 12 }, () => 0)
    let lastStokIdx = -1
    stockData.forEach((r) => {
      if (
        getYearFromPeriod(getText(r.PERIODE)) !== activeYear ||
        (sector && getText(r.SEKTOR_ID) !== sector) ||
        (activeProduct && getText(r.PRODUK_ID) !== activeProduct) ||
        (!isKorporasiSector && !isAllScope && getText(r.WILAYAH_ID) && getText(r.WILAYAH_ID) !== activeProvince)
      ) {
        return
      }
      const m = getMonthFromPeriod(getText(r.PERIODE))
      if (m < 1 || m > 12) return
      const val = parseNumber(r.TONASE)
      const j = getText(r.JENIS_STOK).toUpperCase()
      if (j === 'AKTUAL') aktByMonth[m - 1] += val
      else if (j === 'SAFETY') safByMonth[m - 1] += val
      if (val > 0 && m - 1 > lastStokIdx) lastStokIdx = m - 1
    })
    const stokAktual = lastStokIdx >= 0 ? aktByMonth[lastStokIdx] : 0
    const stokSafety = lastStokIdx >= 0 ? safByMonth[lastStokIdx] : 0
    const stokPct = stokSafety > 0 ? (stokAktual / stokSafety) * 100 : 0
    const stokMonthLabel = lastStokIdx >= 0 ? `${MONTH_SHORT_NAMES[lastStokIdx]} ${activeYear}` : activeYear || '—'

    // 2. Distribusi
    let distTotal = 0
    let distTruk = 0
    let distKapal = 0
    distribusiData.forEach((r) => {
      if (
        getYearFromPeriod(getText(r.PERIODE)) !== activeYear ||
        (sector && getText(r.SEKTOR_ID) !== sector) ||
        (activeProduct && getText(r.PRODUK_ID) !== activeProduct) ||
        (!isKorporasiSector && !isAllScope && getText(r.WILAYAH_ID) && getText(r.WILAYAH_ID) !== activeProvince)
      ) {
        return
      }
      const val = parseNumber(r.TONASE)
      const tr = getText(r.TRANSPORTASI).toUpperCase()
      distTotal += val
      if (tr === 'TRUK') distTruk += val
      else if (tr === 'KAPAL') distKapal += val
    })
    const trukPct = distTotal > 0 ? (distTruk / distTotal) * 100 : 0
    const kapalPct = distTotal > 0 ? (distKapal / distTotal) * 100 : 0

    // 3. Lini 1
    let l1Prod = 0
    let l1Exp = 0
    lini1Data.forEach((r) => {
      if (getYearFromPeriod(getText(r.PERIODE)) !== activeYear) return
      if (activeProduct && getText(r.PRODUK_ID) !== activeProduct) return
      l1Prod += parseNumber(r.PRODUKSI)
      l1Exp += parseNumber(r.CURAH) + parseNumber(r.SUBSIDI) + parseNumber(r.NON_SUBSIDI)
    })
    const l1Pct = l1Prod > 0 ? (l1Exp / l1Prod) * 100 : 0

    // 4. Harga Global
    const normProd = (s: string) => s.trim().toUpperCase().replace('AMMONIA', 'AMONIA')
    const activeProdNorm = activeProduct ? normProd(productName(activeProduct)) : ''
    const byMarket: Record<string, { sum: number; count: number }> = {}
    const filteredHg = hargaGlobalData.filter((r) => getYearFromPeriod(getText(r.PERIODE)) === activeYear)
    const matchedHg = activeProdNorm
      ? filteredHg.filter((r) => normProd(getText(r.PRODUK)) === activeProdNorm)
      : filteredHg
    const hgSource = matchedHg.length > 0 ? matchedHg : filteredHg
    hgSource.forEach((r) => {
      const val = parseNumber(r.HARGA)
      if (val <= 0) return
      const mkt = getText(r.WILAYAH_PASAR) || 'GLOBAL'
      if (!byMarket[mkt]) byMarket[mkt] = { sum: 0, count: 0 }
      byMarket[mkt].sum += val
      byMarket[mkt].count += 1
    })
    const marketAvgs = Object.entries(byMarket)
      .map(([name, d]) => ({ name, avg: d.count > 0 ? d.sum / d.count : 0 }))
      .sort((a, b) => b.avg - a.avg)
    const hgGrandAvg =
      marketAvgs.length > 0 ? marketAvgs.reduce((s, m) => s + m.avg, 0) / marketAvgs.length : 0

    // 5. Korporasi (Bauran Pasar, Serapan Alokasi, & Rata-rata / Puncak Bulanan)
    let korpReal = 0
    let korpAlok = 0
    let korpDom = 0
    let korpEks = 0
    let korpAmonia = 0
    const korpByMonth = Array.from({ length: 12 }, () => 0)
    scopedSales.forEach((r) => {
      const val = parseNumber(r.TONASE)
      const jenis = getText(r.JENIS_DATA).toUpperCase()
      if (jenis === 'ALOKASI') {
        korpAlok += val
        return
      }
      if (jenis !== 'REALISASI') return
      korpReal += val
      const m = getMonthFromPeriod(getText(r.PERIODE))
      if (m >= 1 && m <= 12) korpByMonth[m - 1] += val
      const pasar = getText(r.PASAR).toUpperCase()
      if (pasar.includes('EKSPOR') || pasar.includes('EXPORT')) korpEks += val
      else korpDom += val
      const pName = normProd(productName(getText(r.PRODUK_ID)))
      if (pName.includes('AMONIA')) korpAmonia += val
    })
    const korpDomPct = korpReal > 0 ? (korpDom / korpReal) * 100 : 0
    const korpEksPct = korpReal > 0 ? (korpEks / korpReal) * 100 : 0
    const korpAlokPct = korpAlok > 0 ? (korpReal / korpAlok) * 100 : 0
    const korpAmoniaPct = korpReal > 0 ? (korpAmonia / korpReal) * 100 : 0
    const korpActiveMonths = korpByMonth.filter((v) => v > 0).length
    const korpMonthlyAvg = korpActiveMonths > 0 ? korpReal / korpActiveMonths : 0
    let korpPeakVal = 0
    let korpPeakIdx = -1
    korpByMonth.forEach((v, idx) => {
      if (v > korpPeakVal) {
        korpPeakVal = v
        korpPeakIdx = idx
      }
    })
    const korpPeakLabel = korpPeakIdx >= 0 ? `${MONTH_SHORT_NAMES[korpPeakIdx]} ${activeYear}` : '—'
    const korpAvgVsPeakPct = korpPeakVal > 0 ? (korpMonthlyAvg / korpPeakVal) * 100 : 0

    return {
      stok: { aktual: stokAktual, safety: stokSafety, pct: stokPct, monthLabel: stokMonthLabel },
      dist: { total: distTotal, truk: distTruk, kapal: distKapal, trukPct, kapalPct },
      lini1: { prod: l1Prod, exp: l1Exp, pct: l1Pct },
      harga: { avg: hgGrandAvg, markets: marketAvgs.slice(0, 3), totalMarkets: marketAvgs.length },
      korp: {
        totalReal: korpReal,
        totalAlok: korpAlok,
        pctAlok: korpAlokPct,
        domPct: korpDomPct,
        eksPct: korpEksPct,
        amoniaPct: korpAmoniaPct,
        monthlyAvg: korpMonthlyAvg,
        peakVal: korpPeakVal,
        peakLabel: korpPeakLabel,
        activeMonths: korpActiveMonths,
        avgVsPeakPct: korpAvgVsPeakPct,
      },
    }
  }, [stockData, distribusiData, lini1Data, hargaGlobalData, scopedSales, activeYear, sector, activeProduct, productData, isKorporasiSector, isAllScope, activeProvince])

  const sectorChips = useMemo(
    () =>
      sectorData
        .filter(isRowActive)
        .sort((a, b) => getText(a.SEKTOR_ID).localeCompare(getText(b.SEKTOR_ID)))
        .map((item) => {
          const raw = getText(item.NAMA_SEKTOR)
          const label = raw ? raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase() : getText(item.SEKTOR_ID)
          return { id: getText(item.SEKTOR_ID), label }
        }),
    [sectorData],
  )

  const visibleSectorChips = useMemo(() => {
    if (activePage !== 'Stok' && activePage !== 'Distribusi') return sectorChips
    const source = activePage === 'Stok' ? stockData : distribusiData
    const presentIds = new Set(source.map((r) => getText(r.SEKTOR_ID)).filter(Boolean))
    const matched = sectorChips.filter((s) => presentIds.has(s.id))
    return matched.length > 0 ? matched : sectorChips
  }, [activePage, sectorChips, stockData, distribusiData])

  useEffect(() => {
    if (
      (activePage === 'Stok' || activePage === 'Distribusi') &&
      visibleSectorChips.length > 0 &&
      !visibleSectorChips.some((s) => s.id === sector)
    ) {
      setSector(visibleSectorChips[0].id)
    }
  }, [activePage, visibleSectorChips, sector])

  // Info pembaruan data kontekstual sesuai halaman, sektor & tahun aktif
  const activeFreshnessInfo = useMemo(() => {
    const pickRows = (): DataRecord[] => {
      if (activePage === 'Stok') {
        return stockData.filter(
          (r) => getYearFromPeriod(getText(r.PERIODE)) === activeYear && (!sector || getText(r.SEKTOR_ID) === sector),
        )
      }
      if (activePage === 'Distribusi') {
        return distribusiData.filter(
          (r) => getYearFromPeriod(getText(r.PERIODE)) === activeYear && (!sector || getText(r.SEKTOR_ID) === sector),
        )
      }
      if (activePage === 'Lini 1') {
        return lini1Data.filter((r) => getYearFromPeriod(getText(r.PERIODE)) === activeYear)
      }
      if (activePage === 'Harga Global') {
        return hargaGlobalData.filter((r) => getYearFromPeriod(getText(r.PERIODE)) === activeYear)
      }
      return scopedSalesBySector.filter(
        (r) => getText(r.JENIS_DATA).toUpperCase() === 'REALISASI' && parseNumber(r.TONASE) > 0,
      )
    }

    const rows = pickRows()
    const tsKeys = ['UPDATED_AT', 'updated_at', 'LAST_UPDATE', 'last_update', 'CREATED_AT', 'created_at', 'TIMESTAMP', 'timestamp']
    let latestTs = 0
    let latestPeriod = ''
    for (const row of rows) {
      const p = getText(row.PERIODE)
      if (p && p > latestPeriod) latestPeriod = p
      for (const k of tsKeys) {
        const raw = getText(row[k])
        if (!raw) continue
        const parsed = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T'))
        if (!Number.isNaN(parsed) && parsed > latestTs) latestTs = parsed
      }
    }

    if (latestTs > 0) {
      const dt = new Date(latestTs)
      const now = new Date()
      const sameDay =
        dt.getFullYear() === now.getFullYear() &&
        dt.getMonth() === now.getMonth() &&
        dt.getDate() === now.getDate()
      const diffDays = Math.floor((now.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24))
      const timeStr = dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':')
      const dateStr = dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
      if (sameDay) {
        return {
          label: `Diperbarui hari ini, ${timeStr}`,
          mobileLabel: `Diperbarui hari ini, ${timeStr}`,
          title: `Pembaruan input terakhir pada data yang sedang ditampilkan: ${dateStr} pukul ${timeStr}`,
          tone: 'fresh' as const,
        }
      }
      return {
        label: `Update terakhir: ${dateStr}`,
        mobileLabel: `Update terakhir: ${dateStr}`,
        title: `Pembaruan input terakhir pada data yang sedang ditampilkan: ${dateStr} pukul ${timeStr}`,
        tone: diffDays > 3 ? ('stale' as const) : ('normal' as const),
      }
    }

    if (latestPeriod) {
      const m = getMonthFromPeriod(latestPeriod)
      const y = getYearFromPeriod(latestPeriod)
      const periodFullText = m >= 1 && m <= 12 && y ? `${MONTH_FULL_NAMES[m - 1]} ${y}` : latestPeriod
      const periodShortText = m >= 1 && m <= 12 && y ? `${MONTH_SHORT_NAMES[m - 1]} ${y}` : latestPeriod
      return {
        label: `Data s.d. ${periodFullText}`,
        mobileLabel: `Data s.d. ${periodShortText}`,
        title: 'Menampilkan periode realisasi terbaru yang sudah terisi untuk filter aktif',
        tone: 'period' as const,
      }
    }

    return {
      label: activePage === 'Dashboard' || activePage === 'Penjualan' ? 'Belum ada realisasi periode ini' : 'Belum ada data periode ini',
      mobileLabel: activePage === 'Dashboard' || activePage === 'Penjualan' ? 'Belum ada realisasi' : 'Belum ada data',
      title: 'Belum ada baris data untuk filter yang dipilih',
      tone: 'period' as const,
    }
  }, [activePage, activeYear, sector, stockData, distribusiData, lini1Data, hargaGlobalData, scopedSalesBySector])

  // Pengingat kesegaran data bulanan otomatis (di atas early return agar aman Rules of Hooks)
  const monthlyDataReminder = useMemo(() => {
    const now = new Date()
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const expY = prevDate.getFullYear()
    const expM = String(prevDate.getMonth() + 1).padStart(2, '0')
    const expectedYm = `${expY}-${expM}`
    const expectedLabel = `${MONTH_SHORT_NAMES[prevDate.getMonth()]} ${expY}`

    const modules: Array<{ name: string; rows: DataRecord[] }> = [
      { name: 'Penjualan', rows: salesData },
      { name: 'Stok', rows: stockData },
      { name: 'Distribusi', rows: distribusiData },
      { name: 'Lini 1', rows: lini1Data },
      { name: 'Harga Global', rows: hargaGlobalData },
    ]

    const missing: string[] = []
    for (const mod of modules) {
      if (!mod.rows || mod.rows.length === 0) continue
      let maxYm = ''
      for (const r of mod.rows) {
        const p = getText(r.PERIODE)
        if (/^\d{4}-\d{2}$/.test(p) && p > maxYm) maxYm = p
      }
      if (maxYm && maxYm < expectedYm) missing.push(mod.name)
    }
    return { expectedLabel, missing }
  }, [salesData, stockData, distribusiData, lini1Data, hargaGlobalData])

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="text-center">
          <LoaderCircle size={38} className="mx-auto animate-spin text-[#204473]" />
          <p className="mt-4 text-sm font-medium leading-relaxed text-slate-600">
            Menyiapkan data
            <br className="sm:hidden" />
            <span className="hidden sm:inline"> </span>
            Adm Pemasaran &amp; Penjualan
          </p>
        </div>
      </div>
    )
  }

  const navigateToPage = (nextPage: string) => {
    if (activePage === 'Manajemen Data' && mgmtDirty && nextPage !== 'Manajemen Data') {
      setPendingPageNav(nextPage)
      return
    }
    setActivePage(nextPage)
  }



  if (!user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#122643] via-[#204473] to-[#163156] p-4 sm:p-6">
        {/* Ambient Mesh Glow & Subtle Grid */}
        <div className="pointer-events-none absolute -top-28 right-10 h-96 w-96 rounded-full bg-[#25A6D9]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-10 h-96 w-96 rounded-full bg-[#55A63F]/15 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] [background-size:24px_24px]" />

        <div className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-white/95 shadow-2xl shadow-slate-950/40 backdrop-blur-xl lg:grid-cols-12">
          {/* Left Editorial Brand Panel */}
          <div className="hidden flex-col justify-between bg-gradient-to-br from-[#204473] via-[#1a3860] to-[#112542] p-9 text-white lg:col-span-5 lg:flex">
            <div>
              <div className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#7dd3fc]">
                <span className="h-2 w-2 rounded-full bg-[#25A6D9]" />
                APP BISA V2
              </div>
              <h1 className="mt-6 font-['Plus_Jakarta_Sans'] text-2xl font-extrabold leading-snug tracking-tight text-white">
                Kendali Pemasaran & Penjualan dalam Satu Layar.
              </h1>
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                Adm Pemasaran & Penjualan · PT Pupuk Sriwidjaja Palembang
              </p>
            </div>

            <div className="space-y-3 border-t border-white/10 pt-6">
              <div className="flex items-center gap-3 text-xs text-slate-200">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#25A6D9]/20 text-[#7dd3fc]">
                  <TrendingUp size={15} />
                </div>
                <span>Monitoring Alokasi, Realisasi & Stok</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-200">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#55A63F]/20 text-[#86efac]">
                  <Globe2 size={15} />
                </div>
                <span>Analisis Multi-Sektor & Provinsi</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-200">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F2A341]/20 text-[#fcd34d]">
                  <ShieldCheck size={15} />
                </div>
                <span>Akses Terenkripsi & Role-Based</span>
              </div>
            </div>
          </div>

          {/* Right Login Form Panel */}
          <div className="flex flex-col justify-center p-7 font-['Plus_Jakarta_Sans'] sm:p-10 lg:col-span-7">
            <div className="mb-7">
              <h2 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-tight text-[#204473]">
                Selamat Datang
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Silakan masuk dengan akun Anda untuk melanjutkan.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Username
                </label>
                <div className="relative">
                  <UserCircle size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="Masukkan username"
                    autoComplete="username"
                    required
                    disabled={loginLoading}
                    className="w-full rounded-xl border border-slate-200 bg-[#F2F2F2]/60 py-3 pl-10 pr-4 text-sm font-medium text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white focus:ring-4 focus:ring-[#25A6D9]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    required
                    disabled={loginLoading}
                    className="w-full rounded-xl border border-slate-200 bg-[#F2F2F2]/60 py-3 pl-10 pr-11 text-sm font-medium text-slate-800 outline-none transition focus:border-[#25A6D9] focus:bg-white focus:ring-4 focus:ring-[#25A6D9]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {loginError && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="flex justify-center pt-1">
                <InteractiveHoverButton
                  type="submit"
                  text="Masuk"
                  loading={loginLoading}
                  loadingText="Memproses..."
                  disabled={!loginUsername.trim() || !loginPassword}
                  fillClass="bg-[#204473]"
                  hoverTextClass="text-white"
                  className="w-44 border border-[#25A6D9]/40 bg-[#25A6D9]/10 px-5 py-2.5 text-sm text-[#204473] shadow-xs hover:border-[#204473]"
                />
              </div>
            </form>

            <div className="mt-8 border-t border-slate-100 pt-5 text-center text-[11px] text-slate-400">
              © {new Date().getFullYear()} Adm Pemasaran & Penjualan · Versi 2.0
            </div>
          </div>
        </div>
      </div>
    )
  }

  const kpiCards = [
    ...(!isKorporasiSector ? [{ title: 'Total Penjualan', data: kpiTotalPenjualan, icon: ShoppingCart }] : []),
    { title: 'Realisasi Urea', data: kpiUrea, icon: TrendingUp },
    { title: 'Realisasi NPK', data: kpiNpk, icon: Package },
    ...(kpiAmonia.available ? [{ title: 'Realisasi Amonia', data: kpiAmonia, icon: Factory }] : []),
  ]
  const ytdLabel = ytdMonth > 0 ? `YTD s.d. ${MONTH_FULL_NAMES[ytdMonth - 1]} ${activeYear}` : `YTD ${activeYear || '—'}`
  const ytdMobileLabel = ytdMonth > 0 ? `s.d. ${MONTH_SHORT_NAMES[ytdMonth - 1]} ${activeYear}` : activeYear || '—'



  const activeNavGroup = navigation.find((n) => n.label === activePage)?.group ?? 'UTAMA'
  const pageKicker = activeNavGroup === 'UTAMA' ? 'EXECUTIVE OVERVIEW' : activeNavGroup
  const pageTitle = activePage === 'Dashboard' ? 'Dashboard Manajemen' : activePage
  const showSectorChips =
    activePage === 'Dashboard' || activePage === 'Penjualan' || activePage === 'Stok' || activePage === 'Distribusi'
  const showYearDock = activePage === 'Dashboard' || OPERATIONAL_MODULES.includes(activePage as ModulType)
  const showProductDock =
    (showSectorChips || activePage === 'Lini 1' || activePage === 'Harga Global') && availableProducts.length > 0
  const isEditorial = chartTheme === 'klasik'

  const pillStyle =
    pillTheme === 'kuning-lembut'
      ? {
        surface: 'border-[#E8CA38] bg-[#FDF0A6]/95 shadow-md shadow-amber-900/10',
        dockSurface: 'border-[#E8CA38] bg-[#FDF0A6]/95 shadow-xl shadow-amber-900/15',
        menuIdle: 'border-[#E8CA38] bg-[#FDF0A6]/95 text-[#204473] shadow-amber-900/10 hover:-translate-y-0.5 hover:scale-110 hover:border-[#204473] hover:bg-[#204473] hover:text-white hover:shadow-lg hover:shadow-[#204473]/25',
        compactText: 'text-[#204473]',
        iconText: 'text-[#204473]',
        indicator: 'bg-[#204473] shadow-sm',
        activeText: 'text-white',
        inactiveText: 'text-[#204473]/80 hover:text-[#204473]',
        yearHover: 'hover:border-[#204473]/60',
      }
      : pillTheme === 'kuning-korporat'
        ? {
          surface: 'border-[#d4b30f] bg-[#F2CE16]/95 shadow-md shadow-amber-900/15',
          dockSurface: 'border-[#d4b30f] bg-[#F2CE16]/95 shadow-xl shadow-amber-900/20',
          menuIdle: 'border-[#d4b30f] bg-[#F2CE16]/95 text-[#204473] shadow-amber-900/15 hover:-translate-y-0.5 hover:scale-110 hover:border-[#204473] hover:bg-[#204473] hover:text-white hover:shadow-lg hover:shadow-[#204473]/25',
          compactText: 'text-[#204473]',
          iconText: 'text-[#204473]',
          indicator: 'bg-[#204473] shadow-sm',
          activeText: 'text-white',
          inactiveText: 'text-[#204473]/85 hover:text-[#121212]',
          yearHover: 'hover:border-[#204473]/70',
        }
        : pillTheme === 'biru-korporat'
          ? {
            surface: 'border-[#19365c] bg-[#204473]/95 shadow-md shadow-[#204473]/25',
            dockSurface: 'border-[#19365c] bg-[#204473]/95 shadow-xl shadow-[#204473]/30',
            menuIdle: 'border-[#19365c] bg-[#204473]/95 text-white shadow-[#204473]/25 hover:-translate-y-0.5 hover:scale-110 hover:border-[#F2CE16] hover:bg-[#19365c] hover:text-[#F2CE16] hover:shadow-lg hover:shadow-[#204473]/30',
            compactText: 'text-white',
            iconText: 'text-[#F2CE16]',
            indicator: 'bg-white shadow-sm',
            activeText: 'text-[#204473]',
            inactiveText: 'text-white/80 hover:text-white',
            yearHover: 'hover:border-[#F2CE16]/70',
          }
          : {
            surface: isEditorial
              ? 'border-black/[0.08] bg-[#fcfcfb]/95 shadow-sm'
              : 'border-slate-200/80 bg-white/95 shadow-md shadow-slate-900/5',
            dockSurface: isEditorial
              ? 'border-black/[0.08] bg-[#fcfcfb]/95 shadow-lg shadow-black/10'
              : 'border-slate-200/80 bg-white/95 shadow-xl shadow-slate-900/15',
            menuIdle: isEditorial
              ? 'border-slate-200/80 bg-white/95 text-slate-700 shadow-slate-900/5 hover:-translate-y-0.5 hover:scale-110 hover:border-[#121212] hover:bg-[#121212] hover:text-white hover:shadow-lg hover:shadow-black/20'
              : 'border-slate-200/80 bg-white/95 text-slate-700 shadow-slate-900/5 hover:-translate-y-0.5 hover:scale-110 hover:border-[#204473] hover:bg-[#204473] hover:text-white hover:shadow-lg hover:shadow-[#204473]/25',
            compactText: 'text-[#204473]',
            iconText: 'text-[#25A6D9]',
            indicator: isEditorial ? 'bg-[#121212] shadow-sm' : 'bg-[#204473] shadow-sm',
            activeText: 'text-white',
            inactiveText: 'text-slate-600 hover:text-slate-900',
            yearHover: 'hover:border-[#25A6D9]/50',
          }

  return (
    <div
      data-theme={colorMode}
      data-style={isEditorial ? 'editorial' : 'default'}
      className={`min-h-screen transition-colors duration-200 ${colorMode === 'dark'
        ? isEditorial
          ? 'bg-[#0b0b0b] text-[#ededeb]'
          : 'appbisa-default-dark-bg bg-[#212121] text-[#ececec]'
        : isEditorial
          ? 'appbisa-editorial-bg bg-[#efefed] text-[#121212]'
          : 'appbisa-default-bg bg-[#f8fafd] text-slate-800'
        }`}
    >
      <style>{`
        .appbisa-default-bg {
          background-image: linear-gradient(180deg, #f9fbfe 0%, #f4f7fc 42%, rgba(242, 206, 22, 0.20) 100%);
        }
        .appbisa-default-dark-bg {
          background-color: #212121;
          background-image: none;
        }
        @media (min-width: 640px) {
          .appbisa-editorial-bg {
            background-image: radial-gradient(at 15% 10%, #f9f9f7 0px, transparent 50%), radial-gradient(at 85% 20%, #e1e1de 0px, transparent 50%), radial-gradient(at 50% 90%, #e6e6e3 0px, transparent 55%);
          }
          .appbisa-default-bg {
            background-image: radial-gradient(at 88% 12%, rgba(242, 206, 22, 0.22) 0px, transparent 52%), radial-gradient(at 12% 85%, rgba(37, 166, 217, 0.12) 0px, transparent 50%), linear-gradient(180deg, #f9fbfe 0%, #f2f6fc 55%, #fef9e2 100%);
          }
          .appbisa-default-dark-bg {
            background-color: #212121;
            background-image: radial-gradient(at 88% 8%, rgba(255, 255, 255, 0.025) 0px, transparent 48%), radial-gradient(at 14% 88%, rgba(56, 189, 248, 0.04) 0px, transparent 50%);
          }
        }
        @keyframes appbisaShimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        @keyframes appbisaFadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes appbisaModalIn {
          from { opacity: 0; transform: scale(0.96) translateY(6px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes appbisaToastIn {
          from { opacity: 0; transform: translateY(14px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .appbisa-shimmer {
          background: linear-gradient(90deg, #e2e8f0 25%, #f8fafc 50%, #e2e8f0 75%);
          background-size: 200% 100%;
          animation: appbisaShimmer 1.4s ease-in-out infinite;
        }
        [data-theme="dark"] .appbisa-shimmer {
          background: linear-gradient(90deg, #2a2a2a 25%, #383838 50%, #2a2a2a 75%);
          background-size: 200% 100%;
        }
        .appbisa-enter {
          animation: appbisaFadeUp 240ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
        }
        .appbisa-delay-1 { animation-delay: 40ms; }
        .appbisa-delay-2 { animation-delay: 80ms; }
        .appbisa-delay-3 { animation-delay: 120ms; }
        .appbisa-delay-4 { animation-delay: 160ms; }
        .appbisa-modal {
          animation: appbisaModalIn 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .appbisa-toast {
          animation: appbisaToastIn 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes appbisaRubberX {
          0%   { transform: scaleX(1) scaleY(1); }
          35%  { transform: scaleX(1.09) scaleY(0.91); }
          70%  { transform: scaleX(0.97) scaleY(1.03); }
          100% { transform: scaleX(1) scaleY(1); }
        }
        .appbisa-rubber-pill {
          transition:
            transform 340ms cubic-bezier(0.34, 1.45, 0.64, 1),
            width 340ms cubic-bezier(0.34, 1.45, 0.64, 1);
        }
        .appbisa-rubber-pill-y {
          transition:
            transform 340ms cubic-bezier(0.34, 1.42, 0.64, 1),
            height 340ms cubic-bezier(0.34, 1.42, 0.64, 1);
        }
        .appbisa-rubber-pill-stretch {
          animation: appbisaRubberX 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes appbisaDropdownIn {
          from { opacity: 0; transform: translateY(-4px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        .appbisa-dropdown-in {
          animation: appbisaDropdownIn 170ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes appbisaSharePop {
          from { opacity: 0; transform: translateY(-6px) scale(0.88); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        .appbisa-share-pop {
          transform-origin: top right;
          animation: appbisaSharePop 180ms cubic-bezier(0.22, 1.15, 0.36, 1) both;
        }
        [data-theme="dark"] .appbisa-icon-badge {
          background-color: rgba(56, 189, 248, 0.12) !important;
          color: #38bdf8 !important;
          box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.25) !important;
        }
        [data-theme="dark"] .appbisa-hero-dark {
          background-color: #1f1f1f !important;
          border-color: rgba(255, 255, 255, 0.14) !important;
        }
        [data-style="editorial"] [class~="text-[#204473]"] {
          color: #121212 !important;
        }
        [data-style="editorial"][data-theme="dark"] [class~="text-[#204473]"] {
          color: #ededeb !important;
        }
        [data-style="editorial"] [class~="bg-[#204473]"] {
          background-color: #121212 !important;
          color: #f6f6f4 !important;
        }
        [data-style="editorial"][data-theme="dark"] [class~="bg-[#204473]"] {
          background-color: #ededeb !important;
          color: #0b0b0b !important;
        }
        [data-style="editorial"] [class~="bg-[#25A6D9]"]:not(.appbisa-keep-color) {
          background-color: #121212 !important;
        }
        [data-style="editorial"][data-theme="dark"] [class~="bg-[#25A6D9]"]:not(.appbisa-keep-color) {
          background-color: #ededeb !important;
        }
        [data-style="editorial"] [class~="text-[#25A6D9]"] {
          color: #4f4f4c !important;
        }
        [data-style="editorial"][data-theme="dark"] [class~="text-[#25A6D9]"] {
          color: #a9a9a5 !important;
        }
        [data-style="editorial"] .appbisa-hero-dark,
        [data-style="editorial"] .appbisa-hero-dark [class~="text-[#204473]"] {
          color: #ffffff !important;
        }
        [data-style="editorial"] .appbisa-icon-badge {
          background-color: #e4e4e1 !important;
          color: #121212 !important;
          box-shadow: inset 0 0 0 1px rgba(18, 18, 18, 0.08) !important;
        }
        [data-style="editorial"][data-theme="dark"] .appbisa-icon-badge {
          background-color: rgba(255, 255, 255, 0.08) !important;
          color: #ededeb !important;
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12) !important;
        }
        [data-style="editorial"][data-theme="dark"] [class~="bg-white"],
        [data-style="editorial"][data-theme="dark"] [class*="bg-white/9"] {
          background-color: #161616 !important;
        }
        [data-style="editorial"][data-theme="dark"] aside {
          background-color: #121212 !important;
          border-color: rgba(255, 255, 255, 0.08) !important;
        }
        [data-style="editorial"][data-theme="dark"] .appbisa-tonal-2 {
          background-color: #1b1b1a !important;
          border-color: rgba(255, 255, 255, 0.09) !important;
        }
        [data-style="editorial"][data-theme="dark"] .appbisa-tonal-3 {
          background-color: #20201f !important;
          border-color: rgba(255, 255, 255, 0.1) !important;
        }
        [data-style="editorial"] .appbisa-dropdown-in button[aria-selected="true"] {
          background-color: rgba(18, 18, 18, 0.08) !important;
          color: #121212 !important;
        }
        [data-style="editorial"][data-theme="dark"] .appbisa-dropdown-in button[aria-selected="true"] {
          background-color: rgba(255, 255, 255, 0.12) !important;
          color: #ededeb !important;
        }
        .appbisa-sticky-col {
          box-shadow: 4px 0 10px -6px rgba(15, 23, 42, 0.14);
        }
        [data-theme="dark"] .appbisa-sticky-col {
          box-shadow: 4px 0 12px -4px rgba(0, 0, 0, 0.55);
        }
        [data-style="editorial"][data-theme="dark"] .appbisa-sticky-col {
          background-color: #161616 !important;
        }
        [data-style="editorial"][data-theme="dark"] thead .appbisa-sticky-col {
          background-color: #121212 !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .appbisa-shimmer, .appbisa-enter, .appbisa-modal, .appbisa-toast, .appbisa-rubber-pill-stretch, .appbisa-dropdown-in, .appbisa-share-pop {
            animation: none !important;
          }
          .appbisa-rubber-pill, .appbisa-rubber-pill-y {
            transition: none !important;
          }
        }
      `}</style>
      {colorMode === 'dark' && (
        <style>{`
          [data-theme="dark"] {
            color-scheme: dark;
          }
          /* Surfaces (ChatGPT charcoal hierarchy) */
          [data-theme="dark"] aside {
            background-color: #171717 !important;
            border-color: rgba(255, 255, 255, 0.08) !important;
          }
          [data-theme="dark"] [class~="bg-white"],
          [data-theme="dark"] [class*="bg-white/9"],
          [data-theme="dark"] [class*="bg-white/8"],
          [data-theme="dark"] [class*="bg-white/7"] {
            background-color: #2a2a2a !important;
          }
          [data-theme="dark"] [class~="bg-slate-50"],
          [data-theme="dark"] [class*="bg-slate-50/"],
          [data-theme="dark"] [class~="bg-slate-100"],
          [data-theme="dark"] [class*="bg-slate-100/"] {
            background-color: #232323 !important;
          }
          [data-theme="dark"] thead,
          [data-theme="dark"] thead[class*="bg-slate-50"] {
            background-color: #1c1c1c !important;
          }
          [data-theme="dark"] .appbisa-sticky-col {
            background-color: #2a2a2a !important;
          }
          [data-theme="dark"] thead .appbisa-sticky-col {
            background-color: #1c1c1c !important;
          }
          [data-theme="dark"] .appbisa-dropdown-in button[aria-selected="true"] {
            background-color: rgba(255, 255, 255, 0.11) !important;
          }
          [data-theme="dark"] [class*="hover:bg-slate-50"]:hover,
          [data-theme="dark"] [class*="hover:bg-slate-100"]:hover,
          [data-theme="dark"] [class*="hover:bg-slate-200"]:hover {
            background-color: #353535 !important;
          }
          /* Chat Box Drawer & Welcome background */
          [data-theme="dark"] .appbisa-chat-body {
            background-color: #212121 !important;
            background-image: none !important;
          }
          [data-theme="dark"] [class~="bg-slate-200"],
          [data-theme="dark"] [class*="bg-slate-200/"] {
            background-color: #353535 !important;
          }
          [data-theme="dark"] .appbisa-chat-drawer {
            background-color: #1b1b1b !important;
            border-color: rgba(255, 255, 255, 0.10) !important;
          }
          [data-theme="dark"] .appbisa-chat-footer {
            background-color: transparent !important;
            border-color: transparent !important;
          }
          [data-theme="dark"] .appbisa-chat-input-pill {
            background-color: #2a2a2a !important;
            border-color: rgba(255, 255, 255, 0.12) !important;
          }
          [data-theme="dark"] .appbisa-chat-input-pill:focus-within {
            background-color: #2f2f2f !important;
            border-color: rgba(255, 255, 255, 0.24) !important;
          }
          [data-theme="dark"][data-style="default"] .appbisa-chat-send-btn {
            background-color: #F2CE16 !important;
            color: #171717 !important;
            box-shadow: none !important;
          }
          [data-theme="dark"][data-style="default"] .appbisa-chat-send-btn:hover {
            background-color: #f7db46 !important;
          }
          [data-theme="dark"][data-style="editorial"] .appbisa-chat-send-btn {
            background-color: #ececec !important;
            color: #171717 !important;
            box-shadow: none !important;
          }
          [data-theme="dark"][data-style="editorial"] .appbisa-chat-send-btn:hover {
            background-color: #ffffff !important;
          }
          [data-theme="dark"] .appbisa-chat-mic-btn:not(.appbisa-mic-active) {
            background-color: #383838 !important;
            color: #ececec !important;
          }
          [data-theme="dark"] .appbisa-chat-mic-btn:not(.appbisa-mic-active):hover {
            background-color: #4a4a4a !important;
            color: #ffffff !important;
          }
          [data-theme="dark"] [class*="bg-[#F2CE16]/1"] {
            background-color: rgba(242, 206, 22, 0.08) !important;
            border-color: rgba(242, 206, 22, 0.24) !important;
          }
          /* Tables & Tailwind v4 divide-y fix (prevents white line on row 1) */
          [data-theme="dark"] [class*="divide-"] > *,
          [data-theme="dark"] table tr,
          [data-theme="dark"] table th,
          [data-theme="dark"] table td {
            border-color: rgba(255, 255, 255, 0.08) !important;
          }
          [data-theme="dark"] tbody tr[class*="even:bg-"] {
            background-color: transparent !important;
          }
          [data-theme="dark"] tbody tr:nth-child(even) {
            background-color: rgba(255, 255, 255, 0.03) !important;
          }
          [data-theme="dark"] tbody tr:hover {
            background-color: rgba(255, 255, 255, 0.06) !important;
          }
          /* Borders */
          [data-theme="dark"] [class*="border-slate-300"],
          [data-theme="dark"] [class*="border-slate-200"],
          [data-theme="dark"] [class*="border-slate-100"] {
            border-color: rgba(255, 255, 255, 0.10) !important;
          }
          [data-theme="dark"] [class*="divide-slate-100"] > * + *,
          [data-theme="dark"] [class*="divide-slate-200"] > * + * {
            border-color: rgba(255, 255, 255, 0.08) !important;
          }
          /* Typography */
          [data-theme="dark"] [class~="text-slate-900"],
          [data-theme="dark"] [class~="text-slate-800"],
          [data-theme="dark"] [class~="text-slate-700"] {
            color: #ececec !important;
          }
          [data-theme="dark"] [class~="text-slate-600"],
          [data-theme="dark"] [class~="text-slate-500"],
          [data-theme="dark"] [class~="text-slate-400"] {
            color: #9e9e9e !important;
          }
          /* Gold on Charcoal (#F2CE16) on Charcoal (#212121) accent for Default Dark Mode */
          [data-theme="dark"][data-style="default"] [class*="text-[#204473]"] {
            color: #ececec !important;
          }
          [data-theme="dark"][data-style="default"] [class~="text-[#25A6D9]"] {
            color: #F2CE16 !important;
          }
          [data-theme="dark"][data-style="default"] [class~="bg-[#25A6D9]"]:not(.appbisa-keep-color) {
            background-color: #F2CE16 !important;
          }
          [data-theme="dark"][data-style="default"] [class~="bg-[#204473]"] {
            background-color: #F2CE16 !important;
            color: #171717 !important;
            border-color: #F2CE16 !important;
            box-shadow: 0 2px 10px rgba(242, 206, 22, 0.16) !important;
          }
          [data-theme="dark"][data-style="default"] [class~="bg-[#204473]"] *,
          [data-theme="dark"][data-style="default"] [class~="bg-[#204473]"] ~ button[class*="text-white"] {
            color: #171717 !important;
          }
          [data-theme="dark"][data-style="default"] [class~="bg-[#204473]"]:hover {
            background-color: #f7db46 !important;
          }
          /* Sidebar active item ala VS Code (#2c2c2c pill + #F2CE16 text & icon) */
          [data-theme="dark"][data-style="default"] aside nav > span[class*="bg-[#204473]"] {
            background-color: #2c2c2c !important;
            border-color: rgba(242, 206, 22, 0.22) !important;
            box-shadow: inset 0 0 0 1px rgba(242, 206, 22, 0.20) !important;
          }
          [data-theme="dark"][data-style="default"] aside nav button[class*="text-white"],
          [data-theme="dark"][data-style="default"] aside nav button[class*="text-white"] svg {
            color: #F2CE16 !important;
          }
          [data-theme="dark"][data-style="default"] aside nav button:not([class*="text-white"]):hover {
            background-color: rgba(255, 255, 255, 0.06) !important;
          }
          /* Keep user chat bubble calm graphite while send button shines in #F2CE16 */
          [data-theme="dark"][data-style="default"] .appbisa-chat-body [class~="bg-[#204473]"] {
            background-color: #303030 !important;
            color: #ececec !important;
            border-color: rgba(255, 255, 255, 0.12) !important;
            box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.10) !important;
          }
          [data-theme="dark"][data-style="default"] [class*="from-[#204473]"][class*="to-[#25A6D9]"] {
            background-image: linear-gradient(90deg, #d4b20c, #F2CE16) !important;
          }
          [data-theme="dark"][data-style="default"] .h-full[class~="bg-[#204473]"] {
            background-color: #737373 !important;
            box-shadow: none !important;
          }
          [data-theme="dark"][data-style="default"] td[class*="hover:bg-[#25A6D9]"]:hover {
            background-color: rgba(242, 206, 22, 0.14) !important;
            color: #F2CE16 !important;
          }
          /* Inputs, Selects & Textareas (preserve transparent pill inputs) */
          [data-theme="dark"] select,
          [data-theme="dark"] input,
          [data-theme="dark"] textarea {
            color: #ececec !important;
          }
          [data-theme="dark"] select:not([class*="bg-transparent"]),
          [data-theme="dark"] input:not([class*="bg-transparent"]),
          [data-theme="dark"] textarea:not([class*="bg-transparent"]) {
            background-color: #2f2f2f !important;
            border-color: rgba(255, 255, 255, 0.14) !important;
          }
          [data-theme="dark"] select option {
            background-color: #212121 !important;
            color: #ececec !important;
          }
          [data-theme="dark"] input::placeholder,
          [data-theme="dark"] textarea::placeholder {
            color: #8e8ea0 !important;
          }
          /* Semantic badges, +/- delta pills & alerts (dark mode only) */
          [data-theme="dark"] [class*="bg-[#55A63F]/1"],
          [data-theme="dark"] [class~="bg-emerald-50"],
          [data-theme="dark"] [class*="bg-emerald-500/2"] {
            background-color: rgba(34, 197, 94, 0.16) !important;
            border-color: rgba(74, 222, 128, 0.28) !important;
            box-shadow: inset 0 0 0 1px rgba(74, 222, 128, 0.24) !important;
          }
          [data-theme="dark"] [class*="text-[#55A63F]"],
          [data-theme="dark"] [class*="text-[#3f832d]"],
          [data-theme="dark"] [class~="text-emerald-700"],
          [data-theme="dark"] [class~="text-emerald-600"],
          [data-theme="dark"] [class~="text-emerald-400"],
          [data-theme="dark"] [class~="text-emerald-300"] {
            color: #4ade80 !important;
          }
          [data-theme="dark"] [class~="bg-blue-50"] {
            background-color: rgba(59, 130, 246, 0.14) !important;
            border-color: rgba(59, 130, 246, 0.28) !important;
          }
          [data-theme="dark"] [class~="text-blue-700"],
          [data-theme="dark"] [class~="text-blue-600"] {
            color: #93c5fd !important;
          }
          [data-theme="dark"] [class~="bg-amber-50"] {
            background-color: rgba(245, 158, 11, 0.14) !important;
            border-color: rgba(245, 158, 11, 0.28) !important;
          }
          [data-theme="dark"] [class~="text-amber-700"],
          [data-theme="dark"] [class~="text-amber-600"] {
            color: #fcd34d !important;
          }
          [data-theme="dark"] [class~="bg-rose-50"],
          [data-theme="dark"] [class~="bg-red-50"],
          [data-theme="dark"] [class*="bg-rose-500/2"] {
            background-color: rgba(244, 63, 94, 0.16) !important;
            border-color: rgba(251, 113, 133, 0.28) !important;
            box-shadow: inset 0 0 0 1px rgba(251, 113, 133, 0.24) !important;
          }
          [data-theme="dark"] [class~="text-rose-700"],
          [data-theme="dark"] [class~="text-rose-600"],
          [data-theme="dark"] [class~="text-rose-400"],
          [data-theme="dark"] [class~="text-rose-300"],
          [data-theme="dark"] [class~="text-red-700"],
          [data-theme="dark"] [class~="text-red-600"] {
            color: #fb7185 !important;
          }
        `}</style>
      )}
      {/* Backdrop Sidebar Overlay (layar utama tidak menciut) */}
      {sidebarOpen && (
        <button
          aria-label="Tutup menu"
          className="fixed inset-0 z-40 touch-none bg-slate-950/45 transition-opacity sm:bg-slate-950/35 sm:backdrop-blur-xs"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Kiri Ringkas ala Gemini (Overlay, tanpa scroll, tanpa logo header) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r shadow-2xl transition-transform duration-300 ease-out sm:rounded-r-3xl ${colorMode === 'dark'
          ? isEditorial
            ? 'border-white/[0.08] bg-[#121212] text-slate-100'
            : 'border-slate-800 bg-slate-950 text-slate-100'
          : isEditorial
            ? 'border-black/[0.08] bg-[#f4f4f1] text-[#121212]'
            : 'border-slate-200/80 bg-[#f7f9fc] text-slate-800'
          } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <nav ref={sidebarNavRef} className="relative flex-1 space-y-4 overflow-y-auto overscroll-contain px-3.5 pt-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {sidebarIndicator.ready && sidebarIndicator.height > 0 && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-3.5 right-3.5 rounded-full shadow-sm appbisa-rubber-pill-y will-change-transform ${isEditorial ? 'bg-[#121212]' : 'bg-[#204473]'
                }`}
              style={{
                transform: `translate3d(0, ${sidebarIndicator.top}px, 0)`,
                height: `${sidebarIndicator.height}px`,
                top: 0,
              }}
            />
          )}
          {(['UTAMA', 'DATA OPERASIONAL', 'ANALISIS', 'SISTEM'] as const).map((group) => {
            const isSuperAdmin = user.username?.toLowerCase() === 'admin' || user.is_super_admin === true
            const userAllowedTabs: DataTabPermission[] = isSuperAdmin
              ? [...ALL_DATA_TABS]
              : user.role === 'ADMIN'
                ? Array.isArray(user.allowed_tabs)
                  ? user.allowed_tabs
                  : [...ALL_DATA_TABS]
                : Array.isArray(user.allowed_tabs)
                  ? user.allowed_tabs
                  : ['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Catatan']
            const groupItems = navigation.filter((item) => {
              if (item.group !== group) return false
              if (item.label === 'Log Aktivitas' && !isSuperAdmin) return false
              if (item.label === 'Manajemen Data' && (user.role !== 'ADMIN' || userAllowedTabs.length === 0)) {
                return false
              }
              if (!isSuperAdmin && user.role !== 'ADMIN') {
                if (item.label === 'Pengaturan') return true
                if (item.label === 'Informasi') {
                  return (
                    userAllowedTabs.includes('Catatan') ||
                    userAllowedTabs.includes('Diskusi') ||
                    userAllowedTabs.includes('Feedback')
                  )
                }
                return userAllowedTabs.includes(item.label as DataTabPermission)
              }
              return true
            })
            if (!groupItems.length) return null
            return (
              <div key={group}>
                <div className="mb-1.5 px-3 text-[10px] font-bold tracking-[1.6px] text-slate-400/90">{group}</div>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon
                    const active = activePage === item.label
                    return (
                      <button
                        key={item.label}
                        ref={(el) => {
                          sidebarBtnRefs.current[item.label] = el
                        }}
                        type="button"
                        onClick={() => {
                          if (item.label === 'Informasi') setInfoInitialTab('CATATAN')
                          navigateToPage(item.label)
                          setSidebarOpen(false)
                        }}
                        className={`group relative z-10 flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-[13px] transition-[transform,background-color,color,box-shadow] duration-200 ease-out ${active
                          ? 'font-semibold text-white'
                          : colorMode === 'dark'
                            ? isEditorial
                              ? 'font-medium text-slate-300 hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-[#242422] hover:text-white hover:shadow-sm'
                              : 'font-medium text-slate-300 hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-slate-800/90 hover:text-white hover:shadow-sm'
                            : isEditorial
                              ? 'font-medium text-slate-700 hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-[#fcfcfb] hover:text-[#121212] hover:shadow-xs'
                              : 'font-medium text-slate-700 hover:-translate-y-0.5 hover:scale-[1.02] hover:bg-white hover:text-[#204473] hover:shadow-xs'
                          }`}
                      >
                        <Icon
                          size={17}
                          className={`transition-transform duration-200 ease-out ${active
                            ? 'text-white'
                            : colorMode === 'dark'
                              ? 'text-slate-400 group-hover:scale-110 group-hover:text-white'
                              : isEditorial
                                ? 'text-slate-500 group-hover:scale-110 group-hover:text-[#121212]'
                                : 'text-slate-500 group-hover:scale-110 group-hover:text-[#25A6D9]'
                            }`}
                        />
                        <span className={`transition-transform duration-200 ease-out ${active ? '' : 'group-hover:translate-x-0.5'}`}>
                          {item.label === 'Dashboard' ? 'Overview' : item.label}
                        </span>
                        {item.label === 'Informasi' && unreadDiscussionCount > 0 && (
                          <span className="ml-auto inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                            {unreadDiscussionCount > 99 ? '99+' : unreadDiscussionCount}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        <div className={`shrink-0 border-t p-3 ${colorMode === 'dark'
          ? isEditorial
            ? 'border-white/[0.07]'
            : 'border-slate-800/80'
          : isEditorial
            ? 'border-black/[0.06]'
            : 'border-slate-200/70'
          }`}>
          {(() => {
            const uname = (user.username || '').toLowerCase()
            const isOwnerRole = uname === 'admin' || user.is_super_admin === true
            let execSet = new Set(['kris', 'nico'])
            try {
              const rawExec = localStorage.getItem('appbisa_executive_usernames_v1')
              if (rawExec) {
                const parsed = JSON.parse(rawExec)
                if (Array.isArray(parsed)) {
                  execSet = new Set(parsed.map((v) => String(v).trim().toLowerCase()).filter(Boolean))
                }
              }
            } catch {
              // ignore storage errors
            }
            const roleLabel =
              userLabels[uname]?.trim() ||
              (isOwnerRole
                ? ownerLabel.trim() || 'Owner'
                : user.role === 'ADMIN' && (user.tier === 'EXECUTIVE' || (user.tier === undefined && execSet.has(uname)))
                  ? 'Executive'
                  : user.role === 'ADMIN'
                    ? 'Editor'
                    : 'Viewer')
            const avatarCls =
              isOwnerRole
                ? 'bg-amber-100 text-amber-800 ring-amber-200/80'
                : roleLabel === 'Executive'
                  ? 'bg-indigo-100 text-indigo-700 ring-indigo-200/80'
                  : roleLabel === 'Editor'
                    ? 'bg-sky-100 text-sky-700 ring-sky-200/80'
                    : 'bg-slate-200 text-slate-600 ring-slate-300/70'
            const badgeCls =
              isOwnerRole
                ? 'bg-amber-50 text-amber-800'
                : roleLabel === 'Executive'
                  ? 'bg-indigo-50 text-indigo-700'
                  : roleLabel === 'Editor'
                    ? 'bg-sky-50 text-sky-700'
                    : 'bg-slate-100 text-slate-600'
            const initials = (user.display_name || user.username || 'U')
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() || '')
              .join('') || 'U'
            return (
              <div className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 ${colorMode === 'dark'
                ? isEditorial
                  ? 'border-white/[0.08] bg-[#1a1a19]'
                  : 'border-slate-800 bg-slate-900/90'
                : isEditorial
                  ? 'border-black/[0.07] bg-[#fcfcfb]'
                  : 'border-slate-200/80 bg-white/90 shadow-xs'
                }`}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ring-1 ring-inset ${avatarCls}`}>
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <div className={`truncate text-[13px] font-bold leading-tight ${colorMode === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
                      {user.display_name}
                    </div>
                    <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${badgeCls}`}>
                      {roleLabel}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setColorMode((m) => (m === 'dark' ? 'light' : 'dark'))}
                    aria-label={colorMode === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
                    title={colorMode === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${colorMode === 'dark'
                      ? 'text-slate-400 hover:bg-white/10 hover:text-amber-300'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-[#204473]'
                      }`}
                  >
                    {colorMode === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSidebarOpen(false)
                      void handleLogout()
                    }}
                    disabled={logoutLoading}
                    aria-label="Logout"
                    title="Logout"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition disabled:opacity-60 ${colorMode === 'dark'
                      ? 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-400'
                      : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                      }`}
                  >
                    {logoutLoading ? <LoaderCircle size={15} className="animate-spin" /> : <LogOut size={15} />}
                  </button>
                </div>
              </div>
            )
          })()}
        </div>
      </aside>

      <div className="min-h-screen">
        <main className="mx-auto max-w-6xl px-4 pt-6 pb-28 sm:px-8 sm:pt-8">
          {/* Sticky Top Floating Bar: HP ([Menu][Sektor] di kiri, [Tahun] di kanan) | Desktop ([Menu] kiri, [Sektor] tengah, [Tahun] kanan) */}
          <div className="sticky top-3 z-30 mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {/* 1. Floating Pill Menu Sidebar (ikon saja, tinggi seragam h-[46px] dengan pill bawah) */}
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Buka menu navigasi"
                title="Menu Navigasi"
                className={`group relative inline-flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-md sm:backdrop-blur-md transition-[transform,background-color,border-color,color,box-shadow] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-95 ${sidebarOpen
                  ? isEditorial
                    ? 'scale-105 border-[#121212] bg-[#121212] text-white shadow-lg shadow-black/20'
                    : 'scale-105 border-[#204473] bg-[#204473] text-white shadow-lg shadow-[#204473]/25'
                  : pillStyle.menuIdle
                  }`}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  aria-hidden="true"
                  className="transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110"
                >
                  <path d="M3 6.5H15M3 11.5H15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                {unreadDiscussionCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white"
                  />
                )}
              </button>

              {/* 2a. Mobile: Floating Pill Sektor berdampingan dengan Menu */}
              {showSectorChips && (
                <div ref={sectorPillRef} className="relative sm:hidden">
                  <button
                    type="button"
                    onClick={() => visibleSectorChips.length > 1 && setSectorExpanded((v) => !v)}
                    aria-expanded={sectorExpanded}
                    aria-label="Pilih sektor"
                    className={`inline-flex h-[46px] items-center gap-1.5 rounded-full border px-4 text-xs font-bold sm:backdrop-blur-md transition active:scale-95 ${pillStyle.surface} ${pillStyle.compactText}`}
                  >
                    <span>{visibleSectorChips.find((s) => s.id === sector)?.label ?? visibleSectorChips[0]?.label ?? 'Sektor'}</span>
                    {visibleSectorChips.length > 1 && (
                      <ChevronDown
                        size={14}
                        className={`${pillTheme === 'default' ? 'text-slate-500' : pillStyle.iconText} transition-transform ${sectorExpanded ? 'rotate-180' : ''}`}
                      />
                    )}
                  </button>
                  {sectorExpanded && visibleSectorChips.length > 1 && (
                    <div className="absolute left-0 top-full z-40 mt-2 flex min-w-[148px] flex-col gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/15 sm:backdrop-blur-md">
                      {visibleSectorChips.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setSector(s.id)
                            setSelectedProduct('')
                            setSectorExpanded(false)
                          }}
                          className={`w-full rounded-xl px-3.5 py-2 text-left text-xs font-bold transition ${sector === s.id ? 'bg-[#204473] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-100'
                            }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2b. Desktop: Floating Pill Sektor di tengah dengan animasi geser */}
            {showSectorChips ? (
              <SlidingPill
                items={visibleSectorChips.map((s) => ({ id: s.id, label: s.label }))}
                activeId={sector}
                onSelect={(id) => setSector(id)}
                containerClass={`hidden h-[46px] items-center gap-1 rounded-full border p-1.5 sm:backdrop-blur-md sm:inline-flex ${pillStyle.surface}`}
                indicatorClass={pillStyle.indicator}
                activeTextClass={pillStyle.activeText}
                inactiveTextClass={pillStyle.inactiveText}
                buttonClass="h-8 rounded-full px-4 text-center font-['Plus_Jakarta_Sans'] text-xs font-bold"
              />
            ) : (
              <div className="hidden sm:block" />
            )}

            {/* 3. Kanan: Floating Pill Tahun (tinggi h-[46px] seragam) */}
            {showYearDock ? (
              <FilterSelect
                ariaLabel="Filter Tahun Global"
                value={activeYear}
                onChange={setSelectedYear}
                align="right"
                placeholder="—"
                icon={<CalendarDays size={14} className={pillStyle.iconText} />}
                options={availableYears.map((y) => ({ value: y, label: y }))}
                buttonClassName={`h-[46px] shrink-0 rounded-full border px-3.5 font-['Plus_Jakarta_Sans'] text-xs font-bold tabular-nums sm:backdrop-blur-md ${pillStyle.surface} ${pillStyle.compactText} ${pillStyle.yearHover}`}
              />
            ) : (
              <div className="w-[46px] shrink-0" />
            )}
          </div>

          {/* Judul Halaman Tanpa Header Putih */}
          <div className="mt-3 mb-4 sm:mt-5">
            <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#204473]">
              <span className="h-2 w-2 rounded-full bg-[#25A6D9]" />
              {activePage !== 'Dashboard' ? (
                <>
                  <button
                    type="button"
                    onClick={() => navigateToPage('Dashboard')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#25A6D9] transition hover:text-[#204473] hover:underline"
                  >
                    <ArrowLeft size={11} />
                    <span>Dashboard</span>
                  </button>
                  <span className="text-slate-300">/</span>
                  <span>{pageKicker}</span>
                </>
              ) : (
                <span>{pageKicker}</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2.5 sm:gap-3">
              <div className="min-w-0">
                <h1 className="truncate font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-tight text-[#204473] sm:text-3xl">{pageTitle}</h1>
                {['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global'].includes(activePage) && (
                  <div
                    title={activeFreshnessInfo.title}
                    className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500"
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${activeFreshnessInfo.tone === 'fresh'
                        ? 'bg-emerald-500'
                        : activeFreshnessInfo.tone === 'stale'
                          ? 'bg-amber-500'
                          : activeFreshnessInfo.tone === 'normal'
                            ? 'bg-[#25A6D9]'
                            : 'bg-slate-400'
                        }`}
                    />
                    <span className="lg:hidden">{activeFreshnessInfo.mobileLabel}</span>
                    <span className="hidden lg:inline">{activeFreshnessInfo.label}</span>
                  </div>
                )}
              </div>
              {['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global'].includes(activePage) && (
                <div ref={shareMenuRef} className="relative ml-auto shrink-0">
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={shareMenuOpen}
                    aria-label="Bagikan ringkasan dan gambar"
                    title="Bagikan ringkasan & gambar"
                    disabled={shareBusy}
                    onClick={() => setShareMenuOpen((prev) => !prev)}
                    className={`inline-flex items-center justify-center rounded-full transition-all duration-200 active:scale-95 ${shareFeedback
                      ? 'gap-1.5 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700'
                      : `h-9 w-9 ${colorMode === 'dark'
                        ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                        : isEditorial
                          ? 'text-[#121212]/70 hover:bg-black/[0.06] hover:text-[#121212]'
                          : 'text-[#204473]/75 hover:bg-[#204473]/8 hover:text-[#204473]'
                      }`
                      }`}
                  >
                    {shareBusy ? (
                      <LoaderCircle size={17} className="animate-spin" />
                    ) : shareFeedback ? (
                      <>
                        <Check size={14} />
                        <span>{shareFeedback}</span>
                      </>
                    ) : (
                      <Share2 size={18} />
                    )}
                  </button>

                  {shareMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Opsi bagikan ringkasan dan gambar"
                      className={`appbisa-share-pop absolute right-0 top-full z-40 mt-2 w-56 rounded-2xl border p-1.5 backdrop-blur-md ${colorMode === 'dark'
                        ? isEditorial
                          ? 'border-white/12 bg-[#1a1a19]/98 shadow-xl shadow-black/45'
                          : 'border-slate-700/80 bg-slate-900/95 shadow-xl shadow-black/40'
                        : isEditorial
                          ? 'border-black/12 bg-[#fcfcfb]/98 shadow-xl shadow-black/15'
                          : 'border-slate-200/90 bg-white/95 shadow-xl shadow-slate-900/15'
                        }`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          const sectorTitle =
                            getText(sectorData.find((s) => getText(s.SEKTOR_ID) === sector)?.NAMA_SEKTOR) ||
                            (isKorporasiSector ? 'Korporasi' : isSubsidiSector ? 'Subsidi (PSO)' : 'Ritel')
                          const prodLabel = activeProduct ? ` · ${productName(activeProduct)}` : ''
                          let lines: string[] = []
                          if (activePage === 'Dashboard' || activePage === 'Penjualan') {
                            lines = [
                              `*Ringkasan ${activePage === 'Penjualan' ? 'Penjualan ' : ''}${sectorTitle} · ${ytdLabel}*`,
                              ...kpiCards.map(
                                (c) =>
                                  `• *${c.title}*: Realisasi ${formatTonRounded(c.data.realisasi)} t / ${targetLabel} ${formatTonRounded(c.data.alokasi)} t (${formatPercent(c.data.achievement)})`,
                              ),
                            ]
                            if (activePage === 'Dashboard' && !isKorporasiSector && operationalSnapshots.stok.aktual > 0) {
                              const stokBulan = operationalSnapshots.stok.monthLabel ? ` (${operationalSnapshots.stok.monthLabel})` : ''
                              lines.push(
                                `• *Stok Aktual${stokBulan}*: ${formatTonRounded(operationalSnapshots.stok.aktual)} t / Safety ${formatTonRounded(operationalSnapshots.stok.safety)} t (${formatPercent(operationalSnapshots.stok.pct)})`,
                              )
                            }
                          } else if (activePage === 'Stok') {
                            lines = [
                              `*Ringkasan Stok ${sectorTitle}${prodLabel} · ${operationalSnapshots.stok.monthLabel}*`,
                              `• *Stok Aktual*: ${formatTonRounded(operationalSnapshots.stok.aktual)} t`,
                              `• *Safety Stok*: ${formatTonRounded(operationalSnapshots.stok.safety)} t`,
                              `• *Rasio vs Safety*: ${formatPercent(operationalSnapshots.stok.pct)}`,
                            ]
                          } else if (activePage === 'Distribusi') {
                            lines = [
                              `*Ringkasan Distribusi ${sectorTitle}${prodLabel} · ${activeYear || 'Aktif'}*`,
                              `• *Total Distribusi*: ${formatTonRounded(operationalSnapshots.dist.total)} t`,
                              `• *Truk*: ${formatTonRounded(operationalSnapshots.dist.truk)} t (${formatPercent(operationalSnapshots.dist.trukPct)})`,
                              `• *Kapal*: ${formatTonRounded(operationalSnapshots.dist.kapal)} t (${formatPercent(operationalSnapshots.dist.kapalPct)})`,
                            ]
                          } else if (activePage === 'Lini 1') {
                            lines = [
                              `*Ringkasan Lini 1${prodLabel} · ${activeYear || 'Aktif'}*`,
                              `• *Total Produksi*: ${formatTonRounded(operationalSnapshots.lini1.prod)} t`,
                              `• *Total Pengeluaran*: ${formatTonRounded(operationalSnapshots.lini1.exp)} t (${formatPercent(operationalSnapshots.lini1.pct)})`,
                            ]
                          } else if (activePage === 'Harga Global') {
                            lines = [
                              `*Ringkasan Harga Global${prodLabel} · ${activeYear || 'Aktif'}*`,
                              `• *Rata-rata Pasar*: $${formatTonRounded(operationalSnapshots.harga.avg)}/t`,
                              ...operationalSnapshots.harga.markets.map(
                                (m) => `• *${toTitleCase(m.name)}*: $${formatTonRounded(m.avg)}/t`,
                              ),
                            ]
                          }
                          lines.push(`_${activeFreshnessInfo.label} · APP Bisa V2_`)
                          navigator.clipboard?.writeText(lines.join('\n'))
                          setShareMenuOpen(false)
                          triggerShareFeedback('Ringkasan Disalin')
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${colorMode === 'dark'
                          ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                          : isEditorial
                            ? 'text-[#121212] hover:bg-black/[0.06]'
                            : 'text-slate-700 hover:bg-slate-100/90 hover:text-[#204473]'
                          }`}
                      >
                        <FileText size={14} className="shrink-0 opacity-75" />
                        <span>Salin Ringkasan</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        disabled={shareBusy}
                        onClick={async () => {
                          setShareMenuOpen(false)
                          setShareBusy(true)
                          try {
                            const dataUrl = await capturePageAsDataUrl()
                            if (!dataUrl) return
                            try {
                              if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
                                const blob = await (await fetch(dataUrl)).blob()
                                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
                                triggerShareFeedback('Gambar Disalin')
                                return
                              }
                            } catch {
                              // Fallback unduh jika clipboard gambar dibatasi browser
                            }
                            const pageSlug = activePage.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                            const link = document.createElement('a')
                            link.href = dataUrl
                            link.download = `${pageSlug}-${activeYear || 'appbisa'}.png`
                            link.click()
                            triggerShareFeedback('Gambar Diunduh')
                          } catch {
                            triggerShareFeedback('Gagal Memproses')
                          } finally {
                            setShareBusy(false)
                          }
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${colorMode === 'dark'
                          ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                          : isEditorial
                            ? 'text-[#121212] hover:bg-black/[0.06]'
                            : 'text-slate-700 hover:bg-slate-100/90 hover:text-[#204473]'
                          }`}
                      >
                        <ImageIcon size={14} className="shrink-0 opacity-75" />
                        <span>Salin Grafik</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        disabled={shareBusy}
                        onClick={async () => {
                          setShareMenuOpen(false)
                          setShareBusy(true)
                          try {
                            const dataUrl = await capturePageAsDataUrl()
                            if (!dataUrl) return
                            const pageSlug = activePage.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                            const link = document.createElement('a')
                            link.href = dataUrl
                            link.download = `${pageSlug}-${activeYear || 'aktif'}.png`
                            link.click()
                            triggerShareFeedback('Gambar Diunduh')
                          } catch {
                            triggerShareFeedback('Gagal Memproses')
                          } finally {
                            setShareBusy(false)
                          }
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${colorMode === 'dark'
                          ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                          : isEditorial
                            ? 'text-[#121212] hover:bg-black/[0.06]'
                            : 'text-slate-700 hover:bg-slate-100/90 hover:text-[#204473]'
                          }`}
                      >
                        <ImageDown size={14} className="shrink-0 opacity-75" />
                        <span>Unduh Grafik</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {dataError && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle size={19} className="mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">Gagal mengambil data dari API</div>
                <div className="mt-1">{dataError}</div>
              </div>
            </div>
          )}

          {dataLoading && (
            <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-sm text-blue-700">
              <LoaderCircle size={17} className="shrink-0 animate-spin" />
              <span className="leading-snug">
                Menyinkronkan data
                <br className="sm:hidden" />
                <span className="hidden sm:inline"> </span>
                Adm Pemasaran &amp; Penjualan...
              </span>
            </div>
          )}

          {!dataLoading &&
            user.role === 'ADMIN' &&
            monthlyDataReminder.missing.length > 0 &&
            !freshnessReminderDismissed &&
            (activePage === 'Dashboard' ||
              activePage === 'Penjualan' ||
              activePage === 'Stok' ||
              activePage === 'Distribusi' ||
              activePage === 'Lini 1' ||
              activePage === 'Harga Global') && (
              <div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/75 px-4 py-3 text-xs text-amber-900">
                <div className="flex items-start gap-2.5">
                  <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                  <p className="leading-relaxed">
                    <span className="font-semibold">Pengingat Pembaruan Data:</span> periode{' '}
                    <span className="font-semibold">{monthlyDataReminder.expectedLabel}</span> belum tercatat pada data{' '}
                    <span className="font-semibold">{monthlyDataReminder.missing.join(', ')}</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFreshnessReminderDismissed(true)}
                  className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-amber-800/80 transition hover:bg-amber-100 hover:text-amber-900"
                >
                  Tutup
                </button>
              </div>
            )}

          {activePage === 'Dashboard' ? (
            <div ref={captureAreaRef} className="rounded-2xl">
              <div
                data-export-header="true"
                style={{ display: 'none' }}
                className={`mb-3 items-end justify-between border-b pb-2.5 ${colorMode === 'dark' ? 'border-slate-700/80' : isEditorial ? 'border-black/10' : 'border-slate-200/80'
                  }`}
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[1.5px] text-[#25A6D9]">
                    APP Bisa V2 · Executive Report
                  </div>
                  <div className={`mt-0.5 font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-tight ${colorMode === 'dark' ? 'text-white' : isEditorial ? 'text-[#121212]' : 'text-[#204473]'
                    }`}>
                    {pageTitle}
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-500">
                    {(getText(sectorData.find((s) => getText(s.SEKTOR_ID) === sector)?.NAMA_SEKTOR) ||
                      (isKorporasiSector ? 'Korporasi' : isSubsidiSector ? 'Subsidi (PSO)' : 'Ritel'))}
                    {activeProduct ? ` · ${productName(activeProduct)}` : ''}
                    {` · ${activePage === 'Dashboard' || activePage === 'Penjualan' ? ytdLabel : activeYear || 'Aktif'}`}
                  </div>
                </div>
                <div className="text-right text-[11px] font-medium text-slate-500">
                  <div>{activeFreshnessInfo.label}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    Dicetak {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </div>
                </div>
              </div>
              {unreadDiscussionCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setInfoInitialTab(unreadFeedbackCount > 0 && unreadDiskusiCount === 0 ? 'FEEDBACK' : 'DISKUSI')
                    setActivePage('Informasi')
                  }}
                  className={`mb-3.5 flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-left text-xs transition hover:-translate-y-0.5 active:scale-[0.995] ${isEditorial
                    ? 'border-black/15 bg-[#fcfcfb] text-[#121212] hover:bg-white'
                    : 'border-[#25A6D9]/35 bg-[#25A6D9]/10 text-[#204473] hover:bg-[#25A6D9]/15'
                    }`}
                >
                  <span className="flex min-w-0 items-center gap-2 font-semibold">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                    <MessageSquare size={14} className="shrink-0" />
                    <span className="truncate">
                      {unreadDiscussionCount} obrolan baru di Halaman Informasi
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-bold">
                    <span>Lihat</span>
                    <ArrowRight size={13} />
                  </span>
                </button>
              )}
              <div key={`dash-${activePage}`} className="appbisa-enter">
                <div className={`-mx-4 mb-3.5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:grid lg:gap-3 lg:overflow-visible lg:px-0 lg:pb-0 ${kpiCards.length >= 4 ? 'lg:grid-cols-2 xl:grid-cols-4' : kpiCards.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
                  {kpiCards.map((item, kpiIdx) => {
                    const data = item.data
                    const growth = data.growth
                    const positive = growth !== null && growth >= 0
                    const isHeroDark = isEditorial && kpiIdx === 0
                    const editorialToneClass =
                      kpiIdx === 0
                        ? 'appbisa-hero-dark border-[#121212] bg-[#121212] text-white'
                        : kpiIdx === 1
                          ? 'border-black/[0.07] bg-[#fcfcfb]'
                          : kpiIdx === 2
                            ? 'appbisa-tonal-2 border-black/[0.07] bg-[#e6e6e3]'
                            : 'appbisa-tonal-3 border-black/[0.08] bg-[#dcdcd7]'

                    return (
                      <section
                        key={item.title}
                        className={`relative flex h-full w-[74%] shrink-0 snap-start min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3 shadow-sm transition-shadow duration-200 lg:w-auto lg:transition-all lg:hover:-translate-y-0.5 lg:hover:shadow-md lg:shrink lg:px-4 lg:py-3 ${isEditorial ? editorialToneClass : 'border-slate-200 bg-white'
                          }`}
                      >

                        <div className="relative z-10 flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className={`truncate text-xs font-bold lg:text-sm lg:font-semibold ${isHeroDark ? 'text-zinc-300' : 'text-slate-600 lg:text-slate-500'}`}>
                              {item.title}
                            </p>
                            <p
                              title={`${ytdLabel} · ${activeProvinceName}`}
                              className={`mt-0.5 truncate whitespace-nowrap text-[10px] lg:mt-1 lg:text-[11px] ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}
                            >
                              <span className="lg:hidden">{ytdMobileLabel} · {activeProvinceName}</span>
                              <span className="hidden lg:inline">{ytdLabel} · {activeProvinceName}</span>
                            </p>
                          </div>
                          {!dataLoading && (
                            <KpiMiniVisual
                              variant={(kpiIdx % 4) as 0 | 1 | 2 | 3}
                              data={data}
                              ytdMonth={ytdMonth}
                              isEditorial={isEditorial}
                              isHero={isHeroDark}
                              isDark={colorMode === 'dark'}
                            />
                          )}
                        </div>

                        <div className="mt-1.5 lg:mt-2">
                          <div className="flex flex-wrap items-baseline gap-1 lg:gap-2">
                            <span className={`font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-tight tabular-nums lg:text-3xl xl:text-[32px] ${isHeroDark ? 'text-white' : 'text-slate-900'}`}>
                              {dataLoading ? (
                                <span className="appbisa-shimmer inline-block h-6 w-24 rounded-lg align-middle lg:h-9 lg:w-36" />
                              ) : data.available ? (
                                <AnimatedNumber value={data.realisasi} formatter={formatTonRounded} />
                              ) : (
                                '—'
                              )}
                            </span>
                            <span className={`text-[11px] font-medium lg:text-sm ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}>ton</span>
                          </div>
                        </div>

                        <div className="mt-2 lg:mt-2.5">
                          <div className="mb-1 flex items-center justify-between gap-1.5 lg:mb-1.5 lg:gap-2">
                            <span className={`text-[10px] font-medium lg:text-xs ${isHeroDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                              <span className="lg:hidden">Capaian</span>
                              <span className="hidden lg:inline">Pencapaian {targetLabelLower}</span>
                            </span>
                            <span className={`text-xs font-bold tabular-nums lg:text-sm ${isHeroDark ? 'text-white' : isEditorial ? 'text-zinc-900' : 'text-[#204473]'}`}>
                              {dataLoading ? (
                                <span className="appbisa-shimmer inline-block h-4 w-12 rounded-md align-middle" />
                              ) : data.available ? (
                                <AnimatedNumber value={data.achievement} formatter={formatPercent} />
                              ) : (
                                '—'
                              )}
                            </span>
                          </div>
                          <div className={`h-1.5 w-full overflow-hidden rounded-full ${isHeroDark ? 'bg-white/15' : 'bg-slate-100'}`}>
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${isHeroDark
                                ? 'bg-white'
                                : isEditorial
                                  ? 'bg-[#111111]'
                                  : 'bg-gradient-to-r from-[#204473] to-[#25A6D9]'
                                }`}
                              style={{ width: `${data.available ? Math.min(Math.max(data.achievement, 0), 100) : 0}%` }}
                            />
                          </div>
                        </div>

                        {/* Mobile (< lg): 1 baris ringkas kiri–kanan agar kartu lebih ramping */}
                        <div className={`mt-2.5 flex items-center justify-between gap-2 whitespace-nowrap border-t pt-2 text-[11px] lg:hidden ${isHeroDark ? 'border-white/15' : 'border-slate-100'}`}>
                          <span className={`min-w-0 truncate font-medium ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}>
                            {targetLabel}{' '}
                            <strong className={`font-bold tabular-nums ${isHeroDark ? 'text-white' : 'text-slate-800'}`}>
                              {dataLoading ? '...' : data.available ? formatTonRounded(data.alokasi) : '—'}
                            </strong>
                          </span>
                          <span className={`shrink-0 font-bold tabular-nums ${growth === null ? (isHeroDark ? 'text-zinc-400' : 'text-slate-400') : positive ? (isHeroDark ? 'text-emerald-400' : 'text-[#55A63F]') : (isHeroDark ? 'text-rose-400' : 'text-rose-600')}`}>
                            {dataLoading ? '...' : !data.available || growth === null ? '—' : `${positive ? '↑' : '↓'} ${growth >= 0 ? '+' : ''}${formatPercent(growth)}`}
                          </span>
                        </div>

                        {/* Desktop (lg+): 2 baris padat & proporsional (tanpa baris ke-3 kosong) */}
                        <div className={`mt-3 hidden items-end justify-between gap-3 border-t pt-2.5 lg:flex ${isHeroDark ? 'border-white/15' : 'border-slate-100'}`}>
                          <div className="min-w-0">
                            <p className={`text-[10.5px] font-medium ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}>{targetLabel}</p>
                            <p className={`mt-0.5 whitespace-nowrap text-sm font-bold tabular-nums xl:text-[15px] ${isHeroDark ? 'text-white' : 'text-slate-800'}`}>
                              {dataLoading ? '...' : data.available ? formatTonRounded(data.alokasi) : '—'}
                              <span className={`ml-1 text-[10px] font-medium ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}>ton</span>
                            </p>
                          </div>
                          <div className="flex min-w-0 flex-col items-end text-right">
                            <p className={`whitespace-nowrap text-[10.5px] font-medium ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}>Growth YoY</p>
                            <div className={`mt-0.5 flex items-center justify-end gap-1 whitespace-nowrap text-sm font-bold tabular-nums xl:text-[15px] ${growth === null ? (isHeroDark ? 'text-zinc-400' : 'text-slate-400') : positive ? (isHeroDark ? 'text-emerald-400' : 'text-[#55A63F]') : (isHeroDark ? 'text-rose-400' : 'text-rose-600')}`}>
                              {dataLoading ? <span>...</span> : !data.available || growth === null ? <span>—</span> : <><span>{positive ? '↑' : '↓'}</span><span>{growth >= 0 ? '+' : ''}{formatPercent(growth)}</span></>}
                            </div>
                          </div>
                        </div>
                      </section>
                    )
                  })}

                </div>

                {/* Peta Panas Realisasi per Provinsi (Full Lebar) / Mode Titik Korporasi */}
                <Suspense
                  fallback={
                    <div className="mb-6 flex h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-xs text-slate-400">
                      Memuat peta Indonesia...
                    </div>
                  }
                >
                  <IndonesiaHeatmap
                    isKorporasi={isKorporasiSector}
                    sectorLabel={activeSectorLabel}
                    productLabel={activeProduct ? productName(activeProduct) : ''}
                    year={activeYear}
                    activeScope={activeProvince}
                    defaultScope={defaultScopeValue}
                    regionRows={heatmapRegionRows}
                    marketRows={heatmapMarketRows}
                    onSelectScope={setSelectedProvince}
                    isEditorial={isEditorial}
                    colorMode={colorMode}
                    loading={dataLoading}
                  />
                </Suspense>

                {/* Baris Grafik Utama: Penjualan & Stok (Filter Nasional / Provinsi) + Komposisi Produk */}
                <div className="mb-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
                  <section className={`rounded-2xl border p-5 shadow-sm xl:col-span-2 ${isEditorial ? 'border-black/[0.07] bg-[#fcfcfb]' : 'border-slate-200 bg-white'}`}>
                    <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <h2 className="text-sm font-bold text-slate-800">{isKorporasiSector ? 'Tren Penjualan Korporasi' : 'Tren Penjualan & Stok'}</h2>
                        <p className="mt-1 text-xs text-slate-400">
                          {activeProvince === 'NASIONAL' ? 'Nasional' : activeProvince === 'ALL' ? 'Semua Pasar' : activeProvinceName} · {activeProduct ? productName(activeProduct) : 'Produk'} {activeYear}
                        </p>
                      </div>

                      <div className="flex w-full items-center gap-2 sm:w-auto">
                        <FilterSelect
                          ariaLabel="Filter Wilayah Grafik"
                          value={activeProvince}
                          onChange={setSelectedProvince}
                          align="right"
                          icon={<MapPin size={14} className="text-[#204473]" />}
                          options={[
                            { value: defaultScopeValue, label: isKorporasiSector ? 'All (DN & Ekspor)' : 'Nasional' },
                            ...availableScopeOptions,
                          ]}
                          buttonClassName="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 py-2 px-3 text-xs font-bold text-[#204473] hover:border-[#25A6D9] sm:flex-initial sm:py-1.5 sm:px-2.5"
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedProvince(defaultScopeValue)}
                          disabled={isAllScope}
                          aria-label={isKorporasiSector ? 'Reset ke Semua Pasar' : 'Reset ke Nasional'}
                          title={!isAllScope ? (isKorporasiSector ? 'Reset ke Semua Pasar' : 'Reset ke Nasional') : 'Sudah menampilkan semua'}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${!isAllScope
                            ? 'border-[#25A6D9]/40 bg-[#25A6D9]/15 text-[#204473] hover:bg-[#25A6D9]/25'
                            : 'cursor-default border-slate-200 bg-slate-50 text-slate-300'
                            }`}
                        >
                          <RotateCcw size={14} />
                        </button>
                      </div>
                    </div>

                    {dataLoading && scopedSales.length === 0 && scopedStock.length === 0 ? (
                      <div className="flex h-[300px] items-end gap-3 rounded-xl border border-slate-100 bg-slate-50/40 p-5">
                        {[42, 68, 55, 82, 64, 74, 90, 62, 78, 85, 70, 88].map((h, i) => (
                          <div key={i} className="appbisa-shimmer flex-1 rounded-t-lg" style={{ height: `${h}%` }} />
                        ))}
                      </div>
                    ) : scopedSales.length > 0 || scopedStock.length > 0 ? (
                      <ReactECharts option={applyDashboardChartTheme(dashboardTrendOption, chartTheme, colorMode, chartAnimation)} style={{ height: 300, width: '100%' }} notMerge lazyUpdate />
                    ) : (
                      <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                        Belum ada data penjualan atau stok
                      </div>
                    )}
                  </section>

                  <section className={`rounded-2xl border p-5 shadow-sm ${isEditorial ? 'border-black/[0.07] bg-[#fcfcfb]' : 'border-slate-200 bg-white'}`}>
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-slate-800">Komposisi Produk</h2>
                        <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">{activeProvinceName}</p>
                      </div>
                      <Activity className={isEditorial ? 'text-[#121212]' : 'text-[#204473]'} size={21} />
                    </div>
                    {dataLoading && scopedSalesBySector.length === 0 ? (
                      <div className="flex h-[300px] flex-col items-center justify-center gap-4">
                        <div className="appbisa-shimmer h-40 w-40 rounded-full" />
                        <div className="appbisa-shimmer h-3 w-36 rounded-full" />
                      </div>
                    ) : scopedSalesBySector.some((r) => getText(r.JENIS_DATA).toUpperCase() === 'REALISASI') ? (
                      <ReactECharts option={applyDashboardChartTheme(dashboardProductOption, chartTheme, colorMode, chartAnimation)} style={{ height: 300, width: '100%' }} notMerge lazyUpdate />
                    ) : (
                      <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                        Belum ada data realisasi
                      </div>
                    )}
                  </section>
                </div>

                {/* Ringkasan Operasional Lintas Modul (Stok, Distribusi, Lini 1, Harga Global) */}
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-800">Ringkasan Operasional</h2>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                  {isKorporasiSector ? (
                    <>
                      {/* 1. Snapshot Bauran Pasar Korporasi */}
                      <button
                        type="button"
                        onClick={() => setActivePage('Penjualan')}
                        className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isEditorial
                          ? 'appbisa-hero-dark border-[#121212] bg-[#121212] text-white'
                          : 'border-slate-200 bg-white hover:border-[#25A6D9]/50'
                          }`}
                      >
                        <div className="relative z-10 w-full">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold ${isEditorial ? 'text-white' : 'text-[#204473]'}`}>
                              Bauran Pasar
                            </span>
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold transition ${isEditorial ? 'text-zinc-400 group-hover:text-white' : 'text-slate-400 group-hover:text-[#204473]'}`}>
                              {activeYear || '—'} <ArrowRight size={12} />
                            </span>
                          </div>
                          <div className="mt-3 flex items-end justify-between gap-2">
                            <div className="flex items-baseline gap-1.5">
                              <span className={`font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums ${isEditorial ? 'text-white' : 'text-slate-900'}`}>
                                {formatTonRounded(operationalSnapshots.korp.totalReal)}
                              </span>
                              <span className={`text-xs font-medium ${isEditorial ? 'text-zinc-400' : 'text-slate-400'}`}>ton</span>
                            </div>
                            <div className="flex h-7 items-end gap-1" aria-hidden="true">
                              <span className={`w-2 rounded-sm ${isEditorial ? 'bg-white' : 'bg-[#25A6D9]'}`} style={{ height: `${Math.max(25, operationalSnapshots.korp.domPct)}%` }} />
                              <span className={`w-2 rounded-sm ${isEditorial ? 'bg-zinc-400' : 'bg-[#204473]'}`} style={{ height: `${Math.max(25, operationalSnapshots.korp.eksPct)}%` }} />
                            </div>
                          </div>
                        </div>

                        <div className="mt-3.5 w-full space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={`font-medium ${isEditorial ? 'text-zinc-300' : 'text-[#25A6D9]'}`}>
                              Domestik {formatPercent(operationalSnapshots.korp.domPct)}
                            </span>
                            <span className={`font-medium ${isEditorial ? 'text-zinc-400' : 'text-[#204473]'}`}>
                              Ekspor {formatPercent(operationalSnapshots.korp.eksPct)}
                            </span>
                          </div>
                          <div className={`flex h-1.5 w-full overflow-hidden rounded-full ${isEditorial ? 'bg-white/15' : 'bg-slate-100'}`}>
                            <div className={isEditorial ? 'h-full bg-white' : 'h-full bg-[#25A6D9]'} style={{ width: `${operationalSnapshots.korp.domPct}%` }} />
                            <div className={isEditorial ? 'h-full bg-zinc-500' : 'h-full bg-[#204473]'} style={{ width: `${operationalSnapshots.korp.eksPct}%` }} />
                          </div>
                        </div>
                      </button>

                      {/* 2. Snapshot Capaian RKAP Korporasi */}
                      <button
                        type="button"
                        onClick={() => setActivePage('Penjualan')}
                        className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isEditorial
                          ? 'border-black/[0.07] bg-[#fcfcfb]'
                          : 'border-slate-200 bg-white hover:border-[#25A6D9]/50'
                          }`}
                      >
                        <div className="relative z-10 w-full">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`}>
                              Capaian RKAP
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition group-hover:text-[#204473]">
                              {isAllScope ? 'Semua Pasar' : activeProvince} <ArrowRight size={12} />
                            </span>
                          </div>
                          <div className="mt-3 flex items-end justify-between gap-2">
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums text-slate-900">
                                {operationalSnapshots.korp.totalAlok > 0 ? formatPercent(operationalSnapshots.korp.pctAlok) : '—'}
                              </span>
                              <span className="text-xs font-medium text-slate-400">capaian</span>
                            </div>
                            {operationalSnapshots.korp.totalAlok > 0 && (
                              <svg width="32" height="32" viewBox="0 0 32 32" className="-rotate-90 shrink-0" aria-hidden="true">
                                <circle cx="16" cy="16" r="12" fill="none" stroke={isEditorial ? 'rgba(0,0,0,0.1)' : 'rgba(37,166,217,0.22)'} strokeWidth="3.5" />
                                <circle
                                  cx="16"
                                  cy="16"
                                  r="12"
                                  fill="none"
                                  stroke={isEditorial ? '#121212' : '#204473'}
                                  strokeWidth="3.5"
                                  strokeLinecap="round"
                                  strokeDasharray={2 * Math.PI * 12}
                                  strokeDashoffset={2 * Math.PI * 12 * (1 - Math.min(Math.max(operationalSnapshots.korp.pctAlok, 0), 100) / 100)}
                                />
                              </svg>
                            )}
                          </div>
                        </div>

                        <div className="mt-3.5 w-full space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">RKAP: {formatTonRounded(operationalSnapshots.korp.totalAlok)} t</span>
                            <span
                              className={`font-bold tabular-nums ${operationalSnapshots.korp.totalAlok > 0 &&
                                operationalSnapshots.korp.totalReal >= operationalSnapshots.korp.totalAlok
                                ? 'text-[#55A63F]'
                                : isEditorial
                                  ? 'text-[#121212]'
                                  : 'text-[#204473]'
                                }`}
                            >
                              {operationalSnapshots.korp.totalAlok > 0
                                ? operationalSnapshots.korp.totalReal >= operationalSnapshots.korp.totalAlok
                                  ? `Surplus +${formatTonRounded(operationalSnapshots.korp.totalReal - operationalSnapshots.korp.totalAlok)} t`
                                  : `Sisa ${formatTonRounded(operationalSnapshots.korp.totalAlok - operationalSnapshots.korp.totalReal)} t`
                                : '—'}
                            </span>
                          </div>
                          <div className={`h-1.5 w-full overflow-hidden rounded-full ${isEditorial ? 'bg-black/10' : 'bg-slate-100'}`}>
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${isEditorial ? 'bg-[#121212]' : 'bg-gradient-to-r from-[#204473] to-[#25A6D9]'}`}
                              style={{ width: `${Math.min(Math.max(operationalSnapshots.korp.pctAlok, 0), 100)}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    </>
                  ) : (
                    <>
                      {/* 1. Snapshot Stok */}
                      <button
                        type="button"
                        onClick={() => setActivePage('Stok')}
                        className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isEditorial
                          ? 'appbisa-hero-dark border-[#121212] bg-[#121212] text-white'
                          : 'border-slate-200 bg-white hover:border-[#25A6D9]/50'
                          }`}
                      >
                        <div className="relative z-10 w-full">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold ${isEditorial ? 'text-white' : 'text-[#204473]'}`}>
                              Stok Akhir
                            </span>
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold transition ${isEditorial ? 'text-zinc-400 group-hover:text-white' : 'text-slate-400 group-hover:text-[#204473]'}`}>
                              {operationalSnapshots.stok.monthLabel} <ArrowRight size={12} />
                            </span>
                          </div>
                          <div className="mt-3 flex items-end justify-between gap-2">
                            <div className="flex items-baseline gap-1.5">
                              <span className={`font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums ${isEditorial ? 'text-white' : 'text-slate-900'}`}>
                                {formatTonRounded(operationalSnapshots.stok.aktual)}
                              </span>
                              <span className={`text-xs font-medium ${isEditorial ? 'text-zinc-400' : 'text-slate-400'}`}>ton</span>
                            </div>
                            {operationalSnapshots.stok.safety > 0 && (
                              <svg width="32" height="32" viewBox="0 0 32 32" className="-rotate-90 shrink-0" aria-hidden="true">
                                <circle cx="16" cy="16" r="12" fill="none" stroke={isEditorial ? 'rgba(255,255,255,0.2)' : 'rgba(37,166,217,0.22)'} strokeWidth="3.5" />
                                <circle
                                  cx="16"
                                  cy="16"
                                  r="12"
                                  fill="none"
                                  stroke={isEditorial ? '#ffffff' : '#204473'}
                                  strokeWidth="3.5"
                                  strokeLinecap="round"
                                  strokeDasharray={2 * Math.PI * 12}
                                  strokeDashoffset={2 * Math.PI * 12 * (1 - Math.min(Math.max(operationalSnapshots.stok.pct, 0), 100) / 100)}
                                />
                              </svg>
                            )}
                          </div>
                        </div>

                        {operationalSnapshots.stok.safety > 0 ? (
                          <div className="mt-3.5 w-full space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className={isEditorial ? 'text-zinc-400' : 'text-slate-400'}>Safety: {formatTonRounded(operationalSnapshots.stok.safety)} t</span>
                              <span className={`font-bold tabular-nums ${isEditorial ? 'text-white' : 'text-[#204473]'}`}>
                                {formatPercent(operationalSnapshots.stok.pct)}
                              </span>
                            </div>
                            <div className={`h-1.5 w-full overflow-hidden rounded-full ${isEditorial ? 'bg-white/15' : 'bg-slate-100'}`}>
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${isEditorial ? 'bg-white' : 'bg-gradient-to-r from-[#204473] to-[#25A6D9]'}`}
                                style={{ width: `${Math.min(Math.max(operationalSnapshots.stok.pct, 0), 100)}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className={`mt-3.5 border-t pt-2 text-[11px] ${isEditorial ? 'border-white/15 text-zinc-400' : 'border-slate-100 text-slate-400'}`}>
                            Posisi stok aktual terakhir
                          </div>
                        )}
                      </button>

                      {/* 2. Snapshot Distribusi */}
                      <button
                        type="button"
                        onClick={() => setActivePage('Distribusi')}
                        className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isEditorial
                          ? 'border-black/[0.07] bg-[#fcfcfb]'
                          : 'border-slate-200 bg-white hover:border-[#25A6D9]/50'
                          }`}
                      >
                        <div className="relative z-10 w-full">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-bold ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`}>
                              Distribusi
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition group-hover:text-[#204473]">
                              {activeYear || '—'} <ArrowRight size={12} />
                            </span>
                          </div>
                          <div className="mt-3 flex items-end justify-between gap-2">
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums text-slate-900">
                                {formatTonRounded(operationalSnapshots.dist.total)}
                              </span>
                              <span className="text-xs font-medium text-slate-400">ton</span>
                            </div>
                            <div className="flex h-7 items-end gap-1" aria-hidden="true">
                              <span className={`w-2 rounded-sm ${isEditorial ? 'bg-[#121212]' : 'bg-[#25A6D9]'}`} style={{ height: `${Math.max(25, operationalSnapshots.dist.trukPct)}%` }} />
                              <span className={`w-2 rounded-sm ${isEditorial ? 'bg-zinc-400' : 'bg-[#204473]'}`} style={{ height: `${Math.max(25, operationalSnapshots.dist.kapalPct)}%` }} />
                            </div>
                          </div>
                        </div>

                        <div className="mt-3.5 w-full space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className={`font-medium ${isEditorial ? 'text-zinc-600' : 'text-[#25A6D9]'}`}>Truk {formatPercent(operationalSnapshots.dist.trukPct)}</span>
                            <span className="font-medium text-[#204473]">Kapal {formatPercent(operationalSnapshots.dist.kapalPct)}</span>
                          </div>
                          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div className={isEditorial ? 'h-full bg-[#121212]' : 'h-full bg-[#25A6D9]'} style={{ width: `${operationalSnapshots.dist.trukPct}%` }} />
                            <div className={isEditorial ? 'h-full bg-zinc-400' : 'h-full bg-[#204473]'} style={{ width: `${operationalSnapshots.dist.kapalPct}%` }} />
                          </div>
                        </div>
                      </button>
                    </>
                  )}

                  {/* 3. Snapshot Korporasi (Rata-rata & Puncak Bulanan) atau Lini 1 */}
                  {isKorporasiSector ? (
                    <button
                      type="button"
                      onClick={() => setActivePage('Penjualan')}
                      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isEditorial
                        ? 'appbisa-tonal-2 border-black/[0.07] bg-[#e6e6e3]'
                        : 'border-slate-200 bg-white hover:border-[#25A6D9]/50'
                        }`}
                    >
                      <div className="relative z-10 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`}>
                            Rata-rata Bulanan
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition group-hover:text-[#204473]">
                            {operationalSnapshots.korp.activeMonths} bln <ArrowRight size={12} />
                          </span>
                        </div>
                        <div className="mt-3 flex items-end justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums text-slate-900">
                              {formatTonRounded(operationalSnapshots.korp.monthlyAvg)}
                            </span>
                            <span className="text-xs font-medium text-slate-400">t/bln</span>
                          </div>
                          <div className="flex h-7 items-end gap-1" aria-hidden="true">
                            <span className={`w-1.5 rounded-full ${isEditorial ? 'bg-zinc-500' : 'bg-[#25A6D9]'}`} style={{ height: `${Math.max(25, Math.min(operationalSnapshots.korp.avgVsPeakPct, 100))}%` }} />
                            <span className={`w-1.5 rounded-full ${isEditorial ? 'bg-[#121212]' : 'bg-[#204473]'}`} style={{ height: '95%' }} />
                          </div>
                        </div>
                      </div>

                      <div className="mt-3.5 w-full space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Puncak: {operationalSnapshots.korp.peakLabel}</span>
                          <span className="font-bold tabular-nums text-[#204473]">
                            {formatTonRounded(operationalSnapshots.korp.peakVal)} t
                          </span>
                        </div>
                        <div className={`h-1.5 w-full overflow-hidden rounded-full ${isEditorial ? 'bg-black/10' : 'bg-slate-100'}`}>
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${isEditorial ? 'bg-[#121212]' : 'bg-gradient-to-r from-[#25A6D9] to-[#204473]'}`}
                            style={{ width: `${Math.min(Math.max(operationalSnapshots.korp.avgVsPeakPct, 0), 100)}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActivePage('Lini 1')}
                      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isEditorial
                        ? 'appbisa-tonal-2 border-black/[0.07] bg-[#e6e6e3]'
                        : 'border-slate-200 bg-white hover:border-[#25A6D9]/50'
                        }`}
                    >
                      <div className="relative z-10 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-xs font-bold ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`}>
                            Produksi Lini 1
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition group-hover:text-[#204473]">
                            {activeYear || '—'} <ArrowRight size={12} />
                          </span>
                        </div>
                        <div className="mt-3 flex items-end justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums text-slate-900">
                              {formatTonRounded(operationalSnapshots.lini1.prod)}
                            </span>
                            <span className="text-xs font-medium text-slate-400">ton</span>
                          </div>
                          <div className="flex h-7 items-end gap-1" aria-hidden="true">
                            <span className={`w-1.5 rounded-full ${isEditorial ? 'bg-[#121212]' : 'bg-[#204473]'}`} style={{ height: '90%' }} />
                            <span className={`w-1.5 rounded-full ${isEditorial ? 'bg-zinc-500' : 'bg-[#25A6D9]'}`} style={{ height: `${Math.max(25, Math.min(operationalSnapshots.lini1.pct, 100))}%` }} />
                          </div>
                        </div>
                      </div>

                      <div className="mt-3.5 w-full space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">Keluar: {formatTonRounded(operationalSnapshots.lini1.exp)} t</span>
                          <span className="font-bold tabular-nums text-[#204473]">
                            {operationalSnapshots.lini1.prod > 0 ? formatPercent(operationalSnapshots.lini1.pct) : '—'}
                          </span>
                        </div>
                        <div className={`h-1.5 w-full overflow-hidden rounded-full ${isEditorial ? 'bg-black/10' : 'bg-slate-100'}`}>
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${isEditorial ? 'bg-[#121212]' : 'bg-gradient-to-r from-[#204473] to-[#25A6D9]'}`}
                            style={{ width: `${Math.min(Math.max(operationalSnapshots.lini1.pct, 0), 100)}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  )}

                  {/* 4. Snapshot Harga Global */}
                  <button
                    type="button"
                    onClick={() => setActivePage('Harga Global')}
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isEditorial
                      ? 'appbisa-tonal-3 border-black/[0.08] bg-[#dcdcd7]'
                      : 'border-slate-200 bg-white hover:border-[#25A6D9]/50'
                      }`}
                  >
                    <div className="relative z-10 w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-bold ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`}>
                          Harga Global
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition group-hover:text-[#204473]">
                          {operationalSnapshots.harga.totalMarkets} Pasar <ArrowRight size={12} />
                        </span>
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums text-slate-900">
                            ${formatTonRounded(operationalSnapshots.harga.avg)}
                          </span>
                          <span className="text-xs font-medium text-slate-400">/ ton</span>
                        </div>
                        <svg width="46" height="22" viewBox="0 0 46 22" className="shrink-0 overflow-visible" aria-hidden="true">
                          <path d="M2,16 L12,11 L22,14 L33,6 L44,8" fill="none" stroke={isEditorial ? '#121212' : colorMode === 'dark' ? '#F2CE16' : '#204473'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <circle cx="44" cy="8" r="2.5" fill={isEditorial ? '#121212' : colorMode === 'dark' ? '#F2CE16' : '#25A6D9'} />
                        </svg>
                      </div>
                    </div>

                    <div className={`mt-3 w-full space-y-1 border-t pt-2 ${isEditorial ? 'border-black/10' : 'border-slate-100'}`}>
                      {operationalSnapshots.harga.markets.length > 0 ? (
                        operationalSnapshots.harga.markets.map((m) => (
                          <div key={m.name} className="flex items-center justify-between text-[11px]">
                            <span className="truncate text-slate-500">{m.name}</span>
                            <span className="font-bold tabular-nums text-slate-700">${formatTonRounded(m.avg)}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-[11px] text-slate-400">Belum ada data pasar</div>
                      )}
                    </div>
                  </button>
                </div>

              </div>
            </div>
          ) : OPERATIONAL_MODULES.includes(activePage as ModulType) ? (
            <div ref={captureAreaRef} className="rounded-2xl">
              <div
                data-export-header="true"
                style={{ display: 'none' }}
                className={`mb-5 items-end justify-between border-b pb-3.5 ${colorMode === 'dark' ? 'border-slate-700/80' : isEditorial ? 'border-black/10' : 'border-slate-200/80'
                  }`}
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[1.5px] text-[#25A6D9]">
                    APP Bisa V2 · Executive Report
                  </div>
                  <div className={`mt-0.5 font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-tight ${colorMode === 'dark' ? 'text-white' : isEditorial ? 'text-[#121212]' : 'text-[#204473]'
                    }`}>
                    {pageTitle}
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-500">
                    {(getText(sectorData.find((s) => getText(s.SEKTOR_ID) === sector)?.NAMA_SEKTOR) ||
                      (isKorporasiSector ? 'Korporasi' : isSubsidiSector ? 'Subsidi (PSO)' : 'Ritel'))}
                    {activeProduct ? ` · ${productName(activeProduct)}` : ''}
                    {` · ${activePage === 'Dashboard' || activePage === 'Penjualan' ? ytdLabel : activeYear || 'Aktif'}`}
                  </div>
                </div>
                <div className="text-right text-[11px] font-medium text-slate-500">
                  <div>{activeFreshnessInfo.label}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    Dicetak {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </div>
                </div>
              </div>
              <Suspense fallback={<PageFallback />}>
                <ModulOperasional
                  modul={activePage as ModulType}
                  ownerLabel={ownerLabel}
                  userLabels={userLabels}
                  selectedYear={activeYear}
                  selectedSector={sector}
                  selectedProduct={activeProduct}
                  userRole={user.role}
                  userUsername={user.username}
                  isSuperAdmin={user.username?.toLowerCase() === 'admin' || user.is_super_admin === true}
                  allowedTabs={
                    user.username?.toLowerCase() === 'admin' || user.is_super_admin === true
                      ? ALL_DATA_TABS
                      : Array.isArray(user.allowed_tabs)
                        ? user.allowed_tabs
                        : user.role === 'ADMIN'
                          ? ALL_DATA_TABS
                          : ['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Catatan']
                  }
                  chartTheme={chartTheme}
                  colorMode={colorMode}
                  chartAnimation={chartAnimation}
                  onDataUpdated={loadDashboardData}
                  salesData={salesData}
                  stockData={stockData}
                  korporasiData={korporasiData}
                  distribusiData={distribusiData}
                  lini1Data={lini1Data}
                  hargaGlobalData={hargaGlobalData}
                  infoAiData={infoAiData}
                  sectors={sectorData}
                  products={productData}
                  regions={regionData}
                  regionTransitions={regionTransitions}
                  initialInfoTab={activePage === 'Informasi' ? infoInitialTab : undefined}
                  unreadDiskusiCount={unreadDiskusiCount}
                  unreadFeedbackCount={unreadFeedbackCount}
                  onDiscussionsSeen={markDiscussionsSeen}
                />
              </Suspense>
            </div>
          ) : activePage === 'Manajemen Data' ? (
            <Suspense fallback={<PageFallback />}>
              <ManajemenData
                onRegionTransitionsUpdated={loadDashboardData}
                onDirtyChange={setMgmtDirty}
                initialData={{
                  sectors: sectorData,
                  products: productData,
                  productSectors: productSectorData,
                  regions: regionData,
                  sales: salesData,
                  stock: stockData,
                  korporasi: korporasiData,
                  distribusi: distribusiData,
                  lini1: lini1Data,
                  hargaGlobal: hargaGlobalData,
                  regionTransitions,
                }}
                allowedTabs={
                  user.username?.toLowerCase() === 'admin' || user.is_super_admin === true
                    ? ALL_DATA_TABS
                    : Array.isArray(user.allowed_tabs)
                      ? user.allowed_tabs
                      : ALL_DATA_TABS
                }
              />
            </Suspense>
          ) : activePage === 'Arsip Dokumen' ? (
            <Suspense fallback={<PageFallback />}>
              <ArsipDokumen user={user} onDocumentsChanged={setArchiveDocuments} />
            </Suspense>
          ) : activePage === 'Log Aktivitas' ? (
            user.username?.toLowerCase() === 'admin' || user.is_super_admin === true ? (
              <Suspense fallback={<PageFallback />}>
                <LogAktivitas />
              </Suspense>
            ) : (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                Menu Log Aktivitas hanya dapat diakses oleh akun <span className="font-bold text-[#204473]">@admin</span>.
              </div>
            )
          ) : activePage === 'Pengaturan' ? (
            <div className="space-y-5">
              {(user.username?.toLowerCase() === 'admin' || user.is_super_admin === true) && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className={`relative inline-flex rounded-full border p-1 shadow-sm ${isEditorial
                    ? 'border-black/[0.08] bg-[#fcfcfb]/95'
                    : 'border-slate-200/80 bg-white/95 shadow-slate-900/5'
                    }`}>
                    {settingsTabIndicator.ready && (
                      <span
                        aria-hidden="true"
                        className={`appbisa-rubber-pill pointer-events-none absolute top-1 bottom-1 rounded-full shadow-xs will-change-transform ${isEditorial ? 'bg-[#121212]' : 'bg-[#204473]'
                          }`}
                        style={{ left: settingsTabIndicator.left, width: settingsTabIndicator.width }}
                      />
                    )}
                    {([
                      ['TEMA', 'Tampilan & Tema'],
                      ['AKUN', 'Kelola Akun'],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        ref={(el) => { settingsTabBtnRefs.current[id] = el }}
                        type="button"
                        onClick={() => setSettingsTab(id)}
                        className={`relative z-10 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors duration-200 ${settingsTab === id ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                          }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(settingsTab === 'TEMA' || !(user.username?.toLowerCase() === 'admin' || user.is_super_admin === true)) && (
                <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">Tampilan & Tema Grafik</h2>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Tersimpan otomatis
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">Sesuaikan gaya visual dashboard, grafik, serta mode terang atau gelap</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setChartTheme('kapsul')
                        setColorMode('light')
                        setChartAnimation(true)
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-xs transition hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50 hover:shadow-sm active:scale-[0.98] sm:w-auto"
                    >
                      <RotateCcw size={13} />
                      Kembalikan ke Default
                    </button>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
                    <div className="space-y-5 lg:col-span-7">
                      <div>
                        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Mode Tampilan</div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setColorMode('light')}
                            className={`flex items-center justify-between rounded-2xl border px-3.5 py-3 text-left transition sm:px-4 ${colorMode === 'light'
                              ? 'border-[#204473] bg-[#204473]/8 text-[#204473] shadow-xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                          >
                            <span className="flex items-center gap-2 text-xs font-bold sm:text-sm">
                              <Sun size={16} className="shrink-0" />
                              <span>Terang</span>
                            </span>
                            {colorMode === 'light' && <Check size={15} className="shrink-0" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setColorMode('dark')}
                            className={`flex items-center justify-between rounded-2xl border px-3.5 py-3 text-left transition sm:px-4 ${colorMode === 'dark'
                              ? 'border-[#25A6D9] bg-[#25A6D9]/20 text-[#38bdf8] shadow-xs'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                          >
                            <span className="flex items-center gap-2 text-xs font-bold sm:text-sm">
                              <Moon size={16} className="shrink-0" />
                              <span>Mode Gelap</span>
                            </span>
                            {colorMode === 'dark' && <Check size={15} className="shrink-0" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Gaya Grafik & Tema</div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {(
                            [
                              { id: 'kapsul', title: 'Kapsul Track (Default)', desc: 'Batang pil modern dengan latar biru-kuning' },
                              { id: 'klasik', title: 'Editorial Monokrom', desc: 'Nuansa monokrom Corbel: hero gelap & batang arsir' },
                              { id: 'dot-matrix', title: 'Dot Matrix', desc: 'Tumpukan titik modern & bersih' },
                              { id: 'minimalis', title: 'Area Minimalis', desc: 'Kurva halus dengan titik puncak' },
                            ] as const
                          ).map((t) => {
                            const active = chartTheme === t.id
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setChartTheme(t.id)}
                                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${active
                                  ? 'border-[#25A6D9] bg-[#25A6D9]/10 shadow-xs'
                                  : 'border-slate-200 hover:bg-slate-50'
                                  }`}
                              >
                                <div
                                  className={`flex h-10 w-11 shrink-0 items-end justify-center rounded-xl border p-1.5 ${t.id === 'klasik'
                                    ? 'border-neutral-300 bg-neutral-900'
                                    : colorMode === 'dark'
                                      ? 'border-slate-700 bg-slate-800/80'
                                      : 'border-slate-200/80 bg-slate-50'
                                    }`}
                                  aria-hidden="true"
                                >
                                  {t.id === 'kapsul' && (
                                    <svg viewBox="0 0 36 24" className="h-full w-full">
                                      <rect x="2" y="2" width="6" height="20" rx="3" fill="#cbd5e1" opacity="0.45" />
                                      <rect x="2" y="10" width="6" height="12" rx="3" fill="#204473" />
                                      <rect x="11" y="2" width="6" height="20" rx="3" fill="#cbd5e1" opacity="0.45" />
                                      <rect x="11" y="6" width="6" height="16" rx="3" fill="#25A6D9" />
                                      <rect x="20" y="2" width="6" height="20" rx="3" fill="#cbd5e1" opacity="0.45" />
                                      <rect x="20" y="12" width="6" height="10" rx="3" fill="#697174" />
                                      <rect x="29" y="2" width="6" height="20" rx="3" fill="#cbd5e1" opacity="0.45" />
                                      <rect x="29" y="4" width="6" height="18" rx="3" fill="#F2CE16" />
                                    </svg>
                                  )}
                                  {t.id === 'klasik' && (
                                    <svg viewBox="0 0 36 24" className="h-full w-full">
                                      <rect x="2" y="11" width="6" height="11" rx="1.5" fill="#737373" />
                                      <rect x="11" y="7" width="6" height="15" rx="1.5" fill="#a3a3a3" />
                                      <rect x="20" y="13" width="6" height="9" rx="1.5" fill="#737373" />
                                      <rect x="29" y="3" width="6" height="19" rx="1.5" fill="#ffffff" />
                                    </svg>
                                  )}
                                  {t.id === 'dot-matrix' && (
                                    <svg viewBox="0 0 36 24" className="h-full w-full">
                                      {[5, 14, 23, 32].map((cx, colIdx) =>
                                        [19, 14, 9, 4].map((cy, rowIdx) => {
                                          const filled = (colIdx === 0 && rowIdx < 2) || (colIdx === 1 && rowIdx < 3) || (colIdx === 2 && rowIdx < 2) || colIdx === 3
                                          return (
                                            <circle
                                              key={`${colIdx}-${rowIdx}`}
                                              cx={cx}
                                              cy={cy}
                                              r="2.1"
                                              fill={filled ? (colIdx === 3 ? '#25A6D9' : '#697174') : '#94a3b8'}
                                              opacity={filled ? 1 : 0.3}
                                            />
                                          )
                                        }),
                                      )}
                                    </svg>
                                  )}
                                  {t.id === 'minimalis' && (
                                    <svg viewBox="0 0 36 24" className="h-full w-full" fill="none">
                                      <path d="M2 18 C8 16, 12 9, 18 11 C24 13, 28 5, 34 6 L34 22 L2 22 Z" fill="#25A6D9" opacity="0.22" />
                                      <path d="M2 18 C8 16, 12 9, 18 11 C24 13, 28 5, 34 6" stroke="#25A6D9" strokeWidth="2.2" strokeLinecap="round" />
                                      <circle cx="34" cy="6" r="2.5" fill="#204473" stroke="#ffffff" strokeWidth="1" />
                                    </svg>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="truncate text-xs font-bold text-slate-900">{t.title}</span>
                                    {active && (
                                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#25A6D9] text-white">
                                        <Check size={10} />
                                      </span>
                                    )}
                                  </div>
                                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{t.desc}</span>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Warna Floating Pill</div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {(
                            [
                              { id: 'default', title: 'Putih (Default)', desc: 'Bersih netral bawaan APP Bisa', bg: '#ffffff', border: '#cbd5e1', dot: '#204473' },
                              { id: 'kuning-lembut', title: 'Kuning Lembut', desc: 'Soft Gold adem untuk harian', bg: '#FDF0A6', border: '#E8CA38', dot: '#204473' },
                              { id: 'kuning-korporat', title: 'Kuning Korporat', desc: 'Warna asli identitas (#F2CE16)', bg: '#F2CE16', border: '#d4b30f', dot: '#204473' },
                              { id: 'biru-korporat', title: 'Biru Korporat', desc: 'Tegas navy dengan aksen putih', bg: '#204473', border: '#19365c', dot: '#ffffff' },
                            ] as const
                          ).map((pt) => {
                            const active = pillTheme === pt.id
                            return (
                              <button
                                key={pt.id}
                                type="button"
                                onClick={() => setPillTheme(pt.id)}
                                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${active
                                  ? 'border-[#25A6D9] bg-[#25A6D9]/10 shadow-xs'
                                  : 'border-slate-200 hover:bg-slate-50'
                                  }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="inline-flex h-8 w-12 shrink-0 items-center justify-center rounded-full border shadow-xs"
                                  style={{ backgroundColor: pt.bg, borderColor: pt.border }}
                                >
                                  <span
                                    className="h-3.5 w-6 rounded-full"
                                    style={{ backgroundColor: pt.dot }}
                                  />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="truncate text-xs font-bold text-slate-900">{pt.title}</span>
                                    {active && (
                                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#25A6D9] text-white">
                                        <Check size={10} />
                                      </span>
                                    )}
                                  </div>
                                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{pt.desc}</span>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {(user.username?.toLowerCase() === 'admin' || user.is_super_admin === true) && (
                        <div className="space-y-2.5 rounded-2xl border border-slate-200 px-4 py-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-slate-800">Label Emblem Owner</div>
                              <div className="text-[11px] text-slate-500">Tersimpan di server D1 dan tampil sama untuk semua user</div>
                            </div>
                            <span className="inline-flex items-center rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              {ownerLabelDraft.trim() || 'Owner'}
                            </span>
                          </div>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault()
                              void handleSaveOwnerLabel()
                            }}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <input
                              type="text"
                              maxLength={24}
                              value={ownerLabelDraft}
                              onChange={(e) => {
                                setOwnerLabelDraft(e.target.value)
                                if (ownerLabelMsg) setOwnerLabelMsg(null)
                              }}
                              placeholder="Owner"
                              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#25A6D9]"
                            />
                            <button
                              type="submit"
                              disabled={ownerLabelSaving}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#204473] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#19365c] disabled:opacity-50"
                            >
                              {ownerLabelSaving && <LoaderCircle size={12} className="animate-spin" />}
                              <span>Simpan</span>
                            </button>
                            {(ownerLabel.trim() !== 'Owner' || ownerLabelDraft.trim() !== 'Owner') && (
                              <button
                                type="button"
                                disabled={ownerLabelSaving}
                                onClick={() => void handleSaveOwnerLabel('Owner')}
                                className="shrink-0 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                              >
                                Reset
                              </button>
                            )}
                          </form>
                          {ownerLabelMsg && (
                            <p className={`text-[11px] font-semibold ${ownerLabelMsg.type === 'success' ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {ownerLabelMsg.text}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3">
                        <div>
                          <div className="text-xs font-bold text-slate-800">Animasi Transisi Grafik</div>
                          <div className="text-[11px] text-slate-500">Matikan jika ingin tampilan lebih instan di HP</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setChartAnimation((v) => !v)}
                          aria-label="Toggle animasi transisi grafik"
                          className={`relative h-6 w-11 shrink-0 rounded-full transition ${chartAnimation
                            ? isEditorial
                              ? colorMode === 'dark'
                                ? 'bg-white'
                                : 'bg-[#121212]'
                              : 'bg-[#204473]'
                            : colorMode === 'dark'
                              ? 'bg-slate-700'
                              : 'bg-slate-300'
                            }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full shadow transition-transform ${isEditorial && colorMode === 'dark' && chartAnimation ? 'bg-[#121212]' : 'bg-white'
                              } ${chartAnimation ? 'translate-x-5' : 'translate-x-0'}`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Mini Dashboard Preview (ikut berubah sesuai mode gelap/terang & tema) */}
                    <div
                      className={`rounded-2xl border p-4 transition-colors lg:col-span-5 ${colorMode === 'dark'
                        ? isEditorial
                          ? 'border-white/10 bg-[#141414]'
                          : 'border-slate-800 bg-slate-950'
                        : isEditorial
                          ? 'border-black/10 bg-[#f6f6f4]'
                          : 'border-slate-200 bg-gradient-to-br from-[#f8fafc] via-white to-[#fefce8]/70'
                        }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-xs font-bold ${colorMode === 'dark' ? 'text-slate-100' : 'text-slate-800'}`}>
                          Preview Langsung
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${colorMode === 'dark'
                              ? 'bg-white/10 text-slate-200'
                              : 'bg-slate-200/70 text-slate-700'
                              }`}
                          >
                            {colorMode === 'dark' ? 'Gelap' : 'Terang'}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${isEditorial
                              ? colorMode === 'dark'
                                ? 'bg-white text-neutral-900'
                                : 'bg-neutral-900 text-white'
                              : 'bg-[#25A6D9]/15 text-[#204473]'
                              }`}
                          >
                            {chartTheme === 'klasik' ? 'EDITORIAL' : chartTheme.toUpperCase()}
                          </span>
                        </div>
                      </div>

                      {/* 2 Mini KPI Preview Cards */}
                      <div className="mb-3 grid grid-cols-2 gap-2">
                        <div
                          className={`rounded-xl border p-2.5 ${isEditorial
                            ? 'border-neutral-800 bg-[#181818] text-white'
                            : colorMode === 'dark'
                              ? 'border-slate-800 bg-slate-900 text-slate-100'
                              : 'border-slate-200/80 bg-white text-slate-900 shadow-xs'
                            }`}
                        >
                          <div className={`text-[10px] font-semibold ${isEditorial || colorMode === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                            Realisasi
                          </div>
                          <div className="mt-0.5 flex items-baseline justify-between gap-1">
                            <span className="text-sm font-extrabold tabular-nums">142,8 rb</span>
                            <span className={`text-[10px] font-bold ${isEditorial ? 'text-neutral-300' : 'text-[#25A6D9]'}`}>
                              +12,4%
                            </span>
                          </div>
                        </div>
                        <div
                          className={`rounded-xl border p-2.5 ${colorMode === 'dark'
                            ? isEditorial
                              ? 'border-white/10 bg-[#1f1f1f] text-white'
                              : 'border-slate-800 bg-slate-900 text-slate-100'
                            : 'border-slate-200/80 bg-white text-slate-900 shadow-xs'
                            }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-semibold">
                            <span className={colorMode === 'dark' ? 'text-slate-400' : 'text-slate-500'}>Capaian</span>
                            <span className={colorMode === 'dark' ? 'text-slate-200' : 'text-slate-700'}>94,2%</span>
                          </div>
                          <div className={`mt-2 h-1.5 w-full overflow-hidden rounded-full ${colorMode === 'dark' ? 'bg-white/10' : 'bg-slate-100'}`}>
                            <div
                              className={`h-full rounded-full ${isEditorial
                                ? colorMode === 'dark'
                                  ? 'bg-white'
                                  : 'bg-neutral-900'
                                : 'bg-gradient-to-r from-[#204473] to-[#25A6D9]'
                                }`}
                              style={{ width: '94%' }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Mini Chart Container */}
                      <div
                        className={`rounded-xl border p-2.5 ${colorMode === 'dark'
                          ? isEditorial
                            ? 'border-white/10 bg-[#1a1a1a]'
                            : 'border-slate-800 bg-slate-900/90'
                          : 'border-slate-200/80 bg-white'
                          }`}
                      >
                        <div className="mb-1 flex items-center justify-between px-1 text-[10px]">
                          <span className={`font-semibold ${colorMode === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>
                            Tren 6 Bulan
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className={`inline-flex items-center gap-1 ${colorMode === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${isEditorial ? (colorMode === 'dark' ? 'bg-white' : 'bg-neutral-900') : 'bg-[#697174]'}`} />
                              Realisasi
                            </span>
                            <span className={`inline-flex items-center gap-1 ${colorMode === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                              <span className={`h-0.5 w-2.5 rounded-full ${isEditorial ? 'bg-neutral-400' : 'bg-[#25A6D9]'}`} />
                              Alokasi
                            </span>
                          </div>
                        </div>
                        <ReactECharts
                          option={applyDashboardChartTheme(
                            {
                              tooltip: { trigger: 'axis' },
                              grid: { left: 6, right: 6, top: 10, bottom: 20, containLabel: true },
                              xAxis: {
                                type: 'category',
                                data: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'],
                                axisLabel: { color: '#64748b', fontSize: 10 },
                                axisLine: { lineStyle: { color: '#e2e8f0' } },
                              },
                              yAxis: {
                                type: 'value',
                                splitNumber: 3,
                                axisLabel: { color: '#64748b', fontSize: 10 },
                                splitLine: { lineStyle: { color: '#f1f5f9' } },
                              },
                              series: [
                                {
                                  name: 'Realisasi',
                                  type: 'bar',
                                  barWidth: '48%',
                                  data: [42, 58, 51, 74, 68, 86],
                                  itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
                                },
                                {
                                  name: 'Alokasi',
                                  type: 'line',
                                  smooth: true,
                                  showSymbol: false,
                                  lineStyle: { width: 2.5, color: '#25A6D9' },
                                  itemStyle: { color: '#25A6D9' },
                                  data: [50, 55, 60, 70, 72, 80],
                                },
                              ],
                            },
                            chartTheme,
                            colorMode,
                            chartAnimation,
                          )}
                          style={{ height: 185, width: '100%' }}
                          notMerge
                          lazyUpdate
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {user.role === 'ADMIN' && (
                <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">Profil Akun Saya</h2>
                      <p className="text-xs text-slate-500">
                        Perbarui nama tampilan akun <span className="font-semibold text-slate-700">@{user.username}</span> (username tetap terkunci)
                      </p>
                    </div>
                  </div>
                  <form onSubmit={(e) => void handleUpdateOwnProfile(e)} className="mt-4 space-y-3">
                    {ownProfileMsg && (
                      <div
                        className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${ownProfileMsg.type === 'success'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                          }`}
                      >
                        {ownProfileMsg.type === 'success' ? <Check size={14} /> : <AlertCircle size={14} />}
                        <span>{ownProfileMsg.text}</span>
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-600">
                        Username
                        <input
                          type="text"
                          value={`@${user.username}`}
                          disabled
                          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-normal text-slate-500 outline-none"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-600">
                        Nama Tampilan
                        <input
                          type="text"
                          value={ownDisplayName || user.display_name || ''}
                          onChange={(e) => setOwnDisplayName(e.target.value)}
                          placeholder="Masukkan nama tampilan"
                          maxLength={100}
                          required
                          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={ownProfileSaving}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1a375e] disabled:opacity-60"
                      >
                        <Check size={14} />
                        {ownProfileSaving ? 'Menyimpan...' : 'Simpan Nama'}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {!(user.username?.toLowerCase() === 'admin' || user.is_super_admin === true) &&
                user.role === 'ADMIN' && (
                  <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">Ubah Password Saya</h2>
                        <p className="text-xs text-slate-500">
                          Perbarui password login akun <span className="font-semibold text-slate-700">@{user.username}</span> secara mandiri
                        </p>
                      </div>
                      <LockKeyhole size={18} className="shrink-0 text-[#204473]" />
                    </div>

                    <form onSubmit={(e) => void handleChangeOwnPassword(e)} className="mt-4 space-y-3.5">
                      {ownPwdMsg && (
                        <div
                          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${ownPwdMsg.type === 'success'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-rose-200 bg-rose-50 text-rose-700'
                            }`}
                        >
                          {ownPwdMsg.type === 'success' ? <Check size={14} /> : <AlertCircle size={14} />}
                          <span>{ownPwdMsg.text}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <label className="block text-xs font-semibold text-slate-600">
                          Password Saat Ini
                          <input
                            type={ownPwdShow ? 'text' : 'password'}
                            value={ownPwdCurrent}
                            onChange={(e) => setOwnPwdCurrent(e.target.value)}
                            placeholder="Masukkan password lama"
                            required
                            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-600">
                          Password Baru
                          <input
                            type={ownPwdShow ? 'text' : 'password'}
                            value={ownPwdNext}
                            onChange={(e) => setOwnPwdNext(e.target.value)}
                            placeholder="Minimal 6 karakter"
                            minLength={6}
                            required
                            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-slate-600">
                          Konfirmasi Password Baru
                          <input
                            type={ownPwdShow ? 'text' : 'password'}
                            value={ownPwdConfirm}
                            onChange={(e) => setOwnPwdConfirm(e.target.value)}
                            placeholder="Ulangi password baru"
                            minLength={6}
                            required
                            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-[#25A6D9]"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setOwnPwdShow((v) => !v)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700"
                        >
                          {ownPwdShow ? <EyeOff size={14} /> : <Eye size={14} />}
                          <span>{ownPwdShow ? 'Sembunyikan Password' : 'Tampilkan Password'}</span>
                        </button>
                        <button
                          type="submit"
                          disabled={ownPwdSaving}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#204473] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#19365c] disabled:opacity-50"
                        >
                          {ownPwdSaving && <LoaderCircle size={13} className="animate-spin" />}
                          <span>Simpan Password Baru</span>
                        </button>
                      </div>
                    </form>
                  </section>
                )}

              {settingsTab === 'AKUN' && (user.username?.toLowerCase() === 'admin' || user.is_super_admin === true) && (
                <Suspense fallback={<PageFallback />}>
                  <Pengaturan
                    currentUserId={user.id}
                    isSuperAdmin={user.username?.toLowerCase() === 'admin' || user.is_super_admin === true}
                    ownerLabel={ownerLabel}
                    userLabels={userLabels}
                    onSaveUserBadge={handleSaveUserBadge}
                  />
                </Suspense>
              )}
            </div>
          ) : null}

          <footer className="mt-8 flex flex-col items-center justify-center gap-1 border-t border-slate-200 py-5 text-center text-[11px] text-slate-400">
            <span>© {new Date().getFullYear()} Adm Pemasaran & Penjualan</span>
            <span>Developed by 00.0034</span>
          </footer>
        </main>
      </div>

      {/* 4. Bottom Floating Pill Khusus Produk (HP: ringkas seragam dengan Sektor; Desktop: terbuka penuh) */}
      {showProductDock && (
        <div className="fixed bottom-5 left-1/2 z-30 max-w-[calc(100vw-1.5rem)] -translate-x-1/2">
          {/* Mobile (< sm): Compact pill + popover ke atas */}
          <div ref={productDockRef} className="relative sm:hidden">
            <button
              type="button"
              onClick={() => availableProducts.length > 1 && setProductExpanded((v) => !v)}
              aria-expanded={productExpanded}
              aria-label="Pilih produk"
              className={`inline-flex h-[46px] items-center gap-1.5 rounded-full border px-5 font-['Plus_Jakarta_Sans'] text-xs font-bold sm:backdrop-blur-md transition active:scale-95 ${pillStyle.dockSurface} ${pillStyle.compactText}`}
            >
              <span>{formatProductLabel(productName(activeProduct) || getText(availableProducts[0]?.NAMA_PRODUK))}</span>
              {availableProducts.length > 1 && (
                <ChevronDown
                  size={14}
                  className={`${pillTheme === 'default' ? 'text-slate-500' : pillStyle.iconText} transition-transform ${productExpanded ? 'rotate-180' : ''}`}
                />
              )}
            </button>

            {productExpanded && availableProducts.length > 1 && (
              <div className="absolute bottom-full left-1/2 z-40 mb-2.5 flex min-w-[148px] -translate-x-1/2 flex-col gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/15 sm:backdrop-blur-md">
                {availableProducts.map((product) => {
                  const productId = getText(product.PRODUK_ID)
                  const isActive = activeProduct === productId
                  return (
                    <button
                      key={productId}
                      type="button"
                      onClick={() => {
                        setSelectedProduct(productId)
                        setProductExpanded(false)
                      }}
                      className={`w-full rounded-xl px-3.5 py-2 text-left font-['Plus_Jakarta_Sans'] text-xs font-bold transition ${isActive ? 'bg-[#204473] text-white shadow-xs' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                    >
                      {formatProductLabel(getText(product.NAMA_PRODUK))}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Desktop (sm+): Selalu terbuka dengan animasi geser */}
          <SlidingPill
            items={availableProducts.map((p) => ({
              id: getText(p.PRODUK_ID),
              label: formatProductLabel(getText(p.NAMA_PRODUK)),
            }))}
            activeId={activeProduct}
            onSelect={(id) => setSelectedProduct(id)}
            containerClass={`hidden h-[46px] items-center gap-1 rounded-full border p-1.5 sm:backdrop-blur-md sm:flex ${pillStyle.dockSurface}`}
            indicatorClass={pillStyle.indicator}
            activeTextClass={pillStyle.activeText}
            inactiveTextClass={pillStyle.inactiveText}
            buttonClass="h-8 whitespace-nowrap rounded-full px-4 font-['Plus_Jakarta_Sans'] text-xs font-bold"
          />
        </div>
      )}

      {/* 5. Tombol Mengambang Tanya AI di Pojok Kanan Bawah (disembunyikan di Informasi & halaman sistem) */}
      {!['Informasi', 'Manajemen Data', 'Log Aktivitas', 'Pengaturan'].includes(activePage) && (
        <button
          type="button"
          onClick={() => setAiDrawerOpen(true)}
          aria-label="Tanya APP Bisa"
          title="Tanya APP Bisa"
          className={`group fixed bottom-5 right-4 z-30 inline-flex h-[46px] w-[46px] cursor-pointer items-center justify-center gap-2 rounded-full border shadow-xl transition-[transform,background-color,border-color,color,box-shadow] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-105 active:scale-95 sm:right-6 sm:w-auto sm:px-5 ${isEditorial
            ? 'border-[#121212] bg-[#121212] text-white shadow-black/20 hover:bg-[#27272a]'
            : 'border-[#204473] bg-[#204473] text-white shadow-[#204473]/25 hover:bg-[#19365c]'
            }`}
        >
          <GeminiStarIcon size={15} className="shrink-0" />
          <span className="hidden font-['Plus_Jakarta_Sans'] text-[13px] font-bold leading-none sm:inline">Tanya</span>
        </button>
      )}

      {/* 6. Panel Ask AI Ala Chrome (Side Drawer di Desktop, Bottom Sheet di HP) */}
      {pendingPageNav && createPortal(
        <div className="fixed inset-0 z-[115] flex items-end justify-center overflow-y-auto bg-slate-900/15 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="appbisa-modal flex w-full max-w-sm flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="font-bold text-amber-700">Perubahan Belum Disimpan</div>
              <button type="button" onClick={() => setPendingPageNav(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-sm text-slate-600">
                Ada angka input atau preview Excel di <strong>Manajemen Data</strong> yang belum disimpan. Keluar sekarang akan membatalkan perubahan tersebut.
              </p>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setPendingPageNav(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Tetap di Sini
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const dest = pendingPageNav
                    setPendingPageNav(null)
                    setMgmtDirty(false)
                    setActivePage(dest)
                  }}
                  className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  Keluar Tanpa Simpan
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {aiDrawerOpen &&
        createPortal(
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) setAiDrawerOpen(false)
            }}
            className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-900/10 p-0 backdrop-blur-xs sm:justify-end sm:p-4"
          >
            <div
              style={
                aiDrawerDragY !== 0
                  ? {
                    transform: `translateY(${aiDrawerDragY > 0 ? aiDrawerDragY : 0}px)`,
                    height:
                      aiDrawerDragY < 0 && !aiDrawerExpanded
                        ? `min(100dvh, calc(82dvh + ${Math.abs(aiDrawerDragY)}px))`
                        : undefined,
                  }
                  : undefined
              }
              className={`appbisa-modal appbisa-chat-drawer flex w-full flex-col overflow-hidden border border-slate-200/90 bg-white shadow-xl shadow-slate-900/15 sm:h-[calc(100dvh-2rem)] sm:rounded-3xl ${aiDrawerDragging ? 'transition-none' : 'transition-all duration-200'
                } ${aiDrawerExpanded ? 'h-[100dvh] rounded-none sm:max-w-[760px]' : 'h-[82dvh] rounded-t-3xl sm:max-w-[400px]'}`}
            >
              <div
                onTouchStart={(e) => {
                  aiDrawerTouchStartY.current = e.touches[0]?.clientY ?? null
                  setAiDrawerDragging(true)
                }}
                onTouchMove={(e) => {
                  if (aiDrawerTouchStartY.current === null) return
                  const curY = e.touches[0]?.clientY ?? aiDrawerTouchStartY.current
                  const deltaY = curY - aiDrawerTouchStartY.current
                  if (aiDrawerExpanded) {
                    setAiDrawerDragY(Math.max(0, Math.min(deltaY, 220)))
                  } else {
                    setAiDrawerDragY(Math.max(-140, Math.min(deltaY, 260)))
                  }
                }}
                onTouchEnd={(e) => {
                  setAiDrawerDragging(false)
                  setAiDrawerDragY(0)
                  if (aiDrawerTouchStartY.current === null) return
                  const endY = e.changedTouches[0]?.clientY ?? aiDrawerTouchStartY.current
                  const deltaY = endY - aiDrawerTouchStartY.current
                  aiDrawerTouchStartY.current = null
                  if (deltaY < -35) setAiDrawerExpanded(true)
                  else if (deltaY > 95 && !aiDrawerExpanded) setAiDrawerOpen(false)
                  else if (deltaY > 35 && aiDrawerExpanded) setAiDrawerExpanded(false)
                }}
                onTouchCancel={() => {
                  setAiDrawerDragging(false)
                  setAiDrawerDragY(0)
                  aiDrawerTouchStartY.current = null
                }}
                className="shrink-0 touch-none select-none border-b border-slate-100"
              >
                <div
                  onClick={() => setAiDrawerExpanded((v) => !v)}
                  className="flex cursor-pointer justify-center pt-2 pb-1 sm:hidden"
                  aria-label="Ubah tinggi chat"
                >
                  <span className="h-1 w-10 rounded-full bg-slate-300" />
                </div>
                <div className="flex items-center justify-between px-4 pt-1.5 pb-3 sm:px-5 sm:py-3.5">
                  <div className="flex items-center gap-2.5">
                    <GeminiStarIcon size={18} className="shrink-0 text-[#204473]" />
                    <div>
                      <div className="text-xs font-bold text-slate-900 sm:text-sm">BISAin Aja · Asisten</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-semibold text-slate-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#25A6D9]" />
                          100% Lokal
                        </span>
                        <span>Cerita di balik angka</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAiDrawerExpanded((v) => !v)}
                      title={aiDrawerExpanded ? 'Ukuran normal' : 'Perbesar tampilan'}
                      aria-label={aiDrawerExpanded ? 'Ukuran normal' : 'Perbesar tampilan'}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-[#204473]"
                    >
                      {aiDrawerExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                    </button>
                    {aiDrawerMessages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setAiDrawerMessages([]); setAiDrawerShowScrollDown(false) }}
                        title="Reset chat"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                      >
                        <RotateCcw size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setAiDrawerOpen(false); setAiDrawerExpanded(false) }}
                      aria-label="Tutup Tanya"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="appbisa-chat-body relative flex min-h-0 flex-1 flex-col bg-gradient-to-b from-white via-slate-50/40 to-slate-50/80">
                <div
                  ref={aiDrawerScrollRef}
                  onScroll={(e) => {
                    const el = e.currentTarget
                    setAiDrawerShowScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 72)
                  }}
                  className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 pt-4 pb-20 sm:px-5 sm:pt-5 sm:pb-24"
                >
                  {aiDrawerMessages.length === 0 ? (
                    <div className="flex min-h-full flex-col justify-end pb-1 pt-8">
                      <div className="px-0.5">
                        <h3 className="font-['Plus_Jakarta_Sans'] text-[22px] font-bold leading-snug tracking-tight text-slate-800 sm:text-2xl">
                          Mau cek data apa hari ini?
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                          Tanya realisasi, stok, distribusi, atau saran strategi wilayah.
                        </p>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-2">
                        {(localAiMod ? localAiMod.getQuickPromptsForPage(activePage) : []).map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => handleAskDrawerAi(prompt)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/85 px-3.5 py-2 text-left text-xs font-medium text-[#204473] shadow-2xs transition hover:border-[#25A6D9]/60 hover:bg-[#25A6D9]/8 active:scale-[0.98]"
                          >
                            <span className="leading-snug">{prompt}</span>
                            <span className="shrink-0 text-[#25A6D9]">→</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (() => {
                    const lastUserIdx = aiDrawerMessages.reduce((acc, m, idx) => (m.role === 'user' ? idx : acc), -1)
                    const renderDrawerMsg = (msg: LocalAiMessage, msgIdx: number) =>
                      msg.role === 'user' ? (
                        <div key={msg.id} data-ai-latest-user={msgIdx === lastUserIdx ? 'true' : undefined} className="flex justify-end">
                          <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#204473] px-3.5 py-2 text-xs font-medium text-white shadow-xs">
                            {msg.text}
                          </div>
                        </div>
                      ) : (() => {
                        const isStreamingMsg = Boolean(aiDrawerStream && aiDrawerStream.msgId === msg.id && !aiDrawerStream.done)
                        let remWords = isStreamingMsg && aiDrawerStream ? aiDrawerStream.wordCount : Number.MAX_SAFE_INTEGER
                        const headWords = msg.text.trim().split(/\s+/).filter(Boolean)
                        const visibleHead = isStreamingMsg
                          ? headWords.slice(0, Math.max(0, remWords)).join(' ')
                          : msg.text
                        if (isStreamingMsg) remWords = Math.max(0, remWords - headWords.length)
                        const visibleBullets: string[] = []
                        if (msg.reply?.bullets) {
                          for (const b of msg.reply.bullets) {
                            if (!isStreamingMsg) {
                              visibleBullets.push(b)
                              continue
                            }
                            if (remWords <= 0) break
                            const isSub3 = b.startsWith('    - ')
                            const isSub = !isSub3 && b.startsWith('  - ')
                            const body = isSub3 ? b.slice(6) : isSub ? b.slice(4) : b
                            const bWords = body.trim().split(/\s+/).filter(Boolean)
                            let sliced = bWords.slice(0, remWords).join(' ')
                            if ((sliced.match(/\*\*/g)?.length ?? 0) % 2 === 1) sliced += '**'
                            const singleStars = sliced.replace(/\*\*/g, '').match(/\*/g)?.length ?? 0
                            if (singleStars % 2 === 1) sliced += '*'
                            if ((sliced.match(/~/g)?.length ?? 0) % 2 === 1) sliced += '~'
                            visibleBullets.push(isSub3 ? `    - ${sliced}` : isSub ? `  - ${sliced}` : sliced)
                            remWords = Math.max(0, remWords - bWords.length)
                          }
                        }
                        const showHeadCursor = isStreamingMsg && visibleBullets.length === 0
                        const isOlderTurn = lastUserIdx > 0 && msgIdx < lastUserIdx
                        const hasCollapsibleDetail = Boolean(
                          !isStreamingMsg &&
                          (visibleBullets.length > 0 ||
                            (msg.reply?.metrics && msg.reply.metrics.length > 0) ||
                            (msg.reply?.productGroups && msg.reply.productGroups.length > 0) ||
                            (msg.reply?.sectorCards && msg.reply.sectorCards.length > 0) ||
                            (msg.reply?.notes && msg.reply.notes.length > 0)),
                        )
                        const isCollapsed = hasCollapsibleDetail
                          ? aiCollapsedOverrides[msg.id] !== undefined
                            ? aiCollapsedOverrides[msg.id]
                            : isOlderTurn
                          : false
                        return (
                          <div key={msg.id} data-ai-latest-bot={msgIdx === aiDrawerMessages.length - 1 ? 'true' : undefined} className="flex flex-col items-start gap-1 scroll-mt-2">
                            <div className="w-full space-y-2.5 rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white p-3.5 text-slate-800 shadow-xs">
                              <div className="flex items-start justify-between gap-2">
                                <p className={`min-w-0 flex-1 text-xs font-semibold leading-relaxed text-slate-800 ${isCollapsed ? 'line-clamp-2' : ''}`}>
                                  {visibleHead.split(/(\*\*.+?\*\*|\*[^*]+?\*|~[^~]+?~)/g).map((part, pi) =>
                                    part.startsWith('**') && part.endsWith('**') ? (
                                      <strong key={pi} className="font-bold">{part.slice(2, -2)}</strong>
                                    ) : part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
                                      <em key={pi} className="italic">{part.slice(1, -1)}</em>
                                    ) : part.startsWith('~') && part.endsWith('~') && part.length > 2 ? (
                                      <span key={pi} className="font-normal opacity-75">{part.slice(1, -1)}</span>
                                    ) : (
                                      <span key={pi}>{part}</span>
                                    ),
                                  )}
                                  {showHeadCursor && <span className="ml-0.5 inline-block h-3.5 w-0.5 animate-pulse bg-[#25A6D9] align-middle" />}
                                </p>
                                {hasCollapsibleDetail && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAiCollapsedOverrides((prev) => ({ ...prev, [msg.id]: !isCollapsed }))
                                    }
                                    title={isCollapsed ? 'Tampilkan detail jawaban' : 'Ringkas jawaban'}
                                    aria-label={isCollapsed ? 'Tampilkan detail jawaban' : 'Ringkas jawaban'}
                                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-[#204473] active:scale-95"
                                  >
                                    <ChevronDown size={14} className={`transition-transform duration-200 ${isCollapsed ? '' : 'rotate-180'}`} />
                                  </button>
                                )}
                              </div>

                              {!isCollapsed && (
                                <>

                                  {msg.reply?.sectorCards && msg.reply.sectorCards.length > 0 && (
                                    <div className="space-y-2.5">
                                      {msg.reply.sectorCards.map((sc) => (
                                        <div key={sc.sector} className="rounded-xl border border-[#F2CE16]/55 bg-[#F2CE16]/12 p-2.5">
                                          <div className="mb-2 flex items-center justify-between border-b border-[#F2CE16]/35 pb-1">
                                            <span className="text-xs font-extrabold uppercase tracking-wide text-[#204473]">{sc.sector}</span>
                                            <span className="text-[10px] font-semibold text-slate-500">{sc.products.length} produk</span>
                                          </div>
                                          <div className="space-y-2">
                                            {sc.products.map((pr) => (
                                              <div key={pr.name} className="rounded-lg bg-white/80 p-2">
                                                <div className="mb-1 text-[11px] font-bold text-[#204473]">{pr.name}</div>
                                                <div className="grid grid-cols-2 gap-1.5">
                                                  {pr.metrics.map((m) => (
                                                    <div key={m.label} className="rounded-md bg-slate-50/90 px-2 py-1">
                                                      <div className="text-[10px] font-semibold text-slate-500">{m.label}</div>
                                                      <div className="text-[11px] font-extrabold tabular-nums text-[#204473]">{m.value}</div>
                                                    </div>
                                                  ))}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {msg.reply?.productGroups && msg.reply.productGroups.length > 0 && (
                                    <div className="space-y-2">
                                      {msg.reply.productGroups.map((pg) => (
                                        <div key={pg.title} className="rounded-xl border border-[#F2CE16]/50 bg-[#F2CE16]/12 p-2.5">
                                          <div className="mb-1.5 text-[11px] font-bold text-[#204473]">{pg.title}</div>
                                          <div className="grid grid-cols-2 gap-1.5">
                                            {pg.metrics.map((m) => (
                                              <div key={m.label} className="rounded-lg bg-white/75 px-2 py-1.5">
                                                <div className="text-[10px] font-semibold text-slate-500">{m.label}</div>
                                                <div className="mt-0.5 text-[11px] font-extrabold tabular-nums text-[#204473]">{m.value}</div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {msg.reply?.metrics && msg.reply.metrics.length > 0 && (
                                    <div className="grid grid-cols-2 gap-1.5">
                                      {msg.reply.metrics.map((m) => (
                                        <div key={m.label} className="rounded-xl border border-[#F2CE16]/45 bg-[#F2CE16]/12 p-2">
                                          <div className="text-[10px] font-semibold text-slate-500">{m.label}</div>
                                          <div className="mt-0.5 text-xs font-extrabold tabular-nums text-[#204473]">{m.value}</div>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {msg.reply?.semulaMenjadiTable && msg.reply.semulaMenjadiTable.rows.length > 0 && (
                                    <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white">
                                      <div className="border-b border-slate-100 bg-slate-50/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#204473]">
                                        {msg.reply.semulaMenjadiTable.title}
                                      </div>
                                      <div className="overflow-x-auto">
                                        <table className="w-full text-left text-[11px] tabular-nums">
                                          <thead>
                                            <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-semibold text-slate-500">
                                              <th className="px-2.5 py-1.5">Jenis Pupuk</th>
                                              <th className="px-2.5 py-1.5 text-right">SEMULA</th>
                                              <th className="px-2.5 py-1.5 text-right">MENJADI</th>
                                              <th className="px-2.5 py-1.5 text-right">Selisih</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {msg.reply.semulaMenjadiTable.rows.map((row) => (
                                              <tr key={row.label} className="hover:bg-slate-50/60">
                                                <td className="px-2.5 py-1.5 font-semibold text-slate-800">{row.label}</td>
                                                <td className="px-2.5 py-1.5 text-right text-slate-600">{row.semula}</td>
                                                <td className="px-2.5 py-1.5 text-right font-semibold text-[#204473]">{row.menjadi}</td>
                                                <td
                                                  className={`px-2.5 py-1.5 text-right font-semibold ${row.selisih > 0
                                                    ? 'text-emerald-600'
                                                    : row.selisih < 0
                                                      ? 'text-rose-600'
                                                      : 'text-slate-400'
                                                    }`}
                                                >
                                                  {row.selisihText}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  )}

                                  {visibleBullets.length > 0 && (
                                    <ul className="space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                                      {visibleBullets.map((b, bi) => {
                                        const isSub3 = b.startsWith('    - ')
                                        const isSub = !isSub3 && (b.startsWith('  - ') || b.startsWith('- '))
                                        const rawLine = isSub3 ? b.slice(6) : isSub ? b.replace(/^\s*-\s+/, '') : b
                                        const parts = rawLine.split(/(\*\*.+?\*\*|\*[^*]+?\*)/g)
                                        const rendered = parts.map((part, pi) =>
                                          part.startsWith('**') && part.endsWith('**') ? (
                                            <strong key={pi} className="font-semibold text-slate-800">{part.slice(2, -2)}</strong>
                                          ) : part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
                                            <em key={pi} className="italic">{part.slice(1, -1)}</em>
                                          ) : (
                                            <span key={pi}>{part}</span>
                                          ),
                                        )
                                        return isSub3 ? (
                                          <li key={bi} className="ml-8 flex items-start gap-2 leading-relaxed text-slate-500">
                                            <span className="mt-[8px] h-1 w-2 shrink-0 rounded-full bg-slate-300" />
                                            <span className="min-w-0 flex-1">{rendered}</span>
                                          </li>
                                        ) : isSub ? (
                                          <li key={bi} className="ml-4 flex items-start gap-2 leading-relaxed text-slate-600">
                                            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full border border-slate-400" />
                                            <span className="min-w-0 flex-1">{rendered}</span>
                                          </li>
                                        ) : (
                                          <li key={bi} className="flex items-start gap-2 leading-relaxed">
                                            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#204473]/75" />
                                            <span className="min-w-0 flex-1">{rendered}</span>
                                          </li>
                                        )
                                      })}
                                    </ul>
                                  )}

                                  {msg.reply?.notes && msg.reply.notes.length > 0 && (
                                    <div className="space-y-1.5 border-t border-slate-100 pt-2">
                                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#204473]">
                                        Catatan Informasi
                                      </div>
                                      {msg.reply.notes.map((n, ni) => (
                                        <div key={ni} className="rounded-xl border border-[#F2CE16]/40 bg-[#F2CE16]/10 p-2 text-[11px] text-slate-700">
                                          <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px] font-semibold text-[#204473]">
                                            <span>{n.kategori}</span>
                                            <span className="text-slate-400">{n.periode}</span>
                                          </div>
                                          <p className="leading-relaxed">{n.text}</p>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {msg.reply && !isStreamingMsg && msg.reply.documents && msg.reply.documents.length > 0 && (
                                    <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5">
                                      {msg.reply.documents.map((doc) => {
                                        const nameLower = String(doc.file_name || doc.title || '').toLowerCase()
                                        const mimeLower = String(doc.mime_type || '').toLowerCase()
                                        const isPdf = mimeLower.includes('pdf') || nameLower.endsWith('.pdf')
                                        const isSheet = mimeLower.includes('sheet') || mimeLower.includes('excel') || /\.(xlsx?|csv)$/.test(nameLower)
                                        const isSlide = mimeLower.includes('presentation') || /\.(pptx?)$/.test(nameLower)
                                        const isImg = mimeLower.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(nameLower)
                                        return (
                                          <div
                                            key={doc.id}
                                            className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 transition-colors duration-150 hover:border-[#204473]/25 hover:bg-sky-50/40"
                                          >
                                            <button
                                              type="button"
                                              onClick={() => setAiPreviewDoc(doc)}
                                              aria-label={`Pratinjau ${doc.file_name || doc.title}`}
                                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                            >
                                              {isSheet ? (
                                                <FileSpreadsheet size={15} className="shrink-0 text-emerald-600" />
                                              ) : isImg ? (
                                                <ImageIcon size={15} className="shrink-0 text-sky-500" />
                                              ) : (
                                                <FileText
                                                  size={15}
                                                  className={`shrink-0 ${isPdf ? 'text-rose-500' : isSlide ? 'text-amber-500' : 'text-[#204473]'
                                                    }`}
                                                />
                                              )}
                                              <span className="truncate text-[11px] font-medium text-slate-700">
                                                {doc.file_name || doc.title}
                                              </span>
                                            </button>
                                            <button
                                              type="button"
                                              aria-label={`Unduh ${doc.file_name || doc.title}`}
                                              onClick={() => window.open(getDocumentDownloadUrl(doc.id, false), '_blank', 'noopener,noreferrer')}
                                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                                            >
                                              <Download size={14} />
                                            </button>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  )}

                                  {msg.reply && !isStreamingMsg && msg.reply.otherDocuments && msg.reply.otherDocuments.length > 0 && (
                                    <details className="mt-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-2.5 py-1.5 text-[11px] text-slate-600">
                                      <summary className="cursor-pointer select-none font-semibold text-slate-600 hover:text-[#204473]">
                                        Dokumen lain ({msg.reply.otherDocuments.length})
                                      </summary>
                                      <ul className="mt-1.5 space-y-1 border-t border-slate-200/60 pt-1.5">
                                        {msg.reply.otherDocuments.map((doc) => (
                                          <li key={doc.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                            <button
                                              type="button"
                                              onClick={() => setAiPreviewDoc(doc)}
                                              className="min-w-0 flex-1 truncate text-left hover:text-[#204473]"
                                            >
                                              {doc.title}
                                            </button>
                                            <button
                                              type="button"
                                              aria-label={`Unduh ${doc.file_name || doc.title}`}
                                              onClick={() => window.open(getDocumentDownloadUrl(doc.id, false), '_blank', 'noopener,noreferrer')}
                                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-slate-400 hover:text-[#204473]"
                                            >
                                              <Download size={12} />
                                            </button>
                                          </li>
                                        ))}
                                      </ul>
                                    </details>
                                  )}

                                  {msg.reply && !isStreamingMsg && msgIdx === aiDrawerMessages.length - 1 && msg.reply.followUps.length > 0 && (
                                    <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                                      {msg.reply.followUps.map((fq) => (
                                        <MarqueePromptChip key={fq} label={fq} onClick={() => handleAskDrawerAi(fq)} variant="followup" />
                                      ))}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                            {msg.reply && !isStreamingMsg && (
                              <div className="flex items-center gap-1 pl-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!msg.reply) return
                                    void loadLocalAi().then((mod) => navigator.clipboard?.writeText(mod.formatReplyForWhatsApp(msg.reply!)))
                                    setAiDrawerCopiedId(msg.id)
                                    setTimeout(() => setAiDrawerCopiedId((cur) => (cur === msg.id ? null : cur)), 1800)
                                  }}
                                  aria-label="Salin jawaban"
                                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 active:scale-95"
                                >
                                  {aiDrawerCopiedId === msg.id ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                                  <span className={aiDrawerCopiedId === msg.id ? 'text-emerald-600' : ''}>
                                    {aiDrawerCopiedId === msg.id ? 'Disalin' : 'Salin'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  aria-label="Jawaban membantu"
                                  onClick={() => {
                                    const nextFb = msg.feedback === 'up' ? undefined : 'up'
                                    setAiDrawerMessages((prev) =>
                                      prev.map((m) => (m.id === msg.id ? { ...m, feedback: nextFb } : m)),
                                    )
                                    if (msg.auditId) void loadLocalAi().then((mod) => mod.updateChatAuditFeedback(msg.auditId!, nextFb))
                                  }}
                                  className={`inline-flex items-center justify-center rounded-lg p-1.5 transition active:scale-95 ${msg.feedback === 'up'
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                    }`}
                                >
                                  <ThumbsUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Jawaban kurang pas"
                                  onClick={() => {
                                    const nextFb = msg.feedback === 'down' ? undefined : 'down'
                                    setAiDrawerMessages((prev) =>
                                      prev.map((m) => (m.id === msg.id ? { ...m, feedback: nextFb } : m)),
                                    )
                                    if (msg.auditId) void loadLocalAi().then((mod) => mod.updateChatAuditFeedback(msg.auditId!, nextFb))
                                  }}
                                  className={`inline-flex items-center justify-center rounded-lg p-1.5 transition active:scale-95 ${msg.feedback === 'down'
                                    ? 'bg-rose-50 text-rose-600'
                                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                    }`}
                                >
                                  <ThumbsDown size={13} />
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })()
                    const earlierMsgs = lastUserIdx > 0 ? aiDrawerMessages.slice(0, lastUserIdx) : []
                    const latestTurnMsgs = lastUserIdx >= 0 ? aiDrawerMessages.slice(lastUserIdx) : aiDrawerMessages
                    const thinkingEl = aiDrawerThinking ? (
                      <div className="flex justify-start">
                        <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 shadow-2xs">
                          <LoaderCircle size={13} className="animate-spin text-[#204473]" />
                          Menganalisis data...
                        </div>
                      </div>
                    ) : null
                    return (
                      <>
                        {earlierMsgs.map((m, i) => renderDrawerMsg(m, i))}
                        <div className="flex min-h-full flex-col gap-3.5">
                          {latestTurnMsgs.map((m, i) => renderDrawerMsg(m, (lastUserIdx >= 0 ? lastUserIdx : 0) + i))}
                          {thinkingEl}
                        </div>
                      </>
                    )
                  })()}
                  <div ref={aiDrawerEndRef} />
                </div>
                {aiDrawerShowScrollDown && (
                  <button
                    type="button"
                    onClick={() => aiDrawerScrollRef.current?.scrollTo({ top: aiDrawerScrollRef.current.scrollHeight, behavior: 'smooth' })}
                    aria-label="Gulir ke bawah"
                    className="absolute bottom-[70px] left-1/2 z-20 inline-flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-[#204473] shadow-md backdrop-blur-xs transition hover:bg-slate-50 active:scale-95"
                  >
                    <ArrowDown size={15} />
                  </button>
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pb-3 pt-2">
                  {aiDrawerVoiceError && (
                    <p className="pointer-events-auto mb-1.5 px-2 text-[11px] font-medium text-rose-600">{aiDrawerVoiceError}</p>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      handleAskDrawerAi(aiDrawerInput)
                    }}
                    className="appbisa-chat-input-pill pointer-events-auto flex items-end gap-2 rounded-3xl border border-slate-200/90 bg-white/95 py-1.5 pl-4 pr-1.5 shadow-md backdrop-blur-md transition-[border-color,box-shadow,border-radius] duration-200 ease-out focus-within:border-[#25A6D9] focus-within:shadow-lg"
                  >
                    <textarea
                      ref={aiDrawerInputRef}
                      rows={1}
                      value={aiDrawerInput}
                      onChange={(e) => setAiDrawerInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          if (aiDrawerInput.trim() && !aiDrawerThinking) {
                            handleAskDrawerAi(aiDrawerInput)
                          }
                        }
                      }}
                      placeholder={aiDrawerListening ? 'Mendengarkan...' : 'Kepoin angka & ceritanya...'}
                      className="max-h-[140px] min-h-[36px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-xs leading-snug outline-none transition-[height] duration-150 ease-out sm:text-sm"
                    />
                    {aiDrawerInput.trim() ? (
                      <button
                        type="submit"
                        disabled={aiDrawerThinking}
                        aria-label="Kirim pertanyaan"
                        className={`appbisa-chat-send-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-xs transition active:scale-95 disabled:opacity-50 ${isEditorial ? 'bg-[#121212] hover:bg-[#27272a]' : 'bg-[#204473] hover:bg-[#19365c]'
                          }`}
                      >
                        <ArrowUp size={16} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={toggleDrawerVoice}
                        disabled={aiDrawerThinking}
                        aria-label={aiDrawerListening ? 'Hentikan suara' : 'Input suara'}
                        title={aiDrawerListening ? 'Hentikan suara' : 'Tanya pakai suara'}
                        className={`appbisa-chat-mic-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-50 ${aiDrawerListening
                          ? 'appbisa-mic-active animate-pulse bg-rose-600 text-white shadow-sm'
                          : 'bg-slate-200/80 text-slate-700 hover:bg-[#204473] hover:text-white'
                          }`}
                      >
                        {aiDrawerListening ? <Square size={13} fill="currentColor" /> : <Mic size={16} />}
                      </button>
                    )}
                  </form>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
      <style>{`
        @keyframes appbisaMarquee {
          0%, 15% { transform: translateX(0%); }
          55%, 70% { transform: translateX(calc(-100% + 150px)); }
          100% { transform: translateX(0%); }
        }
        .appbisa-marquee-run {
          animation: appbisaMarquee 8.5s ease-in-out infinite;
          will-change: transform;
        }
        button:hover .appbisa-marquee-run,
        button:active .appbisa-marquee-run {
          animation-play-state: paused;
        }
      `}</style>
      {aiPreviewDoc &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs sm:p-6"
            onClick={() => setAiPreviewDoc(null)}
          >
            <div
              className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-900">{aiPreviewDoc.title}</h3>
                  <p className="truncate text-[11px] text-slate-500">{aiPreviewDoc.file_name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Unduh dokumen"
                    onClick={() => window.open(getDocumentDownloadUrl(aiPreviewDoc.id, false), '_blank', 'noopener,noreferrer')}
                    className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                  >
                    <Download size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label="Tutup pratinjau"
                    onClick={() => setAiPreviewDoc(null)}
                    className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors duration-150 hover:text-[#204473] active:scale-90"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-slate-100">
                {(() => {
                  const mime = String(aiPreviewDoc.mime_type || '').toLowerCase()
                  const fname = String(aiPreviewDoc.file_name || '').toLowerCase()
                  const isImg = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(fname)
                  const isPdf = mime.includes('pdf') || fname.endsWith('.pdf')
                  if (isImg) {
                    return (
                      <div className="flex h-full items-center justify-center overflow-auto p-4">
                        <img
                          src={getDocumentDownloadUrl(aiPreviewDoc.id, true)}
                          alt={aiPreviewDoc.title}
                          className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                        />
                      </div>
                    )
                  }
                  if (isPdf) {
                    return (
                      <iframe
                        title={aiPreviewDoc.title}
                        src={getDocumentDownloadUrl(aiPreviewDoc.id, true)}
                        className="h-full w-full border-0 bg-white"
                      />
                    )
                  }
                  return (
                    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                      <FileText size={40} strokeWidth={1.6} className="text-[#204473]/70" />
                      <div className="max-w-sm space-y-1">
                        <p className="text-sm font-semibold text-slate-800">
                          Pratinjau langsung tersedia untuk berkas PDF dan gambar
                        </p>
                        <p className="truncate text-xs text-slate-500">{aiPreviewDoc.file_name}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => window.open(getDocumentDownloadUrl(aiPreviewDoc.id, false), '_blank', 'noopener,noreferrer')}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#204473]/30 bg-white px-4 py-2 text-xs font-semibold text-[#204473] transition-colors duration-150 hover:bg-sky-50/70 active:scale-95"
                      >
                        <Download size={14} />
                        <span>Unduh Berkas</span>
                      </button>
                    </div>
                  )
                })()}
              </div>
            </div>
          </div>,
          document.body,
        )}

    </div>
  )
}

export default App