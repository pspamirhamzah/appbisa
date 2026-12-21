import { createPortal } from 'react-dom'
import { type MouseEvent as ReactMouseEvent, type SyntheticEvent, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import ReactECharts from 'echarts-for-react'
import FilterSelect, { MonthSelect } from './FilterSelect'
import * as XLSX from 'xlsx'
import {
    Activity,
    AlertCircle,
    AlertTriangle,
    ArrowDown,
    ArrowDownRight,
    ArrowUp,
    ArrowUpDown,
    ArrowUpRight,
    BarChart3,
    CalendarDays,
    CheckCircle2,
    ChevronDown,
    Download,
    Factory,
    Globe2,
    LoaderCircle,
    MapPin,
    MessageSquare,
    Package,
    Plus,
    RotateCcw,
    Save,
    Scale,
    Search,
    Send,
    Target,
    Trash2,
    TrendingUp,
    Warehouse,
    X,
} from 'lucide-react'
import {
    type AdminDiscussionItem,
    batchSaveClosing,
    createAdminDiscussion,
    createInfoAI,
    deleteAdminDiscussion,
    deleteInfoAI,
    fetchAdminDiscussions,
    type DataRecord,
    type DataTabPermission,
    type RegionTransitionRule,
} from '../lib/api'

export type ModulType =
    | 'Penjualan'
    | 'Stok'
    | 'Distribusi'
    | 'Lini 1'
    | 'Harga Global'
    | 'Informasi'

export type ChartTheme = 'klasik' | 'dot-matrix' | 'kapsul' | 'minimalis'
export type ColorMode = 'light' | 'dark'

interface ModulOperasionalProps {
    modul: ModulType
    selectedYear?: string
    selectedSector?: string
    selectedProduct?: string
    userRole?: 'ADMIN' | 'USER'
    userUsername?: string
    isSuperAdmin?: boolean
    allowedTabs?: DataTabPermission[]
    chartTheme?: ChartTheme
    colorMode?: ColorMode
    chartAnimation?: boolean
    onDataUpdated?: () => Promise<void> | void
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
    regionTransitions?: RegionTransitionRule[]
    initialInfoTab?: 'CATATAN' | 'DISKUSI' | 'FEEDBACK'
    unreadDiskusiCount?: number
    unreadFeedbackCount?: number
    onDiscussionsSeen?: (channel: 'DISKUSI' | 'FEEDBACK', latestId: number) => void
}

function GeminiStarIcon({ size = 18, className = '' }: { size?: number; className?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
            <path d="M12 1.5C12.35 7.45 16.55 11.65 22.5 12C16.55 12.35 12.35 16.55 12 22.5C11.65 16.55 7.45 12.35 1.5 12C7.45 11.65 11.65 7.45 12 1.5Z" />
        </svg>
    )
}

type SortDir = 'asc' | 'desc'
type SalesTableTab = 'REALISASI' | 'ALOKASI' | 'CAPAIAN'
type StockTableTab = 'AKTUAL' | 'SAFETY' | 'RASIO'
type DistTableTab = 'ALL' | 'TRUK' | 'KAPAL' | 'INBAG' | 'CURAH'
type Lini1TableTab = 'TONASE' | 'PCT'
type HargaTableTab = 'HARGA' | 'MOM'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTHS_UPPER = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']

const txt = (v: unknown) => String(v ?? '').trim()
const toTitleCase = (s: string) =>
    s
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase())

function num(v: unknown): number {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0
    let s = txt(v)
    if (!s || s === '-') return 0
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.')
    else if (s.includes(',')) s = s.replace(',', '.')
    const n = Number(s)
    return Number.isFinite(n) ? n : 0
}

const fmt = (n: number, max = 2) =>
    new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: max }).format(n)

function fmtCompact(n: number): string {
    const abs = Math.abs(n)
    if (abs >= 1_000_000) return `${fmt(n / 1_000_000, 1)} jt`
    if (abs >= 1_000) return `${fmt(n / 1_000, 0)} rb`
    return fmt(n, 0)
}

function fmtPeriod(p: unknown): string {
    const s = txt(p)
    if (!/^\d{4}-\d{2}$/.test(s)) return s || '—'
    const [y, m] = s.split('-')
    return new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric' }).format(
        new Date(Number(y), Number(m) - 1, 1),
    )
}

function getCapaianTone(pct: number): string {
    if (pct >= 85) return 'text-[#3f832d] bg-[#55A63F]/15'
    if (pct >= 60) return 'text-[#b46914] bg-[#F2A341]/15'
    return 'text-rose-700 bg-rose-50'
}

function createDotPattern(color: string, radius: number, spacing: number, hollow = false) {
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

function createEditorialHatch(strokeColor: string, bgColor = 'transparent') {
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

function applyChartTheme(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    option: any,
    chartTheme: ChartTheme,
    colorMode: ColorMode,
    chartAnimation: boolean,
) {
    if (!option) return option
    const isDark = colorMode === 'dark'
    const isEditorial = chartTheme === 'klasik'
    const axisLabelColor = isDark ? '#9e9e9e' : '#64748b'
    const axisLineColor = isDark ? 'rgba(255,255,255,0.10)' : '#e2e8f0'
    const splitLineColor = isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9'
    const trackBg = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(148,163,184,0.16)'
    const isHorizontal = option.yAxis?.type === 'category'
    const editorialHighlight = isDark
        ? { type: 'linear', x: 0, y: 0, x2: isHorizontal ? 1 : 0, y2: isHorizontal ? 0 : 1, colorStops: [{ offset: 0, color: '#ffffff' }, { offset: 1, color: '#a1a1aa' }] }
        : { type: 'linear', x: 0, y: 0, x2: isHorizontal ? 1 : 0, y2: isHorizontal ? 0 : 1, colorStops: [{ offset: 0, color: '#111111' }, { offset: 1, color: '#3f3f46' }] }
    const editorialHatch = createEditorialHatch(isDark ? 'rgba(244,244,245,0.22)' : 'rgba(17,17,17,0.18)', isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)')

    const styleAxis = (ax: Record<string, unknown> | undefined) => {
        if (!ax) return ax
        return {
            ...ax,
            axisLabel: { ...(ax.axisLabel as Record<string, unknown> | undefined), color: axisLabelColor },
            axisLine: {
                ...(ax.axisLine as Record<string, unknown> | undefined),
                lineStyle: { ...((ax.axisLine as Record<string, unknown> | undefined)?.lineStyle as Record<string, unknown> | undefined), color: axisLineColor },
            },
            splitLine: ax.splitLine
                ? {
                    ...(ax.splitLine as Record<string, unknown>),
                    lineStyle: { ...((ax.splitLine as Record<string, unknown>).lineStyle as Record<string, unknown> | undefined), color: splitLineColor },
                }
                : undefined,
        }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const series = (option.series || []).map((s: any) => {
        const rawColor = s.itemStyle?.color || s.lineStyle?.color || '#25A6D9'
        const rawStr = typeof rawColor === 'string' ? rawColor : '#25A6D9'
        const baseColor =
            !isEditorial && isDark
                ? rawStr === '#25A6D9'
                    ? '#F2CE16'
                    : rawStr === '#204473'
                        ? '#a3a3a3'
                        : rawStr
                : rawStr
        const resolvedBarColor =
            !isEditorial && isDark
                ? typeof rawColor === 'object' && rawColor !== null && rawColor.type === 'linear' && Array.isArray(rawColor.colorStops)
                    ? {
                        ...rawColor,
                        colorStops: rawColor.colorStops.map((stop: { offset: number; color: string }) => ({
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
        const isTargetLine = ['Alokasi', 'RKAP', 'Stok Safety', 'Total Pengeluaran'].includes(s.name)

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
                const barRadius = isHorizontal ? [0, 8, 8, 0] : [8, 8, 8, 8]
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const styledData = rawData.map((d: any, idx: number) => {
                    const val = typeof d === 'object' && d !== null ? d.value : d
                    const baseObj = typeof d === 'object' && d !== null ? d : { value: val }
                    return {
                        ...baseObj,
                        itemStyle: {
                            ...(baseObj.itemStyle || {}),
                            color: idx === highlightIdx ? editorialHighlight : editorialHatch,
                            borderRadius: barRadius,
                        },
                    }
                })
                return {
                    ...s,
                    barWidth: isHorizontal ? 14 : '52%',
                    data: styledData,
                    itemStyle: { ...s.itemStyle, borderRadius: barRadius },
                }
            }
            if (chartTheme === 'dot-matrix') {
                const hollowColor = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(100, 116, 139, 0.2)'
                return {
                    ...s,
                    type: 'bar',
                    barWidth: isHorizontal ? 18 : '72%',
                    showBackground: true,
                    backgroundStyle: {
                        color: createDotPattern(hollowColor, 2.2, 9, true),
                        borderRadius: isHorizontal ? [0, 6, 6, 0] : [6, 6, 0, 0],
                    },
                    itemStyle: {
                        ...s.itemStyle,
                        color: createDotPattern(baseColor, 3.1, 9, false),
                        borderRadius: isHorizontal ? [0, 6, 6, 0] : [6, 6, 0, 0],
                    },
                }
            }
            if (chartTheme === 'kapsul') {
                return {
                    ...s,
                    barWidth: isHorizontal ? 12 : '44%',
                    showBackground: true,
                    backgroundStyle: { color: trackBg, borderRadius: 999 },
                    itemStyle: { ...s.itemStyle, ...(resolvedBarColor ? { color: resolvedBarColor } : {}), borderRadius: 999 },
                }
            }
            if (chartTheme === 'minimalis') {
                if (isHorizontal) {
                    return {
                        ...s,
                        barWidth: 6,
                        showBackground: true,
                        backgroundStyle: { color: trackBg, borderRadius: 999 },
                        itemStyle: { ...s.itemStyle, ...(resolvedBarColor ? { color: resolvedBarColor } : {}), borderRadius: 999 },
                    }
                }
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
                    lineStyle: {
                        ...s.lineStyle,
                        width: 2,
                        ...(isTargetLine ? { type: 'dashed' } : {}),
                    },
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
                    lineStyle: {
                        ...s.lineStyle,
                        color: resolvedLineColor,
                        width: isTargetLine ? 2 : 2.5,
                        ...(isTargetLine ? { type: 'dotted' } : {}),
                    },
                    itemStyle: { ...s.itemStyle, color: resolvedLineColor },
                    areaStyle: resolvedAreaStyle,
                }
            }
            if (isEditorial) {
                const monoColor = isTargetLine
                    ? '#71717a'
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
            ? {
                ...option.legend,
                textStyle: { ...option.legend.textStyle, color: axisLabelColor },
            }
            : undefined,
        xAxis: styleAxis(option.xAxis),
        yAxis: styleAxis(option.yAxis),
        series,
    }
}

function ModulKpiMiniVisual({
    idx,
    isEditorial,
    isHero,
    isDark,
}: {
    idx: number
    isEditorial: boolean
    isHero: boolean
    isDark: boolean
}) {
    const primary = isHero
        ? '#ffffff'
        : isEditorial
            ? isDark
                ? '#ededeb'
                : '#121212'
            : isDark
                ? '#F2CE16'
                : '#204473'
    const secondary = isHero
        ? 'rgba(255,255,255,0.25)'
        : isEditorial
            ? isDark
                ? 'rgba(237,237,235,0.2)'
                : 'rgba(18,18,18,0.16)'
            : isDark
                ? 'rgba(242,206,22,0.22)'
                : 'rgba(37,166,217,0.24)'

    if (idx === 0) {
        return (
            <div className="hidden h-8 items-end gap-1 sm:flex" aria-hidden="true">
                <span className="w-2 rounded-sm" style={{ height: '92%', backgroundColor: primary }} />
                <span className="w-2 rounded-sm" style={{ height: '68%', backgroundColor: secondary }} />
                <span className="w-2 rounded-sm" style={{ height: '54%', backgroundColor: secondary }} />
            </div>
        )
    }
    if (idx === 1) {
        return (
            <svg width="52" height="26" viewBox="0 0 52 26" className="hidden shrink-0 overflow-visible sm:block" aria-hidden="true">
                <path d="M2,21 L12,16 L22,18 L32,10 L42,12 L50,5 L50,26 L2,26 Z" fill={secondary} />
                <path d="M2,21 L12,16 L22,18 L32,10 L42,12 L50,5" fill="none" stroke={primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="50" cy="5" r="2.5" fill={primary} />
            </svg>
        )
    }
    if (idx === 2) {
        const r = 12
        const c = 2 * Math.PI * r
        return (
            <svg width="32" height="32" viewBox="0 0 32 32" className="hidden -rotate-90 shrink-0 sm:block" aria-hidden="true">
                <circle cx="16" cy="16" r={r} fill="none" stroke={secondary} strokeWidth="3.5" />
                <circle cx="16" cy="16" r={r} fill="none" stroke={primary} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * 0.28} />
            </svg>
        )
    }
    return (
        <div className="hidden h-7 items-end gap-1 sm:flex" aria-hidden="true">
            {[42, 65, 52, 80, 68, 94].map((h, i) => (
                <span
                    key={i}
                    className="w-1.5 rounded-full"
                    style={{ height: `${h}%`, backgroundColor: i === 5 ? primary : secondary }}
                />
            ))}
        </div>
    )
}

function renderRichInline(line: string, keyPrefix: string): ReactNode[] {
    const tokenRe = /(https?:\/\/[^\s<]+|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g
    const out: ReactNode[] = []
    let lastIdx = 0
    let idx = 0
    for (const m of line.matchAll(tokenRe)) {
        const start = m.index ?? 0
        if (start > lastIdx) out.push(line.slice(lastIdx, start))
        const tok = m[0]
        const k = `${keyPrefix}-${idx++}`
        if (tok.startsWith('http://') || tok.startsWith('https://')) {
            out.push(
                <a
                    key={k}
                    href={tok}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#204473] underline decoration-[#25A6D9]/60 underline-offset-2 hover:text-[#25A6D9]"
                >
                    {tok}
                </a>,
            )
        } else if (tok.startsWith('`') && tok.endsWith('`')) {
            out.push(
                <code
                    key={k}
                    className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.9em] text-slate-800"
                >
                    {tok.slice(1, -1)}
                </code>,
            )
        } else if (tok.startsWith('*') && tok.endsWith('*')) {
            out.push(<strong key={k} className="font-bold text-slate-900">{tok.slice(1, -1)}</strong>)
        } else if (tok.startsWith('_') && tok.endsWith('_')) {
            out.push(<em key={k} className="italic">{tok.slice(1, -1)}</em>)
        } else if (tok.startsWith('~') && tok.endsWith('~')) {
            out.push(<s key={k} className="line-through opacity-75">{tok.slice(1, -1)}</s>)
        } else {
            out.push(tok)
        }
        lastIdx = start + tok.length
    }
    if (lastIdx < line.length) out.push(line.slice(lastIdx))
    return out
}

function renderRichText(raw: string): ReactNode {
    const lines = String(raw ?? '').split(/\r?\n/)
    const blocks: ReactNode[] = []
    let i = 0
    let bIdx = 0

    while (i < lines.length) {
        const line = lines[i]
        if (/^\s*[-•]\s+/.test(line)) {
            const items: string[] = []
            while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*[-•]\s+/, ''))
                i++
            }
            blocks.push(
                <ul key={`b-${bIdx++}`} className="my-1 list-disc space-y-0.5 pl-5">
                    {items.map((it, liIdx) => (
                        <li key={liIdx}>{renderRichInline(it, `ul-${bIdx}-${liIdx}`)}</li>
                    ))}
                </ul>,
            )
            continue
        }
        if (/^\s*\d+[.)]\s+/.test(line)) {
            const items: string[] = []
            while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''))
                i++
            }
            blocks.push(
                <ol key={`b-${bIdx++}`} className="my-1 list-decimal space-y-0.5 pl-5">
                    {items.map((it, liIdx) => (
                        <li key={liIdx}>{renderRichInline(it, `ol-${bIdx}-${liIdx}`)}</li>
                    ))}
                </ol>,
            )
            continue
        }
        if (line.trim() === '') {
            blocks.push(<div key={`b-${bIdx++}`} className="h-2" />)
            i++
            continue
        }
        blocks.push(
            <div key={`b-${bIdx++}`} className="whitespace-pre-wrap">
                {renderRichInline(line, `p-${bIdx}`)}
            </div>,
        )
        i++
    }
    return <>{blocks}</>
}

