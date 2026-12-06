import { useMemo, useState } from 'react'
import ReactECharts from 'echarts-for-react'
import {
    Activity,
    BarChart3,
    ChevronLeft,
    ChevronRight,
    Factory,
    Globe2,
    Package,
    Search,
    Sparkles,
    TrendingUp,
    Warehouse,
} from 'lucide-react'
import type { DataRecord } from '../lib/api'

export type ModulType =
    | 'Penjualan'
    | 'Stok'
    | 'Distribusi'
    | 'Lini 1'
    | 'Harga Global'
    | 'Informasi AI'

interface ModulOperasionalProps {
    modul: ModulType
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
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const PAGE_SIZE = 20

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

export default function ModulOperasional({
    modul,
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
}: ModulOperasionalProps) {
    const [year, setYear] = useState('')
    const [filterSector, setFilterSector] = useState('')
    const [filterProduct, setFilterProduct] = useState('')
    const [filterRegion, setFilterRegion] = useState('')
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)

    const sectorName = (id: unknown) =>
        txt(sectors.find((i) => txt(i.SEKTOR_ID) === txt(id))?.NAMA_SEKTOR) || txt(id) || '—'
    const productName = (id: unknown) =>
        txt(products.find((i) => txt(i.PRODUK_ID) === txt(id))?.NAMA_PRODUK) || txt(id) || '—'
    const regionName = (id: unknown) =>
        txt(regions.find((i) => txt(i.WILAYAH_ID) === txt(id))?.NAMA_WILAYAH) || txt(id) || '—'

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
            case 'Informasi AI':
                return infoAiData
        }
    }, [modul, salesData, korporasiData, stockData, distribusiData, lini1Data, hargaGlobalData, infoAiData])

    const years = useMemo(() => {
        const set = new Set(rawRows.map((r) => txt(r.PERIODE).slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))
        return [...set].sort((a, b) => Number(b) - Number(a))
    }, [rawRows])

    const activeYear = year && years.includes(year) ? year : years[0] ?? ''

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        return rawRows.filter((r) => {
            if (activeYear && !txt(r.PERIODE).startsWith(activeYear)) return false
            if (filterSector && txt(r.SEKTOR_ID) !== filterSector) return false
            if (filterProduct) {
                if (modul === 'Harga Global') {
                    if (txt(r.PRODUK).toUpperCase() !== filterProduct.toUpperCase()) return false
                } else if (txt(r.PRODUK_ID) !== filterProduct) {
                    return false
                }
            }
            if (filterRegion && txt(r.WILAYAH_ID) !== filterRegion) return false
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
    }, [rawRows, activeYear, filterSector, filterProduct, filterRegion, search, modul, sectors, products, regions])

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    const safePage = Math.min(page, totalPages)
    const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

    // =====================================================
    // GRAFIK & KPI PER MODUL
    // =====================================================

    const chartOption = useMemo(() => {
        if (modul === 'Penjualan') {
            const byRegion: Record<string, number> = {}
            filtered.forEach((r) => {
                if (txt(r.JENIS_DATA).toUpperCase() !== 'REALISASI') return
                const label = r.WILAYAH_ID ? regionName(r.WILAYAH_ID) : txt(r.PASAR) || 'KORPORASI'
                byRegion[label] = (byRegion[label] ?? 0) + num(r.TONASE)
            })
            const top = Object.entries(byRegion)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 10)
            return {
                tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${fmt(v)} ton` },
                grid: { left: 10, right: 20, top: 15, bottom: 20, containLabel: true },
                xAxis: { type: 'value', axisLabel: { color: '#64748b', fontSize: 10 } },
                yAxis: {
                    type: 'category',
                    data: top.map((i) => i[0]).reverse(),
                    axisLabel: { color: '#334155', fontSize: 11 },
                },
                series: [
                    {
                        name: 'Realisasi',
                        type: 'bar',
                        data: top.map((i) => i[1]).reverse(),
                        itemStyle: { color: '#059669', borderRadius: [0, 6, 6, 0] },
                    },
                ],
            }
        }

        if (modul === 'Stok') {
            const byMonth = Array.from({ length: 12 }, () => 0)
            filtered.forEach((r) => {
                const m = Number(txt(r.PERIODE).slice(5, 7))
                if (m >= 1 && m <= 12) byMonth[m - 1] += num(r.TONASE)
            })
            return {
                tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${fmt(v)} ton` },
                grid: { left: 15, right: 20, top: 20, bottom: 25, containLabel: true },
                xAxis: { type: 'category', data: MONTHS, axisLabel: { color: '#64748b', fontSize: 10 } },
                yAxis: { type: 'value', axisLabel: { color: '#64748b', fontSize: 10 } },
                series: [
                    {
                        name: 'Stok Aktual',
                        type: 'bar',
                        data: byMonth,
                        itemStyle: { color: '#0284c7', borderRadius: [6, 6, 0, 0] },
                    },
                ],
            }
        }

        if (modul === 'Distribusi') {
            const byTransport: Record<string, number> = {}
            filtered.forEach((r) => {
                const key = `${txt(r.TRANSPORTASI) || 'LAINNYA'} · ${txt(r.KEMASAN) || '-'}`
                byTransport[key] = (byTransport[key] ?? 0) + num(r.TONASE)
            })
            const data = Object.entries(byTransport).map(([name, value]) => ({ name, value }))
            return {
                tooltip: { trigger: 'item', formatter: (p: { name: string; value: number; percent: number }) => `${p.name}<br/>${fmt(p.value)} ton (${p.percent}%)` },
                legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
                series: [
                    {
                        type: 'pie',
                        radius: ['42%', '70%'],
                        center: ['50%', '43%'],
                        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
                        label: { show: false },
                        data,
                    },
                ],
            }
        }

        if (modul === 'Lini 1') {
            const prod = Array.from({ length: 12 }, () => 0)
            const curah = Array.from({ length: 12 }, () => 0)
            const sub = Array.from({ length: 12 }, () => 0)
            const nonsub = Array.from({ length: 12 }, () => 0)
            filtered.forEach((r) => {
                const m = Number(txt(r.PERIODE).slice(5, 7))
                if (m < 1 || m > 12) return
                prod[m - 1] += num(r.PRODUKSI)
                curah[m - 1] += num(r.CURAH)
                sub[m - 1] += num(r.SUBSIDI)
                nonsub[m - 1] += num(r.NON_SUBSIDI)
            })
            return {
                tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${fmt(v)} ton` },
                legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
                grid: { left: 15, right: 20, top: 20, bottom: 45, containLabel: true },
                xAxis: { type: 'category', data: MONTHS, axisLabel: { color: '#64748b', fontSize: 10 } },
                yAxis: { type: 'value', axisLabel: { color: '#64748b', fontSize: 10 } },
                series: [
                    { name: 'Produksi', type: 'bar', data: prod, itemStyle: { color: '#059669' } },
                    { name: 'Curah', type: 'line', smooth: true, data: curah },
                    { name: 'Subsidi', type: 'line', smooth: true, data: sub },
                    { name: 'Non-Subsidi', type: 'line', smooth: true, data: nonsub },
                ],
            }
        }

        if (modul === 'Harga Global') {
            const markets = [...new Set(filtered.map((r) => txt(r.WILAYAH_PASAR)).filter(Boolean))]
            const series = markets.map((market) => {
                const vals = Array.from({ length: 12 }, () => null as number | null)
                filtered
                    .filter((r) => txt(r.WILAYAH_PASAR) === market)
                    .forEach((r) => {
                        const m = Number(txt(r.PERIODE).slice(5, 7))
                        if (m >= 1 && m <= 12) vals[m - 1] = num(r.HARGA)
                    })
                return { name: market, type: 'line', smooth: true, connectNulls: true, data: vals }
            })
            return {
                tooltip: { trigger: 'axis', valueFormatter: (v: number) => (v !== null ? `$${fmt(v)}` : '—') },
                legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
                grid: { left: 15, right: 20, top: 20, bottom: 45, containLabel: true },
                xAxis: { type: 'category', data: MONTHS, axisLabel: { color: '#64748b', fontSize: 10 } },
                yAxis: { type: 'value', axisLabel: { color: '#64748b', fontSize: 10 } },
                series,
            }
        }

        return null
    }, [modul, filtered, regions])

    // KPI ringkasan atas per modul
    const summaryCards = useMemo(() => {
        if (modul === 'Penjualan') {
            const alokasi = filtered.filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'ALOKASI').reduce((s, r) => s + num(r.TONASE), 0)
            const realisasi = filtered.filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'REALISASI').reduce((s, r) => s + num(r.TONASE), 0)
            const pct = alokasi > 0 ? (realisasi / alokasi) * 100 : 0
            return [
                { label: 'Total Realisasi', value: `${fmt(realisasi)} ton`, sub: `Tahun ${activeYear || 'Semua'}` },
                { label: 'Total Alokasi', value: `${fmt(alokasi)} ton`, sub: `${filtered.length.toLocaleString('id-ID')} baris` },
                { label: 'Pencapaian', value: `${fmt(pct, 1)}%`, sub: 'Realisasi vs Alokasi' },
            ]
        }
        if (modul === 'Stok') {
            const total = filtered.reduce((s, r) => s + num(r.TONASE), 0)
            const wilayahCount = new Set(filtered.map((r) => txt(r.WILAYAH_ID)).filter(Boolean)).size
            return [
                { label: 'Akumulasi Stok Aktual', value: `${fmt(total)} ton`, sub: `Tahun ${activeYear || 'Semua'}` },
                { label: 'Cakupan Wilayah', value: `${wilayahCount} Provinsi`, sub: 'Wilayah tercatat' },
                { label: 'Jumlah Record', value: filtered.length.toLocaleString('id-ID'), sub: 'Data stok aktual' },
            ]
        }
        if (modul === 'Distribusi') {
            const total = filtered.reduce((s, r) => s + num(r.TONASE), 0)
            const truk = filtered.filter((r) => txt(r.TRANSPORTASI).toUpperCase() === 'TRUK').reduce((s, r) => s + num(r.TONASE), 0)
            const kapal = filtered.filter((r) => txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL').reduce((s, r) => s + num(r.TONASE), 0)
            return [
                { label: 'Total Distribusi', value: `${fmt(total)} ton`, sub: `${filtered.length.toLocaleString('id-ID')} pengiriman` },
                { label: 'Via Truk', value: `${fmt(truk)} ton`, sub: `${total > 0 ? fmt((truk / total) * 100, 1) : 0}% porsi` },
                { label: 'Via Kapal', value: `${fmt(kapal)} ton`, sub: `${total > 0 ? fmt((kapal / total) * 100, 1) : 0}% porsi` },
            ]
        }
        if (modul === 'Lini 1') {
            const prod = filtered.reduce((s, r) => s + num(r.PRODUKSI), 0)
            const curah = filtered.reduce((s, r) => s + num(r.CURAH), 0)
            const kantong = filtered.reduce((s, r) => s + num(r.SUBSIDI) + num(r.NON_SUBSIDI), 0)
            return [
                { label: 'Total Produksi Lini 1', value: `${fmt(prod)} ton`, sub: `Tahun ${activeYear || 'Semua'}` },
                { label: 'Pengeluaran Curah', value: `${fmt(curah)} ton`, sub: 'Stok/muat curah' },
                { label: 'Subsidi + Non-Subsidi', value: `${fmt(kantong)} ton`, sub: 'Inbag Lini 1' },
            ]
        }
        if (modul === 'Harga Global') {
            const avg = filtered.length > 0 ? filtered.reduce((s, r) => s + num(r.HARGA), 0) / filtered.length : 0
            const max = filtered.reduce((m, r) => Math.max(m, num(r.HARGA)), 0)
            const markets = new Set(filtered.map((r) => txt(r.WILAYAH_PASAR)).filter(Boolean)).size
            return [
                { label: 'Rata-rata Harga', value: `$${fmt(avg)}`, sub: 'USD / ton' },
                { label: 'Harga Tertinggi', value: `$${fmt(max)}`, sub: `Tahun ${activeYear || 'Semua'}` },
                { label: 'Wilayah Pasar', value: `${markets} Pasar`, sub: `${filtered.length} titik harga` },
            ]
        }
        return [
            { label: 'Total Catatan AI', value: filtered.length.toLocaleString('id-ID'), sub: 'Kebijakan & wawasan' },
            { label: 'Periode Tercatat', value: `${new Set(filtered.map((r) => txt(r.PERIODE))).size} Bulan`, sub: `Tahun ${activeYear || 'Semua'}` },
            { label: 'Kategori', value: `${new Set(filtered.map((r) => txt(r.KATEGORI)).filter(Boolean)).size} Topik`, sub: 'INFO_AI' },
        ]
    }, [modul, filtered, activeYear])

    const headerIcon = {
        Penjualan: TrendingUp,
        Stok: Warehouse,
        Distribusi: Package,
        'Lini 1': Factory,
        'Harga Global': Globe2,
        'Informasi AI': Sparkles,
    }[modul]
    const Icon = headerIcon

    return (
        <div className="space-y-6">
            {/* Header Modul */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm">
                        <Icon size={24} />
                    </div>
                    <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Modul Operasional</div>
                        <h1 className="text-2xl font-bold text-slate-900">{modul}</h1>
                    </div>
                </div>
            </div>

            {/* KPI Ringkas */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {summaryCards.map((c) => (
                    <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="text-xs font-semibold text-slate-500">{c.label}</div>
                        <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{c.value}</div>
                        <div className="mt-1 text-xs text-slate-400">{c.sub}</div>
                    </div>
                ))}
            </div>

            {/* Filter Bar */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="relative">
                        <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                        <input
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                            placeholder="Cari data..."
                            className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                        />
                    </div>

                    <select
                        value={activeYear}
                        onChange={(e) => { setYear(e.target.value); setPage(1) }}
                        className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700"
                    >
                        <option value="">Semua Tahun</option>
                        {years.map((y) => <option key={y} value={y}>Tahun {y}</option>)}
                    </select>

                    {['Penjualan', 'Distribusi', 'Informasi AI'].includes(modul) && (
                        <select
                            value={filterSector}
                            onChange={(e) => { setFilterSector(e.target.value); setPage(1) }}
                            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700"
                        >
                            <option value="">Semua Sektor</option>
                            {sectors.map((s) => (
                                <option key={txt(s.SEKTOR_ID)} value={txt(s.SEKTOR_ID)}>{txt(s.NAMA_SEKTOR)}</option>
                            ))}
                        </select>
                    )}

                    {modul === 'Harga Global' ? (
                        <select
                            value={filterProduct}
                            onChange={(e) => { setFilterProduct(e.target.value); setPage(1) }}
                            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700"
                        >
                            <option value="">Semua Produk</option>
                            <option value="UREA">UREA</option>
                            <option value="AMMONIA">AMMONIA</option>
                        </select>
                    ) : (
                        <select
                            value={filterProduct}
                            onChange={(e) => { setFilterProduct(e.target.value); setPage(1) }}
                            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700"
                        >
                            <option value="">Semua Produk</option>
                            {products.map((p) => (
                                <option key={txt(p.PRODUK_ID)} value={txt(p.PRODUK_ID)}>{txt(p.NAMA_PRODUK)}</option>
                            ))}
                        </select>
                    )}

                    {['Penjualan', 'Stok', 'Distribusi', 'Informasi AI'].includes(modul) && (
                        <select
                            value={filterRegion}
                            onChange={(e) => { setFilterRegion(e.target.value); setPage(1) }}
                            className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700"
                        >
                            <option value="">Semua Provinsi</option>
                            {regions.map((w) => (
                                <option key={txt(w.WILAYAH_ID)} value={txt(w.WILAYAH_ID)}>{txt(w.NAMA_WILAYAH)}</option>
                            ))}
                        </select>
                    )}
                </div>
            </section>

            {/* Grafik Visualisasi */}
            {chartOption && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-center justify-between">
                        <div>
                            <h2 className="text-sm font-bold text-slate-800">Visualisasi {modul}</h2>
                            <p className="mt-0.5 text-xs text-slate-400">Periode {activeYear || 'Semua Tahun'}</p>
                        </div>
                        <BarChart3 size={20} className="text-emerald-700" />
                    </div>
                    {filtered.length > 0 ? (
                        <ReactECharts option={chartOption} style={{ height: 300, width: '100%' }} notMerge lazyUpdate />
                    ) : (
                        <div className="flex h-48 items-center justify-center text-sm text-slate-400">Tidak ada data untuk filter ini.</div>
                    )}
                </section>
            )}

            {/* Tampilan Khusus Informasi AI (Cards) atau Tabel Detail */}
            {modul === 'Informasi AI' ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {visible.map((r, i) => (
                        <div key={txt(r.INFO_ID) || i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                                    {txt(r.KATEGORI) || 'Kebijakan'}
                                </span>
                                <span className="text-xs font-medium text-slate-400">{fmtPeriod(r.PERIODE)}</span>
                            </div>
                            <p className="text-sm leading-6 text-slate-700">{txt(r.INFORMASI)}</p>
                            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                                <span>Sektor: <strong>{sectorName(r.SEKTOR_ID)}</strong></span>
                                <span>·</span>
                                <span>Produk: <strong>{productName(r.PRODUK_ID)}</strong></span>
                                <span>·</span>
                                <span>Wilayah: <strong>{regionName(r.WILAYAH_ID)}</strong></span>
                            </div>
                        </div>
                    ))}
                    {visible.length === 0 && (
                        <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
                            Belum ada catatan Informasi AI yang sesuai filter.
                        </div>
                    )}
                </div>
            ) : (
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                        <h2 className="text-sm font-bold text-slate-800">Rincian Data {modul}</h2>
                        <span className="text-xs text-slate-500">{filtered.length.toLocaleString('id-ID')} baris</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-xs">
                            <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Periode</th>
                                    {modul === 'Penjualan' && <>
                                        <th className="px-4 py-3">Sektor</th>
                                        <th className="px-4 py-3">Produk</th>
                                        <th className="px-4 py-3">Wilayah / Pasar</th>
                                        <th className="px-4 py-3">Jenis</th>
                                        <th className="px-4 py-3 text-right">Tonase</th>
                                    </>}
                                    {modul === 'Stok' && <>
                                        <th className="px-4 py-3">Produk</th>
                                        <th className="px-4 py-3">Provinsi</th>
                                        <th className="px-4 py-3">Jenis Stok</th>
                                        <th className="px-4 py-3 text-right">Tonase</th>
                                    </>}
                                    {modul === 'Distribusi' && <>
                                        <th className="px-4 py-3">Provinsi</th>
                                        <th className="px-4 py-3">Sektor</th>
                                        <th className="px-4 py-3">Produk</th>
                                        <th className="px-4 py-3">Kemasan</th>
                                        <th className="px-4 py-3">Transportasi</th>
                                        <th className="px-4 py-3 text-right">Tonase</th>
                                    </>}
                                    {modul === 'Lini 1' && <>
                                        <th className="px-4 py-3">Produk</th>
                                        <th className="px-4 py-3 text-right">Produksi</th>
                                        <th className="px-4 py-3 text-right">Curah</th>
                                        <th className="px-4 py-3 text-right">Subsidi</th>
                                        <th className="px-4 py-3 text-right">Non-Subsidi</th>
                                    </>}
                                    {modul === 'Harga Global' && <>
                                        <th className="px-4 py-3">Produk</th>
                                        <th className="px-4 py-3">Wilayah Pasar</th>
                                        <th className="px-4 py-3 text-right">Harga (USD)</th>
                                    </>}
                                </tr>
                            </thead>
                            <tbody>
                                {visible.map((r, i) => (
                                    <tr key={txt(r.RECORD_ID) || i} className="border-t border-slate-100 hover:bg-slate-50/70">
                                        <td className="px-4 py-3 font-semibold text-slate-700">{fmtPeriod(r.PERIODE)}</td>
                                        {modul === 'Penjualan' && <>
                                            <td className="px-4 py-3">{sectorName(r.SEKTOR_ID)}</td>
                                            <td className="px-4 py-3 font-medium">{productName(r.PRODUK_ID)}</td>
                                            <td className="px-4 py-3">{r.WILAYAH_ID ? regionName(r.WILAYAH_ID) : txt(r.PASAR) || '—'}</td>
                                            <td className="px-4 py-3">
                                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${txt(r.JENIS_DATA).toUpperCase() === 'ALOKASI' ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700'}`}>
                                                    {txt(r.JENIS_DATA)}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums">{fmt(num(r.TONASE))}</td>
                                        </>}
                                        {modul === 'Stok' && <>
                                            <td className="px-4 py-3 font-medium">{productName(r.PRODUK_ID)}</td>
                                            <td className="px-4 py-3">{regionName(r.WILAYAH_ID)}</td>
                                            <td className="px-4 py-3">{txt(r.JENIS_STOK)}</td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums">{fmt(num(r.TONASE))}</td>
                                        </>}
                                        {modul === 'Distribusi' && <>
                                            <td className="px-4 py-3">{regionName(r.WILAYAH_ID)}</td>
                                            <td className="px-4 py-3">{sectorName(r.SEKTOR_ID)}</td>
                                            <td className="px-4 py-3 font-medium">{productName(r.PRODUK_ID)}</td>
                                            <td className="px-4 py-3">{txt(r.KEMASAN)}</td>
                                            <td className="px-4 py-3">{txt(r.TRANSPORTASI)}</td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums">{fmt(num(r.TONASE))}</td>
                                        </>}
                                        {modul === 'Lini 1' && <>
                                            <td className="px-4 py-3 font-medium">{productName(r.PRODUK_ID)}</td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums">{fmt(num(r.PRODUKSI))}</td>
                                            <td className="px-4 py-3 text-right tabular-nums">{fmt(num(r.CURAH))}</td>
                                            <td className="px-4 py-3 text-right tabular-nums">{fmt(num(r.SUBSIDI))}</td>
                                            <td className="px-4 py-3 text-right tabular-nums">{fmt(num(r.NON_SUBSIDI))}</td>
                                        </>}
                                        {modul === 'Harga Global' && <>
                                            <td className="px-4 py-3 font-medium">{txt(r.PRODUK)}</td>
                                            <td className="px-4 py-3">{txt(r.WILAYAH_PASAR)}</td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums">${fmt(num(r.HARGA))}</td>
                                        </>}
                                    </tr>
                                ))}
                                {visible.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-400">
                                            <Activity className="mx-auto mb-2 text-slate-300" size={28} />
                                            Tidak ada data yang cocok.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                        <span>Halaman {safePage} dari {totalPages}</span>
                        <div className="flex gap-2">
                            <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40"><ChevronLeft size={14} /> Sebelumnya</button>
                            <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40">Berikutnya <ChevronRight size={14} /></button>
                        </div>
                    </div>
                </section>
            )}
        </div>
    )
}