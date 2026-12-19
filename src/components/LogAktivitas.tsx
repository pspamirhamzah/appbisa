import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Download, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react'
import FilterSelect from './FilterSelect'
import { getAuditLogs, clearAuditLogs, getAiChatLogs, clearAiChatLogs, type AuditLogItem } from '../lib/api'
import {
    getChatAuditLog, clearChatAuditLog, downloadChatAuditLog, deduplicateAndSortAuditLogs,
    type LocalAiAuditEntry,
} from '../lib/localAi'

const PAGE_SIZE = 25

function parseLogDate(value?: string): Date | null {
    if (!value) return null
    const date = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z')
    return Number.isNaN(date.getTime()) ? null : date
}

function formatTime(value?: string): string {
    if (!value) return '—'
    const date = parseLogDate(value)
    if (!date) return value
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function actionBadge(action: string): string {
    const a = action.toUpperCase()
    if (a === 'CREATE') return 'border border-emerald-200/80 bg-emerald-50 text-emerald-700'
    if (a === 'UPDATE' || a === 'RESET_PASSWORD') return 'border border-[#25A6D9]/30 bg-[#25A6D9]/10 text-[#204473]'
    if (a === 'DELETE') return 'border border-red-200/80 bg-red-50 text-red-700'
    if (a === 'LOGIN') return 'border border-slate-200 bg-slate-100 text-slate-700'
    return 'border border-slate-200 bg-slate-50 text-slate-600'
}

export default function LogAktivitas() {
    const [logs, setLogs] = useState<AuditLogItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [filterAction, setFilterAction] = useState('')
    const [filterEntity, setFilterEntity] = useState('')
    const [page, setPage] = useState(1)
    const [activeTab, setActiveTab] = useState<'SISTEM' | 'CHAT'>('SISTEM')
    const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
    const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number; ready: boolean }>({
        left: 0,
        width: 0,
        ready: false,
    })

    useLayoutEffect(() => {
        const btn = tabBtnRefs.current[activeTab]
        if (!btn) return
        setTabIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true })
    }, [activeTab])
    const [aiLogs, setAiLogs] = useState<LocalAiAuditEntry[]>(() => getChatAuditLog())
    const [aiLogsLoading, setAiLogsLoading] = useState(false)
    const [aiSearch, setAiSearch] = useState('')
    const [exporting, setExporting] = useState(false)
    const [clearingAiLogs, setClearingAiLogs] = useState(false)
    const [clearingLogs, setClearingLogs] = useState(false)

    async function handleClearLogs() {
        if (clearingLogs) return
        setClearingLogs(true)
        setError('')
        try {
            const res = await clearAuditLogs()
            if (res && res.success === false) {
                setError(res.message || 'Gagal menghapus log akun di server.')
                await loadLogs()
                return
            }
            setLogs([])
            setPage(1)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus log akun di server.')
            await loadLogs()
        } finally {
            setClearingLogs(false)
        }
    }

    async function handleClearAiLogs() {
        if (clearingAiLogs) return
        setClearingAiLogs(true)
        try {
            clearChatAuditLog()
            const res = await clearAiChatLogs()
            if (res && res.success === false) {
                setError(res.message || 'Gagal menghapus log chat di server.')
                await loadAiLogs()
                return
            }
            setAiLogs([])
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus log chat di server.')
            await loadAiLogs()
        } finally {
            setClearingAiLogs(false)
        }
    }

    async function loadAiLogs() {
        setAiLogsLoading(true)
        const local = getChatAuditLog()
        try {
            const res = await getAiChatLogs()
            if (res.success && Array.isArray(res.data)) {
                const remote: LocalAiAuditEntry[] = res.data.map((row) => {
                    let parsedReply: LocalAiAuditEntry['reply'] = { headline: '', sources: [], followUps: [] }
                    try {
                        const raw = JSON.parse(row.reply_json)
                        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                            const obj = raw as Record<string, unknown>
                            parsedReply = {
                                ...obj,
                                headline: typeof obj.headline === 'string' ? obj.headline : '',
                                bullets: Array.isArray(obj.bullets) ? obj.bullets.filter((b): b is string => typeof b === 'string') : undefined,
                                sources: Array.isArray(obj.sources) ? obj.sources.filter((s): s is string => typeof s === 'string') : [],
                                followUps: Array.isArray(obj.followUps) ? obj.followUps.filter((f): f is string => typeof f === 'string') : [],
                            } as LocalAiAuditEntry['reply']
                        }
                    } catch {
                        // ignore invalid json
                    }
                    return {
                        id: row.id,
                        timestamp: row.created_at,
                        username: row.username || 'unknown',
                        userRole: row.user_role || undefined,
                        page: row.page || 'Umum',
                        activeYear: row.active_year || undefined,
                        question: row.question,
                        reply: parsedReply,
                    }
                })
                const seen = new Set<string>()
                const merged: LocalAiAuditEntry[] = []
                for (const item of [...remote, ...local]) {
                    const key = `${item.timestamp.slice(0, 19)}|${item.username}|${item.question}`
                    if (seen.has(key)) continue
                    seen.add(key)
                    merged.push(item)
                }
                merged.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
                setAiLogs(merged)
                return
            }
        } catch {
            // fallback to local logs
        } finally {
            setAiLogsLoading(false)
        }
        setAiLogs(local)
    }

    async function loadLogs() {
        setLoading(true)
        setError('')
        try {
            const res = await getAuditLogs()
            if (!res.success) throw new Error(res.message || 'Gagal mengambil log aktivitas.')
            setLogs(res.data ?? [])
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal mengambil log aktivitas.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void loadLogs()
        void loadAiLogs()
    }, [])

    const actions = useMemo(() => [...new Set(logs.map((l) => l.action).filter((a) => Boolean(a) && !String(a).toUpperCase().includes('MIGRATE_D1')))], [logs])
    const entities = useMemo(() => [...new Set(logs.map((l) => l.entity).filter(Boolean))], [logs])

    const stats = useMemo(() => {
        const now = new Date()
        const todayCount = logs.filter((l) => {
            const d = parseLogDate(l.created_at)
            return (
                d !== null &&
                d.getFullYear() === now.getFullYear() &&
                d.getMonth() === now.getMonth() &&
                d.getDate() === now.getDate()
            )
        }).length
        const mutationCount = logs.filter((l) => {
            const a = (l.action || '').toUpperCase()
            return a === 'CREATE' || a === 'UPDATE' || a === 'DELETE'
        }).length
        const loginCount = logs.filter((l) => (l.action || '').toUpperCase() === 'LOGIN').length
        return {
            total: logs.length,
            today: todayCount,
            mutation: mutationCount,
            login: loginCount,
        }
    }, [logs])

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return logs.filter((l) => {
            const matchQ =
                !q ||
                [l.username, l.display_name, l.action, l.entity, l.entity_id, l.ip_address]
                    .some((v) => String(v ?? '').toLowerCase().includes(q))
            return matchQ && (!filterAction || l.action === filterAction) && (!filterEntity || l.entity === filterEntity)
        })
    }, [logs, search, filterAction, filterEntity])

    const hasActiveFilter = Boolean(search.trim() || filterAction || filterEntity)
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    const safePage = Math.min(page, totalPages)
    const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

    function resetFilters() {
        setSearch('')
        setFilterAction('')
        setFilterEntity('')
        setPage(1)
    }

    return (
        <div className="space-y-4 sm:space-y-5">
            {/* Bar Kontrol: Tab Switch (Kiri) + Tombol Aksi Sejajar (Kanan) */}
            <div className="flex flex-nowrap items-center justify-between gap-2">
                <div className="relative inline-flex shrink-0 rounded-full border border-slate-200/80 bg-white/95 p-1 shadow-xs">
                    {tabIndicator.ready && (
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1 bottom-1 rounded-full bg-[#204473] shadow-xs transition-all duration-300 ease-out"
                            style={{ left: tabIndicator.left, width: tabIndicator.width }}
                        />
                    )}
                    {([
                        ['SISTEM', 'Log Akun'],
                        ['CHAT', 'Log Chat'],
                    ] as const).map(([id, label]) => (
                        <button
                            key={id}
                            ref={(el) => { tabBtnRefs.current[id] = el }}
                            type="button"
                            onClick={() => setActiveTab(id)}
                            className={`relative z-10 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors duration-200 sm:px-4 sm:text-xs ${activeTab === id ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                                }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {activeTab === 'SISTEM' ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => void loadLogs()}
                            disabled={loading}
                            title="Refresh log akun"
                            aria-label="Refresh log akun"
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#204473]/25 bg-white p-2 text-xs font-semibold text-[#204473] transition-colors duration-150 hover:bg-sky-50/70 active:scale-95 disabled:opacity-50 sm:px-3.5 sm:py-2"
                        >
                            <RefreshCw size={14} className={loading ? 'animate-spin text-[#204473]' : ''} />
                            <span className="hidden sm:inline">Refresh</span>
                        </button>
                        {logs.length > 0 && (
                            <button
                                type="button"
                                onClick={() => void handleClearLogs()}
                                disabled={clearingLogs}
                                title="Hapus seluruh log akun"
                                aria-label="Hapus seluruh log akun"
                                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-rose-200/80 bg-white p-2 text-xs font-semibold text-rose-600 transition-colors duration-150 hover:bg-rose-50/70 active:scale-95 disabled:opacity-50 sm:px-3.5 sm:py-2"
                            >
                                <Trash2 size={14} />
                                <span className="hidden sm:inline">Hapus</span>
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="flex shrink-0 items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => void loadAiLogs()}
                            disabled={aiLogsLoading}
                            title="Refresh log chat"
                            aria-label="Refresh log chat"
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#204473]/25 bg-white p-2 text-xs font-semibold text-[#204473] transition-colors duration-150 hover:bg-sky-50/70 active:scale-95 disabled:opacity-50 sm:px-3.5 sm:py-2"
                        >
                            <RefreshCw size={14} className={aiLogsLoading ? 'animate-spin text-[#204473]' : ''} />
                            <span className="hidden sm:inline">Refresh</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setExporting(true)
                                downloadChatAuditLog('json', aiLogs)
                                setTimeout(() => setExporting(false), 600)
                            }}
                            disabled={aiLogs.length === 0}
                            title="Export log chat"
                            aria-label="Export log chat"
                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#204473]/25 bg-white p-2 text-xs font-semibold text-[#204473] transition-colors duration-150 hover:bg-sky-50/70 active:scale-95 disabled:opacity-40 sm:px-3.5 sm:py-2"
                        >
                            <Download size={14} className={exporting ? 'animate-bounce text-[#204473]' : ''} />
                            <span className="hidden sm:inline">Export</span>
                        </button>
                        {aiLogs.length > 0 && (
                            <button
                                type="button"
                                onClick={() => void handleClearAiLogs()}
                                disabled={clearingAiLogs}
                                title="Hapus seluruh log chat"
                                aria-label="Hapus seluruh log chat"
                                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-rose-200/80 bg-white p-2 text-xs font-semibold text-rose-600 transition-colors duration-150 hover:bg-rose-50/70 active:scale-95 sm:px-3.5 sm:py-2"
                            >
                                <Trash2 size={14} />
                                <span className="hidden sm:inline">Hapus</span>
                            </button>
                        )}
                    </div>
                )}
            </div>

            {activeTab === 'CHAT' ? (() => {
                const uniquePatterns = deduplicateAndSortAuditLogs(aiLogs)
                const uniqueUsers = new Set(aiLogs.map((e) => (e.username || '').toLowerCase()).filter(Boolean)).size
                const freqMap = new Map<string, { label: string; count: number }>()
                for (const entry of aiLogs) {
                    const raw = (entry.question || '').trim()
                    if (!raw) continue
                    const key = raw.toLowerCase().replace(/\s+/g, ' ')
                    const prev = freqMap.get(key)
                    if (prev) prev.count += 1
                    else freqMap.set(key, { label: raw, count: 1 })
                }
                const topQuestions = [...freqMap.values()].sort((a, b) => b.count - a.count).slice(0, 5)
                const q = aiSearch.trim().toLowerCase()
                const filteredAiLogs = q
                    ? aiLogs.filter(
                        (e) =>
                            (e.question || '').toLowerCase().includes(q) ||
                            (e.username || '').toLowerCase().includes(q) ||
                            (e.page || '').toLowerCase().includes(q) ||
                            (e.reply?.headline || '').toLowerCase().includes(q),
                    )
                    : aiLogs
                return (
                    <div className="space-y-3">
                        <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
                            <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
                                <p className="text-[11px] font-semibold text-slate-500">Total Percakapan</p>
                                <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:text-xl">{aiLogs.length}</div>
                            </div>
                            <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
                                <p className="text-[11px] font-semibold text-slate-500">Pertanyaan Unik</p>
                                <div className="mt-1 text-lg font-bold tabular-nums text-[#204473] sm:text-xl">{uniquePatterns.length}</div>
                            </div>
                            <div className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
                                <p className="text-[11px] font-semibold text-slate-500">Pengguna Aktif</p>
                                <div className="mt-1 text-lg font-bold tabular-nums text-emerald-700 sm:text-xl">{uniqueUsers}</div>
                            </div>
                        </section>

                        <section className="rounded-2xl border border-slate-200/90 bg-white shadow-sm">
                            <div className="border-b border-slate-100 p-4 sm:p-5">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <h2 className="text-sm font-bold text-slate-900">Log Percakapan BISAin Aja · Asisten</h2>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            Menampilkan {filteredAiLogs.length} dari {aiLogs.length} percakapan terekam.
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={aiSearch}
                                            onChange={(e) => setAiSearch(e.target.value)}
                                            placeholder="Cari pertanyaan, user, halaman..."
                                            className="w-full rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#25A6D9] focus:bg-white sm:w-64"
                                        />
                                        {aiSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setAiSearch('')}
                                                className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                            >
                                                Reset
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {topQuestions.length > 0 && (
                                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] font-semibold text-slate-500">Sering ditanyakan:</span>
                                        {topQuestions.map((tq) => (
                                            <button
                                                key={tq.label}
                                                type="button"
                                                onClick={() => setAiSearch(tq.label)}
                                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-[#25A6D9]/50 hover:bg-sky-50 hover:text-[#204473]"
                                            >
                                                <span className="max-w-[200px] truncate">{tq.label}</span>
                                                <span className="rounded-full bg-slate-200/80 px-1.5 text-[10px] font-bold text-slate-700">{tq.count}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div className="p-4 sm:p-5">
                                {filteredAiLogs.length === 0 ? (
                                    <p className="text-xs text-slate-400">
                                        {aiLogs.length === 0 ? 'Belum ada riwayat percakapan chat yang terekam.' : 'Tidak ada percakapan yang cocok dengan pencarian.'}
                                    </p>
                                ) : (
                                    <div className="space-y-2.5">
                                        {filteredAiLogs.map((entry) => (
                                            <div key={entry.id} className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                                                    <span className="font-semibold text-slate-700">@{entry.username} · {entry.page}</span>
                                                    <span>{new Date(entry.timestamp).toLocaleString('id-ID')}</span>
                                                </div>
                                                <p className="mt-1 font-medium text-slate-800">{entry.question}</p>
                                                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{entry.reply.headline}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                )
            })() : (
                <>

                    {error && (
                        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                            <AlertCircle size={18} className="shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* Ringkasan KPI Mini (2x2 di HP, 4 kolom di Desktop) */}
                    <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                            <div className="text-[11px] font-semibold text-slate-500">Total Log</div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 sm:text-xl">{stats.total}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                            <div className="text-[11px] font-semibold text-slate-500">Hari Ini</div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-[#204473] sm:text-xl">{stats.today}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                            <div className="text-[11px] font-semibold text-slate-500">Ubah Data</div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-emerald-700 sm:text-xl">{stats.mutation}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                            <div className="text-[11px] font-semibold text-slate-500">Aktivitas Login</div>
                            <div className="mt-1 text-lg font-bold tabular-nums text-[#25A6D9] sm:text-xl">{stats.login}</div>
                        </div>
                    </section>

                    {/* Filter & Pencarian */}
                    <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:gap-3">
                            <div className="relative sm:col-span-5">
                                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    value={search}
                                    onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                                    placeholder="Cari username, modul, ID, IP..."
                                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-[#25A6D9] focus:ring-2 focus:ring-[#25A6D9]/15"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2.5 sm:col-span-7 sm:flex sm:items-center sm:gap-3">
                                <div className="w-full sm:flex-1">
                                    <FilterSelect
                                        ariaLabel="Filter Aksi Log"
                                        value={filterAction}
                                        onChange={(val) => { setFilterAction(val); setPage(1) }}
                                        options={[
                                            { value: '', label: 'Semua Aksi' },
                                            ...actions.map((a) => ({ value: a, label: a })),
                                        ]}
                                        buttonClassName="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:border-[#25A6D9]"
                                    />
                                </div>
                                <div className="w-full sm:flex-1">
                                    <FilterSelect
                                        ariaLabel="Filter Modul Log"
                                        value={filterEntity}
                                        onChange={(val) => { setFilterEntity(val); setPage(1) }}
                                        options={[
                                            { value: '', label: 'Semua Modul' },
                                            ...entities.map((e) => ({ value: e, label: e })),
                                        ]}
                                        buttonClassName="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 hover:border-[#25A6D9]"
                                    />
                                </div>
                                {hasActiveFilter && (
                                    <button
                                        type="button"
                                        onClick={resetFilters}
                                        className="col-span-2 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 sm:col-span-1"
                                    >
                                        <RotateCcw size={13} /> Reset
                                    </button>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* Daftar Log (Card di HP, Tabel di Desktop) */}
                    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                        {loading ? (
                            <div className="space-y-3 p-4">
                                <div className="space-y-2.5 sm:hidden">
                                    {Array.from({ length: 4 }).map((_, idx) => (
                                        <div key={idx} className="rounded-xl border border-slate-100 p-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="appbisa-shimmer h-5 w-20 rounded-full" />
                                                <div className="appbisa-shimmer h-3.5 w-28 rounded-md" />
                                            </div>
                                            <div className="appbisa-shimmer mt-2.5 h-4 w-44 rounded-md" />
                                            <div className="appbisa-shimmer mt-2 h-3 w-32 rounded-md" />
                                        </div>
                                    ))}
                                </div>
                                <div className="hidden space-y-2.5 sm:block">
                                    {Array.from({ length: 6 }).map((_, idx) => (
                                        <div key={idx} className="appbisa-shimmer h-10 w-full rounded-lg" />
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* Tampilan HP (< sm): Card Timeline */}
                                <div className="divide-y divide-slate-100 sm:hidden">
                                    {visible.map((log) => (
                                        <div key={log.id} className="space-y-2 p-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex min-w-0 items-center gap-1.5">
                                                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${actionBadge(log.action)}`}>
                                                        {log.action}
                                                    </span>
                                                    <span className="truncate text-xs font-semibold text-slate-700">{log.entity}</span>
                                                </div>
                                                <span className="shrink-0 text-[11px] text-slate-400">{formatTime(log.created_at)}</span>
                                            </div>

                                            <div className="flex items-baseline justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-semibold text-slate-800">
                                                        {log.display_name || log.username || '—'}
                                                    </div>
                                                    {log.username && (
                                                        <div className="truncate text-[11px] text-slate-400">
                                                            @{log.username}{log.role ? ` · ${log.role}` : ''}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
                                                <span className="truncate font-mono">ID: {log.entity_id || '—'}</span>
                                                <span className="ml-auto shrink-0">IP: {log.ip_address || '—'}</span>
                                            </div>
                                        </div>
                                    ))}
                                    {visible.length === 0 && (
                                        <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-10 text-center text-sm text-slate-400">
                                            <span>{hasActiveFilter ? 'Tidak ada log yang cocok dengan filter.' : 'Belum ada log aktivitas.'}</span>
                                            {hasActiveFilter && (
                                                <button
                                                    type="button"
                                                    onClick={resetFilters}
                                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                                                >
                                                    <RotateCcw size={12} /> Reset Filter
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Tampilan Desktop (>= sm): Tabel */}
                                <div className="hidden overflow-x-auto sm:block">
                                    <table className="w-full min-w-[800px] text-left text-xs">
                                        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                                            <tr>
                                                <th className="px-4 py-3">Waktu</th>
                                                <th className="px-4 py-3">Pengguna</th>
                                                <th className="px-4 py-3">Aksi</th>
                                                <th className="px-4 py-3">Modul</th>
                                                <th className="px-4 py-3">ID Target</th>
                                                <th className="px-4 py-3">IP Address</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visible.map((log) => (
                                                <tr key={log.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                                                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatTime(log.created_at)}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="font-semibold text-slate-800">{log.display_name || log.username || '—'}</div>
                                                        <div className="text-[11px] text-slate-400">
                                                            {log.username ? `@${log.username}${log.role ? ` · ${log.role}` : ''}` : ''}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${actionBadge(log.action)}`}>
                                                            {log.action}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 font-medium text-slate-700">{log.entity}</td>
                                                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{log.entity_id || '—'}</td>
                                                    <td className="px-4 py-3 text-slate-500">{log.ip_address || '—'}</td>
                                                </tr>
                                            ))}
                                            {visible.length === 0 && (
                                                <tr>
                                                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                                                        <div className="flex flex-col items-center justify-center gap-2.5">
                                                            <span>{hasActiveFilter ? 'Tidak ada log yang cocok dengan filter.' : 'Belum ada log aktivitas.'}</span>
                                                            {hasActiveFilter && (
                                                                <button
                                                                    type="button"
                                                                    onClick={resetFilters}
                                                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                                                                >
                                                                    <RotateCcw size={12} /> Reset Filter
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}

                        <div className="flex flex-col items-center justify-between gap-2.5 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:flex-row">
                            <span>Halaman {safePage} dari {totalPages} ({filtered.length} entri)</span>
                            <div className="flex w-full gap-2 sm:w-auto">
                                <button
                                    type="button"
                                    disabled={safePage <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold transition hover:bg-slate-50 disabled:opacity-40 sm:flex-none"
                                >
                                    Sebelumnya
                                </button>
                                <button
                                    type="button"
                                    disabled={safePage >= totalPages}
                                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                    className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold transition hover:bg-slate-50 disabled:opacity-40 sm:flex-none"
                                >
                                    Berikutnya
                                </button>
                            </div>
                        </div>
                    </section>
                </>
            )}
        </div>
    )
}