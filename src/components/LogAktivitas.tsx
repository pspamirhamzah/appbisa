import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, ClipboardList, LoaderCircle, RefreshCw, Search } from 'lucide-react'
import { getAuditLogs, type AuditLogItem } from '../lib/api'

const PAGE_SIZE = 25

function formatTime(value?: string): string {
    if (!value) return '—'
    const date = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z')
    if (Number.isNaN(date.getTime())) return value
    return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function actionBadge(action: string): string {
    const a = action.toUpperCase()
    if (a === 'CREATE') return 'bg-emerald-50 text-emerald-700'
    if (a === 'UPDATE' || a === 'RESET_PASSWORD') return 'bg-blue-50 text-blue-700'
    if (a === 'DELETE') return 'bg-red-50 text-red-700'
    if (a === 'LOGIN') return 'bg-teal-50 text-teal-700'
    return 'bg-slate-100 text-slate-600'
}

export default function LogAktivitas() {
    const [logs, setLogs] = useState<AuditLogItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [search, setSearch] = useState('')
    const [filterAction, setFilterAction] = useState('')
    const [filterEntity, setFilterEntity] = useState('')
    const [page, setPage] = useState(1)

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
    }, [])

    const actions = useMemo(() => [...new Set(logs.map((l) => l.action).filter(Boolean))], [logs])
    const entities = useMemo(() => [...new Set(logs.map((l) => l.entity).filter(Boolean))], [logs])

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

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    const safePage = Math.min(page, totalPages)
    const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

    return (
        <div className="space-y-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white">
                        <ClipboardList size={22} />
                    </div>
                    <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Audit Sistem</div>
                        <h1 className="text-2xl font-bold text-slate-900">Log Aktivitas</h1>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => void loadLogs()}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Muat Ulang
                </button>
            </div>

            {error && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <AlertCircle size={18} /> {error}
                </div>
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="relative">
                        <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                        <input
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                            placeholder="Cari username, entitas, IP..."
                            className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                        />
                    </div>
                    <select
                        value={filterAction}
                        onChange={(e) => { setFilterAction(e.target.value); setPage(1) }}
                        className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                    >
                        <option value="">Semua Aksi</option>
                        {actions.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <select
                        value={filterEntity}
                        onChange={(e) => { setFilterEntity(e.target.value); setPage(1) }}
                        className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                    >
                        <option value="">Semua Modul</option>
                        {entities.map((e) => <option key={e} value={e}>{e}</option>)}
                    </select>
                </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {loading ? (
                    <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
                        <LoaderCircle size={19} className="animate-spin text-emerald-700" /> Memuat log aktivitas...
                    </div>
                ) : (
                    <div className="overflow-x-auto">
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
                                            <div className="text-[11px] text-slate-400">{log.username ? `@${log.username} · ${log.role}` : ''}</div>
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
                                    <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">Belum ada log aktivitas.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                    <span>Halaman {safePage} dari {totalPages} ({filtered.length} entri)</span>
                    <div className="flex gap-2">
                        <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Sebelumnya</button>
                        <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Berikutnya</button>
                    </div>
                </div>
            </section>
        </div>
    )
}