function SlidingTabPill<T extends string>({
    items,
    activeId,
    onSelect,
    isEditorial,
}: {
    items: [T, string][]
    activeId: T
    onSelect: (id: T) => void
    isEditorial: boolean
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
    const itemsKey = items.map(([k]) => k).join('|')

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
        <div
            ref={containerRef}
            className={`relative w-full rounded-full border p-1 sm:inline-flex sm:w-auto ${items.length === 2
                ? 'grid grid-cols-2'
                : items.length === 3
                    ? 'grid grid-cols-3'
                    : 'flex items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:overflow-visible'
                } ${isEditorial
                    ? 'border-black/[0.06] bg-[#e4e4e1]'
                    : 'border-slate-200/80 bg-white/95 shadow-xs'
                }`}
        >
            {indicator.ready && indicator.width > 0 && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 bottom-1 appbisa-rubber-pill will-change-transform"
                    style={{
                        transform: `translate3d(${indicator.left}px, 0, 0)`,
                        width: `${indicator.width}px`,
                        left: 0,
                    }}
                >
                    <span
                        key={stretchKey}
                        className={`block h-full w-full rounded-full shadow-sm ${isEditorial ? 'bg-[#121212]' : 'bg-[#204473]'
                            } ${stretchKey > 0 ? 'appbisa-rubber-pill-stretch' : ''}`}
                    />
                </span>
            )}
            {items.map(([key, label]) => {
                const isActive = activeId === key
                return (
                    <button
                        key={key}
                        ref={(el) => {
                            btnRefs.current[key] = el
                        }}
                        type="button"
                        onClick={() => onSelect(key)}
                        className={`relative z-10 whitespace-nowrap rounded-full py-1.5 text-center text-xs font-semibold transition-colors duration-200 sm:py-1 ${items.length > 3 ? 'flex-1 px-2.5 sm:flex-initial sm:px-3.5' : 'px-3.5'
                            } ${isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                    >
                        {label}
                    </button>
                )
            })}
        </div>
    )
}

export default function ModulOperasional({
    modul,
    selectedYear,
    selectedSector,
    selectedProduct,
    userRole,
    userUsername,
    isSuperAdmin,
    allowedTabs,
    chartTheme = 'kapsul',
    colorMode = 'light',
    chartAnimation = true,
    onDataUpdated,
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
    initialInfoTab,
    unreadDiskusiCount = 0,
    unreadFeedbackCount = 0,
    onDiscussionsSeen,
}: ModulOperasionalProps) {
    const isDark = colorMode === 'dark'
    const isEditorial = chartTheme === 'klasik'
    const [filterSector, setFilterSector] = useState('')
    const [filterProduct, setFilterProduct] = useState('')
    const [salesTab, setSalesTab] = useState<SalesTableTab>('REALISASI')
    const [stockTab, setStockTab] = useState<StockTableTab>('AKTUAL')
    const [distTab, setDistTab] = useState<DistTableTab>('ALL')
    const [lini1Tab, setLini1Tab] = useState<Lini1TableTab>('TONASE')
    const [hargaTab, setHargaTab] = useState<HargaTableTab>('HARGA')
    const [salesTrendScope, setSalesTrendScope] = useState<string>('NASIONAL')
    const [stockTrendScope, setStockTrendScope] = useState<string>('NASIONAL')
    const [distTrendScope, setDistTrendScope] = useState<string>('NASIONAL')
    const [search, setSearch] = useState('')
    const [infoTab, setInfoTab] = useState<'CATATAN' | 'DISKUSI' | 'FEEDBACK'>(initialInfoTab || 'CATATAN')
    const [discussions, setDiscussions] = useState<AdminDiscussionItem[]>([])
    const [discussionsLoading, setDiscussionsLoading] = useState(false)
    const [discussionComposerOpen, setDiscussionComposerOpen] = useState(false)
    const [discussionInput, setDiscussionInput] = useState('')
    const discussionInlineRef = useRef<HTMLTextAreaElement | null>(null)
    const discussionModalRef = useRef<HTMLTextAreaElement | null>(null)
    useEffect(() => {
        const inlineEl = discussionInlineRef.current
        if (inlineEl) {
            inlineEl.style.height = 'auto'
            inlineEl.style.height = `${Math.min(inlineEl.scrollHeight, 260)}px`
        }
        const modalEl = discussionModalRef.current
        if (modalEl) {
            modalEl.style.height = 'auto'
            modalEl.style.height = `${Math.min(modalEl.scrollHeight, Math.round(window.innerHeight * 0.55))}px`
        }
    }, [discussionInput, infoTab])
    const [discussionSending, setDiscussionSending] = useState(false)
    const [replyToId, setReplyToId] = useState<number | null>(null)
    const [replyInput, setReplyInput] = useState('')
    const [feedbackSenderName, setFeedbackSenderName] = useState(() => {
        try {
            return localStorage.getItem(`appbisa_feedback_sender_${userUsername || 'user'}`) || ''
        } catch {
            return ''
        }
    })

    useEffect(() => {
        if (!userUsername) return
        try {
            if (feedbackSenderName.trim()) {
                localStorage.setItem(`appbisa_feedback_sender_${userUsername}`, feedbackSenderName)
            }
        } catch {
            // ignore storage errors
        }
    }, [feedbackSenderName, userUsername])

    // Opsi Grafik, Accordion HP, & Sorting Tabel
    const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({})
    const [matrixSortKey, setMatrixSortKey] = useState<'LABEL' | 'TOTAL'>('TOTAL')
    const [matrixSortDir, setMatrixSortDir] = useState<SortDir>('desc')
    const [editingCell, setEditingCell] = useState<{
        label: string
        wilayahId: string
        pasar: string
        isKorporasi: boolean
        monthIdx: number
        recordId: string
        originalVal: number
        kemasan?: string
        transportasi?: 'TRUK' | 'KAPAL'
        lini1Field?: 'PRODUKSI' | 'CURAH' | 'SUBSIDI' | 'NON_SUBSIDI'
        anchorRect?: { top: number; bottom: number; left: number; right: number }
    } | null>(null)
    const [editTonase, setEditTonase] = useState('')
    const [editRevisiChecked, setEditRevisiChecked] = useState(false)
    const [editRevisiNote, setEditRevisiNote] = useState('')
    const [editRevisiTmt, setEditRevisiTmt] = useState('')
    const checkIsSubsidiSector = (secId: string) => {
        const idClean = txt(secId).toUpperCase()
        const nmClean = txt(sectorName(secId)).toUpperCase()
        return idClean === 'SEC001' || (nmClean.includes('SUBSIDI') && !nmClean.includes('NON'))
    }
    const [deletingInfoId, setDeletingInfoId] = useState<string | null>(null)
    const [deleteInfoTarget, setDeleteInfoTarget] = useState<DataRecord | null>(null)
    const [editSaving, setEditSaving] = useState(false)
    const [editError, setEditError] = useState('')

    const [noteModalOpen, setNoteModalOpen] = useState(false)
    const [noteSaving, setNoteSaving] = useState(false)
    const [noteError, setNoteError] = useState('')
    const [notePeriode, setNotePeriode] = useState(
        `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
    )
    const [noteKategori, setNoteKategori] = useState('Kebijakan')
    const [noteSectors, setNoteSectors] = useState<string[]>([])
    const [noteProducts, setNoteProducts] = useState<string[]>([])
    const [noteRegions, setNoteRegions] = useState<string[]>([])
    const [noteRegionSearch, setNoteRegionSearch] = useState('')
    const [noteText, setNoteText] = useState('')



    const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

    useEffect(() => {
        if (!toast) return
        const timer = window.setTimeout(() => setToast(null), 3200)
        return () => window.clearTimeout(timer)
    }, [toast])

    const loadDiscussions = async () => {
        setDiscussionsLoading(true)
        try {
            const res = await fetchAdminDiscussions()
            if (res.success && Array.isArray(res.data)) {
                setDiscussions(res.data)
            }
        } catch {
            // silent fallback
        } finally {
            setDiscussionsLoading(false)
        }
    }

    useEffect(() => {
        if (initialInfoTab) {
            setInfoTab(initialInfoTab)
        }
    }, [initialInfoTab])

    useEffect(() => {
        if (modul === 'Informasi') {
            void loadDiscussions()
        }
    }, [modul])

    const isAdminOrSuper = Boolean(isSuperAdmin || userRole === 'ADMIN')
    const canViewCatatan = Boolean(isAdminOrSuper || (allowedTabs && allowedTabs.includes('Catatan')))
    const canViewDiskusi = Boolean(isSuperAdmin || (allowedTabs && allowedTabs.includes('Diskusi')))
    const hasFeedbackAccess = Boolean(isSuperAdmin || (allowedTabs && allowedTabs.includes('Feedback')))
    const requiresSenderName = Boolean(!isAdminOrSuper && userRole === 'USER')

    useEffect(() => {
        if (infoTab === 'CATATAN' && !canViewCatatan) {
            setInfoTab(canViewDiskusi ? 'DISKUSI' : hasFeedbackAccess ? 'FEEDBACK' : 'CATATAN')
        } else if (infoTab === 'DISKUSI' && !canViewDiskusi) {
            setInfoTab(canViewCatatan ? 'CATATAN' : hasFeedbackAccess ? 'FEEDBACK' : 'DISKUSI')
        } else if (infoTab === 'FEEDBACK' && !hasFeedbackAccess) {
            setInfoTab(canViewCatatan ? 'CATATAN' : canViewDiskusi ? 'DISKUSI' : 'CATATAN')
        }
    }, [infoTab, canViewCatatan, canViewDiskusi, hasFeedbackAccess])

    useEffect(() => {
        if (modul === 'Informasi' && (infoTab === 'DISKUSI' || infoTab === 'FEEDBACK') && discussions.length > 0 && onDiscussionsSeen) {
            const channelItems = discussions.filter((d) =>
                infoTab === 'FEEDBACK' ? d.channel === 'FEEDBACK' : (d.channel || 'DISKUSI') !== 'FEEDBACK',
            )
            const maxId = channelItems.reduce((m, d) => Math.max(m, d.id), 0)
            if (maxId > 0) onDiscussionsSeen(infoTab, maxId)
        }
    }, [modul, infoTab, discussions, onDiscussionsSeen])

    const handleSendDiscussion = async (parentId: number | null = null) => {
        const text = (parentId ? replyInput : discussionInput).trim()
        if (!text || discussionSending) return
        if (requiresSenderName && feedbackSenderName.trim().length < 2) return
        setDiscussionSending(true)
        try {
            const activeChannel: 'DISKUSI' | 'FEEDBACK' = infoTab === 'FEEDBACK' ? 'FEEDBACK' : 'DISKUSI'
            const res = await createAdminDiscussion({
                parent_id: parentId,
                channel: activeChannel,
                sender_name: requiresSenderName ? feedbackSenderName.trim() : undefined,
                tag: activeChannel === 'FEEDBACK' ? 'Feedback' : 'Umum',
                message: text,
            })
            if (res.success && res.data) {
                setDiscussions((prev) => [res.data!, ...prev])
                if (parentId) {
                    setReplyInput('')
                    setReplyToId(null)
                } else {
                    setDiscussionInput('')
                    setDiscussionComposerOpen(false)
                }
            }
        } finally {
            setDiscussionSending(false)
        }
    }

    const handleDeleteDiscussion = async (id: number) => {
        setDiscussions((prev) => prev.filter((d) => d.id !== id && d.parent_id !== id))
        try {
            await deleteAdminDiscussion(id)
        } catch {
            void loadDiscussions()
        }
    }

    const fmtRelativeTime = (iso: string) => {
        const ms = Date.now() - new Date(iso).getTime()
        if (!Number.isFinite(ms) || ms < 60_000) return 'Baru saja'
        const mins = Math.floor(ms / 60_000)
        if (mins < 60) return `${mins} mnt lalu`
        const hrs = Math.floor(mins / 60)
        if (hrs < 24) return `${hrs} jam lalu`
        const days = Math.floor(hrs / 24)
        if (days < 7) return `${days} hari lalu`
        return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
    }


    const mapMultiId = (id: unknown, finder: (singleId: string) => string, fallback: string) => {
        const raw = txt(id)
        if (!raw) return fallback
        if (!raw.includes(',')) return finder(raw) || raw
        return raw.split(',').map((s) => s.trim()).filter(Boolean).map((s) => finder(s) || s).join(', ') || fallback
    }
    const sectorName = (id: unknown) =>
        mapMultiId(id, (s) => txt(sectors.find((i) => txt(i.SEKTOR_ID) === s)?.NAMA_SEKTOR), '—')
    const productName = (id: unknown) =>
        mapMultiId(id, (s) => txt(products.find((i) => txt(i.PRODUK_ID) === s)?.NAMA_PRODUK), '—')
    const regionName = (id: unknown) =>
        mapMultiId(id, (s) => txt(regions.find((i) => txt(i.WILAYAH_ID) === s)?.NAMA_WILAYAH), '—')

    const sectorChips = useMemo(() => {
        if (sectors.length > 0) {
            return sectors.map((s) => {
                const rawName = txt(s.NAMA_SEKTOR)
                const label = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase() : txt(s.SEKTOR_ID)
                return { id: txt(s.SEKTOR_ID), label }
            })
        }
        return [
            { id: 'SEC001', label: 'Subsidi' },
            { id: 'SEC002', label: 'Ritel' },
            { id: 'SEC003', label: 'Korporasi' },
        ]
    }, [sectors])

    const rawRows = useMemo(() => {
        switch (modul) {
            case 'Penjualan':
                return [...salesData, ...korporasiData]
            case 'Stok':
                return stockData
            case 'Distribusi':
                return distribusiData
            case 'Lini 1':
                return lini1Data
            case 'Harga Global':
                return hargaGlobalData
            case 'Informasi':
                return infoAiData
        }
    }, [modul, salesData, korporasiData, stockData, distribusiData, lini1Data, hargaGlobalData, infoAiData])

    // =====================================================
    // FILTER BERTINGKAT (BERDASARKAN DATA YANG TERSEDIA)
    // =====================================================
    const availableSectors = useMemo(() => {
        if (modul === 'Penjualan') return sectorChips
        const ids = new Set(rawRows.map((r) => txt(r.SEKTOR_ID)).filter(Boolean))
        return sectors.filter((s) => ids.has(txt(s.SEKTOR_ID)))
    }, [modul, rawRows, sectors, sectorChips])

    const usesGlobalSector = modul === 'Penjualan' || modul === 'Stok' || modul === 'Distribusi'
    const activeSector = usesGlobalSector
        ? selectedSector && sectorChips.some((s) => s.id === selectedSector)
            ? selectedSector
            : filterSector && sectorChips.some((s) => s.id === filterSector)
                ? filterSector
                : sectorChips[0]?.id ?? 'SEC001'
        : modul === 'Informasi' && filterSector && sectors.some((s) => txt(s.SEKTOR_ID) === filterSector)
            ? filterSector
            : ''
    const isSubsidiSector = useMemo(() => {
        if (!activeSector) return true
        const secName = sectorName(activeSector).toUpperCase()
        return secName.includes('SUBSIDI') || activeSector === 'SEC001'
    }, [activeSector, sectors])
    const targetLabel = isSubsidiSector ? 'Alokasi' : 'RKAP'

    const rowsBySector = useMemo(() => {
        if (!activeSector) return rawRows
        return rawRows.filter((r) =>
            txt(r.SEKTOR_ID).split(',').map((s) => s.trim()).includes(activeSector),
        )
    }, [rawRows, activeSector])

    const years = useMemo(() => {
        const set = new Set(rowsBySector.map((r) => txt(r.PERIODE).slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))
        return [...set].sort((a, b) => Number(b) - Number(a))
    }, [rowsBySector])

    const activeYear = selectedYear !== undefined ? selectedYear : years[0] ?? ''

    const canAddNote = userRole === 'ADMIN' && (!allowedTabs || allowedTabs.length > 0)
    const noteCategoryOptions = useMemo(() => {
        const tabs = allowedTabs && allowedTabs.length > 0 ? allowedTabs : ['Penjualan', 'Stok', 'Korporasi', 'Distribusi', 'Lini 1', 'Harga Global']
        const cats = [
            'Kebijakan',
            'Re-Alokasi',
            'Strategi',
            ...tabs
                .filter((tab) => tab !== 'Re-Rayon')
                .map((tab) => (tab === 'Penjualan' ? 'Kuota & Penjualan' : tab)),
            'Lainnya',
        ]
        return [...new Set(cats)]
    }, [allowedTabs])

    function openAddNoteModal() {
        setNoteError('')
        const yr = activeYear || String(new Date().getFullYear())
        const mo = String(new Date().getMonth() + 1).padStart(2, '0')
        setNotePeriode(`${yr}-${mo}`)
        setNoteKategori(noteCategoryOptions[0] || 'Kebijakan')
        setNoteSectors([])
        setNoteProducts([])
        setNoteRegions([])
        setNoteRegionSearch('')
        setNoteText('')
        setNoteModalOpen(true)
    }

    async function handleSaveNote(e: SyntheticEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!canAddNote) return
        if (!/^\d{4}-\d{2}$/.test(notePeriode)) {
            setNoteError('Pilih bulan & tahun catatan terlebih dahulu.')
            return
        }
        if (noteText.trim().length < 5) {
            setNoteError('Isi catatan minimal 5 karakter.')
            return
        }
        setNoteSaving(true)
        setNoteError('')
        try {
            const res = await createInfoAI({
                PERIODE: notePeriode,
                KATEGORI: noteKategori,
                SEKTOR_ID: noteSectors.join(','),
                PRODUK_ID: noteProducts.join(','),
                WILAYAH_ID: noteRegions.join(','),
                INFORMASI: noteText.trim(),
            })
            if (!res.success) throw new Error(res.message || 'Gagal menyimpan catatan.')
            await onDataUpdated?.()
            setToast({ type: 'success', text: 'Catatan baru berhasil disimpan.' })
            setNoteModalOpen(false)
        } catch (err) {
            setNoteError(err instanceof Error ? err.message : 'Gagal menyimpan catatan.')
        } finally {
            setNoteSaving(false)
        }
    }

    async function handleConfirmDeleteInfoNote() {
        const infoId = txt(deleteInfoTarget?.INFO_ID)
        if (!infoId || !isAdminOrSuper) return
        setDeletingInfoId(infoId)
        try {
            const res = await deleteInfoAI(infoId)
            if (!res.success) throw new Error(res.message || 'Gagal menghapus catatan.')
            await onDataUpdated?.()
            setDeleteInfoTarget(null)
            setToast({ type: 'success', text: 'Catatan Informasi berhasil dihapus.' })
        } catch (err) {
            setToast({ type: 'error', text: err instanceof Error ? err.message : 'Gagal menghapus catatan.' })
        } finally {
            setDeletingInfoId(null)
        }
    }

    const rowsByYear = useMemo(() => {
        if (!activeYear) return rowsBySector
        return rowsBySector.filter((r) => txt(r.PERIODE).startsWith(activeYear))
    }, [rowsBySector, activeYear])

    const availableProducts = useMemo(() => {
        if (modul === 'Harga Global') {
            const present = new Set(rowsByYear.map((r) => txt(r.PRODUK).toUpperCase()).filter(Boolean))
            return [...present].map((p) => ({ id: p, label: p }))
        }
        const present = new Set(rowsByYear.map((r) => txt(r.PRODUK_ID)).filter(Boolean))
        return products
            .filter((p) => present.has(txt(p.PRODUK_ID)))
            .map((p) => ({ id: txt(p.PRODUK_ID), label: txt(p.NAMA_PRODUK) || txt(p.PRODUK_ID) }))
    }, [modul, rowsByYear, products])

    const defaultProductId = useMemo(() => {
        const urea = availableProducts.find((p) => p.label.toUpperCase().includes('UREA'))
        return urea?.id || availableProducts[0]?.id || ''
    }, [availableProducts])

    const normProd = (s: string) => s.trim().toUpperCase().replace('AMMONIA', 'AMONIA')
    const selectedProductLabel = selectedProduct ? normProd(productName(selectedProduct)) : ''
    const activeProduct =
        modul === 'Harga Global' &&
            selectedProductLabel &&
            availableProducts.some((p) => normProd(p.id) === selectedProductLabel)
            ? availableProducts.find((p) => normProd(p.id) === selectedProductLabel)!.id
            : modul !== 'Informasi' && selectedProduct && availableProducts.some((p) => p.id === selectedProduct)
                ? selectedProduct
                : filterProduct && availableProducts.some((p) => p.id === filterProduct)
                    ? filterProduct
                    : defaultProductId

    const rowsByProduct = useMemo(() => {
        if (!activeProduct) return rowsByYear
        if (modul === 'Harga Global') {
            return rowsByYear.filter((r) => txt(r.PRODUK).toUpperCase() === activeProduct.toUpperCase())
        }
        return rowsByYear.filter((r) =>
            txt(r.PRODUK_ID).split(',').map((s) => s.trim()).includes(activeProduct),
        )
    }, [rowsByYear, activeProduct, modul])



    function toggleCard(key: string) {
        setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }))
    }

    // Data terfilter untuk KPI, Visualisasi, & Matriks (mencakup Realisasi + Alokasi)
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return rowsByProduct.filter((r) => {
            if (!q) return true
            const combined = [
                ...Object.values(r).map(txt),
                sectorName(r.SEKTOR_ID),
                productName(r.PRODUK_ID),
                regionName(r.WILAYAH_ID),
            ]
                .join(' ')
                .toLowerCase()
            return combined.includes(q)
        })
    }, [rowsByProduct, search, sectors, products, regions])

    // =====================================================
    // MATRIKS BULANAN PENJUALAN (PROVINSI x JAN..DES + TOTAL)
    // =====================================================
    const salesMatrix = useMemo(() => {
        if (modul !== 'Penjualan') {
            return {
                rows: [] as Array<{
                    label: string
                    wilayahId: string
                    pasar: string
                    isKorporasi: boolean
                    realisasi: number[]
                    alokasi: number[]
                    realisasiIds: string[]
                    alokasiIds: string[]
                    totalRealisasi: number
                    totalAlokasi: number
                    pct: number
                }>,
                totalsRealisasi: Array.from({ length: 12 }, () => 0),
                totalsAlokasi: Array.from({ length: 12 }, () => 0),
                grandRealisasi: 0,
                grandAlokasi: 0,
                grandPct: 0,
            }
        }

        const byProv: Record<
            string,
            {
                wilayahId: string
                pasar: string
                isKorporasi: boolean
                realisasi: number[]
                alokasi: number[]
                realisasiIds: string[]
                alokasiIds: string[]
            }
        > = {}
        filtered.forEach((r) => {
            const m = Number(txt(r.PERIODE).slice(5, 7))
            if (m < 1 || m > 12) return
            const wId = txt(r.WILAYAH_ID)
            const psr = txt(r.PASAR)
            const isKorp = !wId
            const label = wId ? regionName(wId) : psr || 'KORPORASI'
            if (!byProv[label]) {
                byProv[label] = {
                    wilayahId: wId,
                    pasar: psr,
                    isKorporasi: isKorp,
                    realisasi: Array.from({ length: 12 }, () => 0),
                    alokasi: Array.from({ length: 12 }, () => 0),
                    realisasiIds: Array.from({ length: 12 }, () => ''),
                    alokasiIds: Array.from({ length: 12 }, () => ''),
                }
            }
            const jenis = txt(r.JENIS_DATA).toUpperCase()
            const val = num(r.TONASE)
            const recId = txt(r.RECORD_ID)
            if (jenis === 'REALISASI') {
                byProv[label].realisasi[m - 1] += val
                if (recId) byProv[label].realisasiIds[m - 1] = recId
            } else if (jenis === 'ALOKASI') {
                byProv[label].alokasi[m - 1] += val
                if (recId) byProv[label].alokasiIds[m - 1] = recId
            }
        })

        const totalsRealisasi = Array.from({ length: 12 }, () => 0)
        const totalsAlokasi = Array.from({ length: 12 }, () => 0)

        const rows = Object.entries(byProv).map(([label, d]) => {
            let totalRealisasi = 0
            let totalAlokasi = 0
            for (let i = 0; i < 12; i++) {
                totalRealisasi += d.realisasi[i]
                totalAlokasi += d.alokasi[i]
                totalsRealisasi[i] += d.realisasi[i]
                totalsAlokasi[i] += d.alokasi[i]
            }
            const pct = totalAlokasi > 0 ? (totalRealisasi / totalAlokasi) * 100 : 0
            return {
                label,
                wilayahId: d.wilayahId,
                pasar: d.pasar,
                isKorporasi: d.isKorporasi,
                realisasi: d.realisasi,
                alokasi: d.alokasi,
                realisasiIds: d.realisasiIds,
                alokasiIds: d.alokasiIds,
                totalRealisasi,
                totalAlokasi,
                pct,
            }
        })

        rows.sort((a, b) => {
            if (matrixSortKey === 'LABEL') {
                return matrixSortDir === 'asc'
                    ? a.label.localeCompare(b.label, 'id')
                    : b.label.localeCompare(a.label, 'id')
            }
            const valA = salesTab === 'ALOKASI' ? a.totalAlokasi : salesTab === 'CAPAIAN' ? a.pct : a.totalRealisasi
            const valB = salesTab === 'ALOKASI' ? b.totalAlokasi : salesTab === 'CAPAIAN' ? b.pct : b.totalRealisasi
            return matrixSortDir === 'asc' ? valA - valB : valB - valA
        })

        const grandRealisasi = totalsRealisasi.reduce((s, v) => s + v, 0)
        const grandAlokasi = totalsAlokasi.reduce((s, v) => s + v, 0)
        const grandPct = grandAlokasi > 0 ? (grandRealisasi / grandAlokasi) * 100 : 0

        return { rows, totalsRealisasi, totalsAlokasi, grandRealisasi, grandAlokasi, grandPct }
    }, [modul, filtered, regions, matrixSortKey, matrixSortDir, salesTab])

    // =====================================================
    // MATRIKS BULANAN STOK (PROVINSI x JAN..DES + AKHIR)
    // =====================================================
    const stockMatrix = useMemo(() => {
        if (modul !== 'Stok') {
            return {
                rows: [] as Array<{
                    label: string
                    wilayahId: string
                    aktual: number[]
                    safety: number[]
                    aktualIds: string[]
                    safetyIds: string[]
                    lastAktual: number
                    lastSafety: number
                    pct: number
                }>,
                totalsAktual: Array.from({ length: 12 }, () => 0),
                totalsSafety: Array.from({ length: 12 }, () => 0),
                grandAktual: 0,
                grandSafety: 0,
                grandPct: 0,
                lastMonthIdx: -1,
                hasSafety: false,
                avgAktual: 0,
                maxAktual: 0,
                maxAktualIdx: -1,
            }
        }

        const byProv: Record<
            string,
            {
                wilayahId: string
                aktual: number[]
                safety: number[]
                aktualIds: string[]
                safetyIds: string[]
            }
        > = {}
        let maxMonthIdx = -1

        filtered.forEach((r) => {
            const m = Number(txt(r.PERIODE).slice(5, 7))
            if (m < 1 || m > 12) return
            const wId = txt(r.WILAYAH_ID)
            const label = wId ? regionName(wId) : 'LAINNYA'
            if (!byProv[label]) {
                byProv[label] = {
                    wilayahId: wId,
                    aktual: Array.from({ length: 12 }, () => 0),
                    safety: Array.from({ length: 12 }, () => 0),
                    aktualIds: Array.from({ length: 12 }, () => ''),
                    safetyIds: Array.from({ length: 12 }, () => ''),
                }
            }
            const jenis = txt(r.JENIS_STOK).toUpperCase()
            const val = num(r.TONASE)
            const recId = txt(r.RECORD_ID)
            if (val > 0 && m - 1 > maxMonthIdx) maxMonthIdx = m - 1
            if (jenis === 'AKTUAL') {
                byProv[label].aktual[m - 1] += val
                if (recId) byProv[label].aktualIds[m - 1] = recId
            } else if (jenis === 'SAFETY') {
                byProv[label].safety[m - 1] += val
                if (recId) byProv[label].safetyIds[m - 1] = recId
            }
        })

        const totalsAktual = Array.from({ length: 12 }, () => 0)
        const totalsSafety = Array.from({ length: 12 }, () => 0)

        const rows = Object.entries(byProv).map(([label, d]) => {
            let lastAktual = 0
            let lastSafety = 0
            let lastAktMonth = -1
            let lastSafMonth = -1
            for (let i = 0; i < 12; i++) {
                totalsAktual[i] += d.aktual[i]
                totalsSafety[i] += d.safety[i]
                if (d.aktual[i] > 0) lastAktMonth = i
                if (d.safety[i] > 0) lastSafMonth = i
            }
            const refIdx = maxMonthIdx >= 0 ? maxMonthIdx : Math.max(lastAktMonth, lastSafMonth)
            if (refIdx >= 0) {
                lastAktual = d.aktual[refIdx] > 0 ? d.aktual[refIdx] : lastAktMonth >= 0 ? d.aktual[lastAktMonth] : 0
                lastSafety = d.safety[refIdx] > 0 ? d.safety[refIdx] : lastSafMonth >= 0 ? d.safety[lastSafMonth] : 0
            }
            const pct = lastSafety > 0 ? (lastAktual / lastSafety) * 100 : 0
            return {
                label,
                wilayahId: d.wilayahId,
                aktual: d.aktual,
                safety: d.safety,
                aktualIds: d.aktualIds,
                safetyIds: d.safetyIds,
                lastAktual,
                lastSafety,
                pct,
            }
        })

        rows.sort((a, b) => {
            if (matrixSortKey === 'LABEL') {
                return matrixSortDir === 'asc'
                    ? a.label.localeCompare(b.label, 'id')
                    : b.label.localeCompare(a.label, 'id')
            }
            const valA = stockTab === 'SAFETY' ? a.lastSafety : stockTab === 'RASIO' ? a.pct : a.lastAktual
            const valB = stockTab === 'SAFETY' ? b.lastSafety : stockTab === 'RASIO' ? b.pct : b.lastAktual
            return matrixSortDir === 'asc' ? valA - valB : valB - valA
        })

        const grandAktual = maxMonthIdx >= 0 ? totalsAktual[maxMonthIdx] : 0
        const grandSafety = maxMonthIdx >= 0 ? totalsSafety[maxMonthIdx] : 0
        const grandPct = grandSafety > 0 ? (grandAktual / grandSafety) * 100 : 0
        const hasSafety = totalsSafety.some((v) => v > 0)
        const nonZeroAktual = totalsAktual.filter((v) => v > 0)
        const avgAktual = nonZeroAktual.length > 0 ? nonZeroAktual.reduce((a, b) => a + b, 0) / nonZeroAktual.length : 0
        let maxAktual = 0
        let maxAktualIdx = -1
        totalsAktual.forEach((v, i) => {
            if (v > maxAktual) {
                maxAktual = v
                maxAktualIdx = i
            }
        })

        return {
            rows,
            totalsAktual,
            totalsSafety,
            grandAktual,
            grandSafety,
            grandPct,
            lastMonthIdx: maxMonthIdx,
            hasSafety,
            avgAktual,
            maxAktual,
            maxAktualIdx,
        }
    }, [modul, filtered, regions, matrixSortKey, matrixSortDir, stockTab])

    const isKorporasiPenjualan =
        modul === 'Penjualan' &&
        (activeSector === 'SEC003' || (salesMatrix.rows.length > 0 && salesMatrix.rows.every((r) => r.isKorporasi)))

    const salesProvinceOptions = useMemo(
        () =>
            [...salesMatrix.rows]
                .map((r) => r.label)
                .sort((a, b) => {
                    if (a.toUpperCase() === 'DALAM NEGERI') return -1
                    if (b.toUpperCase() === 'DALAM NEGERI') return 1
                    return a.localeCompare(b, 'id')
                }),
        [salesMatrix.rows],
    )

    const defaultSalesScope = isKorporasiPenjualan ? 'ALL' : 'NASIONAL'
    const activeSalesScope =
        salesTrendScope !== defaultSalesScope && salesMatrix.rows.some((r) => r.label === salesTrendScope)
            ? salesTrendScope
            : defaultSalesScope

    const salesMonthlyChartOption = useMemo(() => {
        if (modul !== 'Penjualan') return null
        const isAllSales = activeSalesScope === 'NASIONAL' || activeSalesScope === 'ALL'
        const selectedRow = isAllSales
            ? null
            : salesMatrix.rows.find((r) => r.label === activeSalesScope) ?? null
        const realisasiSeries = selectedRow ? selectedRow.realisasi : salesMatrix.totalsRealisasi
        const alokasiSeries = selectedRow ? selectedRow.alokasi : salesMatrix.totalsAlokasi
        const scopeLabel =
            activeSalesScope === 'NASIONAL'
                ? 'Nasional'
                : activeSalesScope === 'ALL'
                    ? 'Semua Pasar'
                    : toTitleCase(activeSalesScope)

        return {
            tooltip: {
                trigger: 'axis',
                axisPointer: { type: 'shadow' },
                formatter: (params: Array<{ dataIndex?: number }>) => {
                    const idx = params[0]?.dataIndex ?? 0
                    const real = realisasiSeries[idx] ?? 0
                    const alok = alokasiSeries[idx] ?? 0
                    const gap = alok - real
                    const pct = alok > 0 ? (real / alok) * 100 : 0
                    return [
                        `<div style="font-weight:700;margin-bottom:4px">${MONTHS[idx]} ${activeYear || ''} · ${scopeLabel}</div>`,
                        `Realisasi: <b>${fmt(real)} ton</b>`,
                        `${targetLabel}: <b>${fmt(alok)} ton</b>`,
                        `Sisa ${targetLabel}: <b>${fmt(gap)} ton</b>`,
                        `Pencapaian: <b>${fmt(pct, 1)}%</b>`,
                    ].join('<br/>')
                },
            },
            legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
            grid: { left: 10, right: 16, top: 20, bottom: 42, containLabel: true },
            xAxis: {
                type: 'category',
                data: MONTHS,
                axisLabel: { color: '#64748b', fontSize: 11 },
                axisLine: { lineStyle: { color: '#e2e8f0' } },
            },
            yAxis: {
                type: 'value',
                splitNumber: 4,
                axisLabel: {
                    color: '#64748b',
                    fontSize: 10,
                    hideOverlap: true,
                    formatter: (v: number) => fmtCompact(v),
                },
                splitLine: { lineStyle: { color: '#f1f5f9' } },
            },
            series: [
                {
                    name: 'Realisasi',
                    type: 'bar',
                    barWidth: '48%',
                    data: realisasiSeries,
                    itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
                },
                {
                    name: targetLabel,
                    type: 'line',
                    smooth: true,
                    showSymbol: false,
                    symbolSize: 6,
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
                    data: alokasiSeries,
                },
            ],
        }
    }, [modul, activeSalesScope, salesMatrix, activeYear, targetLabel])

    const activeStockScope =
        stockTrendScope !== 'NASIONAL' && stockMatrix.rows.some((r) => r.label === stockTrendScope)
            ? stockTrendScope
            : 'NASIONAL'

    const stockProvinceOptions = useMemo(
        () => [...stockMatrix.rows].map((r) => r.label).sort((a, b) => a.localeCompare(b, 'id')),
        [stockMatrix.rows],
    )

    const stockMonthlyChartOption = useMemo(() => {
        if (modul !== 'Stok') return null
        const selectedRow =
            activeStockScope === 'NASIONAL'
                ? null
                : stockMatrix.rows.find((r) => r.label === activeStockScope) ?? null
        const aktualSeries = selectedRow ? selectedRow.aktual : stockMatrix.totalsAktual
        const safetySeries = selectedRow ? selectedRow.safety : stockMatrix.totalsSafety
        const scopeLabel = activeStockScope === 'NASIONAL' ? 'Nasional' : toTitleCase(activeStockScope)
        const hasSafety = stockMatrix.hasSafety

        return {
            tooltip: {
                trigger: 'axis',
                axisPointer: { type: 'shadow' },
                formatter: (params: Array<{ dataIndex?: number }>) => {
                    const idx = params[0]?.dataIndex ?? 0
                    const akt = aktualSeries[idx] ?? 0
                    const saf = safetySeries[idx] ?? 0
                    const gap = akt - saf
                    const pct = saf > 0 ? (akt / saf) * 100 : 0
                    const lines = [
                        `<div style="font-weight:700;margin-bottom:4px">${MONTHS[idx]} ${activeYear || ''} · ${scopeLabel}</div>`,
                        `Stok Aktual: <b>${fmt(akt)} ton</b>`,
                    ]
                    if (hasSafety) {
                        lines.push(
                            `Stok Safety: <b>${fmt(saf)} ton</b>`,
                            `Selisih: <b>${fmt(gap)} ton</b>`,
                            `Kecukupan: <b>${fmt(pct, 1)}%</b>`,
                        )
                    }
                    return lines.join('<br/>')
                },
            },
            legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
            grid: { left: 10, right: 16, top: 20, bottom: 42, containLabel: true },
            xAxis: {
                type: 'category',
                data: MONTHS,
                axisLabel: { color: '#64748b', fontSize: 11 },
                axisLine: { lineStyle: { color: '#e2e8f0' } },
            },
            yAxis: {
                type: 'value',
                splitNumber: 4,
                axisLabel: {
                    color: '#64748b',
                    fontSize: 10,
                    hideOverlap: true,
                    formatter: (v: number) => fmtCompact(v),
                },
                splitLine: { lineStyle: { color: '#f1f5f9' } },
            },
            series: [
                {
                    name: 'Stok Aktual',
                    type: 'bar',
                    barWidth: '48%',
                    data: aktualSeries,
                    itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
                },
                ...(hasSafety
                    ? [
                        {
                            name: 'Stok Safety',
                            type: 'line',
                            smooth: true,
                            showSymbol: false,
                            symbolSize: 6,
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
                            data: safetySeries,
                        },
                    ]
                    : []),
            ],
        }
    }, [modul, activeStockScope, stockMatrix, activeYear])


    // =====================================================
    // MATRIKS BULANAN DISTRIBUSI, LINI 1, & HARGA GLOBAL
    // =====================================================
    const distMatrix = useMemo(() => {
        if (modul !== 'Distribusi') {
            return {
                rows: [] as Array<{
                    label: string
                    wilayahId: string
                    all: number[]
                    truk: number[]
                    kapal: number[]
                    inbag: number[]
                    curah: number[]
                    trukIds: string[]
                    kapalIds: string[]
                    trukKemasan: string[]
                    kapalKemasan: string[]
                    totalAll: number
                    totalTruk: number
                    totalKapal: number
                    totalInbag: number
                    totalCurah: number
                }>,
                totalsAll: Array.from({ length: 12 }, () => 0),
                totalsTruk: Array.from({ length: 12 }, () => 0),
                totalsKapal: Array.from({ length: 12 }, () => 0),
                totalsInbag: Array.from({ length: 12 }, () => 0),
                totalsCurah: Array.from({ length: 12 }, () => 0),
                grandAll: 0,
                grandTruk: 0,
                grandKapal: 0,
                grandInbag: 0,
                grandCurah: 0,
            }
        }
        const byProv: Record<
            string,
            {
                wilayahId: string
                all: number[]
                truk: number[]
                kapal: number[]
                inbag: number[]
                curah: number[]
                trukIds: string[]
                kapalIds: string[]
                trukKemasan: string[]
                kapalKemasan: string[]
            }
        > = {}
        filtered.forEach((r) => {
            const m = Number(txt(r.PERIODE).slice(5, 7))
            if (m < 1 || m > 12) return
            const label = r.WILAYAH_ID ? regionName(r.WILAYAH_ID) : 'LAINNYA'
            if (!byProv[label]) {
                byProv[label] = {
                    wilayahId: txt(r.WILAYAH_ID),
                    all: Array.from({ length: 12 }, () => 0),
                    truk: Array.from({ length: 12 }, () => 0),
                    kapal: Array.from({ length: 12 }, () => 0),
                    inbag: Array.from({ length: 12 }, () => 0),
                    curah: Array.from({ length: 12 }, () => 0),
                    trukIds: Array.from({ length: 12 }, () => ''),
                    kapalIds: Array.from({ length: 12 }, () => ''),
                    trukKemasan: Array.from({ length: 12 }, () => 'INBAG'),
                    kapalKemasan: Array.from({ length: 12 }, () => 'INBAG'),
                }
            }
            const val = num(r.TONASE)
            const tr = txt(r.TRANSPORTASI).toUpperCase()
            const recId = txt(r.RECORD_ID)
            const kem = txt(r.KEMASAN).toUpperCase() === 'CURAH' ? 'CURAH' : 'INBAG'
            byProv[label].all[m - 1] += val
            if (kem === 'CURAH') {
                byProv[label].curah[m - 1] += val
            } else {
                byProv[label].inbag[m - 1] += val
            }
            if (tr === 'TRUK') {
                byProv[label].truk[m - 1] += val
                if (recId) byProv[label].trukIds[m - 1] = recId
                byProv[label].trukKemasan[m - 1] = kem
            } else if (tr === 'KAPAL') {
                byProv[label].kapal[m - 1] += val
                if (recId) byProv[label].kapalIds[m - 1] = recId
                byProv[label].kapalKemasan[m - 1] = kem
            }
        })

        const totalsAll = Array.from({ length: 12 }, () => 0)
        const totalsTruk = Array.from({ length: 12 }, () => 0)
        const totalsKapal = Array.from({ length: 12 }, () => 0)
        const totalsInbag = Array.from({ length: 12 }, () => 0)
        const totalsCurah = Array.from({ length: 12 }, () => 0)

        const rows = Object.entries(byProv).map(([label, d]) => {
            let totalAll = 0
            let totalTruk = 0
            let totalKapal = 0
            let totalInbag = 0
            let totalCurah = 0
            for (let i = 0; i < 12; i++) {
                totalAll += d.all[i]
                totalTruk += d.truk[i]
                totalKapal += d.kapal[i]
                totalInbag += d.inbag[i]
                totalCurah += d.curah[i]
                totalsAll[i] += d.all[i]
                totalsTruk[i] += d.truk[i]
                totalsKapal[i] += d.kapal[i]
                totalsInbag[i] += d.inbag[i]
                totalsCurah[i] += d.curah[i]
            }
            return {
                label,
                wilayahId: d.wilayahId,
                all: d.all,
                truk: d.truk,
                kapal: d.kapal,
                inbag: d.inbag,
                curah: d.curah,
                trukIds: d.trukIds,
                kapalIds: d.kapalIds,
                trukKemasan: d.trukKemasan,
                kapalKemasan: d.kapalKemasan,
                totalAll,
                totalTruk,
                totalKapal,
                totalInbag,
                totalCurah,
            }
        })

        rows.sort((a, b) => {
            if (matrixSortKey === 'LABEL') {
                return matrixSortDir === 'asc'
                    ? a.label.localeCompare(b.label, 'id')
                    : b.label.localeCompare(a.label, 'id')
            }
            const pick = (row: typeof a) =>
                distTab === 'TRUK'
                    ? row.totalTruk
                    : distTab === 'KAPAL'
                        ? row.totalKapal
                        : distTab === 'INBAG'
                            ? row.totalInbag
                            : distTab === 'CURAH'
                                ? row.totalCurah
                                : row.totalAll
            const va = pick(a)
            const vb = pick(b)
            return matrixSortDir === 'asc' ? va - vb : vb - va
        })

        const grandAll = totalsAll.reduce((s, v) => s + v, 0)
        const grandTruk = totalsTruk.reduce((s, v) => s + v, 0)
        const grandKapal = totalsKapal.reduce((s, v) => s + v, 0)
        const grandInbag = totalsInbag.reduce((s, v) => s + v, 0)
        const grandCurah = totalsCurah.reduce((s, v) => s + v, 0)

        return {
            rows,
            totalsAll,
            totalsTruk,
            totalsKapal,
            totalsInbag,
            totalsCurah,
            grandAll,
            grandTruk,
            grandKapal,
            grandInbag,
            grandCurah,
        }
    }, [modul, filtered, regions, matrixSortKey, matrixSortDir, distTab])

    const activeDistScope =
        distTrendScope !== 'NASIONAL' && distMatrix.rows.some((r) => r.label === distTrendScope)
            ? distTrendScope
            : 'NASIONAL'

    const distProvinceOptions = useMemo(
        () => [...distMatrix.rows].map((r) => r.label).sort((a, b) => a.localeCompare(b, 'id')),
        [distMatrix.rows],
    )

    const distMonthlyChartOption = useMemo(() => {
        if (modul !== 'Distribusi') return null
        const selectedRow =
            activeDistScope === 'NASIONAL'
                ? null
                : distMatrix.rows.find((r) => r.label === activeDistScope) ?? null
        const allSeries = selectedRow ? selectedRow.all : distMatrix.totalsAll
        const trukSeries = selectedRow ? selectedRow.truk : distMatrix.totalsTruk
        const kapalSeries = selectedRow ? selectedRow.kapal : distMatrix.totalsKapal
        const inbagSeries = selectedRow ? selectedRow.inbag : distMatrix.totalsInbag
        const curahSeries = selectedRow ? selectedRow.curah : distMatrix.totalsCurah
        const scopeLabel = activeDistScope === 'NASIONAL' ? 'Nasional' : activeDistScope

        return {
            tooltip: {
                trigger: 'axis',
                axisPointer: { type: 'shadow' },
                formatter: (params: Array<{ dataIndex?: number }>) => {
                    const idx = params[0]?.dataIndex ?? 0
                    const tot = allSeries[idx] ?? 0
                    const trk = trukSeries[idx] ?? 0
                    const kpl = kapalSeries[idx] ?? 0
                    const inb = inbagSeries[idx] ?? 0
                    const crh = curahSeries[idx] ?? 0
                    return [
                        `<div style="font-weight:700;margin-bottom:4px">${MONTHS[idx]} ${activeYear || ''} · ${scopeLabel}</div>`,
                        `Total Distribusi: <b>${fmt(tot)} ton</b>`,
                        `Via Truk: <b>${fmt(trk)} ton</b>`,
                        `Via Kapal: <b>${fmt(kpl)} ton</b>`,
                        `Kemasan Inbag: <b>${fmt(inb)} ton</b>`,
                        `Kemasan Curah: <b>${fmt(crh)} ton</b>`,
                    ].join('<br/>')
                },
            },
            legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
            grid: { left: 10, right: 16, top: 20, bottom: 42, containLabel: true },
            xAxis: {
                type: 'category',
                data: MONTHS,
                axisLabel: { color: '#64748b', fontSize: 11 },
                axisLine: { lineStyle: { color: '#e2e8f0' } },
            },
            yAxis: {
                type: 'value',
                splitNumber: 4,
                axisLabel: {
                    color: '#64748b',
                    fontSize: 10,
                    hideOverlap: true,
                    formatter: (v: number) => fmtCompact(v),
                },
                splitLine: { lineStyle: { color: '#f1f5f9' } },
            },
            series: [
                {
                    name: 'Total Distribusi',
                    type: 'bar',
                    barWidth: '48%',
                    data: allSeries,
                    itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
                },
                {
                    name: 'Via Truk',
                    type: 'line',
                    smooth: true,
                    showSymbol: false,
                    symbolSize: 6,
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
                                { offset: 0, color: 'rgba(37, 166, 217, 0.16)' },
                                { offset: 1, color: 'rgba(37, 166, 217, 0.0)' },
                            ],
                        },
                    },
                    data: trukSeries,
                },
                {
                    name: 'Via Kapal',
                    type: 'line',
                    smooth: true,
                    showSymbol: false,
                    symbolSize: 6,
                    lineStyle: { width: 3, color: '#204473' },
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
                    data: kapalSeries,
                },
            ],
        }
    }, [modul, activeDistScope, distMatrix, activeYear])

    const lini1Matrix = useMemo(() => {
        const prod = Array.from({ length: 12 }, () => 0)
        const curah = Array.from({ length: 12 }, () => 0)
        const sub = Array.from({ length: 12 }, () => 0)
        const nonsub = Array.from({ length: 12 }, () => 0)
        const recordIds = Array.from({ length: 12 }, () => '')

        if (modul === 'Lini 1') {
            filtered.forEach((r) => {
                const m = Number(txt(r.PERIODE).slice(5, 7))
                if (m < 1 || m > 12) return
                prod[m - 1] += num(r.PRODUKSI)
                curah[m - 1] += num(r.CURAH)
                sub[m - 1] += num(r.SUBSIDI)
                nonsub[m - 1] += num(r.NON_SUBSIDI)
                const recId = txt(r.RECORD_ID)
                if (recId) recordIds[m - 1] = recId
            })
        }

        const sum = (arr: number[]) => arr.reduce((s, v) => s + v, 0)
        const hasCurah = curah.some((v) => v > 0)
        const rows: Array<{
            key: 'PRODUKSI' | 'CURAH' | 'SUBSIDI' | 'NON_SUBSIDI'
            label: string
            months: number[]
            total: number
        }> = [
                { key: 'PRODUKSI', label: 'Produksi', months: prod, total: sum(prod) },
                ...(hasCurah ? [{ key: 'CURAH' as const, label: 'Curah', months: curah, total: sum(curah) }] : []),
                { key: 'SUBSIDI', label: 'Subsidi (Inbag)', months: sub, total: sum(sub) },
                { key: 'NON_SUBSIDI', label: 'Non-Subsidi (Inbag)', months: nonsub, total: sum(nonsub) },
            ]
        const totalsPengeluaran = MONTHS.map((_, i) => curah[i] + sub[i] + nonsub[i])
        const grandPengeluaran = sum(totalsPengeluaran)
        return { rows, prod, curah, sub, nonsub, recordIds, hasCurah, totalsPengeluaran, grandPengeluaran, totalProduksi: sum(prod) }
    }, [modul, filtered])

    const hargaMatrix = useMemo(() => {
        if (modul !== 'Harga Global') {
            return {
                rows: [] as Array<{ label: string; months: (number | null)[]; recordIds: string[]; avg: number }>,
                avgByMonth: Array.from({ length: 12 }, () => null as number | null),
                grandAvg: 0,
            }
        }
        const byMarket: Record<string, { sums: number[]; counts: number[]; recordIds: string[] }> = {}
        filtered.forEach((r) => {
            const m = Number(txt(r.PERIODE).slice(5, 7))
            if (m < 1 || m > 12) return
            const label = txt(r.WILAYAH_PASAR) || 'GLOBAL'
            if (!byMarket[label]) {
                byMarket[label] = {
                    sums: Array.from({ length: 12 }, () => 0),
                    counts: Array.from({ length: 12 }, () => 0),
                    recordIds: Array.from({ length: 12 }, () => ''),
                }
            }
            const val = num(r.HARGA)
            const recId = txt(r.RECORD_ID)
            if (recId) byMarket[label].recordIds[m - 1] = recId
            if (val > 0) {
                byMarket[label].sums[m - 1] += val
                byMarket[label].counts[m - 1] += 1
            }
        })

        const rows = Object.entries(byMarket).map(([label, d]) => {
            const months = d.sums.map((s, i) => (d.counts[i] > 0 ? s / d.counts[i] : null))
            const valid = months.filter((v): v is number => v !== null)
            const avg = valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : 0
            return { label, months, recordIds: d.recordIds, avg }
        })

        rows.sort((a, b) => {
            if (matrixSortKey === 'LABEL') {
                return matrixSortDir === 'asc'
                    ? a.label.localeCompare(b.label, 'id')
                    : b.label.localeCompare(a.label, 'id')
            }
            return matrixSortDir === 'asc' ? a.avg - b.avg : b.avg - a.avg
        })

        const avgByMonth = MONTHS.map((_, idx) => {
            const vals = rows.map((r) => r.months[idx]).filter((v): v is number => v !== null)
            return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null
        })
        const validAvgs = avgByMonth.filter((v): v is number => v !== null)
        const grandAvg = validAvgs.length > 0 ? validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length : 0

        return { rows, avgByMonth, grandAvg }
    }, [modul, filtered, matrixSortKey, matrixSortDir])

    useEffect(() => {
        if (modul === 'Stok' && !stockMatrix.hasSafety && stockTab !== 'AKTUAL') {
            setStockTab('AKTUAL')
        }
    }, [modul, stockMatrix.hasSafety, stockTab])

    function toggleMatrixSort(key: 'LABEL' | 'TOTAL') {
        if (matrixSortKey === key) {
            setMatrixSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
        } else {
            setMatrixSortKey(key)
            setMatrixSortDir(key === 'TOTAL' ? 'desc' : 'asc')
        }
    }

    const visible = filtered

    // =====================================================
    // EXPORT CSV (MENGIKUTI MODE TABEL & FILTER AKTIF)
    // =====================================================
    function handleExportExcel() {
        let headers: string[] = []
        let rows: (string | number)[][] = []

        if (modul === 'Stok') {
            if (stockMatrix.rows.length === 0) return
            headers = ['PROVINSI', ...MONTHS_UPPER, 'AKHIR']
            rows = stockMatrix.rows.map((r) => {
                const cells = MONTHS_UPPER.map((_, idx) => {
                    if (stockTab === 'AKTUAL') return Math.round(r.aktual[idx])
                    if (stockTab === 'SAFETY') return Math.round(r.safety[idx])
                    return r.safety[idx] > 0 ? Number(((r.aktual[idx] / r.safety[idx]) * 100).toFixed(1)) : 0
                })
                const endCell =
                    stockTab === 'AKTUAL'
                        ? Math.round(r.lastAktual)
                        : stockTab === 'SAFETY'
                            ? Math.round(r.lastSafety)
                            : Number(r.pct.toFixed(1))
                return [r.label, ...cells, endCell]
            })
            const totalCells = MONTHS_UPPER.map((_, idx) => {
                if (stockTab === 'AKTUAL') return Math.round(stockMatrix.totalsAktual[idx])
                if (stockTab === 'SAFETY') return Math.round(stockMatrix.totalsSafety[idx])
                return stockMatrix.totalsSafety[idx] > 0
                    ? Number(((stockMatrix.totalsAktual[idx] / stockMatrix.totalsSafety[idx]) * 100).toFixed(1))
                    : 0
            })
            const grandCell =
                stockTab === 'AKTUAL'
                    ? Math.round(stockMatrix.grandAktual)
                    : stockTab === 'SAFETY'
                        ? Math.round(stockMatrix.grandSafety)
                        : Number(stockMatrix.grandPct.toFixed(1))
            rows.push(['TOTAL', ...totalCells, grandCell])
        } else if (modul === 'Penjualan') {
            if (salesMatrix.rows.length === 0) return
            headers = ['PROVINSI', ...MONTHS_UPPER, 'TOTAL']
            rows = salesMatrix.rows.map((r) => {
                const cells = MONTHS_UPPER.map((_, idx) => {
                    if (salesTab === 'REALISASI') return Math.round(r.realisasi[idx])
                    if (salesTab === 'ALOKASI') return Math.round(r.alokasi[idx])
                    return r.alokasi[idx] > 0 ? Number(((r.realisasi[idx] / r.alokasi[idx]) * 100).toFixed(1)) : 0
                })
                const totalCell =
                    salesTab === 'REALISASI'
                        ? Math.round(r.totalRealisasi)
                        : salesTab === 'ALOKASI'
                            ? Math.round(r.totalAlokasi)
                            : Number(r.pct.toFixed(1))
                return [r.label, ...cells, totalCell]
            })
            const totalCells = MONTHS_UPPER.map((_, idx) => {
                if (salesTab === 'REALISASI') return Math.round(salesMatrix.totalsRealisasi[idx])
                if (salesTab === 'ALOKASI') return Math.round(salesMatrix.totalsAlokasi[idx])
                return salesMatrix.totalsAlokasi[idx] > 0
                    ? Number(((salesMatrix.totalsRealisasi[idx] / salesMatrix.totalsAlokasi[idx]) * 100).toFixed(1))
                    : 0
            })
            const grandCell =
                salesTab === 'REALISASI'
                    ? Math.round(salesMatrix.grandRealisasi)
                    : salesTab === 'ALOKASI'
                        ? Math.round(salesMatrix.grandAlokasi)
                        : Number(salesMatrix.grandPct.toFixed(1))
            rows.push(['TOTAL', ...totalCells, grandCell])
        } else if (modul === 'Distribusi') {
            if (distMatrix.rows.length === 0) return
            headers = ['PROVINSI', ...MONTHS_UPPER, 'TOTAL']
            rows = distMatrix.rows.map((r) => {
                const src =
                    distTab === 'TRUK'
                        ? r.truk
                        : distTab === 'KAPAL'
                            ? r.kapal
                            : distTab === 'INBAG'
                                ? r.inbag
                                : distTab === 'CURAH'
                                    ? r.curah
                                    : r.all
                const tot =
                    distTab === 'TRUK'
                        ? r.totalTruk
                        : distTab === 'KAPAL'
                            ? r.totalKapal
                            : distTab === 'INBAG'
                                ? r.totalInbag
                                : distTab === 'CURAH'
                                    ? r.totalCurah
                                    : r.totalAll
                return [r.label, ...src.map((v) => Math.round(v)), Math.round(tot)]
            })
            const totSrc =
                distTab === 'TRUK'
                    ? distMatrix.totalsTruk
                    : distTab === 'KAPAL'
                        ? distMatrix.totalsKapal
                        : distTab === 'INBAG'
                            ? distMatrix.totalsInbag
                            : distTab === 'CURAH'
                                ? distMatrix.totalsCurah
                                : distMatrix.totalsAll
            const grandTot =
                distTab === 'TRUK'
                    ? distMatrix.grandTruk
                    : distTab === 'KAPAL'
                        ? distMatrix.grandKapal
                        : distTab === 'INBAG'
                            ? distMatrix.grandInbag
                            : distTab === 'CURAH'
                                ? distMatrix.grandCurah
                                : distMatrix.grandAll
            rows.push(['TOTAL', ...totSrc.map((v) => Math.round(v)), Math.round(grandTot)])
        } else if (modul === 'Lini 1') {
            if (lini1Matrix.totalProduksi === 0 && lini1Matrix.grandPengeluaran === 0) return
            headers = ['KOMPONEN', ...MONTHS_UPPER, 'TOTAL']
            rows = lini1Matrix.rows.map((r) => {
                const cells = MONTHS_UPPER.map((_, idx) => {
                    if (lini1Tab === 'PCT') {
                        return lini1Matrix.prod[idx] > 0 ? Number(((r.months[idx] / lini1Matrix.prod[idx]) * 100).toFixed(1)) : 0
                    }
                    return Math.round(r.months[idx])
                })
                const tot =
                    lini1Tab === 'PCT'
                        ? lini1Matrix.totalProduksi > 0
                            ? Number(((r.total / lini1Matrix.totalProduksi) * 100).toFixed(1))
                            : 0
                        : Math.round(r.total)
                return [r.label, ...cells, tot]
            })
            const expCells = MONTHS_UPPER.map((_, idx) => {
                if (lini1Tab === 'PCT') {
                    return lini1Matrix.prod[idx] > 0
                        ? Number(((lini1Matrix.totalsPengeluaran[idx] / lini1Matrix.prod[idx]) * 100).toFixed(1))
                        : 0
                }
                return Math.round(lini1Matrix.totalsPengeluaran[idx])
            })
            const expGrand =
                lini1Tab === 'PCT'
                    ? lini1Matrix.totalProduksi > 0
                        ? Number(((lini1Matrix.grandPengeluaran / lini1Matrix.totalProduksi) * 100).toFixed(1))
                        : 0
                    : Math.round(lini1Matrix.grandPengeluaran)
            rows.push(['Total Pengeluaran', ...expCells, expGrand])
        } else if (modul === 'Harga Global') {
            if (hargaMatrix.rows.length === 0) return
            headers = ['WILAYAH PASAR', ...MONTHS_UPPER, 'RATA-RATA']
            rows = hargaMatrix.rows.map((r) => [
                r.label,
                ...r.months.map((v) => (v !== null ? Number(v.toFixed(1)) : '')),
                Number(r.avg.toFixed(1)),
            ])
            rows.push([
                'RATA-RATA',
                ...hargaMatrix.avgByMonth.map((v) => (v !== null ? Number(v.toFixed(1)) : '')),
                Number(hargaMatrix.grandAvg.toFixed(1)),
            ])
        }

        const aoa = [headers, ...rows]
        const ws = XLSX.utils.aoa_to_sheet(aoa)
        ws['!cols'] = headers.map((h, colIdx) => {
            const maxLen = Math.max(
                String(h).length,
                ...rows.map((r) => String(r[colIdx] ?? '').length),
            )
            return { wch: Math.min(Math.max(maxLen + 3, 10), 34) }
        })
        const wb = XLSX.utils.book_new()
        const sheetName = modul.slice(0, 31)
        XLSX.utils.book_append_sheet(wb, ws, sheetName)
        const slug = modul.toLowerCase().replace(/\s+/g, '-')
        const tabSuffix = modul === 'Penjualan' ? `-${salesTab.toLowerCase()}` : modul === 'Stok' ? `-${stockTab.toLowerCase()}` : ''
        XLSX.writeFile(wb, `${slug}${tabSuffix}-${activeYear || 'semua'}.xlsx`)
    }

    // =====================================================
    // GRAFIK & KPI PER MODUL
    // =====================================================

    const activeMonthlyChartOption =
        modul === 'Penjualan'
            ? salesMonthlyChartOption
            : modul === 'Stok'
                ? stockMonthlyChartOption
                : modul === 'Distribusi'
                    ? distMonthlyChartOption
                    : null

    const lini1Charts = useMemo(() => {
        if (modul !== 'Lini 1') return null
        const { prod, curah, sub, nonsub, hasCurah, totalsPengeluaran: totalPengeluaran } = lini1Matrix

        const summaryOption = {
            tooltip: {
                trigger: 'axis',
                axisPointer: { type: 'shadow' },
                formatter: (params: Array<{ dataIndex?: number }>) => {
                    const idx = params[0]?.dataIndex ?? 0
                    const p = prod[idx] ?? 0
                    const exp = totalPengeluaran[idx] ?? 0
                    const gap = p - exp
                    return [
                        `<div style="font-weight:700;margin-bottom:4px">${MONTHS[idx]} ${activeYear || ''}</div>`,
                        `Produksi: <b>${fmt(p, 0)} ton</b>`,
                        `Total Pengeluaran: <b>${fmt(exp, 0)} ton</b>`,
                        `Selisih: <b>${fmt(gap, 0)} ton</b>`,
                    ].join('<br/>')
                },
            },
            legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
            grid: { left: 10, right: 16, top: 20, bottom: 42, containLabel: true },
            xAxis: {
                type: 'category',
                data: MONTHS,
                axisLabel: { color: '#64748b', fontSize: 11 },
                axisLine: { lineStyle: { color: '#e2e8f0' } },
            },
            yAxis: {
                type: 'value',
                splitNumber: 4,
                axisLabel: {
                    color: '#64748b',
                    fontSize: 10,
                    hideOverlap: true,
                    formatter: (v: number) => fmtCompact(v),
                },
                splitLine: { lineStyle: { color: '#f1f5f9' } },
            },
            series: [
                {
                    name: 'Total Pengeluaran',
                    type: 'bar',
                    barWidth: '48%',
                    data: totalPengeluaran,
                    itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
                },
                {
                    name: 'Produksi',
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
                    data: prod,
                },
            ],
        }

        const breakdownOption = {
            tooltip: {
                trigger: 'axis',
                valueFormatter: (v: number) => `${fmt(v, 0)} ton`,
            },
            legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
            grid: { left: 10, right: 16, top: 20, bottom: 42, containLabel: true },
            xAxis: {
                type: 'category',
                data: MONTHS,
                axisLabel: { color: '#64748b', fontSize: 11 },
                axisLine: { lineStyle: { color: '#e2e8f0' } },
            },
            yAxis: {
                type: 'value',
                splitNumber: 4,
                axisLabel: {
                    color: '#64748b',
                    fontSize: 10,
                    hideOverlap: true,
                    formatter: (v: number) => fmtCompact(v),
                },
                splitLine: { lineStyle: { color: '#f1f5f9' } },
            },
            series: [
                ...(hasCurah
                    ? [
                        {
                            name: 'Curah',
                            type: 'line',
                            smooth: true,
                            showSymbol: false,
                            lineStyle: { width: 3, color: '#204473' },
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
                            data: curah,
                        },
                    ]
                    : []),
                {
                    name: 'Subsidi',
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
                                { offset: 0, color: 'rgba(37, 166, 217, 0.16)' },
                                { offset: 1, color: 'rgba(37, 166, 217, 0.0)' },
                            ],
                        },
                    },
                    data: sub,
                },
                {
                    name: 'Non-Subsidi',
                    type: 'line',
                    smooth: true,
                    showSymbol: false,
                    lineStyle: { width: 3, color: '#14B8A6' },
                    itemStyle: { color: '#14B8A6' },
                    areaStyle: {
                        color: {
                            type: 'linear',
                            x: 0,
                            y: 0,
                            x2: 0,
                            y2: 1,
                            colorStops: [
                                { offset: 0, color: 'rgba(20, 184, 166, 0.16)' },
                                { offset: 1, color: 'rgba(20, 184, 166, 0.0)' },
                            ],
                        },
                    },
                    data: nonsub,
                },
            ],
        }

        return { summaryOption, breakdownOption }
    }, [modul, lini1Matrix, activeYear])

    const chartMeta = useMemo(() => {

        if (modul === 'Harga Global') {
            const palette = ['#F59E0B', '#10B981', '#8B5CF6', '#EC4899', '#6366F1', '#EF4444']
            let otherIdx = 0
            const series = hargaMatrix.rows.map((row) => {
                const upper = row.label.trim().toUpperCase()
                if (upper === 'PSP') {
                    return {
                        name: row.label,
                        type: 'bar',
                        barWidth: '48%',
                        itemStyle: { color: '#697174', borderRadius: [6, 6, 0, 0] },
                        data: row.months,
                    }
                }
                if (upper === 'SEA') {
                    return {
                        name: row.label,
                        type: 'line',
                        smooth: true,
                        showSymbol: false,
                        connectNulls: true,
                        z: 5,
                        lineStyle: { width: 3.5, color: '#25A6D9' },
                        itemStyle: { color: '#25A6D9' },
                        areaStyle: {
                            color: {
                                type: 'linear',
                                x: 0,
                                y: 0,
                                x2: 0,
                                y2: 1,
                                colorStops: [
                                    { offset: 0, color: 'rgba(37, 166, 217, 0.18)' },
                                    { offset: 1, color: 'rgba(37, 166, 217, 0.0)' },
                                ],
                            },
                        },
                        data: row.months,
                    }
                }
                const col = palette[otherIdx++ % palette.length]
                return {
                    name: row.label,
                    type: 'line',
                    smooth: true,
                    showSymbol: false,
                    connectNulls: true,
                    lineStyle: { width: 1.8, color: col, opacity: 0.6 },
                    itemStyle: { color: col, opacity: 0.6 },
                    emphasis: {
                        focus: 'series',
                        lineStyle: { width: 2.8, opacity: 1 },
                        itemStyle: { opacity: 1 },
                    },
                    data: row.months,
                }
            })
            return {
                option: {
                    tooltip: {
                        trigger: 'axis',
                        valueFormatter: (v: number | null) => (v !== null && v !== undefined ? `$${fmt(v, 1)}` : '—'),
                    },
                    legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
                    grid: { left: 10, right: 16, top: 20, bottom: 42, containLabel: true },
                    xAxis: {
                        type: 'category',
                        data: MONTHS,
                        axisLabel: { color: '#64748b', fontSize: 11 },
                        axisLine: { lineStyle: { color: '#e2e8f0' } },
                    },
                    yAxis: {
                        type: 'value',
                        splitNumber: 4,
                        axisLabel: {
                            color: '#64748b',
                            fontSize: 10,
                            hideOverlap: true,
                            formatter: (v: number) => `$${fmt(v, 0)}`,
                        },
                        splitLine: { lineStyle: { color: '#f1f5f9' } },
                    },
                    series,
                },
                totalGroups: hargaMatrix.rows.length,
                chartHeight: 300,
            }
        }

        return null
    }, [modul, hargaMatrix])

    const horizontalChartOption = useMemo(() => {
        if (modul === 'Penjualan') {
            const topRows = [...salesMatrix.rows]
                .sort((a, b) => (salesTab === 'ALOKASI' ? b.totalAlokasi - a.totalAlokasi : b.totalRealisasi - a.totalRealisasi))
                .slice(0, 8)
                .reverse()
            if (topRows.length === 0) return null
            return applyChartTheme(
                {
                    tooltip: {
                        trigger: 'axis',
                        axisPointer: { type: 'shadow' },
                        formatter: (params: Array<{ dataIndex: number }>) => {
                            const r = topRows[params[0]?.dataIndex ?? 0]
                            if (!r) return ''
                            return [
                                `<div style="font-weight:700;margin-bottom:4px">${r.label}</div>`,
                                `Realisasi: <b>${fmt(r.totalRealisasi)} ton</b>`,
                                `${targetLabel}: <b>${fmt(r.totalAlokasi)} ton</b>`,
                                `Capaian: <b>${fmt(r.pct, 1)}%</b>`,
                            ].join('<br/>')
                        },
                    },
                    grid: { left: 8, right: 48, top: 10, bottom: 16, containLabel: true },
                    xAxis: {
                        type: 'value',
                        splitNumber: 3,
                        axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => fmtCompact(v) },
                        splitLine: { lineStyle: { color: '#f1f5f9' } },
                    },
                    yAxis: {
                        type: 'category',
                        data: topRows.map((r) => r.label),
                        axisLabel: { color: '#64748b', fontSize: 10, width: 100, overflow: 'truncate' },
                        axisLine: { lineStyle: { color: '#e2e8f0' } },
                    },
                    series: [
                        {
                            name: salesTab === 'ALOKASI' ? targetLabel : 'Realisasi',
                            type: 'bar',
                            barWidth: 14,
                            data: topRows.map((r) => (salesTab === 'ALOKASI' ? r.totalAlokasi : r.totalRealisasi)),
                            itemStyle: {
                                color: {
                                    type: 'linear',
                                    x: 0,
                                    y: 0,
                                    x2: 1,
                                    y2: 0,
                                    colorStops: [
                                        { offset: 0, color: '#204473' },
                                        { offset: 1, color: '#25A6D9' },
                                    ],
                                },
                                borderRadius: [0, 7, 7, 0],
                            },
                            label: {
                                show: true,
                                position: 'right',
                                fontSize: 10,
                                fontWeight: 700,
                                color: colorMode === 'dark' ? '#cbd5e1' : '#475569',
                                formatter: (p: { dataIndex: number }) => {
                                    const r = topRows[p.dataIndex]
                                    return r && r.totalAlokasi > 0 ? `${fmt(r.pct, 0)}%` : ''
                                },
                            },
                        },
                    ],
                },
                chartTheme,
                colorMode,
                chartAnimation,
            )
        }

        if (modul === 'Stok') {
            const topRows = [...stockMatrix.rows]
                .sort((a, b) => (stockTab === 'SAFETY' ? b.lastSafety - a.lastSafety : b.lastAktual - a.lastAktual))
                .slice(0, 8)
                .reverse()
            if (topRows.length === 0) return null
            return applyChartTheme(
                {
                    tooltip: {
                        trigger: 'axis',
                        axisPointer: { type: 'shadow' },
                        formatter: (params: Array<{ dataIndex: number }>) => {
                            const r = topRows[params[0]?.dataIndex ?? 0]
                            if (!r) return ''
                            const lines = [
                                `<div style="font-weight:700;margin-bottom:4px">${r.label}</div>`,
                                `Stok Aktual: <b>${fmt(r.lastAktual)} ton</b>`,
                            ]
                            if (r.lastSafety > 0) {
                                lines.push(`Stok Safety: <b>${fmt(r.lastSafety)} ton</b>`)
                                lines.push(`Kecukupan: <b>${fmt(r.pct, 1)}%</b>`)
                            }
                            return lines.join('<br/>')
                        },
                    },
                    grid: { left: 8, right: 48, top: 10, bottom: 16, containLabel: true },
                    xAxis: {
                        type: 'value',
                        splitNumber: 3,
                        axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => fmtCompact(v) },
                        splitLine: { lineStyle: { color: '#f1f5f9' } },
                    },
                    yAxis: {
                        type: 'category',
                        data: topRows.map((r) => r.label),
                        axisLabel: { color: '#64748b', fontSize: 10, width: 100, overflow: 'truncate' },
                        axisLine: { lineStyle: { color: '#e2e8f0' } },
                    },
                    series: [
                        {
                            name: stockTab === 'SAFETY' ? 'Stok Safety' : 'Stok Aktual',
                            type: 'bar',
                            barWidth: 14,
                            data: topRows.map((r) => (stockTab === 'SAFETY' ? r.lastSafety : r.lastAktual)),
                            itemStyle: {
                                color: {
                                    type: 'linear',
                                    x: 0,
                                    y: 0,
                                    x2: 1,
                                    y2: 0,
                                    colorStops: [
                                        { offset: 0, color: '#204473' },
                                        { offset: 1, color: '#25A6D9' },
                                    ],
                                },
                                borderRadius: [0, 7, 7, 0],
                            },
                            label: {
                                show: stockMatrix.hasSafety,
                                position: 'right',
                                fontSize: 10,
                                fontWeight: 700,
                                color: colorMode === 'dark' ? '#cbd5e1' : '#475569',
                                formatter: (p: { dataIndex: number }) => {
                                    const r = topRows[p.dataIndex]
                                    return r && r.lastSafety > 0 ? `${fmt(r.pct, 0)}%` : ''
                                },
                            },
                        },
                    ],
                },
                chartTheme,
                colorMode,
                chartAnimation,
            )
        }

        if (modul === 'Distribusi') {
            const topRows = [...distMatrix.rows]
                .sort((a, b) => b.totalAll - a.totalAll)
                .slice(0, 8)
                .reverse()
            if (topRows.length === 0) return null
            return applyChartTheme(
                {
                    tooltip: {
                        trigger: 'axis',
                        axisPointer: { type: 'shadow' },
                        formatter: (params: Array<{ dataIndex: number }>) => {
                            const r = topRows[params[0]?.dataIndex ?? 0]
                            if (!r) return ''
                            return [
                                `<div style="font-weight:700;margin-bottom:4px">${r.label}</div>`,
                                `Total: <b>${fmt(r.totalAll)} ton</b>`,
                                `Via Truk: <b>${fmt(r.totalTruk)} ton</b>`,
                                `Via Kapal: <b>${fmt(r.totalKapal)} ton</b>`,
                            ].join('<br/>')
                        },
                    },
                    grid: { left: 8, right: 48, top: 10, bottom: 16, containLabel: true },
                    xAxis: {
                        type: 'value',
                        splitNumber: 3,
                        axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => fmtCompact(v) },
                        splitLine: { lineStyle: { color: '#f1f5f9' } },
                    },
                    yAxis: {
                        type: 'category',
                        data: topRows.map((r) => r.label),
                        axisLabel: { color: '#64748b', fontSize: 10, width: 100, overflow: 'truncate' },
                        axisLine: { lineStyle: { color: '#e2e8f0' } },
                    },
                    series: [
                        {
                            name: 'Total Distribusi',
                            type: 'bar',
                            barWidth: 14,
                            data: topRows.map((r) => r.totalAll),
                            itemStyle: {
                                color: {
                                    type: 'linear',
                                    x: 0,
                                    y: 0,
                                    x2: 1,
                                    y2: 0,
                                    colorStops: [
                                        { offset: 0, color: '#204473' },
                                        { offset: 1, color: '#25A6D9' },
                                    ],
                                },
                                borderRadius: [0, 7, 7, 0],
                            },
                            label: {
                                show: true,
                                position: 'right',
                                fontSize: 10,
                                fontWeight: 700,
                                color: colorMode === 'dark' ? '#cbd5e1' : '#475569',
                                formatter: (p: { value: number }) => fmtCompact(p.value),
                            },
                        },
                    ],
                },
                chartTheme,
                colorMode,
                chartAnimation,
            )
        }

        if (modul === 'Harga Global') {
            const ranked = hargaMatrix.rows
                .map((r) => {
                    const valid = r.months.filter((v): v is number => v !== null)
                    const latest = valid.length > 0 ? valid[valid.length - 1] : 0
                    return { label: r.label, latest, avg: r.avg }
                })
                .filter((r) => r.latest > 0 || r.avg > 0)
                .sort((a, b) => b.latest - a.latest)
                .reverse()
            if (ranked.length === 0) return null
            return applyChartTheme(
                {
                    tooltip: {
                        trigger: 'axis',
                        axisPointer: { type: 'shadow' },
                        formatter: (params: Array<{ dataIndex: number }>) => {
                            const r = ranked[params[0]?.dataIndex ?? 0]
                            if (!r) return ''
                            return [
                                `<div style="font-weight:700;margin-bottom:4px">${r.label}</div>`,
                                `Harga Terkini: <b>$${fmt(r.latest, 1)}</b>`,
                                `Rata-rata: <b>$${fmt(r.avg, 1)}</b>`,
                            ].join('<br/>')
                        },
                    },
                    grid: { left: 8, right: 48, top: 10, bottom: 16, containLabel: true },
                    xAxis: {
                        type: 'value',
                        splitNumber: 3,
                        axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => `$${fmt(v, 0)}` },
                        splitLine: { lineStyle: { color: '#f1f5f9' } },
                    },
                    yAxis: {
                        type: 'category',
                        data: ranked.map((r) => r.label),
                        axisLabel: { color: '#64748b', fontSize: 10, width: 100, overflow: 'truncate' },
                        axisLine: { lineStyle: { color: '#e2e8f0' } },
                    },
                    series: [
                        {
                            name: 'Harga Terkini',
                            type: 'bar',
                            barWidth: 14,
                            data: ranked.map((r) => r.latest),
                            itemStyle: {
                                color: {
                                    type: 'linear',
                                    x: 0,
                                    y: 0,
                                    x2: 1,
                                    y2: 0,
                                    colorStops: [
                                        { offset: 0, color: '#204473' },
                                        { offset: 1, color: '#25A6D9' },
                                    ],
                                },
                                borderRadius: [0, 7, 7, 0],
                            },
                            label: {
                                show: true,
                                position: 'right',
                                fontSize: 10,
                                fontWeight: 700,
                                color: colorMode === 'dark' ? '#cbd5e1' : '#475569',
                                formatter: (p: { value: number }) => `$${fmt(p.value, 0)}`,
                            },
                        },
                    ],
                },
                chartTheme,
                colorMode,
                chartAnimation,
            )
        }

        return null
    }, [modul, salesMatrix, salesTab, stockMatrix, stockTab, distMatrix, hargaMatrix, chartTheme, colorMode, chartAnimation, targetLabel])

    // Ringkasan KPI (untuk Korporasi mengikuti pasar Dalam Negeri / Ekspor yang dipilih) + Growth YTD per kartu
    const salesTotals = useMemo(() => {
        const scopedFiltered =
            isKorporasiPenjualan && activeSalesScope !== 'ALL'
                ? filtered.filter((r) => (txt(r.PASAR) || 'KORPORASI') === activeSalesScope)
                : filtered
        const alokasi = scopedFiltered
            .filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'ALOKASI')
            .reduce((s, r) => s + num(r.TONASE), 0)
        const realisasi = scopedFiltered
            .filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'REALISASI')
            .reduce((s, r) => s + num(r.TONASE), 0)
        const gap = alokasi - realisasi
        const pct = alokasi > 0 ? (realisasi / alokasi) * 100 : 0

        let growthRealisasi: number | null = null
        let growthAlokasi: number | null = null
        let growthGap: number | null = null
        let growthPct: number | null = null
        let ytdSub = ''

        if (modul === 'Penjualan' && activeYear && /^\d{4}$/.test(activeYear)) {
            const prevYear = String(Number(activeYear) - 1)
            const q = search.trim().toLowerCase()
            const matchesBase = (r: DataRecord) => {
                if (activeSector && txt(r.SEKTOR_ID) !== activeSector) return false
                if (activeProduct && txt(r.PRODUK_ID) !== activeProduct) return false
                if (isKorporasiPenjualan && activeSalesScope !== 'ALL' && (txt(r.PASAR) || 'KORPORASI') !== activeSalesScope) return false
                if (!q) return true
                return [
                    ...Object.values(r).map(txt),
                    sectorName(r.SEKTOR_ID),
                    productName(r.PRODUK_ID),
                    regionName(r.WILAYAH_ID),
                ]
                    .join(' ')
                    .toLowerCase()
                    .includes(q)
            }

            const currRows = rawRows.filter((r) => txt(r.PERIODE).startsWith(activeYear) && matchesBase(r))
            const maxMonth = currRows.reduce((mx, r) => {
                if (txt(r.JENIS_DATA).toUpperCase() !== 'REALISASI') return mx
                const m = Number(txt(r.PERIODE).slice(5, 7))
                return m >= 1 && m <= 12 && num(r.TONASE) > 0 ? Math.max(mx, m) : mx
            }, 0)

            if (maxMonth > 0) {
                const inYtd = (r: DataRecord) => {
                    const m = Number(txt(r.PERIODE).slice(5, 7))
                    return m >= 1 && m <= maxMonth
                }
                const prevRows = rawRows.filter(
                    (r) => txt(r.PERIODE).startsWith(prevYear) && inYtd(r) && matchesBase(r),
                )

                const currRealYtd = currRows
                    .filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'REALISASI' && inYtd(r))
                    .reduce((s, r) => s + num(r.TONASE), 0)
                const prevRealYtd = prevRows
                    .filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'REALISASI')
                    .reduce((s, r) => s + num(r.TONASE), 0)

                const currAlokYtd = currRows
                    .filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'ALOKASI' && inYtd(r))
                    .reduce((s, r) => s + num(r.TONASE), 0)
                const prevAlokYtd = prevRows
                    .filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'ALOKASI')
                    .reduce((s, r) => s + num(r.TONASE), 0)

                const currGapYtd = currAlokYtd - currRealYtd
                const prevGapYtd = prevAlokYtd - prevRealYtd
                const currPctYtd = currAlokYtd > 0 ? (currRealYtd / currAlokYtd) * 100 : 0
                const prevPctYtd = prevAlokYtd > 0 ? (prevRealYtd / prevAlokYtd) * 100 : 0

                if (prevRealYtd > 0) growthRealisasi = ((currRealYtd - prevRealYtd) / prevRealYtd) * 100
                if (prevAlokYtd > 0) growthAlokasi = ((currAlokYtd - prevAlokYtd) / prevAlokYtd) * 100
                if (prevGapYtd !== 0) growthGap = ((currGapYtd - prevGapYtd) / Math.abs(prevGapYtd)) * 100
                if (prevAlokYtd > 0 && currAlokYtd > 0) growthPct = currPctYtd - prevPctYtd

                const monthLabel = maxMonth === 1 ? 'Jan' : `Jan–${MONTHS[maxMonth - 1]}`
                ytdSub =
                    prevRealYtd > 0 || prevAlokYtd > 0
                        ? `YTD ${monthLabel} vs ${prevYear}`
                        : `Pembanding ${prevYear} kosong`
            } else {
                ytdSub = 'Belum ada realisasi'
            }
        }

        return { alokasi, realisasi, gap, pct, growthRealisasi, growthAlokasi, growthGap, growthPct, ytdSub }
    }, [modul, filtered, rawRows, activeYear, activeSector, activeProduct, search, sectors, products, regions, isKorporasiPenjualan, activeSalesScope])

    const periodSubLabel = activeYear || 'Semua Tahun'

    type SummaryCard = {
        label: string
        value: string
        unit?: string
        sub: string
        icon: typeof TrendingUp | typeof GeminiStarIcon
        tone: 'emerald' | 'slate' | 'amber' | 'teal' | 'rose'
        ytdGrowth?: number | null
        ytdSuffix?: string
        statusBadge?: { text: string; positive: boolean }
    }

    const summaryCards: SummaryCard[] = useMemo(() => {
        if (modul === 'Penjualan') {
            return [
                {
                    label: 'Total Realisasi',
                    value: fmt(salesTotals.realisasi, 0),
                    unit: 'ton',
                    sub: salesTotals.ytdSub || `Periode ${periodSubLabel}`,
                    icon: TrendingUp,
                    tone: 'emerald',
                    ytdGrowth: salesTotals.growthRealisasi,
                },
                {
                    label: `Total ${targetLabel}`,
                    value: fmt(salesTotals.alokasi, 0),
                    unit: 'ton',
                    sub: salesTotals.ytdSub || `${filtered.length.toLocaleString('id-ID')} baris data`,
                    icon: Package,
                    tone: 'slate',
                    ytdGrowth: salesTotals.growthAlokasi,
                },
                {
                    label: `Sisa ${targetLabel}`,
                    value: fmt(salesTotals.gap, 0),
                    unit: 'ton',
                    sub: salesTotals.ytdSub || `${targetLabel} - Realisasi`,
                    icon: Scale,
                    tone: 'amber',
                    ytdGrowth: salesTotals.growthGap,
                },
                {
                    label: 'Pencapaian',
                    value: `${fmt(salesTotals.pct, 1)}%`,
                    sub: salesTotals.ytdSub || `Realisasi vs ${targetLabel}`,
                    icon: Target,
                    tone: salesTotals.pct >= 85 ? 'emerald' : salesTotals.pct >= 60 ? 'amber' : 'rose',
                    ytdGrowth: salesTotals.growthPct,
                    ytdSuffix: '% pts',
                },
            ]
        }
        if (modul === 'Stok') {
            const refIdx = stockMatrix.lastMonthIdx
            const refMonthNum = refIdx >= 0 ? refIdx + 1 : 0
            const refMonthLabel = refIdx >= 0 ? `${MONTHS[refIdx]} ${activeYear}` : periodSubLabel
            const prevYear = activeYear && /^\d{4}$/.test(activeYear) ? String(Number(activeYear) - 1) : ''

            let prevAktual = 0
            let prevSafety = 0
            if (prevYear && refMonthNum > 0) {
                rawRows.forEach((r) => {
                    const m = Number(txt(r.PERIODE).slice(5, 7))
                    if (
                        txt(r.PERIODE).startsWith(prevYear) &&
                        m === refMonthNum &&
                        (!activeSector || txt(r.SEKTOR_ID) === activeSector) &&
                        (!activeProduct || txt(r.PRODUK_ID) === activeProduct)
                    ) {
                        const j = txt(r.JENIS_STOK).toUpperCase()
                        if (j === 'AKTUAL') prevAktual += num(r.TONASE)
                        else if (j === 'SAFETY') prevSafety += num(r.TONASE)
                    }
                })
            }

            const gap = stockMatrix.grandAktual - stockMatrix.grandSafety
            const growthAktual = prevAktual > 0 ? ((stockMatrix.grandAktual - prevAktual) / prevAktual) * 100 : null
            const growthSafety = prevSafety > 0 ? ((stockMatrix.grandSafety - prevSafety) / prevSafety) * 100 : null
            const prevPct = prevSafety > 0 ? (prevAktual / prevSafety) * 100 : 0
            const growthPct = prevSafety > 0 && stockMatrix.grandSafety > 0 ? stockMatrix.grandPct - prevPct : null

            if (!stockMatrix.hasSafety) {
                const maxMonthStr =
                    stockMatrix.maxAktualIdx >= 0 ? `${MONTHS[stockMatrix.maxAktualIdx]} ${activeYear}` : periodSubLabel
                return [
                    {
                        label: 'Stok Aktual',
                        value: fmt(stockMatrix.grandAktual, 0),
                        unit: 'ton',
                        sub: `Posisi ${refMonthLabel}`,
                        icon: Warehouse,
                        tone: 'emerald',
                        ytdGrowth: growthAktual,
                    },
                    {
                        label: 'Rata-rata Bulanan',
                        value: fmt(stockMatrix.avgAktual, 0),
                        unit: 'ton',
                        sub: `Sepanjang ${periodSubLabel}`,
                        icon: Activity,
                        tone: 'slate',
                    },
                    {
                        label: 'Stok Tertinggi',
                        value: fmt(stockMatrix.maxAktual, 0),
                        unit: 'ton',
                        sub: maxMonthStr,
                        icon: TrendingUp,
                        tone: 'teal',
                    },
                    {
                        label: 'Wilayah Aktif',
                        value: fmt(stockMatrix.rows.length, 0),
                        unit: 'Provinsi',
                        sub: `Posisi ${refMonthLabel}`,
                        icon: Globe2,
                        tone: 'amber',
                    },
                ]
            }

            return [
                {
                    label: 'Stok Aktual',
                    value: fmt(stockMatrix.grandAktual, 0),
                    unit: 'ton',
                    sub: `Posisi ${refMonthLabel}`,
                    icon: Warehouse,
                    tone: 'emerald',
                    ytdGrowth: growthAktual,
                },
                {
                    label: 'Stok Safety',
                    value: fmt(stockMatrix.grandSafety, 0),
                    unit: 'ton',
                    sub: `Posisi ${refMonthLabel}`,
                    icon: Package,
                    tone: 'rose',
                    ytdGrowth: growthSafety,
                },
                {
                    label: 'Selisih vs Safety',
                    value: `${gap > 0 ? '+' : ''}${fmt(gap, 0)}`,
                    unit: 'ton',
                    sub: gap >= 0 ? 'Di atas batas safety' : 'Di bawah batas safety',
                    icon: Scale,
                    tone: gap >= 0 ? 'teal' : 'rose',
                    statusBadge: {
                        text: gap >= 0 ? 'Surplus' : 'Defisit',
                        positive: gap >= 0,
                    },
                },
                {
                    label: 'Rasio Kecukupan',
                    value: stockMatrix.grandSafety > 0 ? `${fmt(stockMatrix.grandPct, 1)}%` : '—',
                    sub: 'Aktual vs Safety',
                    icon: Target,
                    tone: stockMatrix.grandPct >= 100 ? 'teal' : stockMatrix.grandPct >= 80 ? 'amber' : 'rose',
                    ytdGrowth: growthPct,
                    ytdSuffix: '% pts',
                },
            ]
        }
        if (modul === 'Distribusi') {
            const total = distMatrix.grandAll
            const truk = distMatrix.grandTruk
            const kapal = distMatrix.grandKapal
            const inbag = distMatrix.grandInbag
            const curah = distMatrix.grandCurah
            return [
                { label: 'Total Distribusi', value: fmt(total, 0), unit: 'ton', sub: `${distMatrix.rows.length} wilayah`, icon: Package, tone: 'emerald' },
                { label: 'Via Truk', value: fmt(truk, 0), unit: 'ton', sub: `${total > 0 ? fmt((truk / total) * 100, 1) : 0}% porsi`, icon: TrendingUp, tone: 'slate' },
                { label: 'Via Kapal', value: fmt(kapal, 0), unit: 'ton', sub: `${total > 0 ? fmt((kapal / total) * 100, 1) : 0}% porsi`, icon: Globe2, tone: 'teal' },
                { label: 'Inbag / Curah', value: fmt(inbag, 0), unit: 'ton', sub: `Curah ${fmt(curah, 0)} ton`, icon: Warehouse, tone: 'amber' },
            ]
        }
        if (modul === 'Lini 1') {
            const prod = lini1Matrix.totalProduksi
            const curah = lini1Matrix.rows.find((r) => r.key === 'CURAH')?.total ?? 0
            const sub = lini1Matrix.rows.find((r) => r.key === 'SUBSIDI')?.total ?? 0
            const nonsub = lini1Matrix.rows.find((r) => r.key === 'NON_SUBSIDI')?.total ?? 0
            const totExp = lini1Matrix.grandPengeluaran
            return [
                { label: 'Total Produksi', value: fmt(prod, 0), unit: 'ton', sub: periodSubLabel, icon: Factory, tone: 'emerald' },
                lini1Matrix.hasCurah
                    ? { label: 'Pengeluaran Curah', value: fmt(curah, 0), unit: 'ton', sub: `${prod > 0 ? fmt((curah / prod) * 100, 1) : 0}% produksi`, icon: Warehouse, tone: 'slate' }
                    : { label: 'Total Pengeluaran', value: fmt(totExp, 0), unit: 'ton', sub: `${prod > 0 ? fmt((totExp / prod) * 100, 1) : 0}% produksi`, icon: Warehouse, tone: 'slate' },
                { label: 'Kantong Subsidi', value: fmt(sub, 0), unit: 'ton', sub: `${prod > 0 ? fmt((sub / prod) * 100, 1) : 0}% produksi`, icon: Package, tone: 'teal' },
                { label: 'Kantong Non-Subsidi', value: fmt(nonsub, 0), unit: 'ton', sub: `${prod > 0 ? fmt((nonsub / prod) * 100, 1) : 0}% produksi`, icon: Scale, tone: 'amber' },
            ]
        }
        if (modul === 'Harga Global') {
            const seaRow = hargaMatrix.rows.find((r) => r.label.trim().toUpperCase() === 'SEA')
            const markets = hargaMatrix.rows.length
            if (seaRow && seaRow.months.some((v) => v !== null)) {
                let max = 0
                let maxIdx = -1
                let min = Infinity
                let minIdx = -1
                let latest = 0
                let latestIdx = -1
                seaRow.months.forEach((v, idx) => {
                    if (v === null || v <= 0) return
                    if (v > max) {
                        max = v
                        maxIdx = idx
                    }
                    if (v < min) {
                        min = v
                        minIdx = idx
                    }
                    latest = v
                    latestIdx = idx
                })
                if (min === Infinity) min = 0
                const prevYear = activeYear && /^\d{4}$/.test(activeYear) ? String(Number(activeYear) - 1) : ''
                const prevSeaVals =
                    prevYear && latestIdx >= 0
                        ? rawRows
                            .filter(
                                (r) =>
                                    txt(r.PERIODE).startsWith(prevYear) &&
                                    (!activeProduct || txt(r.PRODUK).toUpperCase() === activeProduct.toUpperCase()) &&
                                    txt(r.WILAYAH_PASAR).trim().toUpperCase() === 'SEA' &&
                                    Number(txt(r.PERIODE).slice(5, 7)) <= latestIdx + 1 &&
                                    num(r.HARGA) > 0,
                            )
                            .map((r) => num(r.HARGA))
                        : []
                const prevSeaAvg = prevSeaVals.length > 0 ? prevSeaVals.reduce((a, b) => a + b, 0) / prevSeaVals.length : 0
                const seaGrowth = prevSeaAvg > 0 ? ((seaRow.avg - prevSeaAvg) / prevSeaAvg) * 100 : null
                return [
                    {
                        label: 'Rata-rata SEA',
                        value: `$${fmt(seaRow.avg, 0)}`,
                        unit: '/ ton',
                        sub: periodSubLabel,
                        icon: Globe2,
                        tone: 'emerald',
                        ...(seaGrowth !== null ? { ytdGrowth: seaGrowth } : {}),
                    },
                    {
                        label: 'Tertinggi SEA',
                        value: `$${fmt(max, 0)}`,
                        unit: '/ ton',
                        sub: maxIdx >= 0 ? `${MONTHS[maxIdx]} ${activeYear}` : 'Puncak periode',
                        icon: TrendingUp,
                        tone: 'amber',
                    },
                    {
                        label: 'Terendah SEA',
                        value: `$${fmt(min, 0)}`,
                        unit: '/ ton',
                        sub: minIdx >= 0 ? `${MONTHS[minIdx]} ${activeYear}` : 'Terendah periode',
                        icon: Scale,
                        tone: 'teal',
                    },
                    {
                        label: 'Wilayah Pasar',
                        value: fmt(markets, 0),
                        unit: 'Pasar',
                        sub: latestIdx >= 0 ? `SEA ${MONTHS[latestIdx]}: $${fmt(latest, 0)}` : `${filtered.length} titik harga`,
                        icon: BarChart3,
                        tone: 'slate',
                    },
                ]
            }
            const validPrices = filtered.map((r) => num(r.HARGA)).filter((v) => v > 0)
            const avg = hargaMatrix.grandAvg
            const max = validPrices.length > 0 ? Math.max(...validPrices) : 0
            const min = validPrices.length > 0 ? Math.min(...validPrices) : 0
            return [
                { label: 'Rata-rata Harga', value: `$${fmt(avg, 0)}`, unit: '/ ton', sub: periodSubLabel, icon: Globe2, tone: 'emerald' },
                { label: 'Harga Tertinggi', value: `$${fmt(max, 0)}`, unit: '/ ton', sub: 'Puncak periode', icon: TrendingUp, tone: 'amber' },
                { label: 'Harga Terendah', value: `$${fmt(min, 0)}`, unit: '/ ton', sub: 'Terendah periode', icon: Scale, tone: 'teal' },
                { label: 'Wilayah Pasar', value: fmt(markets, 0), unit: 'Pasar', sub: `${filtered.length} titik harga`, icon: BarChart3, tone: 'slate' },
            ]
        }
        const latestPeriod = [...filtered]
            .map((r) => txt(r.PERIODE))
            .filter(Boolean)
            .sort((a, b) => b.localeCompare(a))[0]
        return [
            { label: 'Total Catatan', value: filtered.length.toLocaleString('id-ID'), sub: 'Kebijakan & wawasan', icon: GeminiStarIcon, tone: 'emerald' },
            { label: 'Periode Tercatat', value: `${new Set(filtered.map((r) => txt(r.PERIODE))).size}`, unit: 'Bulan', sub: periodSubLabel, icon: CalendarDays, tone: 'slate' },
            { label: 'Kategori', value: `${new Set(filtered.map((r) => txt(r.KATEGORI)).filter(Boolean)).size}`, unit: 'Topik', sub: 'INFO_AI', icon: BarChart3, tone: 'teal' },
            { label: 'Update Terbaru', value: latestPeriod ? fmtPeriod(latestPeriod) : '—', sub: 'Catatan terakhir', icon: Globe2, tone: 'amber' },
        ]
    }, [modul, filtered, salesTotals, stockMatrix, distMatrix, lini1Matrix, hargaMatrix, periodSubLabel, activeYear, activeSector, activeProduct, rawRows, targetLabel])



    const searchPlaceholder =
        modul === 'Penjualan'
            ? 'Cari wilayah, produk, atau sektor...'
            : modul === 'Harga Global'
                ? 'Cari produk atau wilayah pasar...'
                : 'Cari wilayah, produk, atau keterangan...'



    const renderMatrixCell = (real: number, alok: number) => {
        if (salesTab === 'REALISASI') return real > 0 ? fmt(real, 0) : '-'
        if (salesTab === 'ALOKASI') return alok > 0 ? fmt(alok, 0) : '-'
        return alok > 0 ? `${fmt((real / alok) * 100, 0)}%` : '-'
    }

    const renderMatrixTotal = (real: number, alok: number, pct: number) => {
        if (salesTab === 'REALISASI') return real > 0 ? fmt(real, 0) : '-'
        if (salesTab === 'ALOKASI') return alok > 0 ? fmt(alok, 0) : '-'
        return alok > 0 ? `${fmt(pct, 1)}%` : '-'
    }

    const requiredEditTab: DataTabPermission | null =
        modul === 'Penjualan' && isKorporasiPenjualan
            ? 'Korporasi'
            : modul === 'Penjualan' ||
                modul === 'Stok' ||
                modul === 'Distribusi' ||
                modul === 'Lini 1' ||
                modul === 'Harga Global'
                ? modul
                : null
    const hasModuleEditAccess =
        requiredEditTab !== null && (!allowedTabs || allowedTabs.includes(requiredEditTab))

    const canInlineEdit =
        userRole === 'ADMIN' &&
        hasModuleEditAccess &&
        /^\d{4}$/.test(activeYear) &&
        Boolean(activeProduct) &&
        ((modul === 'Penjualan' && (salesTab === 'REALISASI' || salesTab === 'ALOKASI')) ||
            (modul === 'Stok' && (stockTab === 'AKTUAL' || stockTab === 'SAFETY')) ||
            (modul === 'Distribusi' && (distTab === 'TRUK' || distTab === 'KAPAL' || distTab === 'INBAG' || distTab === 'CURAH')) ||
            (modul === 'Lini 1' && lini1Tab === 'TONASE') ||
            (modul === 'Harga Global' && hargaTab === 'HARGA'))

    function openCellEdit(
        row: {
            label: string
            wilayahId: string
            pasar?: string
            isKorporasi?: boolean
            kemasan?: string
            lini1Field?: 'PRODUKSI' | 'CURAH' | 'SUBSIDI' | 'NON_SUBSIDI'
        },
        monthIdx: number,
        currentVal: number,
        recordId: string,
        anchorEl?: HTMLElement | null,
    ) {
        if (!canInlineEdit) return
        const rect = anchorEl?.getBoundingClientRect()
        setEditError('')
        setEditTonase(currentVal > 0 ? String(currentVal) : '')
        setEditRevisiChecked(false)
        setEditRevisiNote('')
        setEditRevisiTmt(`${activeYear}-${String(monthIdx + 1).padStart(2, '0')}`)
        setEditingCell({
            label: row.label,
            wilayahId: row.wilayahId,
            pasar: row.pasar || row.label,
            isKorporasi: Boolean(row.isKorporasi),
            monthIdx,
            recordId,
            originalVal: currentVal,
            kemasan: distTab === 'CURAH' ? 'CURAH' : distTab === 'INBAG' ? 'INBAG' : row.kemasan || 'INBAG',
            transportasi: distTab === 'KAPAL' ? 'KAPAL' : 'TRUK',
            lini1Field: row.lini1Field,
            anchorRect: rect
                ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
                : undefined,
        })
    }

    async function handleSaveCellEdit(e: SyntheticEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!editingCell || !canInlineEdit) return
        const parsed = editTonase.trim() === '' ? 0 : Number(editTonase.replace(',', '.'))
        if (!Number.isFinite(parsed) || parsed < 0) {
            setEditError(
                modul === 'Harga Global'
                    ? 'Masukkan angka harga yang valid (>= 0).'
                    : 'Masukkan angka tonase yang valid (>= 0).',
            )
            return
        }

        const periodeStr = `${activeYear}-${String(editingCell.monthIdx + 1).padStart(2, '0')}`
        let sheet: 'PENJUALAN' | 'KORPORASI' | 'STOK' | 'DISTRIBUSI' | 'LINI_1' | 'HARGA_GLOBAL' = 'PENJUALAN'
        let item: DataRecord

        if (modul === 'Stok') {
            sheet = 'STOK'
            item = {
                ...(editingCell.recordId ? { RECORD_ID: editingCell.recordId } : {}),
                PERIODE: periodeStr,
                SEKTOR_ID: activeSector,
                PRODUK_ID: activeProduct,
                WILAYAH_ID: editingCell.wilayahId,
                JENIS_STOK: stockTab === 'SAFETY' ? 'SAFETY' : 'AKTUAL',
                TONASE: parsed,
            }
        } else if (modul === 'Distribusi') {
            sheet = 'DISTRIBUSI'
            item = {
                ...(editingCell.recordId ? { RECORD_ID: editingCell.recordId } : {}),
                PERIODE: periodeStr,
                WILAYAH_ID: editingCell.wilayahId,
                SEKTOR_ID: activeSector,
                PRODUK_ID: activeProduct,
                KEMASAN: editingCell.kemasan || 'INBAG',
                TRANSPORTASI: editingCell.transportasi || (distTab === 'KAPAL' ? 'KAPAL' : 'TRUK'),
                TONASE: parsed,
            }
        } else if (modul === 'Lini 1') {
            sheet = 'LINI_1'
            const mIdx = editingCell.monthIdx
            item = {
                ...(editingCell.recordId ? { RECORD_ID: editingCell.recordId } : {}),
                PERIODE: periodeStr,
                PRODUK_ID: activeProduct,
                PRODUKSI: editingCell.lini1Field === 'PRODUKSI' ? parsed : lini1Matrix.prod[mIdx],
                CURAH: editingCell.lini1Field === 'CURAH' ? parsed : lini1Matrix.curah[mIdx],
                SUBSIDI: editingCell.lini1Field === 'SUBSIDI' ? parsed : lini1Matrix.sub[mIdx],
                NON_SUBSIDI: editingCell.lini1Field === 'NON_SUBSIDI' ? parsed : lini1Matrix.nonsub[mIdx],
            }
        } else if (modul === 'Harga Global') {
            sheet = 'HARGA_GLOBAL'
            item = {
                ...(editingCell.recordId ? { RECORD_ID: editingCell.recordId } : {}),
                PERIODE: periodeStr,
                PRODUK: activeProduct,
                WILAYAH_PASAR: editingCell.pasar,
                HARGA: parsed,
            }
        } else if (editingCell.isKorporasi) {
            sheet = 'KORPORASI'
            item = {
                ...(editingCell.recordId ? { RECORD_ID: editingCell.recordId } : {}),
                PERIODE: periodeStr,
                SEKTOR_ID: 'SEC003',
                PASAR: editingCell.pasar,
                PRODUK_ID: activeProduct,
                JENIS_DATA: salesTab === 'REALISASI' ? 'REALISASI' : 'ALOKASI',
                TONASE: parsed,
            }
        } else {
            sheet = 'PENJUALAN'
            const isSubEdit = checkIsSubsidiSector(activeSector)
            const isRealokasiRow =
                modul === 'Penjualan' &&
                !editingCell.isKorporasi &&
                isSubEdit &&
                salesTab === 'ALOKASI' &&
                editRevisiChecked &&
                parsed !== editingCell.originalVal
            item = {
                ...(editingCell.recordId ? { RECORD_ID: editingCell.recordId } : {}),
                PERIODE: periodeStr,
                SEKTOR_ID: activeSector,
                PRODUK_ID: activeProduct,
                WILAYAH_ID: editingCell.wilayahId,
                JENIS_DATA: salesTab === 'REALISASI' ? 'REALISASI' : 'ALOKASI',
                TONASE: parsed,
                ...(modul === 'Penjualan' && !editingCell.isKorporasi && isSubEdit && salesTab === 'ALOKASI'
                    ? { REALOKASI: isRealokasiRow ? 'YA' : '' }
                    : {}),
            }
        }

        setEditSaving(true)
        setEditError('')
        try {
            const res = await batchSaveClosing(sheet, [item])
            if (!res.success) throw new Error(res.message || 'Gagal menyimpan perubahan.')
            const isAlokEdit = modul === 'Penjualan' && !editingCell.isKorporasi && checkIsSubsidiSector(activeSector) && salesTab === 'ALOKASI'
            const diffVal = parsed - editingCell.originalVal
            if (isAlokEdit && editRevisiChecked && diffVal !== 0) {
                const secLabel = sectorName(activeSector)
                const prodLabel = productName(activeProduct)
                const regLabel = editingCell.label
                const actionWord = diffVal > 0 ? 'Penambahan' : 'Pengurangan'
                const signStr = diffVal > 0 ? `+${fmt(diffVal)}` : `-${fmt(Math.abs(diffVal))}`
                const tmtVal = editRevisiTmt || periodeStr
                const tmtMIdx = Number(tmtVal.slice(5, 7)) - 1
                const tmtLabel = tmtMIdx >= 0 && tmtMIdx < 12 ? `${MONTHS[tmtMIdx]} ${tmtVal.slice(0, 4)}` : `${MONTHS[editingCell.monthIdx]} ${activeYear}`
                const extra = editRevisiNote.trim()
                const infoText = `${actionWord} alokasi ${secLabel} ${prodLabel} di ${regLabel} sebesar ${signStr} ton (dari ${fmt(editingCell.originalVal)} menjadi ${fmt(parsed)} ton, TMT ${tmtLabel})${extra ? ` — ${extra}` : '.'}`
                await createInfoAI({
                    PERIODE: periodeStr,
                    KATEGORI: 'Re-Alokasi',
                    SEKTOR_ID: activeSector,
                    PRODUK_ID: activeProduct,
                    WILAYAH_ID: editingCell.wilayahId,
                    INFORMASI: infoText,
                }).catch(() => { })
            }
            await onDataUpdated?.()
            setToast({
                type: 'success',
                text: `Data ${editingCell.label} (${MONTHS[editingCell.monthIdx]} ${activeYear}) berhasil diperbarui.`,
            })
            setEditingCell(null)
        } catch (err) {
            setEditError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.')
        } finally {
            setEditSaving(false)
        }
    }

    return (
        <div key={`modul-${modul}`} className="appbisa-enter space-y-6">
            {/* KPI Ringkas (2 kolom di mobile, 4 kolom di desktop; disembunyikan di Informasi AI) */}
            {modul !== 'Informasi' && (
                <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${summaryCards.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
                    {summaryCards.map((c, idx) => {
                        const hasYtd = typeof c.ytdGrowth === 'number'
                        const isUp = (c.ytdGrowth ?? 0) >= 0
                        const TrendIcon = isUp ? ArrowUpRight : ArrowDownRight
                        const isHeroDark = isEditorial && idx === 0
                        const editorialTone =
                            idx === 0
                                ? 'appbisa-hero-dark border-[#121212] bg-[#121212] text-white'
                                : idx === 1
                                    ? 'border-black/[0.07] bg-[#fcfcfb]'
                                    : idx === 2
                                        ? 'appbisa-tonal-2 border-black/[0.07] bg-[#e6e6e3]'
                                        : 'appbisa-tonal-3 border-black/[0.08] bg-[#dcdcd7]'
                        return (
                            <div
                                key={c.label}
                                className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5 ${isEditorial ? editorialTone : 'border-slate-200/90 bg-white hover:border-[#25A6D9]/40'
                                    }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className={`text-xs font-semibold ${isHeroDark ? 'text-zinc-300' : 'text-slate-500'}`}>{c.label}</span>
                                    <ModulKpiMiniVisual idx={idx % 4} isEditorial={isEditorial} isHero={isHeroDark} isDark={isDark} />
                                </div>

                                <div className={`mt-2.5 font-['Plus_Jakarta_Sans'] text-lg font-extrabold tracking-tight tabular-nums sm:mt-3 sm:text-2xl ${isHeroDark ? 'text-white' : 'text-[#204473]'}`}>
                                    {c.value}
                                    {c.unit && (
                                        <span className={`ml-1.5 text-xs font-semibold ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}>{c.unit}</span>
                                    )}
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                    {c.statusBadge ? (
                                        <span
                                            className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[11px] font-bold ${c.statusBadge.positive
                                                ? isHeroDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#55A63F]/15 text-[#3f832d]'
                                                : isHeroDark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-50 text-rose-600'
                                                }`}
                                        >
                                            {c.statusBadge.positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                                            {c.statusBadge.text}
                                        </span>
                                    ) : hasYtd ? (
                                        <span
                                            className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${isUp
                                                ? isHeroDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#55A63F]/15 text-[#3f832d]'
                                                : isHeroDark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-50 text-rose-600'
                                                }`}
                                        >
                                            <TrendIcon size={12} />
                                            {isUp ? '+' : ''}
                                            {fmt(c.ytdGrowth!, 1)}
                                            {c.ytdSuffix ?? '%'}
                                        </span>
                                    ) : !c.sub ? (
                                        <span className={`text-[11px] font-medium ${isHeroDark ? 'text-zinc-500' : 'text-slate-300'}`}>—</span>
                                    ) : null}
                                    <span className={`truncate text-[11px] font-medium ${isHeroDark ? 'text-zinc-400' : 'text-slate-400'}`}>{c.sub}</span>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Grafik Visualisasi */}
            {activeMonthlyChartOption ? (
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 sm:items-center">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">
                                    {modul === 'Penjualan'
                                        ? 'Tren Penjualan Bulanan'
                                        : modul === 'Stok'
                                            ? 'Tren Stok Bulanan'
                                            : 'Tren Distribusi Bulanan'}
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-400">
                                    {(modul === 'Penjualan'
                                        ? activeSalesScope
                                        : modul === 'Stok'
                                            ? activeStockScope
                                            : activeDistScope) === 'NASIONAL'
                                        ? 'Nasional'
                                        : (modul === 'Penjualan'
                                            ? activeSalesScope
                                            : modul === 'Stok'
                                                ? activeStockScope
                                                : activeDistScope) === 'ALL'
                                            ? 'All (DN & Ekspor)'
                                            : toTitleCase(
                                                modul === 'Penjualan'
                                                    ? activeSalesScope
                                                    : modul === 'Stok'
                                                        ? activeStockScope
                                                        : activeDistScope,
                                            )}{' '}
                                    · Jan–Des {periodSubLabel}
                                </p>
                            </div>

                            <div className="flex w-full items-center gap-2 sm:w-auto">
                                <FilterSelect
                                    ariaLabel="Pilih cakupan wilayah tren bulanan"
                                    align="right"
                                    icon={<MapPin size={14} className="text-[#204473]" />}
                                    value={
                                        modul === 'Penjualan'
                                            ? activeSalesScope
                                            : modul === 'Stok'
                                                ? activeStockScope
                                                : activeDistScope
                                    }
                                    onChange={(val) =>
                                        modul === 'Penjualan'
                                            ? setSalesTrendScope(val)
                                            : modul === 'Stok'
                                                ? setStockTrendScope(val)
                                                : setDistTrendScope(val)
                                    }
                                    options={[
                                        {
                                            value: modul === 'Penjualan' && isKorporasiPenjualan ? 'ALL' : 'NASIONAL',
                                            label: modul === 'Penjualan' && isKorporasiPenjualan ? 'All (DN & Ekspor)' : 'Nasional',
                                        },
                                        ...(modul === 'Penjualan'
                                            ? salesProvinceOptions
                                            : modul === 'Stok'
                                                ? stockProvinceOptions
                                                : distProvinceOptions
                                        ).map((prov) => ({
                                            value: prov,
                                            label: toTitleCase(prov),
                                        })),
                                    ]}
                                    buttonClassName="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-bold text-[#204473] hover:border-[#25A6D9] sm:flex-initial sm:px-2.5 sm:py-1.5"
                                />
                                <button
                                    type="button"
                                    onClick={() =>
                                        modul === 'Penjualan'
                                            ? setSalesTrendScope(defaultSalesScope)
                                            : modul === 'Stok'
                                                ? setStockTrendScope('NASIONAL')
                                                : setDistTrendScope('NASIONAL')
                                    }
                                    disabled={
                                        modul === 'Penjualan'
                                            ? activeSalesScope === defaultSalesScope
                                            : (modul === 'Stok' ? activeStockScope : activeDistScope) === 'NASIONAL'
                                    }
                                    aria-label="Reset filter wilayah"
                                    title={isKorporasiPenjualan ? 'Reset ke All' : 'Reset ke Nasional'}
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${(modul === 'Penjualan'
                                        ? activeSalesScope !== defaultSalesScope
                                        : (modul === 'Stok' ? activeStockScope : activeDistScope) !== 'NASIONAL')
                                        ? 'border-[#25A6D9]/40 bg-[#25A6D9]/15 text-[#204473] hover:bg-[#25A6D9]/25'
                                        : 'cursor-default border-slate-200 bg-slate-50 text-slate-300'
                                        }`}
                                >
                                    <RotateCcw size={14} />
                                </button>
                            </div>
                        </div>

                        {filtered.length > 0 ? (
                            <ReactECharts
                                option={applyChartTheme(activeMonthlyChartOption, chartTheme, colorMode, chartAnimation)}
                                style={{ height: 300, width: '100%' }}
                                notMerge
                                lazyUpdate
                            />
                        ) : (
                            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                                Tidak ada data untuk filter ini.
                            </div>
                        )}
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="mb-4 flex items-start justify-between gap-3 sm:items-center">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">
                                    {modul === 'Penjualan'
                                        ? isKorporasiPenjualan
                                            ? 'Perbandingan Pasar'
                                            : 'Top Wilayah Penjualan'
                                        : modul === 'Stok'
                                            ? 'Posisi Stok per Wilayah'
                                            : 'Top Wilayah Tujuan Distribusi'}
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-400">
                                    {modul === 'Penjualan'
                                        ? `${salesTab === 'ALOKASI' ? targetLabel : 'Realisasi'} & % capaian · ${periodSubLabel}`
                                        : modul === 'Stok'
                                            ? `${stockTab === 'SAFETY' ? 'Stok Safety' : 'Stok Aktual'}${stockMatrix.hasSafety ? ' & kecukupan' : ''} · ${periodSubLabel}`
                                            : `Total tonase pengiriman · ${periodSubLabel}`}
                                </p>
                            </div>
                            <BarChart3 size={18} className={`shrink-0 ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`} />
                        </div>
                        {horizontalChartOption ? (
                            <ReactECharts
                                option={applyChartTheme(horizontalChartOption, chartTheme, colorMode, chartAnimation)}
                                style={{ height: 300, width: '100%' }}
                                notMerge
                                lazyUpdate
                            />
                        ) : (
                            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                                Tidak ada data untuk filter ini.
                            </div>
                        )}
                    </section>
                </div>
            ) : lini1Charts ? (
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                        <div className="mb-4 flex items-start justify-between gap-3 sm:items-center">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">Produksi vs Total Pengeluaran</h2>
                                <p className="mt-0.5 text-xs text-slate-400">Jan–Des {periodSubLabel}</p>
                            </div>
                            <BarChart3 size={18} className={`shrink-0 ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`} />
                        </div>
                        {filtered.length > 0 ? (
                            <ReactECharts
                                option={applyChartTheme(lini1Charts.summaryOption, chartTheme, colorMode, chartAnimation)}
                                style={{ height: 300, width: '100%' }}
                                notMerge
                                lazyUpdate
                            />
                        ) : (
                            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                                Tidak ada data untuk filter ini.
                            </div>
                        )}
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="mb-4 flex items-start justify-between gap-3 sm:items-center">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">Rincian Pengeluaran Lini 1</h2>
                                <p className="mt-0.5 text-xs text-slate-400">{lini1Matrix.hasCurah ? 'Curah, Subsidi & Non-Subsidi' : 'Subsidi & Non-Subsidi'} · Jan–Des {periodSubLabel}</p>
                            </div>
                            <Activity size={18} className={`shrink-0 ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`} />
                        </div>
                        {filtered.length > 0 ? (
                            <ReactECharts
                                option={applyChartTheme(lini1Charts.breakdownOption, chartTheme, colorMode, chartAnimation)}
                                style={{ height: 300, width: '100%' }}
                                notMerge
                                lazyUpdate
                            />
                        ) : (
                            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                                Tidak ada data untuk filter ini.
                            </div>
                        )}
                    </section>
                </div>
            ) : (
                chartMeta && (
                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                            <div className="mb-4 flex items-start justify-between gap-3 sm:items-center">
                                <div>
                                    <h2 className="text-sm font-bold text-slate-800">Tren Harga Global</h2>
                                    <p className="mt-0.5 text-xs text-slate-400">Jan–Des {periodSubLabel}</p>
                                </div>

                                <BarChart3 size={18} className={`shrink-0 ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`} />
                            </div>

                            {filtered.length > 0 ? (
                                <ReactECharts
                                    option={applyChartTheme(chartMeta.option, chartTheme, colorMode, chartAnimation)}
                                    style={{ height: chartMeta.chartHeight, width: '100%' }}
                                    notMerge
                                    lazyUpdate
                                />
                            ) : (
                                <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                                    Tidak ada data untuk filter ini.
                                </div>
                            )}
                        </section>

                        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="mb-4 flex items-start justify-between gap-3 sm:items-center">
                                <div>
                                    <h2 className="text-sm font-bold text-slate-800">Harga per Pasar</h2>
                                    <p className="mt-0.5 text-xs text-slate-400">Posisi harga bulan terakhir (USD/ton) · {periodSubLabel}</p>
                                </div>

                                <Activity size={18} className={`shrink-0 ${isEditorial ? 'text-[#121212]' : 'text-[#204473]'}`} />
                            </div>

                            {horizontalChartOption ? (
                                <ReactECharts
                                    option={horizontalChartOption}
                                    style={{ height: chartMeta.chartHeight, width: '100%' }}
                                    notMerge
                                    lazyUpdate
                                />
                            ) : (
                                <div className="flex h-48 items-center justify-center text-sm text-slate-400">
                                    Tidak ada data untuk filter ini.
                                </div>
                            )}
                        </section>
                    </div>
                )
            )}

            {/* Tampilan Khusus Informasi (Catatan & Diskusi) atau Rincian Data */}
            {modul === 'Informasi' ? (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <SlidingTabPill<'CATATAN' | 'DISKUSI' | 'FEEDBACK'>
                            items={[
                                ...(canViewCatatan ? ([['CATATAN', 'Catatan']] as ['CATATAN' | 'DISKUSI' | 'FEEDBACK', string][]) : []),
                                ...(canViewDiskusi
                                    ? ([
                                        ['DISKUSI', unreadDiskusiCount > 0 ? `Diskusi (${unreadDiskusiCount})` : 'Diskusi'],
                                    ] as ['CATATAN' | 'DISKUSI' | 'FEEDBACK', string][])
                                    : []),
                                ...(hasFeedbackAccess
                                    ? ([
                                        ['FEEDBACK', unreadFeedbackCount > 0 ? `Feedback (${unreadFeedbackCount})` : 'Feedback'],
                                    ] as ['CATATAN' | 'DISKUSI' | 'FEEDBACK', string][])
                                    : []),
                            ]}
                            activeId={infoTab}
                            onSelect={setInfoTab}
                            isEditorial={isEditorial}
                        />
                        {infoTab === 'CATATAN' ? (
                            canAddNote && (
                                <button
                                    type="button"
                                    onClick={openAddNoteModal}
                                    title="Tambah Catatan"
                                    aria-label="Tambah Catatan"
                                    className={`hidden shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-xs transition active:scale-[0.99] sm:inline-flex ${isEditorial ? 'bg-[#121212] hover:bg-[#27272a]' : 'bg-[#204473] hover:bg-[#19365c]'
                                        }`}
                                >
                                    <Plus size={14} />
                                    <span>Tambah Catatan</span>
                                </button>
                            )
                        ) : (
                            <button
                                type="button"
                                onClick={() => void loadDiscussions()}
                                title="Muat ulang diskusi"
                                aria-label="Muat ulang diskusi"
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 shadow-2xs transition hover:bg-slate-50 active:scale-[0.98]"
                            >
                                <RotateCcw size={13} className={discussionsLoading ? 'animate-spin' : ''} />
                                <span className="hidden sm:inline">Muat Ulang</span>
                            </button>
                        )}
                    </div>

                    {infoTab === 'CATATAN' ? (
                        <div key="info-catatan" className="appbisa-enter space-y-4">
                            {/* Filter Bar Catatan (berada di bawah chip Tanya | Catatan agar posisi chip tetap stabil) */}
                            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${(availableSectors as DataRecord[]).length > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
                                    <div className="relative lg:col-span-2">
                                        <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                                        <input
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            placeholder={searchPlaceholder}
                                            className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 ${search.trim() ? 'border-emerald-400 bg-emerald-50/40 text-emerald-950' : 'border-slate-200'
                                                }`}
                                        />
                                    </div>

                                    {(availableSectors as DataRecord[]).length > 0 && (
                                        <FilterSelect
                                            ariaLabel="Filter Sektor"
                                            value={activeSector}
                                            onChange={setFilterSector}
                                            options={[
                                                { value: '', label: 'Semua Sektor' },
                                                ...(availableSectors as DataRecord[]).map((s) => ({
                                                    value: txt(s.SEKTOR_ID),
                                                    label: txt(s.NAMA_SEKTOR),
                                                })),
                                            ]}
                                            buttonClassName={`w-full rounded-xl border bg-white px-3 py-2.5 text-sm font-medium ${activeSector ? 'border-emerald-400 bg-emerald-50/40 text-emerald-900' : 'border-slate-200 text-slate-700'
                                                }`}
                                        />
                                    )}

                                    <FilterSelect
                                        ariaLabel="Filter Produk"
                                        value={activeProduct}
                                        onChange={setFilterProduct}
                                        disabled={availableProducts.length === 0}
                                        placeholder="Produk tidak tersedia"
                                        options={availableProducts.map((p) => ({ value: p.id, label: p.label }))}
                                        buttonClassName={`w-full rounded-xl border bg-white px-3 py-2.5 text-sm font-medium ${activeProduct && activeProduct !== defaultProductId
                                            ? 'border-emerald-400 bg-emerald-50/40 text-emerald-900'
                                            : 'border-slate-200 text-slate-700'
                                            }`}
                                    />
                                </div>
                            </section>

                            {(() => {
                                const q = search.trim().toLowerCase()
                                const activeSecName = activeSector ? sectorName(activeSector).toLowerCase() : ''
                                const visibleTransitions = regionTransitions.filter((rule) => {
                                    if (activeSecName && rule.sectors && rule.sectors.length > 0) {
                                        const matchSec = rule.sectors.some((s) => s.toLowerCase() === activeSecName)
                                        if (!matchSec) return false
                                    }
                                    if (!q) return true
                                    const hay = [
                                        're-rayon',
                                        rule.effective_month,
                                        rule.transition_end_month || '',
                                        ...(rule.sectors || []),
                                        ...(rule.outgoing_regions || []),
                                        ...(rule.incoming_regions || []),
                                        rule.note || '',
                                    ].join(' ').toLowerCase()
                                    return hay.includes(q)
                                })
                                if (visibleTransitions.length === 0) return null
                                return (
                                    <div className="grid grid-cols-1 gap-2.5">
                                        {visibleTransitions.map((rule) => (
                                            <div key={rule.id} className="rounded-2xl border border-[#204473]/20 bg-white px-4 py-3.5 shadow-sm">
                                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="rounded-full bg-[#204473]/10 px-2.5 py-1 text-[11px] font-semibold text-[#204473]">
                                                            Re-Rayon
                                                        </span>
                                                        <span className="text-sm font-bold text-slate-900">
                                                            {rule.sectors && rule.sectors.length > 0 ? rule.sectors.join(', ') : 'Semua Sektor'}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {rule.transition_end_month && (
                                                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                                                Sisa s.d. {fmtPeriod(rule.transition_end_month)}
                                                            </span>
                                                        )}
                                                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                                                            TMT: {fmtPeriod(rule.effective_month)}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50">
                                                    {(rule.outgoing_regions || []).length > 0 && (
                                                        <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                                                            <span className="min-w-[54px] font-bold text-slate-700">Keluar</span>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {(rule.outgoing_regions || []).map((reg) => (
                                                                    <span key={reg} className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                                                        {reg}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                    {(rule.incoming_regions || []).length > 0 && (
                                                        <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                                                            <span className="min-w-[54px] font-bold text-slate-700">Masuk</span>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {(rule.incoming_regions || []).map((reg) => (
                                                                    <span key={reg} className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                                                        {reg}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                                {rule.note && (
                                                    <p className="mt-2 text-xs leading-5 text-slate-500">
                                                        Catatan: {rule.note}
                                                    </p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )
                            })()}

                            <div className="grid grid-cols-1 gap-2.5">
                                {(() => {
                                    type RevEntry = {
                                        record: DataRecord
                                        periode: string
                                        delta: string
                                        isNeg: boolean
                                        fromTo: string
                                        note: string
                                        tmt: string
                                    }
                                    type RevGroup = {
                                        key: string
                                        sektorId: string
                                        produkId: string
                                        wilayahId: string
                                        tmt: string
                                        entries: RevEntry[]
                                    }
                                    const revGroups = new Map<string, RevGroup>()
                                    const renderItems: Array<{ type: 'rev'; group: RevGroup } | { type: 'normal'; record: DataRecord; idx: number }> = []

                                    visible.forEach((r, idx) => {
                                        const kat = txt(r.KATEGORI).toLowerCase()
                                        const infoText = txt(r.INFORMASI)
                                        const isRev = kat.includes('revisi') || kat.includes('re-alokasi') || kat.includes('realokasi')
                                        if (!isRev) {
                                            renderItems.push({ type: 'normal', record: r, idx })
                                            return
                                        }
                                        const tmtM = /TMT\s+([^),\n—.]+)/i.exec(infoText)
                                        const tmtVal = (tmtM ? tmtM[1].trim() : fmtPeriod(r.PERIODE)).trim()
                                        const diffM = /([+-]\s*[\d.,]+)\s*ton/i.exec(infoText)
                                        const rangeM = /dari\s+([\d.,]+)\s+menjadi\s+([\d.,]+)/i.exec(infoText)
                                        const extraM = /\s+—\s+(.+)$/.exec(infoText)
                                        const deltaStr = diffM ? `${diffM[1].replace(/\s+/g, '')} ton` : ''
                                        const entry: RevEntry = {
                                            record: r,
                                            periode: txt(r.PERIODE),
                                            delta: deltaStr,
                                            isNeg: deltaStr.startsWith('-'),
                                            fromTo: rangeM ? `${rangeM[1]} → ${rangeM[2]} ton` : '',
                                            note: extraM ? extraM[1].trim() : '',
                                            tmt: tmtVal,
                                        }
                                        const gKey = `${txt(r.SEKTOR_ID).toUpperCase()}|${txt(r.PRODUK_ID).toUpperCase()}|${txt(r.WILAYAH_ID).toUpperCase()}|${tmtVal.toLowerCase()}`
                                        const existingGroup = revGroups.get(gKey)
                                        if (existingGroup) {
                                            existingGroup.entries.push(entry)
                                        } else {
                                            const newGrp: RevGroup = {
                                                key: gKey,
                                                sektorId: txt(r.SEKTOR_ID),
                                                produkId: txt(r.PRODUK_ID),
                                                wilayahId: txt(r.WILAYAH_ID),
                                                tmt: tmtVal,
                                                entries: [entry],
                                            }
                                            revGroups.set(gKey, newGrp)
                                            renderItems.push({ type: 'rev', group: newGrp })
                                        }
                                    })

                                    return renderItems.map((item) => {
                                        if (item.type === 'rev') {
                                            const grp = item.group
                                            const sortedEntries = [...grp.entries].sort((a, b) => a.periode.localeCompare(b.periode))
                                            const uniqueNotes = [...new Set(sortedEntries.map((e) => e.note).filter(Boolean))]
                                            const showSharedNote = uniqueNotes.length === 1
                                            return (
                                                <div key={grp.key} className="rounded-2xl border border-amber-200/80 bg-white px-4 py-3.5 shadow-sm">
                                                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                                                                Re-Alokasi
                                                            </span>
                                                            <span className="text-sm font-bold text-slate-900">
                                                                {productName(grp.produkId)} {sectorName(grp.sektorId)} · {regionName(grp.wilayahId)}
                                                            </span>
                                                        </div>
                                                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                                                            TMT: {grp.tmt}
                                                        </span>
                                                    </div>
                                                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50">
                                                        {sortedEntries.map((ent, ei) => {
                                                            const recId = txt(ent.record.INFO_ID)
                                                            return (
                                                                <div key={recId || ei} className="px-3 py-2">
                                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                                        <div className="flex flex-wrap items-center gap-2.5">
                                                                            <span className="min-w-[68px] text-xs font-bold text-slate-800">
                                                                                {fmtPeriod(ent.periode)}
                                                                            </span>
                                                                            {ent.delta ? (
                                                                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${ent.isNeg ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                                                                    {ent.delta}
                                                                                </span>
                                                                            ) : null}
                                                                            {ent.fromTo ? (
                                                                                <span className="text-xs text-slate-500">
                                                                                    {ent.fromTo}
                                                                                </span>
                                                                            ) : (
                                                                                <span className="text-xs text-slate-600">
                                                                                    {txt(ent.record.INFORMASI)}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        {isAdminOrSuper && Boolean(recId) && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setDeleteInfoTarget(ent.record)}
                                                                                disabled={deletingInfoId === recId}
                                                                                title={`Hapus revisi ${fmtPeriod(ent.periode)}`}
                                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                                                                            >
                                                                                {deletingInfoId === recId ? (
                                                                                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                                                                ) : (
                                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                                )}
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                    {!showSharedNote && ent.note && (
                                                                        <p className="mt-1 text-[11px] text-slate-500">
                                                                            {ent.note}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                    {showSharedNote && (
                                                        <p className="mt-2 text-xs leading-5 text-slate-500">
                                                            Catatan: {uniqueNotes[0]}
                                                        </p>
                                                    )}
                                                </div>
                                            )
                                        }

                                        const r = item.record
                                        return (
                                            <div key={txt(r.INFO_ID) || item.idx} className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
                                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                    <span className="rounded-full bg-[#25A6D9]/15 px-2.5 py-1 text-[11px] font-semibold text-[#204473]">
                                                        {txt(r.KATEGORI) || 'Kebijakan'}
                                                    </span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-medium text-slate-400">{fmtPeriod(r.PERIODE)}</span>
                                                        {isAdminOrSuper && Boolean(txt(r.INFO_ID)) && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeleteInfoTarget(r)}
                                                                disabled={deletingInfoId === txt(r.INFO_ID)}
                                                                title="Hapus catatan"
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                                                            >
                                                                {deletingInfoId === txt(r.INFO_ID) ? (
                                                                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                                                ) : (
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                )}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                                <p className="text-sm leading-5 text-slate-700">{txt(r.INFORMASI)}</p>
                                                <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                                                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5">
                                                        Sektor: <strong>{sectorName(r.SEKTOR_ID)}</strong>
                                                    </span>
                                                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5">
                                                        Produk: <strong>{productName(r.PRODUK_ID)}</strong>
                                                    </span>
                                                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5">
                                                        Wilayah: <strong>{regionName(r.WILAYAH_ID)}</strong>
                                                    </span>
                                                </div>
                                            </div>
                                        )
                                    })
                                })()}
                                {visible.length === 0 && (
                                    <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
                                        Belum ada catatan Informasi yang sesuai filter.
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (() => {
                        const isFeedbackTab = infoTab === 'FEEDBACK'
                        const scopedDiscussions = discussions.filter((d) =>
                            isFeedbackTab ? d.channel === 'FEEDBACK' : (d.channel || 'DISKUSI') !== 'FEEDBACK',
                        )
                        const mainPosts = scopedDiscussions.filter((d) => !d.parent_id)
                        const repliesByParent = new Map<number, AdminDiscussionItem[]>()
                        scopedDiscussions
                            .filter((d) => Boolean(d.parent_id))
                            .slice()
                            .sort((a, b) => a.id - b.id)
                            .forEach((rep) => {
                                const pid = Number(rep.parent_id)
                                const list = repliesByParent.get(pid) || []
                                list.push(rep)
                                repliesByParent.set(pid, list)
                            })
                        const isAdminUser = userRole === 'ADMIN' || isSuperAdmin
                        const canPostHere = isFeedbackTab ? hasFeedbackAccess : (isAdminUser && canViewDiskusi)

                        return (
                            <div key={isFeedbackTab ? 'info-feedback' : 'info-diskusi'} className="appbisa-enter space-y-3">
                                {canPostHere && (
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault()
                                            void handleSendDiscussion(null)
                                        }}
                                        className="hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:block"
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#204473] text-xs font-bold text-white">
                                                {(userUsername || 'A').slice(0, 2).toUpperCase()}
                                            </div>
                                            <div className="min-w-0 flex-1 space-y-2">
                                                {requiresSenderName && isFeedbackTab && (
                                                    <input
                                                        type="text"
                                                        required
                                                        maxLength={60}
                                                        value={feedbackSenderName}
                                                        onChange={(e) => setFeedbackSenderName(e.target.value)}
                                                        placeholder="Nama Anda (wajib diisi, mis. Budi — IT Hero)"
                                                        className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white sm:max-w-xs"
                                                    />
                                                )}
                                                <textarea
                                                    ref={discussionInlineRef}
                                                    rows={2}
                                                    maxLength={1000}
                                                    value={discussionInput}
                                                    onChange={(e) => setDiscussionInput(e.target.value)}
                                                    placeholder={
                                                        isFeedbackTab
                                                            ? 'Tulis masukan, laporan kendala, atau feedback aplikasi...'
                                                            : 'Apa yang ingin didiskusikan atau diingatkan?'
                                                    }
                                                    className="min-h-[48px] max-h-[260px] w-full resize-none overflow-y-auto border-0 bg-transparent py-1.5 text-sm leading-relaxed text-slate-800 outline-none transition-[height] duration-150 ease-out placeholder:text-slate-400"
                                                />
                                                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2.5">
                                                    <span className="text-[11px] text-slate-400">
                                                        {discussionInput.length}/1000 · {isFeedbackTab ? 'Terlihat oleh tim Feedback & Admin' : 'Terlihat oleh seluruh Admin'} · <span className="hidden sm:inline">*tebal* _miring_ ~coret~ - bullet</span>
                                                    </span>
                                                    <button
                                                        type="submit"
                                                        disabled={
                                                            !discussionInput.trim() ||
                                                            discussionSending ||
                                                            (requiresSenderName && feedbackSenderName.trim().length < 2)
                                                        }
                                                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-white shadow-xs transition active:scale-[0.98] disabled:opacity-45 ${isEditorial ? 'bg-[#121212] hover:bg-[#27272a]' : 'bg-[#204473] hover:bg-[#19365c]'
                                                            }`}
                                                    >
                                                        {discussionSending && <LoaderCircle size={13} className="animate-spin" />}
                                                        <span>Posting</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </form>
                                )}

                                {discussionsLoading && mainPosts.length === 0 ? (
                                    <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-400">
                                        <LoaderCircle size={16} className="animate-spin" />
                                        Memuat diskusi admin...
                                    </div>
                                ) : mainPosts.length === 0 ? (
                                    <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
                                        Belum ada obrolan atau pengingat laporan.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {mainPosts.map((post) => {
                                            const replies = repliesByParent.get(post.id) || []
                                            const canDeletePost =
                                                isSuperAdmin ||
                                                (userRole === 'ADMIN' &&
                                                    post.author_username.toLowerCase() === (userUsername || '').toLowerCase())
                                            return (
                                                <article
                                                    key={post.id}
                                                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300/80 sm:p-5"
                                                >
                                                    {(() => {
                                                        const resolveEmblem = (r?: string, u?: string) => {
                                                            const uname = String(u || '').toLowerCase()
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
                                                            if (r === 'SUPER_ADMIN' || uname === 'admin') {
                                                                return {
                                                                    label: 'Owner',
                                                                    badgeCls: 'border border-amber-200/80 bg-amber-50 text-amber-800',
                                                                    avatarCls: 'bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-200/80',
                                                                }
                                                            }
                                                            if (r === 'ADMIN' && execSet.has(uname)) {
                                                                return {
                                                                    label: 'Executive',
                                                                    badgeCls: 'border border-indigo-200/80 bg-indigo-50 text-indigo-700',
                                                                    avatarCls: 'bg-indigo-100 text-indigo-700 ring-1 ring-inset ring-indigo-200/80',
                                                                }
                                                            }
                                                            if (r === 'ADMIN') {
                                                                return {
                                                                    label: 'Editor',
                                                                    badgeCls: 'border border-sky-200/80 bg-sky-50 text-sky-700',
                                                                    avatarCls: 'bg-sky-100 text-sky-700 ring-1 ring-inset ring-sky-200/80',
                                                                }
                                                            }
                                                            return {
                                                                label: 'Viewer',
                                                                badgeCls: 'border border-slate-200/80 bg-slate-100 text-slate-600',
                                                                avatarCls: 'bg-slate-200 text-slate-600 ring-1 ring-inset ring-slate-300/70',
                                                            }
                                                        }
                                                        const postEmblem = resolveEmblem(post.author_role, post.author_username)
                                                        return (
                                                            <div className="flex items-start gap-3">
                                                                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${postEmblem.avatarCls}`}>
                                                                    {(post.author_name || post.author_username || 'A')
                                                                        .trim()
                                                                        .split(/\s+/)
                                                                        .slice(0, 2)
                                                                        .map((w) => w[0]?.toUpperCase() || '')
                                                                        .join('') || 'U'}
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                                        <span className="text-sm font-bold text-slate-900">
                                                                            {post.author_name || post.author_username}
                                                                        </span>
                                                                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${postEmblem.badgeCls}`}>
                                                                            {postEmblem.label}
                                                                        </span>
                                                                        <span className="text-xs text-slate-400">
                                                                            · {fmtRelativeTime(post.created_at)}
                                                                        </span>
                                                                    </div>

                                                                    <div className="mt-2 space-y-0.5 text-sm leading-relaxed text-slate-700">
                                                                        {renderRichText(post.message)}
                                                                    </div>

                                                                    <div className="mt-3 flex flex-wrap items-center gap-3.5 text-xs text-slate-500">
                                                                        {canPostHere && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setReplyToId((cur) => (cur === post.id ? null : post.id))
                                                                                    setReplyInput('')
                                                                                }}
                                                                                className="inline-flex items-center gap-1 font-semibold hover:text-[#204473]"
                                                                            >
                                                                                <MessageSquare size={13} />
                                                                                <span>Balas{replies.length > 0 ? ` (${replies.length})` : ''}</span>
                                                                            </button>
                                                                        )}
                                                                        {canDeletePost && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => void handleDeleteDiscussion(post.id)}
                                                                                className="inline-flex items-center gap-1 font-semibold text-rose-500 hover:text-rose-700"
                                                                            >
                                                                                <Trash2 size={13} />
                                                                                <span>Hapus</span>
                                                                            </button>
                                                                        )}
                                                                    </div>

                                                                    {replies.length > 0 && (
                                                                        <div className="mt-3 space-y-2.5 border-l-2 border-slate-200 pl-3.5">
                                                                            {replies.map((rep) => {
                                                                                const canDelRep =
                                                                                    isSuperAdmin ||
                                                                                    (userRole === 'ADMIN' &&
                                                                                        rep.author_username.toLowerCase() ===
                                                                                        (userUsername || '').toLowerCase())
                                                                                const repEmblem = resolveEmblem(rep.author_role, rep.author_username)
                                                                                return (
                                                                                    <div key={rep.id} className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                                                                                        <div className="flex items-center justify-between gap-2">
                                                                                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                                                                                <span className="font-bold text-slate-800">
                                                                                                    {rep.author_name || rep.author_username}
                                                                                                </span>
                                                                                                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${repEmblem.badgeCls}`}>
                                                                                                    {repEmblem.label}
                                                                                                </span>
                                                                                                <span className="text-[11px] text-slate-400">
                                                                                                    · {fmtRelativeTime(rep.created_at)}
                                                                                                </span>
                                                                                            </div>
                                                                                            {canDelRep && (
                                                                                                <button
                                                                                                    type="button"
                                                                                                    onClick={() => void handleDeleteDiscussion(rep.id)}
                                                                                                    className="text-[11px] font-semibold text-rose-500 hover:text-rose-700"
                                                                                                >
                                                                                                    Hapus
                                                                                                </button>
                                                                                            )}
                                                                                        </div>
                                                                                        <div className="mt-1 space-y-0.5 text-xs leading-relaxed text-slate-700">
                                                                                            {renderRichText(rep.message)}
                                                                                        </div>
                                                                                    </div>
                                                                                )
                                                                            })}
                                                                        </div>
                                                                    )}

                                                                    {canPostHere && replyToId === post.id && (
                                                                        <div className="mt-3 space-y-2 border-l-2 border-[#25A6D9]/50 pl-3.5">
                                                                            {requiresSenderName && isFeedbackTab && (
                                                                                <input
                                                                                    type="text"
                                                                                    required
                                                                                    maxLength={60}
                                                                                    value={feedbackSenderName}
                                                                                    onChange={(e) => setFeedbackSenderName(e.target.value)}
                                                                                    placeholder="Nama Anda (wajib diisi, min. 2 karakter)"
                                                                                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white sm:max-w-xs"
                                                                                />
                                                                            )}
                                                                            <div className="flex items-center gap-2">
                                                                                <input
                                                                                    type="text"
                                                                                    value={replyInput}
                                                                                    onChange={(e) => setReplyInput(e.target.value)}
                                                                                    onKeyDown={(e) => {
                                                                                        if (e.key === 'Enter' && !e.shiftKey) {
                                                                                            e.preventDefault()
                                                                                            void handleSendDiscussion(post.id)
                                                                                        }
                                                                                    }}
                                                                                    placeholder="Tulis balasan..."
                                                                                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#25A6D9]"
                                                                                />
                                                                                <button
                                                                                    type="button"
                                                                                    disabled={
                                                                                        !replyInput.trim() ||
                                                                                        discussionSending ||
                                                                                        (requiresSenderName && feedbackSenderName.trim().length < 2)
                                                                                    }
                                                                                    onClick={() => void handleSendDiscussion(post.id)}
                                                                                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#204473] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#19365c] disabled:opacity-45"
                                                                                >
                                                                                    <Send size={12} />
                                                                                    <span>Balas</span>
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )
                                                    })()}
                                                </article>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        )
                    })()}
                </div>
            ) : (
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">Rincian Data {modul}</h2>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    {modul === 'Stok' ? (
                                        <>
                                            <span>{stockMatrix.rows.length} wilayah</span>
                                            <span>·</span>
                                            <span>
                                                {stockTab === 'AKTUAL'
                                                    ? 'Aktual'
                                                    : stockTab === 'SAFETY'
                                                        ? 'Safety'
                                                        : 'Kecukupan'}
                                                :{' '}
                                                <strong className="text-[#204473]">
                                                    {stockTab === 'RASIO'
                                                        ? `${fmt(stockMatrix.grandPct, 1)}%`
                                                        : `${fmt(stockTab === 'AKTUAL' ? stockMatrix.grandAktual : stockMatrix.grandSafety, 0)} ton`}
                                                </strong>
                                            </span>
                                            {canInlineEdit && (
                                                <>
                                                    <span className="hidden sm:inline">·</span>
                                                    <span className="hidden text-[#25A6D9] sm:inline">Klik angka untuk edit</span>
                                                </>
                                            )}
                                        </>
                                    ) : modul === 'Penjualan' ? (
                                        <>
                                            <span>{salesMatrix.rows.length} wilayah</span>
                                            <span>·</span>
                                            <span>
                                                {salesTab === 'REALISASI'
                                                    ? 'Realisasi'
                                                    : salesTab === 'ALOKASI'
                                                        ? targetLabel
                                                        : 'Capaian'}
                                                :{' '}
                                                <strong className="text-[#204473]">
                                                    {salesTab === 'CAPAIAN'
                                                        ? `${fmt(salesMatrix.grandPct, 1)}%`
                                                        : `${fmt(salesTab === 'REALISASI' ? salesMatrix.grandRealisasi : salesMatrix.grandAlokasi, 0)} ton`}
                                                </strong>
                                            </span>
                                            {canInlineEdit && (
                                                <>
                                                    <span className="hidden sm:inline">·</span>
                                                    <span className="hidden text-[#25A6D9] sm:inline">Klik angka untuk edit</span>
                                                </>
                                            )}
                                        </>
                                    ) : modul === 'Distribusi' ? (
                                        <>
                                            <span>{distMatrix.rows.length} wilayah</span>
                                            <span>·</span>
                                            <span>
                                                {distTab === 'TRUK'
                                                    ? 'Via Truk'
                                                    : distTab === 'KAPAL'
                                                        ? 'Via Kapal'
                                                        : distTab === 'INBAG'
                                                            ? 'Inbag'
                                                            : distTab === 'CURAH'
                                                                ? 'Curah'
                                                                : 'Total'}:{' '}
                                                <strong className="text-[#204473]">
                                                    {fmt(
                                                        distTab === 'TRUK'
                                                            ? distMatrix.grandTruk
                                                            : distTab === 'KAPAL'
                                                                ? distMatrix.grandKapal
                                                                : distTab === 'INBAG'
                                                                    ? distMatrix.grandInbag
                                                                    : distTab === 'CURAH'
                                                                        ? distMatrix.grandCurah
                                                                        : distMatrix.grandAll,
                                                        0,
                                                    )}{' '}
                                                    ton
                                                </strong>
                                            </span>
                                            {canInlineEdit && (
                                                <>
                                                    <span className="hidden sm:inline">·</span>
                                                    <span className="hidden text-[#25A6D9] sm:inline">Klik angka untuk edit</span>
                                                </>
                                            )}
                                        </>
                                    ) : modul === 'Lini 1' ? (
                                        <>
                                            <span>{lini1Matrix.rows.length} komponen</span>
                                            <span>·</span>
                                            <span>
                                                Produksi: <strong className="text-[#204473]">{fmt(lini1Matrix.totalProduksi, 0)} ton</strong>
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <span>{hargaMatrix.rows.length} pasar</span>
                                            <span>·</span>
                                            <span>
                                                Rata-rata: <strong className="text-[#204473]">${fmt(hargaMatrix.grandAvg, 1)}/t</strong>
                                            </span>
                                        </>
                                    )}
                                </div>
                            </div>

                            <button
                                type="button"
                                aria-label="Export Excel"
                                title="Export Excel (.xlsx)"
                                onClick={handleExportExcel}
                                disabled={modul === 'Penjualan' ? salesMatrix.rows.length === 0 : modul === 'Stok' ? stockMatrix.rows.length === 0 : modul === 'Distribusi' ? distMatrix.rows.length === 0 : modul === 'Lini 1' ? lini1Matrix.totalProduksi === 0 && lini1Matrix.grandPengeluaran === 0 : hargaMatrix.rows.length === 0}
                                className={`inline-flex shrink-0 items-center justify-center border p-2 transition disabled:opacity-40 sm:hidden ${isEditorial
                                    ? 'rounded-full border-black/[0.1] bg-[#fcfcfb] text-[#121212] hover:bg-[#e4e4e1]'
                                    : 'rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                            >
                                <Download size={15} />
                            </button>
                        </div>

                        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                            {modul === 'Stok' && stockMatrix.hasSafety && (
                                <SlidingTabPill
                                    items={[
                                        ['AKTUAL', 'Aktual'],
                                        ['SAFETY', 'Safety'],
                                        ['RASIO', '%'],
                                    ]}
                                    activeId={stockTab}
                                    onSelect={setStockTab}
                                    isEditorial={isEditorial}
                                />
                            )}

                            {modul === 'Penjualan' && (
                                <SlidingTabPill
                                    items={[
                                        ['REALISASI', 'Realisasi'],
                                        ['ALOKASI', targetLabel],
                                        ['CAPAIAN', '%'],
                                    ]}
                                    activeId={salesTab}
                                    onSelect={setSalesTab}
                                    isEditorial={isEditorial}
                                />
                            )}

                            {modul === 'Distribusi' && (
                                <SlidingTabPill
                                    items={[
                                        ['ALL', 'Semua'],
                                        ['TRUK', 'Truk'],
                                        ['KAPAL', 'Kapal'],
                                        ['INBAG', 'Inbag'],
                                        ['CURAH', 'Curah'],
                                    ]}
                                    activeId={distTab}
                                    onSelect={setDistTab}
                                    isEditorial={isEditorial}
                                />
                            )}

                            {modul === 'Lini 1' && (
                                <SlidingTabPill
                                    items={[
                                        ['TONASE', 'Tonase'],
                                        ['PCT', '% Produksi'],
                                    ]}
                                    activeId={lini1Tab}
                                    onSelect={setLini1Tab}
                                    isEditorial={isEditorial}
                                />
                            )}

                            {modul === 'Harga Global' && (
                                <SlidingTabPill
                                    items={[
                                        ['HARGA', 'Harga ($/t)'],
                                        ['MOM', 'MoM'],
                                    ]}
                                    activeId={hargaTab}
                                    onSelect={setHargaTab}
                                    isEditorial={isEditorial}
                                />
                            )}

                            <button
                                type="button"
                                aria-label="Export Excel"
                                title="Export Excel (.xlsx)"
                                onClick={handleExportExcel}
                                disabled={modul === 'Penjualan' ? salesMatrix.rows.length === 0 : modul === 'Stok' ? stockMatrix.rows.length === 0 : modul === 'Distribusi' ? distMatrix.rows.length === 0 : modul === 'Lini 1' ? lini1Matrix.totalProduksi === 0 && lini1Matrix.grandPengeluaran === 0 : hargaMatrix.rows.length === 0}
                                className={`hidden cursor-pointer items-center gap-1.5 border px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 sm:inline-flex ${isEditorial
                                    ? 'rounded-full border-black/[0.1] bg-[#fcfcfb] text-[#121212] hover:bg-[#e4e4e1]'
                                    : 'rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                    }`}
                            >
                                <Download size={14} />
                                <span>Export Excel</span>
                            </button>
                        </div>
                    </div>

                    {modul === 'Stok' ? (
                        <>
                            {/* TAMPILAN MOBILE STOK: KARTU TAP-TO-EXPAND */}
                            <div className="space-y-2.5 p-3 md:hidden">
                                {stockMatrix.rows.length === 0 ? (
                                    <div className="px-4 py-10 text-center text-sm text-slate-400">
                                        <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                        Tidak ada data stok yang cocok.
                                    </div>
                                ) : (
                                    <>
                                        <div className="rounded-2xl bg-gradient-to-r from-[#204473] to-[#1a375e] p-4 text-white shadow-sm">
                                            <button
                                                type="button"
                                                onClick={() => toggleCard('__STOK_TOTAL__')}
                                                className="flex w-full items-center justify-between gap-3 text-left"
                                            >
                                                <div>
                                                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#7dd3fc]">
                                                        TOTAL
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-sky-100/80">
                                                        Tap untuk rincian
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2.5">
                                                    <div className="text-right">
                                                        <div className="text-lg font-bold tabular-nums">
                                                            {stockTab === 'RASIO'
                                                                ? `${fmt(stockMatrix.grandPct, 1)}%`
                                                                : fmt(stockTab === 'AKTUAL' ? stockMatrix.grandAktual : stockMatrix.grandSafety, 0)}
                                                            {stockTab !== 'RASIO' && <span className="ml-1 text-xs font-medium text-[#7dd3fc]">ton</span>}
                                                        </div>

                                                    </div>
                                                    <ChevronDown
                                                        size={16}
                                                        className={`text-[#7dd3fc] transition-transform ${expandedCards['__STOK_TOTAL__'] ? 'rotate-180' : ''
                                                            }`}
                                                    />
                                                </div>
                                            </button>

                                            {expandedCards['__STOK_TOTAL__'] && (
                                                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/15 pt-3">
                                                    {MONTHS_UPPER.map((m, idx) => (
                                                        <div key={m} className="rounded-xl bg-white/15 px-2.5 py-2 text-center">
                                                            <div className="text-[10px] font-semibold text-[#7dd3fc]">{m}</div>
                                                            <div className="mt-0.5 text-xs font-bold tabular-nums text-white">
                                                                {stockTab === 'AKTUAL'
                                                                    ? stockMatrix.totalsAktual[idx] > 0 ? fmt(stockMatrix.totalsAktual[idx], 0) : '-'
                                                                    : stockTab === 'SAFETY'
                                                                        ? stockMatrix.totalsSafety[idx] > 0 ? fmt(stockMatrix.totalsSafety[idx], 0) : '-'
                                                                        : stockMatrix.totalsSafety[idx] > 0 ? `${fmt((stockMatrix.totalsAktual[idx] / stockMatrix.totalsSafety[idx]) * 100, 0)}%` : '-'}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {stockMatrix.rows.map((row, rIdx) => {
                                            const isOpen = Boolean(expandedCards[`stok_${row.label}`])
                                            return (
                                                <div
                                                    key={row.label}
                                                    className={`rounded-2xl border p-4 transition ${isOpen ? 'border-[#25A6D9]/40 bg-[#25A6D9]/5 shadow-xs' : 'border-slate-200/80 bg-white'
                                                        }`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleCard(`stok_${row.label}`)}
                                                        className="flex w-full items-center justify-between gap-3 text-left"
                                                    >
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-2">
                                                                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[10px] font-bold tabular-nums text-slate-500">
                                                                    {rIdx + 1}
                                                                </span>
                                                                <span className="truncate text-sm font-bold text-slate-800">{row.label}</span>
                                                            </div>
                                                            {row.lastSafety > 0 && (
                                                                <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${getCapaianTone(row.pct)}`}>
                                                                    vs Safety {fmt(row.pct, 0)}%
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <div className="text-right">
                                                                <div className="text-sm font-bold tabular-nums text-slate-900">
                                                                    {stockTab === 'RASIO'
                                                                        ? row.lastSafety > 0 ? `${fmt(row.pct, 1)}%` : '-'
                                                                        : fmt(stockTab === 'AKTUAL' ? row.lastAktual : row.lastSafety, 0)}
                                                                </div>
                                                                {stockTab !== 'RASIO' && <div className="text-[10px] text-slate-400">ton</div>}
                                                            </div>
                                                            <ChevronDown
                                                                size={16}
                                                                className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-[#204473]' : ''
                                                                    }`}
                                                            />
                                                        </div>
                                                    </button>

                                                    {isOpen && (
                                                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                                                            {MONTHS_UPPER.map((m, idx) => (
                                                                <button
                                                                    key={m}
                                                                    type="button"
                                                                    disabled={!canInlineEdit}
                                                                    onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                        openCellEdit(
                                                                            row,
                                                                            idx,
                                                                            stockTab === 'AKTUAL' ? row.aktual[idx] : row.safety[idx],
                                                                            stockTab === 'AKTUAL' ? row.aktualIds[idx] : row.safetyIds[idx],
                                                                            e.currentTarget,
                                                                        )
                                                                    }
                                                                    className={`rounded-xl border border-slate-100 bg-white px-2.5 py-2 text-center transition ${canInlineEdit
                                                                        ? 'cursor-pointer hover:border-[#25A6D9] hover:bg-[#25A6D9]/10 active:scale-95'
                                                                        : 'cursor-default'
                                                                        }`}
                                                                >
                                                                    <div className="text-[10px] font-semibold text-slate-400">{m}</div>
                                                                    <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-800">
                                                                        {stockTab === 'AKTUAL'
                                                                            ? row.aktual[idx] > 0 ? fmt(row.aktual[idx], 0) : '-'
                                                                            : stockTab === 'SAFETY'
                                                                                ? row.safety[idx] > 0 ? fmt(row.safety[idx], 0) : '-'
                                                                                : row.safety[idx] > 0 ? `${fmt((row.aktual[idx] / row.safety[idx]) * 100, 0)}%` : '-'}
                                                                    </div>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </>
                                )}
                            </div>

                            {/* TAMPILAN DESKTOP STOK: MATRIKS 14 KOLOM (PROVINSI x JAN..DES + AKHIR) */}
                            <div className="hidden overflow-x-auto md:block">
                                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                                    <thead className="border-b border-slate-200 bg-slate-50/90 text-[10px] uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="appbisa-sticky-col sticky left-0 z-10 bg-slate-50 px-4 py-3.5 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.08)]">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('LABEL')}
                                                    className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'LABEL' ? 'text-[#204473]' : 'text-slate-600'
                                                        }`}
                                                >
                                                    <span>Provinsi</span>
                                                    {matrixSortKey === 'LABEL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                            {MONTHS_UPPER.map((m) => (
                                                <th key={m} className="px-2.5 py-3.5 text-right font-bold text-slate-500">
                                                    {m}
                                                </th>
                                            ))}
                                            <th className="border-l border-slate-200/80 bg-[#204473]/5 px-4 py-3.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('TOTAL')}
                                                    className={`ml-auto inline-flex items-center justify-end gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'TOTAL' ? 'text-[#204473]' : 'text-slate-700'
                                                        }`}
                                                >
                                                    <span>Akhir</span>
                                                    {matrixSortKey === 'TOTAL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {stockMatrix.rows.map((row, rIdx) => (
                                            <tr key={row.label} className="even:bg-[#F2F2F2]/60 hover:bg-[#25A6D9]/10">
                                                <td className="appbisa-sticky-col sticky left-0 z-10 bg-white px-4 py-3 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.06)]">
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold tabular-nums text-slate-500">
                                                            {rIdx + 1}
                                                        </span>
                                                        <span className="font-semibold text-slate-800">{row.label}</span>
                                                    </div>
                                                </td>
                                                {MONTHS_UPPER.map((m, idx) => {
                                                    const val =
                                                        stockTab === 'AKTUAL'
                                                            ? row.aktual[idx]
                                                            : stockTab === 'SAFETY'
                                                                ? row.safety[idx]
                                                                : row.safety[idx] > 0 ? (row.aktual[idx] / row.safety[idx]) * 100 : 0
                                                    const isEmpty = stockTab === 'RASIO' ? row.safety[idx] === 0 : val === 0
                                                    return (
                                                        <td
                                                            key={m}
                                                            onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                canInlineEdit &&
                                                                openCellEdit(
                                                                    row,
                                                                    idx,
                                                                    stockTab === 'AKTUAL' ? row.aktual[idx] : row.safety[idx],
                                                                    stockTab === 'AKTUAL' ? row.aktualIds[idx] : row.safetyIds[idx],
                                                                    e.currentTarget,
                                                                )
                                                            }
                                                            title={canInlineEdit ? `Edit ${row.label} (${m} ${activeYear})` : undefined}
                                                            className={`px-2.5 py-3 text-right tabular-nums ${isEmpty ? 'text-slate-300' : 'font-medium text-slate-700'
                                                                } ${canInlineEdit
                                                                    ? 'cursor-pointer hover:bg-[#25A6D9]/20 hover:text-[#204473]'
                                                                    : ''
                                                                }`}
                                                        >
                                                            {isEmpty ? '-' : stockTab === 'RASIO' ? `${fmt(val, 0)}%` : fmt(val, 0)}
                                                        </td>
                                                    )
                                                })}
                                                <td className="border-l border-slate-200/70 bg-[#204473]/[0.03] px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                                                    {stockTab === 'RASIO' && row.lastSafety > 0 ? (
                                                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getCapaianTone(row.pct)}`}>
                                                            {fmt(row.pct, 1)}%
                                                        </span>
                                                    ) : stockTab === 'RASIO' ? (
                                                        '-'
                                                    ) : (
                                                        fmt(stockTab === 'AKTUAL' ? row.lastAktual : row.lastSafety, 0)
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {stockMatrix.rows.length === 0 && (
                                            <tr>
                                                <td colSpan={14} className="px-4 py-10 text-center text-sm text-slate-400">
                                                    <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                                    Tidak ada data stok yang cocok.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                    {stockMatrix.rows.length > 0 && (
                                        <tfoot>
                                            <tr className="border-t border-slate-200 bg-slate-100/90 font-bold text-slate-900">
                                                <td className="px-4 py-3.5 text-[11px] uppercase tracking-wider text-slate-700">
                                                    Total Nasional
                                                </td>
                                                {MONTHS_UPPER.map((m, idx) => {
                                                    const val =
                                                        stockTab === 'AKTUAL'
                                                            ? stockMatrix.totalsAktual[idx]
                                                            : stockTab === 'SAFETY'
                                                                ? stockMatrix.totalsSafety[idx]
                                                                : stockMatrix.totalsSafety[idx] > 0
                                                                    ? (stockMatrix.totalsAktual[idx] / stockMatrix.totalsSafety[idx]) * 100
                                                                    : 0
                                                    const isEmpty = stockTab === 'RASIO' ? stockMatrix.totalsSafety[idx] === 0 : val === 0
                                                    return (
                                                        <td key={m} className="px-2.5 py-3.5 text-right tabular-nums text-slate-800">
                                                            {isEmpty ? '-' : stockTab === 'RASIO' ? `${fmt(val, 0)}%` : fmt(val, 0)}
                                                        </td>
                                                    )
                                                })}
                                                <td className="border-l border-[#204473] bg-[#204473] px-4 py-3.5 text-right tabular-nums text-white">
                                                    {stockTab === 'RASIO'
                                                        ? stockMatrix.grandSafety > 0 ? `${fmt(stockMatrix.grandPct, 1)}%` : '-'
                                                        : fmt(stockTab === 'AKTUAL' ? stockMatrix.grandAktual : stockMatrix.grandSafety, 0)}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </>
                    ) : modul === 'Penjualan' ? (
                        <>
                            {/* TAMPILAN MOBILE: KARTU TAP-TO-EXPAND (TANPA GESER SAMPING) */}
                            <div className="space-y-2.5 p-3 md:hidden">
                                {salesMatrix.rows.length === 0 ? (
                                    <div className="px-4 py-10 text-center text-sm text-slate-400">
                                        <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                        Tidak ada data yang cocok.
                                    </div>
                                ) : (
                                    <>
                                        {/* Kartu Ringkasan TOTAL di paling atas */}
                                        <div className="rounded-2xl bg-gradient-to-r from-[#204473] to-[#1a375e] p-4 text-white shadow-sm">
                                            <button
                                                type="button"
                                                onClick={() => toggleCard('__TOTAL__')}
                                                className="flex w-full items-center justify-between gap-3 text-left"
                                            >
                                                <div>
                                                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#7dd3fc]">
                                                        TOTAL
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-sky-100/80">
                                                        Tap untuk rincian
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2.5">
                                                    <div className="text-right">
                                                        <div className="text-lg font-bold tabular-nums">
                                                            {renderMatrixTotal(
                                                                salesMatrix.grandRealisasi,
                                                                salesMatrix.grandAlokasi,
                                                                salesMatrix.grandPct,
                                                            )}
                                                            {salesTab !== 'CAPAIAN' && <span className="ml-1 text-xs font-medium text-[#7dd3fc]">ton</span>}
                                                        </div>

                                                    </div>
                                                    <ChevronDown
                                                        size={16}
                                                        className={`text-[#7dd3fc] transition-transform ${expandedCards['__TOTAL__'] ? 'rotate-180' : ''
                                                            }`}
                                                    />
                                                </div>
                                            </button>

                                            {expandedCards['__TOTAL__'] && (
                                                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/15 pt-3">
                                                    {MONTHS_UPPER.map((m, idx) => (
                                                        <div key={m} className="rounded-xl bg-white/15 px-2.5 py-2 text-center">
                                                            <div className="text-[10px] font-semibold text-[#7dd3fc]">{m}</div>
                                                            <div className="mt-0.5 text-xs font-bold tabular-nums text-white">
                                                                {renderMatrixCell(
                                                                    salesMatrix.totalsRealisasi[idx],
                                                                    salesMatrix.totalsAlokasi[idx],
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Daftar Kartu per Provinsi */}
                                        {salesMatrix.rows.map((row, rIdx) => {
                                            const isOpen = Boolean(expandedCards[row.label])
                                            const barWidth = Math.min(100, Math.max(0, row.pct))
                                            return (
                                                <div
                                                    key={row.label}
                                                    className={`rounded-2xl border p-4 transition ${isOpen ? 'border-emerald-200 bg-emerald-50/20 shadow-xs' : 'border-slate-200/80 bg-white'
                                                        }`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleCard(row.label)}
                                                        className="flex w-full items-center justify-between gap-3 text-left"
                                                    >
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center gap-2">
                                                                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[10px] font-bold tabular-nums text-slate-500">
                                                                    {rIdx + 1}
                                                                </span>
                                                                <span className="truncate text-sm font-bold text-slate-800">
                                                                    {row.label}
                                                                </span>
                                                            </div>
                                                            {row.totalAlokasi > 0 && (
                                                                <div className="mt-2 flex items-center gap-2">
                                                                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                                                                        <div
                                                                            className={`h-full rounded-full ${row.pct >= 85
                                                                                ? 'bg-[#55A63F]'
                                                                                : row.pct >= 60
                                                                                    ? 'bg-[#F2A341]'
                                                                                    : 'bg-rose-500'
                                                                                }`}
                                                                            style={{ width: `${barWidth}%` }}
                                                                        />
                                                                    </div>
                                                                    <span
                                                                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getCapaianTone(
                                                                            row.pct,
                                                                        )}`}
                                                                    >
                                                                        {fmt(row.pct, 0)}%
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <div className="text-right">
                                                                <div className="text-sm font-bold tabular-nums text-slate-900">
                                                                    {renderMatrixTotal(row.totalRealisasi, row.totalAlokasi, row.pct)}
                                                                </div>
                                                                {salesTab !== 'CAPAIAN' && (
                                                                    <div className="text-[10px] text-slate-400">ton</div>
                                                                )}
                                                            </div>
                                                            <ChevronDown
                                                                size={16}
                                                                className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-emerald-700' : ''
                                                                    }`}
                                                            />
                                                        </div>
                                                    </button>

                                                    {isOpen && (
                                                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                                                            {MONTHS_UPPER.map((m, idx) => (
                                                                <button
                                                                    key={m}
                                                                    type="button"
                                                                    disabled={!canInlineEdit}
                                                                    onClick={(e: ReactMouseEvent<HTMLElement>) => openCellEdit(row, idx, salesTab === 'REALISASI' ? row.realisasi[idx] : row.alokasi[idx], salesTab === 'REALISASI' ? row.realisasiIds[idx] : row.alokasiIds[idx], e.currentTarget)}
                                                                    className={`rounded-xl border border-slate-100 bg-white px-2.5 py-2 text-center transition ${canInlineEdit
                                                                        ? 'cursor-pointer hover:border-[#25A6D9] hover:bg-[#25A6D9]/10 active:scale-95'
                                                                        : 'cursor-default'
                                                                        }`}
                                                                >
                                                                    <div className="text-[10px] font-semibold text-slate-400">{m}</div>
                                                                    <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-800">
                                                                        {renderMatrixCell(row.realisasi[idx], row.alokasi[idx])}
                                                                    </div>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </>
                                )}
                            </div>

                            {/* TAMPILAN DESKTOP: TABEL MATRIKS 14 KOLOM (PROVINSI x JAN..DES + TOTAL) */}
                            <div className="hidden overflow-x-auto md:block">
                                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                                    <thead className="border-b border-slate-200 bg-slate-50/90 text-[10px] uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="appbisa-sticky-col sticky left-0 z-10 bg-slate-50 px-4 py-3.5 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.08)]">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('LABEL')}
                                                    className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'LABEL' ? 'text-emerald-700' : 'text-slate-600'
                                                        }`}
                                                >
                                                    <span>Provinsi</span>
                                                    {matrixSortKey === 'LABEL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                            {MONTHS_UPPER.map((m) => (
                                                <th key={m} className="px-2.5 py-3.5 text-right font-bold text-slate-500">
                                                    {m}
                                                </th>
                                            ))}
                                            <th className="border-l border-slate-200/80 bg-[#204473]/5 px-4 py-3.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('TOTAL')}
                                                    className={`ml-auto inline-flex items-center justify-end gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'TOTAL' ? 'text-emerald-800' : 'text-slate-700'
                                                        }`}
                                                >
                                                    <span>Total</span>
                                                    {matrixSortKey === 'TOTAL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {salesMatrix.rows.map((row, rIdx) => (
                                            <tr
                                                key={row.label}
                                                className="even:bg-[#F2F2F2]/60 hover:bg-[#25A6D9]/10"
                                            >
                                                <td className="appbisa-sticky-col sticky left-0 z-10 bg-white px-4 py-3 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.06)]">
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold tabular-nums text-slate-500">
                                                            {rIdx + 1}
                                                        </span>
                                                        <span className="font-semibold text-slate-800">{row.label}</span>
                                                    </div>
                                                </td>
                                                {MONTHS_UPPER.map((m, idx) => {
                                                    const isEmpty =
                                                        (salesTab === 'REALISASI' && row.realisasi[idx] === 0) ||
                                                        (salesTab === 'ALOKASI' && row.alokasi[idx] === 0) ||
                                                        (salesTab === 'CAPAIAN' && row.alokasi[idx] === 0)
                                                    return (
                                                        <td
                                                            key={m}
                                                            onClick={(e: ReactMouseEvent<HTMLElement>) => canInlineEdit && openCellEdit(row, idx, salesTab === 'REALISASI' ? row.realisasi[idx] : row.alokasi[idx], salesTab === 'REALISASI' ? row.realisasiIds[idx] : row.alokasiIds[idx], e.currentTarget)}
                                                            title={canInlineEdit ? `Edit ${row.label} (${m} ${activeYear})` : undefined}
                                                            className={`px-2.5 py-3 text-right tabular-nums ${isEmpty ? 'text-slate-300' : 'font-medium text-slate-700'
                                                                } ${canInlineEdit
                                                                    ? 'cursor-pointer hover:bg-[#25A6D9]/20 hover:text-[#204473]'
                                                                    : ''
                                                                }`}
                                                        >
                                                            {renderMatrixCell(row.realisasi[idx], row.alokasi[idx])}
                                                        </td>
                                                    )
                                                })}
                                                <td className="border-l border-slate-200/70 bg-[#204473]/[0.03] px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                                                    {salesTab === 'CAPAIAN' && row.totalAlokasi > 0 ? (
                                                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getCapaianTone(row.pct)}`}>
                                                            {fmt(row.pct, 1)}%
                                                        </span>
                                                    ) : (
                                                        renderMatrixTotal(row.totalRealisasi, row.totalAlokasi, row.pct)
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {salesMatrix.rows.length === 0 && (
                                            <tr>
                                                <td colSpan={14} className="px-4 py-10 text-center text-sm text-slate-400">
                                                    <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                                    Tidak ada data yang cocok.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                    {salesMatrix.rows.length > 0 && (
                                        <tfoot>
                                            <tr className="border-t border-slate-200 bg-slate-100/90 font-bold text-slate-900">
                                                <td className="px-4 py-3.5 text-[11px] uppercase tracking-wider text-slate-700">
                                                    Total Keseluruhan
                                                </td>
                                                {MONTHS_UPPER.map((m, idx) => (
                                                    <td key={m} className="px-2.5 py-3.5 text-right tabular-nums text-slate-800">
                                                        {renderMatrixCell(
                                                            salesMatrix.totalsRealisasi[idx],
                                                            salesMatrix.totalsAlokasi[idx],
                                                        )}
                                                    </td>
                                                ))}
                                                <td className="border-l border-[#204473] bg-[#204473] px-4 py-3.5 text-right tabular-nums text-white">
                                                    {renderMatrixTotal(
                                                        salesMatrix.grandRealisasi,
                                                        salesMatrix.grandAlokasi,
                                                        salesMatrix.grandPct,
                                                    )}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </>
                    ) : modul === 'Distribusi' ? (
                        <>
                            {/* MOBILE DISTRIBUSI */}
                            <div className="space-y-2.5 p-3 md:hidden">
                                {distMatrix.rows.length === 0 ? (
                                    <div className="px-4 py-10 text-center text-sm text-slate-400">
                                        <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                        Tidak ada data distribusi yang cocok.
                                    </div>
                                ) : (
                                    <>
                                        <div className="rounded-2xl bg-gradient-to-r from-[#204473] to-[#1a375e] p-4 text-white shadow-sm">
                                            <button
                                                type="button"
                                                onClick={() => toggleCard('__DIST_TOTAL__')}
                                                className="flex w-full items-center justify-between gap-3 text-left"
                                            >
                                                <div>
                                                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#7dd3fc]">
                                                        TOTAL
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-sky-100/80">Tap untuk rincian</div>
                                                </div>
                                                <div className="flex items-center gap-2.5">
                                                    <div className="text-right">
                                                        <div className="text-lg font-bold tabular-nums">
                                                            {fmt(
                                                                distTab === 'TRUK'
                                                                    ? distMatrix.grandTruk
                                                                    : distTab === 'KAPAL'
                                                                        ? distMatrix.grandKapal
                                                                        : distTab === 'INBAG'
                                                                            ? distMatrix.grandInbag
                                                                            : distTab === 'CURAH'
                                                                                ? distMatrix.grandCurah
                                                                                : distMatrix.grandAll,
                                                                0,
                                                            )}
                                                            <span className="ml-1 text-xs font-medium text-[#7dd3fc]">ton</span>
                                                        </div>
                                                    </div>
                                                    <ChevronDown
                                                        size={16}
                                                        className={`text-[#7dd3fc] transition-transform ${expandedCards['__DIST_TOTAL__'] ? 'rotate-180' : ''
                                                            }`}
                                                    />
                                                </div>
                                            </button>
                                            {expandedCards['__DIST_TOTAL__'] && (
                                                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/15 pt-3">
                                                    {MONTHS_UPPER.map((m, idx) => {
                                                        const v =
                                                            distTab === 'TRUK'
                                                                ? distMatrix.totalsTruk[idx]
                                                                : distTab === 'KAPAL'
                                                                    ? distMatrix.totalsKapal[idx]
                                                                    : distTab === 'INBAG'
                                                                        ? distMatrix.totalsInbag[idx]
                                                                        : distTab === 'CURAH'
                                                                            ? distMatrix.totalsCurah[idx]
                                                                            : distMatrix.totalsAll[idx]
                                                        return (
                                                            <div key={m} className="rounded-xl bg-white/10 px-2.5 py-2 text-center">
                                                                <div className="text-[10px] font-semibold text-[#7dd3fc]">{m}</div>
                                                                <div className="mt-0.5 text-xs font-bold tabular-nums text-white">
                                                                    {v > 0 ? fmt(v, 0) : '-'}
                                                                </div>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            )}
                                        </div>

                                        {distMatrix.rows.map((row, rIdx) => {
                                            const isOpen = Boolean(expandedCards[`dist_${row.label}`])
                                            const arr =
                                                distTab === 'TRUK'
                                                    ? row.truk
                                                    : distTab === 'KAPAL'
                                                        ? row.kapal
                                                        : distTab === 'INBAG'
                                                            ? row.inbag
                                                            : distTab === 'CURAH'
                                                                ? row.curah
                                                                : row.all
                                            const tot =
                                                distTab === 'TRUK'
                                                    ? row.totalTruk
                                                    : distTab === 'KAPAL'
                                                        ? row.totalKapal
                                                        : distTab === 'INBAG'
                                                            ? row.totalInbag
                                                            : distTab === 'CURAH'
                                                                ? row.totalCurah
                                                                : row.totalAll
                                            return (
                                                <div
                                                    key={row.label}
                                                    className={`rounded-2xl border p-4 transition ${isOpen ? 'border-[#25A6D9]/40 bg-[#25A6D9]/5 shadow-xs' : 'border-slate-200/80 bg-white'
                                                        }`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleCard(`dist_${row.label}`)}
                                                        className="flex w-full items-center justify-between gap-3 text-left"
                                                    >
                                                        <div className="flex min-w-0 flex-1 items-center gap-2">
                                                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[10px] font-bold tabular-nums text-slate-500">
                                                                {rIdx + 1}
                                                            </span>
                                                            <span className="truncate text-sm font-bold text-slate-800">{row.label}</span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <div className="text-right">
                                                                <div className="text-sm font-bold tabular-nums text-slate-900">{fmt(tot, 0)}</div>
                                                                <div className="text-[10px] text-slate-400">ton</div>
                                                            </div>
                                                            <ChevronDown
                                                                size={16}
                                                                className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-[#204473]' : ''
                                                                    }`}
                                                            />
                                                        </div>
                                                    </button>
                                                    {isOpen && (
                                                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                                                            {MONTHS_UPPER.map((m, idx) => {
                                                                const recId = distTab === 'TRUK' ? row.trukIds[idx] : distTab === 'KAPAL' ? row.kapalIds[idx] : ''
                                                                const kem = distTab === 'TRUK' ? row.trukKemasan[idx] : distTab === 'KAPAL' ? row.kapalKemasan[idx] : 'INBAG'
                                                                return (
                                                                    <button
                                                                        key={m}
                                                                        type="button"
                                                                        disabled={!canInlineEdit}
                                                                        onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                            openCellEdit(
                                                                                { label: row.label, wilayahId: row.wilayahId, kemasan: kem },
                                                                                idx,
                                                                                arr[idx],
                                                                                recId,
                                                                                e.currentTarget,
                                                                            )
                                                                        }
                                                                        className={`rounded-xl border border-slate-100 bg-white px-2.5 py-2 text-center transition ${canInlineEdit
                                                                            ? 'cursor-pointer hover:border-[#25A6D9] hover:bg-[#25A6D9]/10 active:scale-95'
                                                                            : 'cursor-default'
                                                                            }`}
                                                                    >
                                                                        <div className="text-[10px] font-semibold text-slate-400">{m}</div>
                                                                        <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-800">
                                                                            {arr[idx] > 0 ? fmt(arr[idx], 0) : '-'}
                                                                        </div>
                                                                    </button>
                                                                )
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </>
                                )}
                            </div>

                            {/* DESKTOP DISTRIBUSI: MATRIKS 14 KOLOM */}
                            <div className="hidden overflow-x-auto md:block">
                                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                                    <thead className="border-b border-slate-200 bg-slate-50/90 text-[10px] uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="appbisa-sticky-col sticky left-0 z-10 bg-slate-50 px-4 py-3.5 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.08)]">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('LABEL')}
                                                    className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'LABEL' ? 'text-[#204473]' : 'text-slate-600'
                                                        }`}
                                                >
                                                    <span>Provinsi</span>
                                                    {matrixSortKey === 'LABEL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                            {MONTHS_UPPER.map((m) => (
                                                <th key={m} className="px-2.5 py-3.5 text-right font-bold text-slate-500">
                                                    {m}
                                                </th>
                                            ))}
                                            <th className="border-l border-slate-200/80 bg-[#204473]/5 px-4 py-3.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('TOTAL')}
                                                    className={`ml-auto inline-flex items-center justify-end gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'TOTAL' ? 'text-[#204473]' : 'text-slate-700'
                                                        }`}
                                                >
                                                    <span>Total</span>
                                                    {matrixSortKey === 'TOTAL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {distMatrix.rows.map((row, rIdx) => {
                                            const arr =
                                                distTab === 'TRUK'
                                                    ? row.truk
                                                    : distTab === 'KAPAL'
                                                        ? row.kapal
                                                        : distTab === 'INBAG'
                                                            ? row.inbag
                                                            : distTab === 'CURAH'
                                                                ? row.curah
                                                                : row.all
                                            const tot =
                                                distTab === 'TRUK'
                                                    ? row.totalTruk
                                                    : distTab === 'KAPAL'
                                                        ? row.totalKapal
                                                        : distTab === 'INBAG'
                                                            ? row.totalInbag
                                                            : distTab === 'CURAH'
                                                                ? row.totalCurah
                                                                : row.totalAll
                                            return (
                                                <tr key={row.label} className="even:bg-[#F2F2F2]/60 hover:bg-[#25A6D9]/10">
                                                    <td className="appbisa-sticky-col sticky left-0 z-10 bg-white px-4 py-3 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.06)]">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold tabular-nums text-slate-500">
                                                                {rIdx + 1}
                                                            </span>
                                                            <span className="font-semibold text-slate-800">{row.label}</span>
                                                        </div>
                                                    </td>
                                                    {MONTHS_UPPER.map((m, idx) => {
                                                        const recId = distTab === 'TRUK' ? row.trukIds[idx] : distTab === 'KAPAL' ? row.kapalIds[idx] : ''
                                                        const kem = distTab === 'TRUK' ? row.trukKemasan[idx] : distTab === 'KAPAL' ? row.kapalKemasan[idx] : 'INBAG'
                                                        return (
                                                            <td
                                                                key={m}
                                                                onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                    canInlineEdit &&
                                                                    openCellEdit(
                                                                        { label: row.label, wilayahId: row.wilayahId, kemasan: kem },
                                                                        idx,
                                                                        arr[idx],
                                                                        recId,
                                                                        e.currentTarget,
                                                                    )
                                                                }
                                                                title={canInlineEdit ? `Edit ${row.label} (${m} ${activeYear})` : undefined}
                                                                className={`px-2.5 py-3 text-right tabular-nums ${arr[idx] === 0 ? 'text-slate-300' : 'font-medium text-slate-700'
                                                                    } ${canInlineEdit
                                                                        ? 'cursor-pointer hover:bg-[#25A6D9]/20 hover:text-[#204473]'
                                                                        : ''
                                                                    }`}
                                                            >
                                                                {arr[idx] > 0 ? fmt(arr[idx], 0) : '-'}
                                                            </td>
                                                        )
                                                    })}
                                                    <td className="border-l border-slate-200/70 bg-[#204473]/[0.03] px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                                                        {tot > 0 ? fmt(tot, 0) : '-'}
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                        {distMatrix.rows.length === 0 && (
                                            <tr>
                                                <td colSpan={14} className="px-4 py-10 text-center text-sm text-slate-400">
                                                    <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                                    Tidak ada data distribusi yang cocok.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                    {distMatrix.rows.length > 0 && (
                                        <tfoot>
                                            <tr className="border-t border-slate-200 bg-slate-100/90 font-bold text-slate-900">
                                                <td className="px-4 py-3.5 text-[11px] uppercase tracking-wider text-slate-700">
                                                    Total Keseluruhan
                                                </td>
                                                {MONTHS_UPPER.map((m, idx) => {
                                                    const v =
                                                        distTab === 'TRUK'
                                                            ? distMatrix.totalsTruk[idx]
                                                            : distTab === 'KAPAL'
                                                                ? distMatrix.totalsKapal[idx]
                                                                : distTab === 'INBAG'
                                                                    ? distMatrix.totalsInbag[idx]
                                                                    : distTab === 'CURAH'
                                                                        ? distMatrix.totalsCurah[idx]
                                                                        : distMatrix.totalsAll[idx]
                                                    return (
                                                        <td key={m} className="px-2.5 py-3.5 text-right tabular-nums text-slate-800">
                                                            {v > 0 ? fmt(v, 0) : '-'}
                                                        </td>
                                                    )
                                                })}
                                                <td className="border-l border-[#204473] bg-[#204473] px-4 py-3.5 text-right tabular-nums text-white">
                                                    {fmt(
                                                        distTab === 'TRUK'
                                                            ? distMatrix.grandTruk
                                                            : distTab === 'KAPAL'
                                                                ? distMatrix.grandKapal
                                                                : distTab === 'INBAG'
                                                                    ? distMatrix.grandInbag
                                                                    : distTab === 'CURAH'
                                                                        ? distMatrix.grandCurah
                                                                        : distMatrix.grandAll,
                                                        0,
                                                    )}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </>
                    ) : modul === 'Lini 1' ? (
                        <>
                            {/* MOBILE LINI 1 */}
                            <div className="space-y-2.5 p-3 md:hidden">
                                {lini1Matrix.totalProduksi === 0 && lini1Matrix.grandPengeluaran === 0 ? (
                                    <div className="px-4 py-10 text-center text-sm text-slate-400">
                                        <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                        Tidak ada data Lini 1 yang cocok.
                                    </div>
                                ) : (
                                    lini1Matrix.rows.map((row, rIdx) => {
                                        const isOpen = Boolean(expandedCards[`lini1_${row.key}`])
                                        const totPct =
                                            lini1Matrix.totalProduksi > 0 ? (row.total / lini1Matrix.totalProduksi) * 100 : 0
                                        return (
                                            <div
                                                key={row.key}
                                                className={`rounded-2xl border p-4 transition ${isOpen ? 'border-[#25A6D9]/40 bg-[#25A6D9]/5 shadow-xs' : 'border-slate-200/80 bg-white'
                                                    }`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => toggleCard(`lini1_${row.key}`)}
                                                    className="flex w-full items-center justify-between gap-3 text-left"
                                                >
                                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[10px] font-bold tabular-nums text-slate-500">
                                                            {rIdx + 1}
                                                        </span>
                                                        <span className="truncate text-sm font-bold text-slate-800">{row.label}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <div className="text-right">
                                                            <div className="text-sm font-bold tabular-nums text-slate-900">
                                                                {lini1Tab === 'PCT' ? `${fmt(totPct, 1)}%` : fmt(row.total, 0)}
                                                            </div>
                                                            {lini1Tab === 'TONASE' && <div className="text-[10px] text-slate-400">ton</div>}
                                                        </div>
                                                        <ChevronDown
                                                            size={16}
                                                            className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-[#204473]' : ''
                                                                }`}
                                                        />
                                                    </div>
                                                </button>
                                                {isOpen && (
                                                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                                                        {MONTHS_UPPER.map((m, idx) => {
                                                            const v = row.months[idx]
                                                            const p = lini1Matrix.prod[idx]
                                                            return (
                                                                <button
                                                                    key={m}
                                                                    type="button"
                                                                    disabled={!canInlineEdit}
                                                                    onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                        openCellEdit(
                                                                            { label: row.label, wilayahId: '', lini1Field: row.key },
                                                                            idx,
                                                                            v,
                                                                            lini1Matrix.recordIds[idx],
                                                                            e.currentTarget,
                                                                        )
                                                                    }
                                                                    className={`rounded-xl border border-slate-100 bg-white px-2.5 py-2 text-center transition ${canInlineEdit
                                                                        ? 'cursor-pointer hover:border-[#25A6D9] hover:bg-[#25A6D9]/10 active:scale-95'
                                                                        : 'cursor-default'
                                                                        }`}
                                                                >
                                                                    <div className="text-[10px] font-semibold text-slate-400">{m}</div>
                                                                    <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-800">
                                                                        {lini1Tab === 'PCT'
                                                                            ? p > 0 ? `${fmt((v / p) * 100, 0)}%` : '-'
                                                                            : v > 0 ? fmt(v, 0) : '-'}
                                                                    </div>
                                                                </button>
                                                            )
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })
                                )}
                            </div>

                            {/* DESKTOP LINI 1: MATRIKS 14 KOLOM (KOMPONEN x JAN..DES + TOTAL) */}
                            <div className="hidden overflow-x-auto md:block">
                                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                                    <thead className="border-b border-slate-200 bg-slate-50/90 text-[10px] uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="px-4 py-3.5 font-bold text-slate-600">Komponen</th>
                                            {MONTHS_UPPER.map((m) => (
                                                <th key={m} className="px-2.5 py-3.5 text-right font-bold text-slate-500">
                                                    {m}
                                                </th>
                                            ))}
                                            <th className="border-l border-slate-200/80 bg-[#204473]/5 px-4 py-3.5 text-right font-bold text-slate-700">
                                                Total
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {lini1Matrix.rows.map((row, rIdx) => {
                                            const totPct =
                                                lini1Matrix.totalProduksi > 0 ? (row.total / lini1Matrix.totalProduksi) * 100 : 0
                                            return (
                                                <tr key={row.key} className="even:bg-[#F2F2F2]/60 hover:bg-[#25A6D9]/10">
                                                    <td className="appbisa-sticky-col sticky left-0 z-10 bg-white px-4 py-3 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.06)]">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold tabular-nums text-slate-500">
                                                                {rIdx + 1}
                                                            </span>
                                                            <span className="font-semibold text-slate-800">{row.label}</span>
                                                        </div>
                                                    </td>
                                                    {MONTHS_UPPER.map((m, idx) => {
                                                        const v = row.months[idx]
                                                        const p = lini1Matrix.prod[idx]
                                                        const isEmpty = lini1Tab === 'PCT' ? p === 0 : v === 0
                                                        return (
                                                            <td
                                                                key={m}
                                                                onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                    canInlineEdit &&
                                                                    openCellEdit(
                                                                        { label: row.label, wilayahId: '', lini1Field: row.key },
                                                                        idx,
                                                                        v,
                                                                        lini1Matrix.recordIds[idx],
                                                                        e.currentTarget,
                                                                    )
                                                                }
                                                                title={canInlineEdit ? `Edit ${row.label} (${m} ${activeYear})` : undefined}
                                                                className={`px-2.5 py-3 text-right tabular-nums ${isEmpty ? 'text-slate-300' : 'font-medium text-slate-700'
                                                                    } ${canInlineEdit
                                                                        ? 'cursor-pointer hover:bg-[#25A6D9]/20 hover:text-[#204473]'
                                                                        : ''
                                                                    }`}
                                                            >
                                                                {isEmpty ? '-' : lini1Tab === 'PCT' ? `${fmt((v / p) * 100, 0)}%` : fmt(v, 0)}
                                                            </td>
                                                        )
                                                    })}
                                                    <td className="border-l border-slate-200/70 bg-[#204473]/[0.03] px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                                                        {lini1Tab === 'PCT' ? `${fmt(totPct, 1)}%` : fmt(row.total, 0)}
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                    <tfoot>
                                        <tr className="border-t border-slate-200 bg-slate-100/90 font-bold text-slate-900">
                                            <td className="px-4 py-3.5 text-[11px] uppercase tracking-wider text-slate-700">
                                                Total Pengeluaran
                                            </td>
                                            {MONTHS_UPPER.map((m, idx) => {
                                                const v = lini1Matrix.totalsPengeluaran[idx]
                                                const p = lini1Matrix.prod[idx]
                                                const isEmpty = lini1Tab === 'PCT' ? p === 0 : v === 0
                                                return (
                                                    <td key={m} className="px-2.5 py-3.5 text-right tabular-nums text-slate-800">
                                                        {isEmpty ? '-' : lini1Tab === 'PCT' ? `${fmt((v / p) * 100, 0)}%` : fmt(v, 0)}
                                                    </td>
                                                )
                                            })}
                                            <td className="border-l border-[#204473] bg-[#204473] px-4 py-3.5 text-right tabular-nums text-white">
                                                {lini1Tab === 'PCT'
                                                    ? lini1Matrix.totalProduksi > 0
                                                        ? `${fmt((lini1Matrix.grandPengeluaran / lini1Matrix.totalProduksi) * 100, 1)}%`
                                                        : '-'
                                                    : fmt(lini1Matrix.grandPengeluaran, 0)}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* MOBILE HARGA GLOBAL */}
                            <div className="space-y-2.5 p-3 md:hidden">
                                {hargaMatrix.rows.length === 0 ? (
                                    <div className="px-4 py-10 text-center text-sm text-slate-400">
                                        <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                        Tidak ada data harga global yang cocok.
                                    </div>
                                ) : (
                                    hargaMatrix.rows.map((row, rIdx) => {
                                        const isOpen = Boolean(expandedCards[`harga_${row.label}`])
                                        return (
                                            <div
                                                key={row.label}
                                                className={`rounded-2xl border p-4 transition ${isOpen ? 'border-[#25A6D9]/40 bg-[#25A6D9]/5 shadow-xs' : 'border-slate-200/80 bg-white'
                                                    }`}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => toggleCard(`harga_${row.label}`)}
                                                    className="flex w-full items-center justify-between gap-3 text-left"
                                                >
                                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[10px] font-bold tabular-nums text-slate-500">
                                                            {rIdx + 1}
                                                        </span>
                                                        <span className="truncate text-sm font-bold text-slate-800">{row.label}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <div className="text-right">
                                                            <div className="text-sm font-bold tabular-nums text-slate-900">
                                                                ${fmt(row.avg, 1)}
                                                            </div>
                                                            <div className="text-[10px] text-slate-400">rata-rata</div>
                                                        </div>
                                                        <ChevronDown
                                                            size={16}
                                                            className={`text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-[#204473]' : ''
                                                                }`}
                                                        />
                                                    </div>
                                                </button>
                                                {isOpen && (
                                                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                                                        {MONTHS_UPPER.map((m, idx) => {
                                                            const curr = row.months[idx]
                                                            const prev = idx > 0 ? row.months[idx - 1] : null
                                                            const diff = curr !== null && prev !== null ? curr - prev : null
                                                            return (
                                                                <button
                                                                    key={m}
                                                                    type="button"
                                                                    disabled={!canInlineEdit}
                                                                    onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                        openCellEdit(
                                                                            { label: row.label, wilayahId: '', pasar: row.label },
                                                                            idx,
                                                                            curr ?? 0,
                                                                            row.recordIds[idx],
                                                                            e.currentTarget,
                                                                        )
                                                                    }
                                                                    className={`rounded-xl border border-slate-100 bg-white px-2.5 py-2 text-center transition ${canInlineEdit
                                                                        ? 'cursor-pointer hover:border-[#25A6D9] hover:bg-[#25A6D9]/10 active:scale-95'
                                                                        : 'cursor-default'
                                                                        }`}
                                                                >
                                                                    <div className="text-[10px] font-semibold text-slate-400">{m}</div>
                                                                    <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-800">
                                                                        {hargaTab === 'MOM'
                                                                            ? diff === null
                                                                                ? '-'
                                                                                : `${diff >= 0 ? '+' : '-'}$${fmt(Math.abs(diff), 0)}`
                                                                            : curr !== null ? `$${fmt(curr, 0)}` : '-'}
                                                                    </div>
                                                                </button>
                                                            )
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })
                                )}
                            </div>

                            {/* DESKTOP HARGA GLOBAL: MATRIKS 14 KOLOM */}
                            <div className="hidden overflow-x-auto md:block">
                                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                                    <thead className="border-b border-slate-200 bg-slate-50/90 text-[10px] uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="appbisa-sticky-col sticky left-0 z-10 bg-slate-50 px-4 py-3.5 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.08)]">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('LABEL')}
                                                    className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'LABEL' ? 'text-[#204473]' : 'text-slate-600'
                                                        }`}
                                                >
                                                    <span>Wilayah Pasar</span>
                                                    {matrixSortKey === 'LABEL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                            {MONTHS_UPPER.map((m) => (
                                                <th key={m} className="px-2.5 py-3.5 text-right font-bold text-slate-500">
                                                    {m}
                                                </th>
                                            ))}
                                            <th className="border-l border-slate-200/80 bg-[#204473]/5 px-4 py-3.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('TOTAL')}
                                                    className={`ml-auto inline-flex items-center justify-end gap-1 font-bold uppercase tracking-wider ${matrixSortKey === 'TOTAL' ? 'text-[#204473]' : 'text-slate-700'
                                                        }`}
                                                >
                                                    <span>Rata-rata</span>
                                                    {matrixSortKey === 'TOTAL' ? (
                                                        matrixSortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                                                    ) : (
                                                        <ArrowUpDown size={12} className="opacity-40" />
                                                    )}
                                                </button>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {hargaMatrix.rows.map((row, rIdx) => (
                                            <tr key={row.label} className="even:bg-[#F2F2F2]/60 hover:bg-[#25A6D9]/10">
                                                <td className="appbisa-sticky-col sticky left-0 z-10 bg-white px-4 py-3 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.06)]">
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] font-bold tabular-nums text-slate-500">
                                                            {rIdx + 1}
                                                        </span>
                                                        <span className="font-semibold text-slate-800">{row.label}</span>
                                                    </div>
                                                </td>
                                                {MONTHS_UPPER.map((m, idx) => {
                                                    const curr = row.months[idx]
                                                    const prev = idx > 0 ? row.months[idx - 1] : null
                                                    const diff = curr !== null && prev !== null ? curr - prev : null
                                                    const isEmpty = hargaTab === 'MOM' ? diff === null : curr === null
                                                    return (
                                                        <td
                                                            key={m}
                                                            onClick={(e: ReactMouseEvent<HTMLElement>) =>
                                                                canInlineEdit &&
                                                                openCellEdit(
                                                                    { label: row.label, wilayahId: '', pasar: row.label },
                                                                    idx,
                                                                    curr ?? 0,
                                                                    row.recordIds[idx],
                                                                    e.currentTarget,
                                                                )
                                                            }
                                                            title={canInlineEdit ? `Edit ${row.label} (${m} ${activeYear})` : undefined}
                                                            className={`px-2.5 py-3 text-right tabular-nums ${isEmpty
                                                                ? 'text-slate-300'
                                                                : hargaTab === 'MOM' && diff !== null
                                                                    ? diff >= 0
                                                                        ? 'font-semibold text-[#3f832d]'
                                                                        : 'font-semibold text-rose-600'
                                                                    : 'font-medium text-slate-700'
                                                                } ${canInlineEdit
                                                                    ? 'cursor-pointer hover:bg-[#25A6D9]/20 hover:text-[#204473]'
                                                                    : ''
                                                                }`}
                                                        >
                                                            {isEmpty
                                                                ? '-'
                                                                : hargaTab === 'MOM' && diff !== null
                                                                    ? `${diff >= 0 ? '+' : '-'}$${fmt(Math.abs(diff), 0)}`
                                                                    : curr !== null ? `$${fmt(curr, 0)}` : '-'}
                                                        </td>
                                                    )
                                                })}
                                                <td className="border-l border-slate-200/70 bg-[#204473]/[0.03] px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                                                    ${fmt(row.avg, 1)}
                                                </td>
                                            </tr>
                                        ))}
                                        {hargaMatrix.rows.length === 0 && (
                                            <tr>
                                                <td colSpan={14} className="px-4 py-10 text-center text-sm text-slate-400">
                                                    <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                                    Tidak ada data harga global yang cocok.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                    {hargaMatrix.rows.length > 0 && (
                                        <tfoot>
                                            <tr className="border-t border-slate-200 bg-slate-100/90 font-bold text-slate-900">
                                                <td className="px-4 py-3.5 text-[11px] uppercase tracking-wider text-slate-700">
                                                    Rata-rata Global
                                                </td>
                                                {MONTHS_UPPER.map((m, idx) => {
                                                    const curr = hargaMatrix.avgByMonth[idx]
                                                    const prev = idx > 0 ? hargaMatrix.avgByMonth[idx - 1] : null
                                                    const diff = curr !== null && prev !== null ? curr - prev : null
                                                    return (
                                                        <td key={m} className="px-2.5 py-3.5 text-right tabular-nums text-slate-800">
                                                            {hargaTab === 'MOM'
                                                                ? diff === null
                                                                    ? '-'
                                                                    : `${diff >= 0 ? '+' : '-'}$${fmt(Math.abs(diff), 0)}`
                                                                : curr !== null ? `$${fmt(curr, 0)}` : '-'}
                                                        </td>
                                                    )
                                                })}
                                                <td className="border-l border-[#204473] bg-[#204473] px-4 py-3.5 text-right tabular-nums text-white">
                                                    ${fmt(hargaMatrix.grandAvg, 1)}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        </>
                    )}
                </section>
            )}

            {/* Modal Edit Cepat Sel Penjualan (Khusus ADMIN) */}
            {editingCell && createPortal((() => {
                const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640
                const rect = editingCell.anchorRect
                const cardW = 360
                const cardH = modul === 'Distribusi' ? 350 : 280
                let desktopStyle: { top: number; left: number } | undefined
                if (isDesktop && rect && typeof window !== 'undefined') {
                    const left = Math.min(Math.max(12, rect.left), window.innerWidth - cardW - 12)
                    const fitsBelow = rect.bottom + 8 + cardH <= window.innerHeight - 12
                    const top = fitsBelow
                        ? rect.bottom + 8
                        : Math.max(12, Math.min(rect.top - cardH - 8, window.innerHeight - cardH - 12))
                    desktopStyle = { top, left }
                }
                return (
                    <div
                        onClick={(e) => { if (e.target === e.currentTarget && !editSaving) setEditingCell(null) }}
                        className="fixed inset-0 z-[120] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-3 pb-5 backdrop-blur-xs sm:block sm:p-0"
                    >
                        <form
                            onSubmit={handleSaveCellEdit}
                            style={desktopStyle ? { position: 'fixed', top: desktopStyle.top, left: desktopStyle.left, width: cardW } : undefined}
                            className={`appbisa-modal max-h-[88dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-5 shadow-lg shadow-slate-900/10 ${desktopStyle ? '' : 'sm:mx-auto sm:mt-24'
                                }`}
                        >
                            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                <div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#25A6D9]">
                                        Edit Cepat{' '}
                                        {modul === 'Stok'
                                            ? stockTab === 'SAFETY'
                                                ? 'Stok Safety'
                                                : 'Stok Aktual'
                                            : modul === 'Distribusi'
                                                ? distTab === 'KAPAL'
                                                    ? 'Distribusi Kapal'
                                                    : distTab === 'INBAG'
                                                        ? 'Distribusi Inbag'
                                                        : distTab === 'CURAH'
                                                            ? 'Distribusi Curah'
                                                            : 'Distribusi Truk'
                                                : modul === 'Lini 1'
                                                    ? 'Lini 1'
                                                    : modul === 'Harga Global'
                                                        ? 'Harga Global'
                                                        : salesTab === 'REALISASI'
                                                            ? 'Realisasi'
                                                            : targetLabel}
                                    </div>
                                    <h3 className="text-base font-bold text-slate-900">{editingCell.label}</h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setEditingCell(null)}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                                    {MONTHS[editingCell.monthIdx]} {activeYear}
                                </span>
                                {activeSector && (
                                    <span className="rounded-full bg-[#25A6D9]/15 px-2.5 py-1 text-[#204473]">
                                        {sectorName(activeSector)}
                                    </span>
                                )}
                                <span className="rounded-full bg-[#25A6D9]/15 px-2.5 py-1 text-[#204473]">
                                    {productName(activeProduct)}
                                </span>
                            </div>

                            {modul === 'Distribusi' && (
                                <div className="mt-4 grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Kemasan</label>
                                        <FilterSelect
                                            ariaLabel="Kemasan"
                                            value={editingCell.kemasan || 'INBAG'}
                                            disabled={distTab === 'INBAG' || distTab === 'CURAH'}
                                            onChange={(val) =>
                                                setEditingCell((prev) => (prev ? { ...prev, kemasan: val } : prev))
                                            }
                                            options={[
                                                { value: 'INBAG', label: 'INBAG' },
                                                { value: 'CURAH', label: 'CURAH' },
                                            ]}
                                            buttonClassName="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:border-[#25A6D9]"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Transportasi</label>
                                        <FilterSelect
                                            ariaLabel="Transportasi"
                                            value={editingCell.transportasi || 'TRUK'}
                                            disabled={distTab === 'TRUK' || distTab === 'KAPAL'}
                                            onChange={(val) =>
                                                setEditingCell((prev) =>
                                                    prev ? { ...prev, transportasi: val as 'TRUK' | 'KAPAL' } : prev,
                                                )
                                            }
                                            options={[
                                                { value: 'TRUK', label: 'TRUK' },
                                                { value: 'KAPAL', label: 'KAPAL' },
                                            ]}
                                            buttonClassName="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:border-[#25A6D9]"
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="mt-4">
                                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                                    {modul === 'Harga Global' ? 'Harga (USD / ton)' : 'Tonase (ton)'}
                                </label>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    value={editTonase}
                                    onChange={(e) => {
                                        const v = e.target.value.replace(/[^0-9.,]/g, '')
                                        setEditTonase(v)
                                    }}
                                    placeholder="0"
                                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-right text-base font-bold tabular-nums text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
                                />
                                {(() => {
                                    const isAlokEdit = modul === 'Penjualan' && !editingCell.isKorporasi && checkIsSubsidiSector(activeSector) && salesTab === 'ALOKASI'
                                    if (!isAlokEdit) return null
                                    const parsedPreview = editTonase.trim() === '' ? 0 : Number(editTonase.replace(',', '.'))
                                    const validNum = Number.isFinite(parsedPreview) && parsedPreview >= 0
                                    const diff = validNum ? parsedPreview - editingCell.originalVal : 0
                                    const isHuge = diff !== 0 && editingCell.originalVal > 0 && Math.abs(diff) / editingCell.originalVal > 0.5
                                    const sign = diff > 0 ? `+${fmt(diff)}` : `-${fmt(Math.abs(diff))}`
                                    return (
                                        <div className="mt-3 space-y-2">
                                            {isHuge && (
                                                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                                                    Perubahan cukup besar ({sign} ton). Pastikan bukan salah ketik.
                                                </div>
                                            )}
                                            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-700">
                                                <input
                                                    type="checkbox"
                                                    checked={editRevisiChecked}
                                                    onChange={(e) => setEditRevisiChecked(e.target.checked)}
                                                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#204473]"
                                                />
                                                <span>
                                                    Catat sebagai <strong>Re-Alokasi</strong> ke Informasi{' '}
                                                    {diff !== 0 ? (
                                                        <span>({sign} ton)</span>
                                                    ) : (
                                                        <span className="text-slate-400">(ubah angka untuk hitung selisih)</span>
                                                    )}
                                                </span>
                                            </label>
                                            {editRevisiChecked && (
                                                <div className="space-y-2">
                                                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                                                        <label className="shrink-0 text-[11px] font-semibold text-slate-600">
                                                            TMT (Berlaku Mulai)
                                                        </label>
                                                        <div className="w-full sm:w-48">
                                                            <FilterSelect
                                                                ariaLabel="TMT (Berlaku Mulai)"
                                                                value={editRevisiTmt || `${activeYear}-${String(editingCell.monthIdx + 1).padStart(2, '0')}`}
                                                                onChange={(val) => setEditRevisiTmt(val)}
                                                                options={MONTHS.map((mLabel, idx) => ({
                                                                    value: `${activeYear}-${String(idx + 1).padStart(2, '0')}`,
                                                                    label: `${mLabel} ${activeYear}`,
                                                                }))}
                                                                buttonClassName="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:border-[#25A6D9]"
                                                            />
                                                        </div>
                                                    </div>
                                                    <input
                                                        type="text"
                                                        value={editRevisiNote}
                                                        onChange={(e) => setEditRevisiNote(e.target.value)}
                                                        placeholder="Keterangan tambahan, misal: SK TMT Nov 2026 (opsional)"
                                                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-[#25A6D9]"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    )
                                })()}
                            </div>

                            {editError && (
                                <div className="mt-3 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                                    <AlertCircle size={14} className="shrink-0" />
                                    <span>{editError}</span>
                                </div>
                            )}

                            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setEditingCell(null)}
                                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={editSaving}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#204473] px-4 py-2 text-xs font-bold text-white hover:bg-[#19365c] disabled:opacity-50"
                                >
                                    {editSaving ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                                    Simpan
                                </button>
                            </div>
                        </form>
                    </div>
                )
            })(), document.body)}

            {noteModalOpen && createPortal(
                <div
                    onClick={(e) => { if (e.target === e.currentTarget && !noteSaving) setNoteModalOpen(false) }}
                    className="fixed inset-0 z-[120] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-0 backdrop-blur-xs sm:items-center sm:p-4"
                >
                    <form
                        onSubmit={handleSaveNote}
                        className="appbisa-modal flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl"
                    >
                        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-[#25A6D9]">Catatan Informasi</div>
                                <h3 className="text-sm font-bold text-slate-900">Tambah Catatan Baru</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => !noteSaving && setNoteModalOpen(false)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
                            {noteError && (
                                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                                    {noteError}
                                </div>
                            )}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="block text-xs font-semibold text-slate-600">
                                    <span className="mb-1.5 block">Bulan &amp; Tahun</span>
                                    <MonthSelect
                                        ariaLabel="Bulan dan Tahun Catatan"
                                        value={notePeriode}
                                        onChange={setNotePeriode}
                                        buttonClassName="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:border-[#25A6D9]"
                                    />
                                </div>
                                <div className="block text-xs font-semibold text-slate-600">
                                    <span className="mb-1.5 block">Kategori</span>
                                    <FilterSelect
                                        ariaLabel="Kategori Catatan"
                                        value={noteKategori}
                                        onChange={setNoteKategori}
                                        options={noteCategoryOptions.map((cat) => ({ value: cat, label: cat }))}
                                        buttonClassName="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:border-[#25A6D9]"
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 text-xs font-semibold text-slate-600">
                                    Sektor ({noteSectors.length === 0 ? 'Semua Sektor' : `${noteSectors.length} dipilih`})
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setNoteSectors([])}
                                        className={`min-h-[32px] rounded-full border px-3 py-1 text-xs font-medium transition ${noteSectors.length === 0
                                            ? 'border-[#204473] bg-[#204473] text-white'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                            }`}
                                    >
                                        Semua Sektor
                                    </button>
                                    {sectors.map((s) => {
                                        const id = txt(s.SEKTOR_ID)
                                        if (!id) return null
                                        const active = noteSectors.includes(id)
                                        return (
                                            <button
                                                key={`nsec-${id}`}
                                                type="button"
                                                onClick={() =>
                                                    setNoteSectors((prev) =>
                                                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                                                    )
                                                }
                                                className={`min-h-[32px] rounded-full border px-3 py-1 text-xs font-medium transition ${active
                                                    ? 'border-[#204473] bg-[#204473] text-white'
                                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                                    }`}
                                            >
                                                {txt(s.NAMA_SEKTOR) || id}
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 text-xs font-semibold text-slate-600">
                                    Produk ({noteProducts.length === 0 ? 'Semua Produk' : `${noteProducts.length} dipilih`})
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setNoteProducts([])}
                                        className={`min-h-[32px] rounded-full border px-3 py-1 text-xs font-medium transition ${noteProducts.length === 0
                                            ? 'border-[#204473] bg-[#204473] text-white'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                            }`}
                                    >
                                        Semua Produk
                                    </button>
                                    {products.map((p) => {
                                        const id = txt(p.PRODUK_ID)
                                        if (!id) return null
                                        const active = noteProducts.includes(id)
                                        return (
                                            <button
                                                key={`nprod-${id}`}
                                                type="button"
                                                onClick={() =>
                                                    setNoteProducts((prev) =>
                                                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                                                    )
                                                }
                                                className={`min-h-[32px] rounded-full border px-3 py-1 text-xs font-medium transition ${active
                                                    ? 'border-[#204473] bg-[#204473] text-white'
                                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                                    }`}
                                            >
                                                {txt(p.NAMA_PRODUK) || id}
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-600">
                                        Wilayah ({noteRegions.length === 0 ? 'Nasional / Umum' : `${noteRegions.length} dipilih`})
                                    </span>
                                    <input
                                        type="text"
                                        value={noteRegionSearch}
                                        onChange={(e) => setNoteRegionSearch(e.target.value)}
                                        placeholder="Cari provinsi..."
                                        className="w-36 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-normal outline-none focus:border-[#25A6D9]"
                                    />
                                </div>
                                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2">
                                    <button
                                        type="button"
                                        onClick={() => setNoteRegions([])}
                                        className={`min-h-[30px] rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${noteRegions.length === 0
                                            ? 'border-[#204473] bg-[#204473] text-white'
                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                            }`}
                                    >
                                        Nasional / Umum
                                    </button>
                                    {regions
                                        .filter((r) => {
                                            const rq = noteRegionSearch.trim().toLowerCase()
                                            if (!rq) return true
                                            return txt(r.NAMA_WILAYAH).toLowerCase().includes(rq)
                                        })
                                        .map((r) => {
                                            const id = txt(r.WILAYAH_ID)
                                            if (!id) return null
                                            const active = noteRegions.includes(id)
                                            return (
                                                <button
                                                    key={`nreg-${id}`}
                                                    type="button"
                                                    onClick={() =>
                                                        setNoteRegions((prev) =>
                                                            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                                                        )
                                                    }
                                                    className={`min-h-[30px] rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${active
                                                        ? 'border-[#204473] bg-[#204473] text-white'
                                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                                        }`}
                                                >
                                                    {txt(r.NAMA_WILAYAH) || id}
                                                </button>
                                            )
                                        })}
                                </div>
                            </div>
                            <label className="block text-xs font-semibold text-slate-600">
                                Isi Catatan / Informasi Tambahan
                                <textarea
                                    rows={4}
                                    required
                                    value={noteText}
                                    onChange={(e) => setNoteText(e.target.value)}
                                    placeholder="Contoh: Tambahan alokasi subsidi Urea Sumatera Barat sebesar 5.000 ton sesuai SK..."
                                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-[#25A6D9]"
                                />
                            </label>
                        </div>
                        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white px-5 py-3.5">
                            <button
                                type="button"
                                onClick={() => setNoteModalOpen(false)}
                                disabled={noteSaving}
                                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={noteSaving}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#204473] px-4 py-2 text-xs font-bold text-white hover:bg-[#19365c] disabled:opacity-50"
                            >
                                {noteSaving ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                                Simpan Catatan
                            </button>
                        </div>
                    </form>
                </div>,
                document.body
            )}

            {modul === 'Informasi' &&
                ((infoTab === 'CATATAN' && canAddNote) ||
                    (infoTab === 'DISKUSI' && canViewDiskusi && (userRole === 'ADMIN' || isSuperAdmin)) ||
                    (infoTab === 'FEEDBACK' && hasFeedbackAccess)) &&
                createPortal(
                    <button
                        type="button"
                        onClick={() => {
                            if (infoTab === 'CATATAN') {
                                openAddNoteModal()
                            } else {
                                setDiscussionComposerOpen(true)
                            }
                        }}
                        aria-label={infoTab === 'CATATAN' ? 'Tambah Catatan' : 'Buat Obrolan Baru'}
                        title={infoTab === 'CATATAN' ? 'Tambah Catatan' : 'Buat Obrolan Baru'}
                        className={`fixed bottom-5 right-4 z-30 inline-flex h-[52px] w-[52px] cursor-pointer items-center justify-center rounded-full border shadow-xl transition-[transform,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-105 active:scale-95 sm:hidden ${isEditorial
                            ? 'border-[#121212] bg-[#121212] text-white shadow-black/25 hover:bg-[#27272a]'
                            : 'border-[#204473] bg-[#204473] text-white shadow-[#204473]/30 hover:bg-[#19365c]'
                            }`}
                    >
                        <Plus size={22} strokeWidth={2.5} />
                    </button>,
                    document.body,
                )}

            {discussionComposerOpen &&
                createPortal(
                    <div
                        onClick={(e) => {
                            if (e.target === e.currentTarget && !discussionSending) setDiscussionComposerOpen(false)
                        }}
                        className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
                    >
                        <form
                            onSubmit={(e) => {
                                e.preventDefault()
                                void handleSendDiscussion(null)
                            }}
                            className="appbisa-enter flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl"
                        >
                            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                                <button
                                    type="button"
                                    onClick={() => setDiscussionComposerOpen(false)}
                                    disabled={discussionSending}
                                    className="rounded-full px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={
                                        !discussionInput.trim() ||
                                        discussionSending ||
                                        (requiresSenderName && feedbackSenderName.trim().length < 2)
                                    }
                                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-white shadow-xs transition active:scale-[0.98] disabled:opacity-45 ${isEditorial ? 'bg-[#121212] hover:bg-[#27272a]' : 'bg-[#204473] hover:bg-[#19365c]'
                                        }`}
                                >
                                    {discussionSending && <LoaderCircle size={13} className="animate-spin" />}
                                    <span>Posting</span>
                                </button>
                            </div>
                            <div className="flex items-start gap-3 p-4">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#204473] text-xs font-bold text-white">
                                    {(userUsername || 'A').slice(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1 space-y-2">
                                    {requiresSenderName && infoTab === 'FEEDBACK' && (
                                        <input
                                            type="text"
                                            required
                                            maxLength={60}
                                            value={feedbackSenderName}
                                            onChange={(e) => setFeedbackSenderName(e.target.value)}
                                            placeholder="Nama Anda (wajib diisi, mis. Budi — IT Hero)"
                                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white"
                                        />
                                    )}
                                    <textarea
                                        ref={discussionModalRef}
                                        autoFocus
                                        rows={5}
                                        maxLength={1000}
                                        value={discussionInput}
                                        onChange={(e) => setDiscussionInput(e.target.value)}
                                        placeholder={
                                            infoTab === 'FEEDBACK'
                                                ? 'Tulis masukan, laporan kendala, atau feedback aplikasi...'
                                                : 'Apa yang ingin didiskusikan atau diingatkan?'
                                        }
                                        className="min-h-[120px] max-h-[55vh] w-full resize-none overflow-y-auto border-0 bg-transparent text-sm leading-relaxed text-slate-800 outline-none transition-[height] duration-150 ease-out placeholder:text-slate-400"
                                    />
                                </div>
                            </div>
                            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">
                                <span>{infoTab === 'FEEDBACK' ? 'Terlihat oleh tim Feedback & Admin' : 'Terlihat oleh seluruh Admin'}</span>
                                <span>{discussionInput.length}/1000</span>
                            </div>
                        </form>
                    </div>,
                    document.body,
                )}

            {toast && (
                <div className="appbisa-toast fixed bottom-5 right-5 z-[110] flex max-w-sm items-center gap-2.5 rounded-2xl border border-[#55A63F]/30 bg-white px-4 py-3 text-xs font-semibold text-slate-800 shadow-xl">
                    <CheckCircle2 size={17} className="shrink-0 text-[#55A63F]" />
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
            {deleteInfoTarget && createPortal(
                <div
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="delete-info-title"
                    onClick={() => !deletingInfoId && setDeleteInfoTarget(null)}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
                    >
                        <div className="flex items-start gap-3">
                            <AlertTriangle size={24} className="mt-0.5 shrink-0 text-rose-600" />
                            <div className="min-w-0 flex-1">
                                <h3 id="delete-info-title" className="text-base font-bold text-slate-900">
                                    Konfirmasi Hapus Catatan
                                </h3>
                                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                                    Tindakan ini tidak dapat dibatalkan. Catatan Informasi berikut akan dihapus permanen:
                                </p>
                                <div className="mt-3 rounded-2xl border border-rose-100 bg-rose-50/60 px-3.5 py-2.5 text-xs">
                                    <div className="font-bold text-slate-900">
                                        {txt(deleteInfoTarget.KATEGORI) || 'Kebijakan'} · {fmtPeriod(deleteInfoTarget.PERIODE)}
                                    </div>
                                    <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                                        {txt(deleteInfoTarget.INFORMASI)}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="mt-5 flex items-center justify-end gap-2">
                            <button
                                type="button"
                                disabled={Boolean(deletingInfoId)}
                                onClick={() => setDeleteInfoTarget(null)}
                                className="inline-flex h-9 items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(deletingInfoId)}
                                onClick={() => void handleConfirmDeleteInfoNote()}
                                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-rose-600 px-5 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                            >
                                {deletingInfoId ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}
                                <span>{deletingInfoId ? 'Menghapus...' : 'Ya, Hapus'}</span>
                            </button>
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
        </div>
    )
}