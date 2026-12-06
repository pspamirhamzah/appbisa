import { useMemo, useState } from 'react'
import ReactECharts from 'echarts-for-react'
import {
    Activity,
    ArrowDown,
    ArrowDownRight,
    ArrowUp,
    ArrowUpDown,
    ArrowUpRight,
    BarChart3,
    CalendarDays,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Download,
    Factory,
    Globe2,
    Package,
    Scale,
    Search,
    Sparkles,
    Target,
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

type SortDir = 'asc' | 'desc'
type SalesTableTab = 'REALISASI' | 'ALOKASI' | 'CAPAIAN'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTHS_UPPER = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES']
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
    if (pct >= 85) return 'text-emerald-700 bg-emerald-50'
    if (pct >= 60) return 'text-amber-700 bg-amber-50'
    return 'text-rose-700 bg-rose-50'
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
    const [salesTab, setSalesTab] = useState<SalesTableTab>('REALISASI')
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)

    // Opsi Grafik, Accordion HP, & Sorting Tabel
    const [showAllRegions, setShowAllRegions] = useState(false)
    const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({})
    const [matrixSortKey, setMatrixSortKey] = useState<'LABEL' | 'TOTAL'>('TOTAL')
    const [matrixSortDir, setMatrixSortDir] = useState<SortDir>('desc')
    const [sortKey, setSortKey] = useState<string>('PERIODE')
    const [sortDir, setSortDir] = useState<SortDir>('desc')

    const sectorName = (id: unknown) =>
        txt(sectors.find((i) => txt(i.SEKTOR_ID) === txt(id))?.NAMA_SEKTOR) || txt(id) || '—'
    const productName = (id: unknown) =>
        txt(products.find((i) => txt(i.PRODUK_ID) === txt(id))?.NAMA_PRODUK) || txt(id) || '—'
    const regionName = (id: unknown) =>
        txt(regions.find((i) => txt(i.WILAYAH_ID) === txt(id))?.NAMA_WILAYAH) || txt(id) || '—'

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
            case 'Informasi AI':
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

    const activeSector =
        modul === 'Penjualan'
            ? filterSector && sectorChips.some((s) => s.id === filterSector)
                ? filterSector
                : sectorChips[0]?.id ?? 'SEC001'
            : filterSector && sectors.some((s) => txt(s.SEKTOR_ID) === filterSector)
              ? filterSector
              : ''

    const rowsBySector = useMemo(() => {
        if (!activeSector) return rawRows
        return rawRows.filter((r) => txt(r.SEKTOR_ID) === activeSector)
    }, [rawRows, activeSector])

    const years = useMemo(() => {
        const set = new Set(rowsBySector.map((r) => txt(r.PERIODE).slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))
        return [...set].sort((a, b) => Number(b) - Number(a))
    }, [rowsBySector])

    const activeYear = year && years.includes(year) ? year : years[0] ?? ''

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

    const activeProduct =
        filterProduct && availableProducts.some((p) => p.id === filterProduct)
            ? filterProduct
            : defaultProductId

    const rowsByProduct = useMemo(() => {
        if (!activeProduct) return rowsByYear
        if (modul === 'Harga Global') {
            return rowsByYear.filter((r) => txt(r.PRODUK).toUpperCase() === activeProduct.toUpperCase())
        }
        return rowsByYear.filter((r) => txt(r.PRODUK_ID) === activeProduct)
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
                    realisasi: number[]
                    alokasi: number[]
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

        const byProv: Record<string, { realisasi: number[]; alokasi: number[] }> = {}
        filtered.forEach((r) => {
            const m = Number(txt(r.PERIODE).slice(5, 7))
            if (m < 1 || m > 12) return
            const label = r.WILAYAH_ID ? regionName(r.WILAYAH_ID) : txt(r.PASAR) || 'KORPORASI'
            if (!byProv[label]) {
                byProv[label] = {
                    realisasi: Array.from({ length: 12 }, () => 0),
                    alokasi: Array.from({ length: 12 }, () => 0),
                }
            }
            const jenis = txt(r.JENIS_DATA).toUpperCase()
            const val = num(r.TONASE)
            if (jenis === 'REALISASI') byProv[label].realisasi[m - 1] += val
            else if (jenis === 'ALOKASI') byProv[label].alokasi[m - 1] += val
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
                realisasi: d.realisasi,
                alokasi: d.alokasi,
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

    function toggleMatrixSort(key: 'LABEL' | 'TOTAL') {
        if (matrixSortKey === key) {
            setMatrixSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
        } else {
            setMatrixSortKey(key)
            setMatrixSortDir(key === 'TOTAL' ? 'desc' : 'asc')
        }
    }

    // Sorting baris tabel (untuk modul non-Penjualan atau tab Daftar Baris)
    const sorted = useMemo(() => {
        const list = [...filtered]
        const numericKeys = new Set(['TONASE', 'PRODUKSI', 'CURAH', 'SUBSIDI', 'NON_SUBSIDI', 'HARGA'])
        list.sort((a, b) => {
            let va: string | number
            let vb: string | number
            if (numericKeys.has(sortKey)) {
                va = num(a[sortKey])
                vb = num(b[sortKey])
            } else if (sortKey === 'SEKTOR') {
                va = sectorName(a.SEKTOR_ID)
                vb = sectorName(b.SEKTOR_ID)
            } else if (sortKey === 'PRODUK') {
                va = modul === 'Harga Global' ? txt(a.PRODUK) : productName(a.PRODUK_ID)
                vb = modul === 'Harga Global' ? txt(b.PRODUK) : productName(b.PRODUK_ID)
            } else if (sortKey === 'WILAYAH') {
                va = a.WILAYAH_ID ? regionName(a.WILAYAH_ID) : txt(a.PASAR || a.WILAYAH_PASAR)
                vb = b.WILAYAH_ID ? regionName(b.WILAYAH_ID) : txt(b.PASAR || b.WILAYAH_PASAR)
            } else {
                va = txt(a[sortKey])
                vb = txt(b[sortKey])
            }
            if (typeof va === 'number' && typeof vb === 'number') {
                return sortDir === 'asc' ? va - vb : vb - va
            }
            return sortDir === 'asc'
                ? String(va).localeCompare(String(vb), 'id')
                : String(vb).localeCompare(String(va), 'id')
        })
        return list
    }, [filtered, sortKey, sortDir, modul, sectors, products, regions])

    function toggleSort(key: string) {
        if (sortKey === key) {
            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
        } else {
            setSortKey(key)
            setSortDir(key === 'TONASE' || key === 'PRODUKSI' || key === 'HARGA' || key === 'PERIODE' ? 'desc' : 'asc')
        }
        setPage(1)
    }

    const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
    const safePage = Math.min(page, totalPages)
    const visible = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

    // =====================================================
    // EXPORT CSV (MENGIKUTI MODE TABEL & FILTER AKTIF)
    // =====================================================
    function handleExportCsv() {
        let headers: string[] = []
        let rows: (string | number)[][] = []

        if (modul === 'Penjualan') {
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
        } else {
            if (sorted.length === 0) return
            if (modul === 'Stok') {
                headers = ['Periode', 'Produk', 'Provinsi', 'Jenis Stok', 'Tonase']
                rows = sorted.map((r) => [
                    fmtPeriod(r.PERIODE),
                    productName(r.PRODUK_ID),
                    regionName(r.WILAYAH_ID),
                    txt(r.JENIS_STOK),
                    num(r.TONASE),
                ])
            } else if (modul === 'Distribusi') {
                headers = ['Periode', 'Provinsi', 'Sektor', 'Produk', 'Kemasan', 'Transportasi', 'Tonase']
                rows = sorted.map((r) => [
                    fmtPeriod(r.PERIODE),
                    regionName(r.WILAYAH_ID),
                    sectorName(r.SEKTOR_ID),
                    productName(r.PRODUK_ID),
                    txt(r.KEMASAN),
                    txt(r.TRANSPORTASI),
                    num(r.TONASE),
                ])
            } else if (modul === 'Lini 1') {
                headers = ['Periode', 'Produk', 'Produksi', 'Curah', 'Subsidi', 'Non-Subsidi']
                rows = sorted.map((r) => [
                    fmtPeriod(r.PERIODE),
                    productName(r.PRODUK_ID),
                    num(r.PRODUKSI),
                    num(r.CURAH),
                    num(r.SUBSIDI),
                    num(r.NON_SUBSIDI),
                ])
            } else if (modul === 'Harga Global') {
                headers = ['Periode', 'Produk', 'Wilayah Pasar', 'Harga (USD)']
                rows = sorted.map((r) => [
                    fmtPeriod(r.PERIODE),
                    txt(r.PRODUK),
                    txt(r.WILAYAH_PASAR),
                    num(r.HARGA),
                ])
            }
        }

        const escapeCell = (v: string | number) => {
            const s = String(v ?? '')
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
        }
        const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n')
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        const slug = modul.toLowerCase().replace(/\s+/g, '-')
        const tabSuffix = modul === 'Penjualan' ? `-${salesTab.toLowerCase()}` : ''
        a.href = url
        a.download = `${slug}${tabSuffix}-${activeYear || 'semua'}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    // =====================================================
    // GRAFIK & KPI PER MODUL
    // =====================================================

    const chartMeta = useMemo(() => {
        if (modul === 'Penjualan') {
            const map: Record<string, { realisasi: number; alokasi: number }> = {}
            filtered.forEach((r) => {
                const label = r.WILAYAH_ID ? regionName(r.WILAYAH_ID) : txt(r.PASAR) || 'KORPORASI'
                if (!map[label]) map[label] = { realisasi: 0, alokasi: 0 }
                const jenis = txt(r.JENIS_DATA).toUpperCase()
                if (jenis === 'REALISASI') map[label].realisasi += num(r.TONASE)
                else if (jenis === 'ALOKASI') map[label].alokasi += num(r.TONASE)
            })

            const allEntries = Object.entries(map).sort((a, b) => {
                const primaryA = a[1].realisasi || a[1].alokasi
                const primaryB = b[1].realisasi || b[1].alokasi
                return primaryB - primaryA
            })

            const sliced = !showAllRegions ? allEntries.slice(0, 10) : allEntries
            const ordered = [...sliced].reverse()

            const option = {
                tooltip: {
                    trigger: 'axis',
                    axisPointer: { type: 'shadow' },
                    formatter: (params: Array<{ name: string }>) => {
                        const label = params[0]?.name ?? ''
                        const item = map[label] ?? { realisasi: 0, alokasi: 0 }
                        const gap = item.alokasi - item.realisasi
                        const pct = item.alokasi > 0 ? (item.realisasi / item.alokasi) * 100 : 0
                        return [
                            `<div style="font-weight:700;margin-bottom:4px">${label}</div>`,
                            `Realisasi: <b>${fmt(item.realisasi)} ton</b>`,
                            `Alokasi: <b>${fmt(item.alokasi)} ton</b>`,
                            `Sisa Alokasi: <b>${fmt(gap)} ton</b>`,
                            `Pencapaian: <b>${fmt(pct, 1)}%</b>`,
                        ].join('<br/>')
                    },
                },
                legend: {
                    bottom: 0,
                    textStyle: { color: '#64748b', fontSize: 11 },
                },
                grid: { left: 10, right: 115, top: 15, bottom: 38, containLabel: true },
                xAxis: {
                    type: 'value',
                    axisLabel: {
                        color: '#64748b',
                        fontSize: 10,
                        formatter: (v: number) => fmtCompact(v),
                    },
                    splitLine: { lineStyle: { color: '#f1f5f9' } },
                },
                yAxis: {
                    type: 'category',
                    data: ordered.map(([name]) => name),
                    axisLabel: { color: '#334155', fontSize: 11 },
                },
                series: [
                    {
                        name: 'Realisasi',
                        type: 'bar',
                        barMaxWidth: 16,
                        data: ordered.map(([, val]) => val.realisasi),
                        itemStyle: { color: '#059669', borderRadius: [0, 6, 6, 0] },
                        label: {
                            show: true,
                            position: 'right',
                            color: '#1e293b',
                            fontSize: 10,
                            fontWeight: 600,
                            formatter: (p: { dataIndex: number; value: number }) => {
                                const alok = ordered[p.dataIndex]?.[1].alokasi ?? 0
                                const pct = alok > 0 ? ` · ${fmt((p.value / alok) * 100, 0)}%` : ''
                                return `${fmtCompact(p.value)}${pct}`
                            },
                        },
                    },
                    {
                        name: 'Alokasi',
                        type: 'bar',
                        barMaxWidth: 14,
                        data: ordered.map(([, val]) => val.alokasi),
                        itemStyle: { color: '#cbd5e1', borderRadius: [0, 6, 6, 0] },
                        label: { show: false },
                    },
                ],
            }

            const chartHeight = Math.max(300, ordered.length * 36 + 70)
            return { option, totalGroups: allEntries.length, chartHeight }
        }

        if (modul === 'Stok') {
            const byMonth = Array.from({ length: 12 }, () => 0)
            filtered.forEach((r) => {
                const m = Number(txt(r.PERIODE).slice(5, 7))
                if (m >= 1 && m <= 12) byMonth[m - 1] += num(r.TONASE)
            })
            return {
                option: {
                    tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${fmt(v)} ton` },
                    grid: { left: 15, right: 20, top: 20, bottom: 25, containLabel: true },
                    xAxis: { type: 'category', data: MONTHS, axisLabel: { color: '#64748b', fontSize: 10 } },
                    yAxis: {
                        type: 'value',
                        axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => fmtCompact(v) },
                    },
                    series: [
                        {
                            name: 'Stok Aktual',
                            type: 'bar',
                            data: byMonth,
                            itemStyle: { color: '#0284c7', borderRadius: [6, 6, 0, 0] },
                        },
                    ],
                },
                totalGroups: 12,
                chartHeight: 300,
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
                option: {
                    tooltip: {
                        trigger: 'item',
                        formatter: (p: { name: string; value: number; percent: number }) =>
                            `${p.name}: <b>${fmt(p.value)} ton</b> (${p.percent}%)`,
                    },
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
                },
                totalGroups: data.length,
                chartHeight: 300,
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
                option: {
                    tooltip: { trigger: 'axis', valueFormatter: (v: number) => `${fmt(v)} ton` },
                    legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
                    grid: { left: 15, right: 20, top: 20, bottom: 45, containLabel: true },
                    xAxis: { type: 'category', data: MONTHS, axisLabel: { color: '#64748b', fontSize: 10 } },
                    yAxis: {
                        type: 'value',
                        axisLabel: { color: '#64748b', fontSize: 10, formatter: (v: number) => fmtCompact(v) },
                    },
                    series: [
                        { name: 'Produksi', type: 'bar', data: prod, itemStyle: { color: '#059669' } },
                        { name: 'Curah', type: 'line', smooth: true, data: curah },
                        { name: 'Subsidi', type: 'line', smooth: true, data: sub },
                        { name: 'Non-Subsidi', type: 'line', smooth: true, data: nonsub },
                    ],
                },
                totalGroups: 12,
                chartHeight: 300,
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
                option: {
                    tooltip: { trigger: 'axis', valueFormatter: (v: number) => (v !== null ? `$${fmt(v)}` : '—') },
                    legend: { bottom: 0, textStyle: { color: '#64748b', fontSize: 11 } },
                    grid: { left: 15, right: 20, top: 20, bottom: 45, containLabel: true },
                    xAxis: { type: 'category', data: MONTHS, axisLabel: { color: '#64748b', fontSize: 10 } },
                    yAxis: { type: 'value', axisLabel: { color: '#64748b', fontSize: 10 } },
                    series,
                },
                totalGroups: markets.length,
                chartHeight: 300,
            }
        }

        return null
    }, [modul, filtered, regions, showAllRegions])

    // Ringkasan KPI (selalu dari semua data: Realisasi + Alokasi) + Growth YTD per kartu
    const salesTotals = useMemo(() => {
        const alokasi = filtered
            .filter((r) => txt(r.JENIS_DATA).toUpperCase() === 'ALOKASI')
            .reduce((s, r) => s + num(r.TONASE), 0)
        const realisasi = filtered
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
    }, [modul, filtered, rawRows, activeYear, activeSector, activeProduct, search, sectors, products, regions])

    const periodSubLabel = activeYear || 'Semua Tahun'

    type SummaryCard = {
        label: string
        value: string
        unit?: string
        sub: string
        icon: typeof TrendingUp
        tone: 'emerald' | 'slate' | 'amber' | 'teal' | 'rose'
        ytdGrowth?: number | null
        ytdSuffix?: string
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
                    label: 'Total Alokasi',
                    value: fmt(salesTotals.alokasi, 0),
                    unit: 'ton',
                    sub: salesTotals.ytdSub || `${filtered.length.toLocaleString('id-ID')} baris data`,
                    icon: Package,
                    tone: 'slate',
                    ytdGrowth: salesTotals.growthAlokasi,
                },
                {
                    label: 'Sisa Alokasi',
                    value: fmt(salesTotals.gap, 0),
                    unit: 'ton',
                    sub: salesTotals.ytdSub || 'Alokasi - Realisasi',
                    icon: Scale,
                    tone: 'amber',
                    ytdGrowth: salesTotals.growthGap,
                },
                {
                    label: 'Pencapaian',
                    value: `${fmt(salesTotals.pct, 1)}%`,
                    sub: salesTotals.ytdSub || 'Realisasi vs Alokasi',
                    icon: Target,
                    tone: salesTotals.pct >= 85 ? 'emerald' : salesTotals.pct >= 60 ? 'amber' : 'rose',
                    ytdGrowth: salesTotals.growthPct,
                    ytdSuffix: '% pts',
                },
            ]
        }
        if (modul === 'Stok') {
            const total = filtered.reduce((s, r) => s + num(r.TONASE), 0)
            const wilayahCount = new Set(filtered.map((r) => txt(r.WILAYAH_ID)).filter(Boolean)).size
            return [
                { label: 'Akumulasi Stok Aktual', value: fmt(total, 0), unit: 'ton', sub: periodSubLabel, icon: Warehouse, tone: 'emerald' },
                { label: 'Cakupan Wilayah', value: fmt(wilayahCount, 0), unit: 'Provinsi', sub: 'Wilayah tercatat', icon: Globe2, tone: 'slate' },
                { label: 'Jumlah Record', value: filtered.length.toLocaleString('id-ID'), sub: 'Data stok aktual', icon: BarChart3, tone: 'teal' },
            ]
        }
        if (modul === 'Distribusi') {
            const total = filtered.reduce((s, r) => s + num(r.TONASE), 0)
            const truk = filtered.filter((r) => txt(r.TRANSPORTASI).toUpperCase() === 'TRUK').reduce((s, r) => s + num(r.TONASE), 0)
            const kapal = filtered.filter((r) => txt(r.TRANSPORTASI).toUpperCase() === 'KAPAL').reduce((s, r) => s + num(r.TONASE), 0)
            return [
                { label: 'Total Distribusi', value: fmt(total, 0), unit: 'ton', sub: `${filtered.length.toLocaleString('id-ID')} pengiriman`, icon: Package, tone: 'emerald' },
                { label: 'Via Truk', value: fmt(truk, 0), unit: 'ton', sub: `${total > 0 ? fmt((truk / total) * 100, 1) : 0}% porsi`, icon: TrendingUp, tone: 'slate' },
                { label: 'Via Kapal', value: fmt(kapal, 0), unit: 'ton', sub: `${total > 0 ? fmt((kapal / total) * 100, 1) : 0}% porsi`, icon: Globe2, tone: 'teal' },
            ]
        }
        if (modul === 'Lini 1') {
            const prod = filtered.reduce((s, r) => s + num(r.PRODUKSI), 0)
            const curah = filtered.reduce((s, r) => s + num(r.CURAH), 0)
            const kantong = filtered.reduce((s, r) => s + num(r.SUBSIDI) + num(r.NON_SUBSIDI), 0)
            return [
                { label: 'Total Produksi Lini 1', value: fmt(prod, 0), unit: 'ton', sub: periodSubLabel, icon: Factory, tone: 'emerald' },
                { label: 'Pengeluaran Curah', value: fmt(curah, 0), unit: 'ton', sub: 'Stok/muat curah', icon: Warehouse, tone: 'slate' },
                { label: 'Subsidi + Non-Subsidi', value: fmt(kantong, 0), unit: 'ton', sub: 'Inbag Lini 1', icon: Package, tone: 'teal' },
            ]
        }
        if (modul === 'Harga Global') {
            const avg = filtered.length > 0 ? filtered.reduce((s, r) => s + num(r.HARGA), 0) / filtered.length : 0
            const max = filtered.reduce((m, r) => Math.max(m, num(r.HARGA)), 0)
            const markets = new Set(filtered.map((r) => txt(r.WILAYAH_PASAR)).filter(Boolean)).size
            return [
                { label: 'Rata-rata Harga', value: `$${fmt(avg, 0)}`, unit: '/ ton', sub: 'USD rata-rata', icon: Globe2, tone: 'emerald' },
                { label: 'Harga Tertinggi', value: `$${fmt(max, 0)}`, unit: '/ ton', sub: periodSubLabel, icon: TrendingUp, tone: 'amber' },
                { label: 'Wilayah Pasar', value: fmt(markets, 0), unit: 'Pasar', sub: `${filtered.length} titik harga`, icon: BarChart3, tone: 'slate' },
            ]
        }
        return [
            { label: 'Total Catatan AI', value: filtered.length.toLocaleString('id-ID'), sub: 'Kebijakan & wawasan', icon: Sparkles, tone: 'emerald' },
            { label: 'Periode Tercatat', value: `${new Set(filtered.map((r) => txt(r.PERIODE))).size}`, unit: 'Bulan', sub: periodSubLabel, icon: CalendarDays, tone: 'slate' },
            { label: 'Kategori', value: `${new Set(filtered.map((r) => txt(r.KATEGORI)).filter(Boolean)).size}`, unit: 'Topik', sub: 'INFO_AI', icon: BarChart3, tone: 'teal' },
        ]
    }, [modul, filtered, salesTotals, periodSubLabel])

    const headerIcon = {
        Penjualan: TrendingUp,
        Stok: Warehouse,
        Distribusi: Package,
        'Lini 1': Factory,
        'Harga Global': Globe2,
        'Informasi AI': Sparkles,
    }[modul]
    const Icon = headerIcon

    const searchPlaceholder =
        modul === 'Penjualan'
            ? 'Cari wilayah, produk, atau sektor...'
            : modul === 'Harga Global'
              ? 'Cari produk atau wilayah pasar...'
              : 'Cari wilayah, produk, atau keterangan...'

    const SortButton = ({ colKey, label, align = 'left' }: { colKey: string; label: string; align?: 'left' | 'right' }) => {
        const active = sortKey === colKey
        return (
            <button
                type="button"
                onClick={() => toggleSort(colKey)}
                className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider transition hover:text-slate-800 ${
                    align === 'right' ? 'ml-auto justify-end' : ''
                } ${active ? 'text-emerald-700' : 'text-slate-500'}`}
            >
                <span>{label}</span>
                {active ? (
                    sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                ) : (
                    <ArrowUpDown size={12} className="opacity-40" />
                )}
            </button>
        )
    }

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

    return (
        <div className={`space-y-6 ${modul === 'Penjualan' ? 'pb-20' : ''}`}>
            {/* Header Modul + Chip Sektor & Filter Tahun di Atas KPI */}
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm">
                        <Icon size={24} />
                    </div>
                    <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Modul Operasional</div>
                        <h1 className="text-2xl font-bold text-slate-900">{modul}</h1>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {modul === 'Penjualan' && (
                        <div className="inline-flex flex-wrap rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-sm">
                            {sectorChips.map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => { setFilterSector(s.id); setPage(1) }}
                                    className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                                        activeSector === s.id
                                            ? 'bg-emerald-700 text-white shadow-sm'
                                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                    }`}
                                >
                                    {s.label}
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="group relative inline-flex items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white py-1.5 pl-2 pr-3 shadow-sm transition hover:border-emerald-300 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-100/80">
                            <CalendarDays size={16} />
                        </div>
                        <div className="flex flex-col pr-5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                Tahun Data
                            </span>
                            <select
                                aria-label="Filter Tahun"
                                value={activeYear}
                                onChange={(e) => { setYear(e.target.value); setPage(1) }}
                                className="cursor-pointer appearance-none bg-transparent text-sm font-bold tabular-nums text-slate-800 outline-none"
                            >
                                {years.map((y) => <option key={y} value={y}>{y}</option>)}
                            </select>
                        </div>
                        <ChevronDown
                            size={15}
                            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition group-hover:text-emerald-700"
                        />
                    </div>
                </div>
            </div>

            {/* KPI Ringkas */}
            <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${summaryCards.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
                {summaryCards.map((c) => {
                    const CardIcon = c.icon
                    const toneBadge = {
                        emerald: 'bg-emerald-50 text-emerald-700',
                        slate: 'bg-slate-100 text-slate-600',
                        amber: 'bg-amber-50 text-amber-700',
                        teal: 'bg-teal-50 text-teal-700',
                        rose: 'bg-rose-50 text-rose-700',
                    }[c.tone]
                    const hasYtd = typeof c.ytdGrowth === 'number'
                    const isUp = (c.ytdGrowth ?? 0) >= 0
                    const TrendIcon = isUp ? ArrowUpRight : ArrowDownRight
                    return (
                        <div
                            key={c.label}
                            className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:border-emerald-200 hover:shadow-md"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <span className="text-xs font-semibold text-slate-500">{c.label}</span>
                                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneBadge}`}>
                                    <CardIcon size={17} />
                                </div>
                            </div>

                            <div className="mt-3 text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
                                {c.value}
                                {c.unit && (
                                    <span className="ml-1.5 text-xs font-semibold text-slate-400">{c.unit}</span>
                                )}
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                {hasYtd ? (
                                    <span
                                        className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                                            isUp ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                                        }`}
                                    >
                                        <TrendIcon size={12} />
                                        {isUp ? '+' : ''}
                                        {fmt(c.ytdGrowth!, 1)}
                                        {c.ytdSuffix ?? '%'}
                                    </span>
                                ) : (
                                    <span className="text-[11px] font-medium text-slate-300">—</span>
                                )}
                                <span className="text-[11px] font-medium text-slate-400">{c.sub}</span>
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Filter Bar (untuk modul selain Penjualan) */}
            {modul !== 'Penjualan' && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${['Distribusi', 'Informasi AI'].includes(modul) && (availableSectors as DataRecord[]).length > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
                        <div className="relative lg:col-span-2">
                            <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                            <input
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                                placeholder={searchPlaceholder}
                                className={`w-full rounded-xl border py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 ${
                                    search.trim() ? 'border-emerald-400 bg-emerald-50/40 text-emerald-950' : 'border-slate-200'
                                }`}
                            />
                        </div>

                        {['Distribusi', 'Informasi AI'].includes(modul) && (availableSectors as DataRecord[]).length > 0 && (
                            <select
                                value={activeSector}
                                onChange={(e) => { setFilterSector(e.target.value); setPage(1) }}
                                className={`rounded-xl border px-3 py-2.5 text-sm font-medium outline-none transition focus:border-emerald-500 ${
                                    activeSector ? 'border-emerald-400 bg-emerald-50/40 text-emerald-900' : 'border-slate-200 text-slate-700'
                                }`}
                            >
                                <option value="">Semua Sektor</option>
                                {(availableSectors as DataRecord[]).map((s) => (
                                    <option key={txt(s.SEKTOR_ID)} value={txt(s.SEKTOR_ID)}>{txt(s.NAMA_SEKTOR)}</option>
                                ))}
                            </select>
                        )}

                        <select
                            value={activeProduct}
                            onChange={(e) => { setFilterProduct(e.target.value); setPage(1) }}
                            disabled={availableProducts.length === 0}
                            className={`rounded-xl border px-3 py-2.5 text-sm font-medium outline-none transition focus:border-emerald-500 disabled:opacity-50 ${
                                activeProduct && activeProduct !== defaultProductId
                                    ? 'border-emerald-400 bg-emerald-50/40 text-emerald-900'
                                    : 'border-slate-200 text-slate-700'
                            }`}
                        >
                            {availableProducts.length === 0 ? (
                                <option value="">Produk tidak tersedia</option>
                            ) : (
                                availableProducts.map((p) => (
                                    <option key={p.id} value={p.id}>{p.label}</option>
                                ))
                            )}
                        </select>
                    </div>
                </section>
            )}

            {/* Grafik Visualisasi */}
            {chartMeta && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="text-sm font-bold text-slate-800">
                                Visualisasi {modul}
                                {modul === 'Penjualan' && ' per Provinsi'}
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-400">Periode {periodSubLabel}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {modul === 'Penjualan' && chartMeta.totalGroups > 10 && (
                                <button
                                    type="button"
                                    onClick={() => setShowAllRegions((v) => !v)}
                                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                                >
                                    {showAllRegions ? 'Top 10' : `Semua (${chartMeta.totalGroups})`}
                                </button>
                            )}
                            <BarChart3 size={20} className="hidden text-emerald-700 sm:block" />
                        </div>
                    </div>

                    {filtered.length > 0 ? (
                        <ReactECharts
                            option={chartMeta.option}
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
            )}

            {/* Tampilan Khusus Informasi AI (Cards) atau Rincian Data */}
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
                    <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-bold text-slate-800">Rincian Data {modul}</h2>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    {modul === 'Penjualan' ? (
                                        <>
                                            <span>{salesMatrix.rows.length} wilayah</span>
                                            <span>·</span>
                                            <span>
                                                {salesTab === 'REALISASI'
                                                    ? 'Realisasi'
                                                    : salesTab === 'ALOKASI'
                                                      ? 'Alokasi'
                                                      : 'Capaian'}
                                                :{' '}
                                                <strong className="text-emerald-700">
                                                    {salesTab === 'CAPAIAN'
                                                        ? `${fmt(salesMatrix.grandPct, 1)}%`
                                                        : `${fmt(salesTab === 'REALISASI' ? salesMatrix.grandRealisasi : salesMatrix.grandAlokasi, 0)} ton`}
                                                </strong>
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <span>{sorted.length.toLocaleString('id-ID')} baris</span>
                                            {(modul === 'Stok' || modul === 'Distribusi') && (
                                                <>
                                                    <span>·</span>
                                                    <span>Total: <strong className="text-slate-700">{fmt(sorted.reduce((s, r) => s + num(r.TONASE), 0))} ton</strong></span>
                                                </>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>

                            <button
                                type="button"
                                aria-label="Export CSV"
                                title="Export CSV"
                                onClick={handleExportCsv}
                                disabled={modul === 'Penjualan' ? salesMatrix.rows.length === 0 : sorted.length === 0}
                                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 sm:hidden"
                            >
                                <Download size={15} />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {modul === 'Penjualan' && (
                                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1">
                                    {(
                                        [
                                            ['REALISASI', 'Realisasi'],
                                            ['ALOKASI', 'Alokasi'],
                                            ['CAPAIAN', '% Capaian'],
                                        ] as [SalesTableTab, string][]
                                    ).map(([key, label]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => { setSalesTab(key); setPage(1) }}
                                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                                salesTab === key
                                                    ? 'bg-white text-emerald-700 shadow-sm'
                                                    : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            )}

                            <button
                                type="button"
                                aria-label="Export CSV"
                                title="Export CSV"
                                onClick={handleExportCsv}
                                disabled={modul === 'Penjualan' ? salesMatrix.rows.length === 0 : sorted.length === 0}
                                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 sm:inline-flex"
                            >
                                <Download size={15} />
                                <span>Export CSV</span>
                            </button>
                        </div>
                    </div>

                    {modul === 'Penjualan' ? (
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
                                        <div className="rounded-2xl bg-gradient-to-r from-emerald-700 to-emerald-800 p-4 text-white shadow-sm">
                                            <button
                                                type="button"
                                                onClick={() => toggleCard('__TOTAL__')}
                                                className="flex w-full items-center justify-between gap-3 text-left"
                                            >
                                                <div>
                                                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-200">
                                                        TOTAL KESELURUHAN
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-emerald-100/80">
                                                        Tap untuk rincian Jan–Des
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
                                                            {salesTab !== 'CAPAIAN' && <span className="ml-1 text-xs font-medium text-emerald-200">ton</span>}
                                                        </div>
                                                        {salesTab !== 'CAPAIAN' && salesMatrix.grandAlokasi > 0 && (
                                                            <div className="text-[11px] font-medium text-emerald-200">
                                                                Capaian {fmt(salesMatrix.grandPct, 1)}%
                                                            </div>
                                                        )}
                                                    </div>
                                                    <ChevronDown
                                                        size={16}
                                                        className={`text-emerald-200 transition-transform ${
                                                            expandedCards['__TOTAL__'] ? 'rotate-180' : ''
                                                        }`}
                                                    />
                                                </div>
                                            </button>

                                            {expandedCards['__TOTAL__'] && (
                                                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/15 pt-3">
                                                    {MONTHS_UPPER.map((m, idx) => (
                                                        <div key={m} className="rounded-xl bg-white/10 px-2.5 py-2 text-center backdrop-blur-xs">
                                                            <div className="text-[10px] font-semibold text-emerald-200">{m}</div>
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
                                                    className={`rounded-2xl border p-4 transition ${
                                                        isOpen ? 'border-emerald-200 bg-emerald-50/20 shadow-xs' : 'border-slate-200/80 bg-white'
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
                                                                            className={`h-full rounded-full ${
                                                                                row.pct >= 85
                                                                                    ? 'bg-emerald-600'
                                                                                    : row.pct >= 60
                                                                                      ? 'bg-amber-500'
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
                                                                className={`text-slate-400 transition-transform ${
                                                                    isOpen ? 'rotate-180 text-emerald-700' : ''
                                                                }`}
                                                            />
                                                        </div>
                                                    </button>

                                                    {isOpen && (
                                                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                                                            {MONTHS_UPPER.map((m, idx) => (
                                                                <div key={m} className="rounded-xl border border-slate-100 bg-white px-2.5 py-2 text-center">
                                                                    <div className="text-[10px] font-semibold text-slate-400">{m}</div>
                                                                    <div className="mt-0.5 text-xs font-bold tabular-nums text-slate-800">
                                                                        {renderMatrixCell(row.realisasi[idx], row.alokasi[idx])}
                                                                    </div>
                                                                </div>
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
                                            <th className="px-4 py-3.5">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('LABEL')}
                                                    className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider ${
                                                        matrixSortKey === 'LABEL' ? 'text-emerald-700' : 'text-slate-600'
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
                                            <th className="border-l border-slate-200/80 bg-emerald-50/50 px-4 py-3.5 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => toggleMatrixSort('TOTAL')}
                                                    className={`ml-auto inline-flex items-center justify-end gap-1 font-bold uppercase tracking-wider ${
                                                        matrixSortKey === 'TOTAL' ? 'text-emerald-800' : 'text-slate-700'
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
                                                className="transition-colors even:bg-slate-50/40 hover:bg-emerald-50/35"
                                            >
                                                <td className="px-4 py-3">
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
                                                            className={`px-2.5 py-3 text-right tabular-nums ${
                                                                isEmpty ? 'text-slate-300' : 'font-medium text-slate-700'
                                                            }`}
                                                        >
                                                            {renderMatrixCell(row.realisasi[idx], row.alokasi[idx])}
                                                        </td>
                                                    )
                                                })}
                                                <td className="border-l border-slate-200/70 bg-emerald-50/25 px-4 py-3 text-right font-bold tabular-nums text-slate-900">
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
                                            <tr className="border-t-2 border-slate-200 bg-slate-100/90 font-bold text-slate-900">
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
                                                <td className="border-l border-emerald-200 bg-emerald-700 px-4 py-3.5 text-right tabular-nums text-white">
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
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[720px] text-left text-xs">
                                    <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="px-4 py-3"><SortButton colKey="PERIODE" label="Periode" /></th>
                                            {modul === 'Stok' && <>
                                                <th className="px-4 py-3"><SortButton colKey="PRODUK" label="Produk" /></th>
                                                <th className="px-4 py-3"><SortButton colKey="WILAYAH" label="Provinsi" /></th>
                                                <th className="px-4 py-3"><SortButton colKey="JENIS_STOK" label="Jenis Stok" /></th>
                                                <th className="px-4 py-3 text-right"><SortButton colKey="TONASE" label="Tonase" align="right" /></th>
                                            </>}
                                            {modul === 'Distribusi' && <>
                                                <th className="px-4 py-3"><SortButton colKey="WILAYAH" label="Provinsi" /></th>
                                                <th className="px-4 py-3"><SortButton colKey="SEKTOR" label="Sektor" /></th>
                                                <th className="px-4 py-3"><SortButton colKey="PRODUK" label="Produk" /></th>
                                                <th className="px-4 py-3"><SortButton colKey="KEMASAN" label="Kemasan" /></th>
                                                <th className="px-4 py-3"><SortButton colKey="TRANSPORTASI" label="Transportasi" /></th>
                                                <th className="px-4 py-3 text-right"><SortButton colKey="TONASE" label="Tonase" align="right" /></th>
                                            </>}
                                            {modul === 'Lini 1' && <>
                                                <th className="px-4 py-3"><SortButton colKey="PRODUK" label="Produk" /></th>
                                                <th className="px-4 py-3 text-right"><SortButton colKey="PRODUKSI" label="Produksi" align="right" /></th>
                                                <th className="px-4 py-3 text-right"><SortButton colKey="CURAH" label="Curah" align="right" /></th>
                                                <th className="px-4 py-3 text-right"><SortButton colKey="SUBSIDI" label="Subsidi" align="right" /></th>
                                                <th className="px-4 py-3 text-right"><SortButton colKey="NON_SUBSIDI" label="Non-Subsidi" align="right" /></th>
                                            </>}
                                            {modul === 'Harga Global' && <>
                                                <th className="px-4 py-3"><SortButton colKey="PRODUK" label="Produk" /></th>
                                                <th className="px-4 py-3"><SortButton colKey="WILAYAH" label="Wilayah Pasar" /></th>
                                                <th className="px-4 py-3 text-right"><SortButton colKey="HARGA" label="Harga (USD)" align="right" /></th>
                                            </>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {visible.map((r, i) => (
                                            <tr key={txt(r.RECORD_ID) || i} className="border-t border-slate-100 hover:bg-slate-50/70">
                                                <td className="px-4 py-3 font-semibold text-slate-700">{fmtPeriod(r.PERIODE)}</td>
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
                        </>
                    )}
                </section>
            )}

            {/* Floating Pill Filter Produk (Penjualan) */}
            {modul === 'Penjualan' && availableProducts.length > 0 && (
                <div className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 lg:left-[calc(50%+8rem)]">
                    <div className="flex items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-md">
                        <span className="hidden pl-2.5 pr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:inline">
                            Produk
                        </span>
                        {availableProducts.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => { setFilterProduct(p.id); setPage(1) }}
                                className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                                    activeProduct === p.id
                                        ? 'bg-emerald-700 text-white shadow-sm'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}
