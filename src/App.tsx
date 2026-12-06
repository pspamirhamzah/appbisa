import { useEffect, useMemo, useState, type FormEvent } from 'react'
import ReactECharts from 'echarts-for-react'
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Database,
  Factory,
  Globe2,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Warehouse,
  X,
  UserCircle,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import {
  login,
  logout,
  getCurrentUser,
  getMasters,
  getPenjualan,
  getStok,
  getKorporasi,
  getDistribusi,
  getLini1,
  getHargaGlobal,
  getInfoAI,
  type AuthUser,
  type DataRecord,
} from './lib/api'
import ManajemenData from './components/ManajemenData'
import ModulOperasional, { type ModulType } from './components/ModulOperasional'
import LogAktivitas from './components/LogAktivitas'
import Pengaturan from './components/Pengaturan'

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard, group: 'UTAMA' },
  { label: 'Penjualan', icon: ShoppingCart, group: 'DATA OPERASIONAL' },
  { label: 'Stok', icon: Warehouse, group: 'DATA OPERASIONAL' },
  { label: 'Distribusi', icon: Package, group: 'DATA OPERASIONAL' },
  { label: 'Lini 1', icon: Factory, group: 'DATA OPERASIONAL' },
  { label: 'Harga Global', icon: Globe2, group: 'DATA OPERASIONAL' },
  { label: 'Informasi AI', icon: Sparkles, group: 'ANALISIS' },
  { label: 'Manajemen Data', icon: Database, group: 'SISTEM' },
  { label: 'Log Aktivitas', icon: ClipboardList, group: 'SISTEM' },
  { label: 'Pengaturan', icon: Settings, group: 'SISTEM' },
]

const operationalSources = [
  ['Penjualan', 'Google Sheets V2 · PENJUALAN', 'Penjualan'],
  ['Stok', 'Google Sheets V2 · STOK', 'Stok'],
  ['Korporasi', 'Google Sheets V2 · KORPORASI', 'Penjualan'],
  ['Master Data', 'Google Sheets V2 · MASTER', 'Manajemen Data'],
  ['Distribusi', 'Google Sheets V2 · DISTRIBUSI', 'Distribusi'],
  ['Lini 1', 'Google Sheets V2 · LINI_1', 'Lini 1'],
  ['Harga Global', 'Google Sheets V2 · HARGA_GLOBAL', 'Harga Global'],
  ['Informasi AI', 'Google Sheets V2 · INFO_AI', 'Informasi AI'],
] as const

const groups = ['UTAMA', 'DATA OPERASIONAL', 'ANALISIS', 'SISTEM']
const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const OPERATIONAL_MODULES: ModulType[] = ['Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Informasi AI']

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

function formatPercent(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value) + '%'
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

interface SourceStatus {
  name: string
  source: string
  targetPage: string
  status: 'success' | 'loading' | 'error' | 'pending'
  count?: number
  message?: string
}

interface CategoryKPI {
  category: string
  available: boolean
  realisasi: number
  alokasi: number
  achievement: number
  growth: number | null
}

function App() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loginUsername, setLoginUsername] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [logoutLoading, setLogoutLoading] = useState(false)

  const [activePage, setActivePage] = useState('Dashboard')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [selectedYear, setSelectedYear] = useState('')
  const [sector, setSector] = useState('SEC001')
  const [selectedProduct, setSelectedProduct] = useState('')
  const [search, setSearch] = useState('')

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

  const [dataLoading, setDataLoading] = useState(false)
  const [dataError, setDataError] = useState('')
  const [lastUpdated, setLastUpdated] = useState('')
  const [sourceStatus, setSourceStatus] = useState<SourceStatus[]>(
    operationalSources.map(([name, source, targetPage]) => ({ name, source, targetPage, status: 'pending' })),
  )

  const currentDate = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date())

  async function loadDashboardData() {
    setDataLoading(true)
    setDataError('')
    setSourceStatus((previous) => previous.map((item) => ({ ...item, status: 'loading', message: undefined })))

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
      ] = await Promise.all([
        getMasters(),
        getPenjualan(),
        getStok(),
        getKorporasi().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getDistribusi().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getLini1().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getHargaGlobal().catch(() => ({ success: false, data: [] as DataRecord[] })),
        getInfoAI().catch(() => ({ success: false, data: [] as DataRecord[] })),
      ])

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

      if (sectors.length > 0 && !sectors.some((s) => getText(s.SEKTOR_ID) === sector)) {
        setSector(getText(sectors[0].SEKTOR_ID))
      }

      setLastUpdated(new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date()))

      setSourceStatus((previous) =>
        previous.map((item) => {
          if (item.name === 'Penjualan') return { ...item, status: 'success', count: sales.length }
          if (item.name === 'Stok') return { ...item, status: 'success', count: stocks.length }
          if (item.name === 'Korporasi') return { ...item, status: korporasiResponse.success ? 'success' : 'error', count: korporasi.length }
          if (item.name === 'Master Data') return { ...item, status: 'success', count: sectors.length + products.length + productSectors.length }
          if (item.name === 'Distribusi') return { ...item, status: distribusiResponse.success ? 'success' : 'error', count: distribusi.length }
          if (item.name === 'Lini 1') return { ...item, status: lini1Response.success ? 'success' : 'error', count: lini1.length }
          if (item.name === 'Harga Global') return { ...item, status: hargaGlobalResponse.success ? 'success' : 'error', count: hargaGlobal.length }
          if (item.name === 'Informasi AI') return { ...item, status: infoAiResponse.success ? 'success' : 'error', count: infoAi.length }
          return item
        }),
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat mengambil data API.'
      setDataError(message)
      setSourceStatus((previous) => previous.map((item) => ({ ...item, status: 'error', message })))
    } finally {
      setDataLoading(false)
    }
  }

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
    if (user) void loadDashboardData()
  }, [user])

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
      setDataError('')
      setLastUpdated('')
      setSelectedYear('')
      setSector('SEC001')
      setSelectedProduct('')
      setActivePage('Dashboard')
      setSourceStatus(operationalSources.map(([name, source, targetPage]) => ({ name, source, targetPage, status: 'pending' })))
    } catch {
      alert('Logout gagal. Periksa koneksi internet dan coba kembali.')
    } finally {
      setLogoutLoading(false)
    }
  }

  const combinedSalesData = useMemo(() => [...salesData, ...korporasiData], [salesData, korporasiData])

  const availableYears = useMemo(() => {
    const years = combinedSalesData.map((row) => getYearFromPeriod(getText(row.PERIODE))).filter(Boolean)
    return [...new Set(years)].sort((a, b) => Number(b) - Number(a))
  }, [combinedSalesData])

  const activeYear = availableYears.includes(selectedYear) ? selectedYear : availableYears[0] ?? ''

  const availableProducts = useMemo(() => {
    const productIds = productSectorData
      .filter((item) => getText(item.SEKTOR_ID) === sector)
      .map((item) => getText(item.PRODUK_ID))

    const filtered = productData.filter((product) => {
      if (!isRowActive(product)) return false
      if (productIds.length === 0) return true
      return productIds.includes(getText(product.PRODUK_ID))
    })

    return filtered.sort((a, b) => getText(a.NAMA_PRODUK).localeCompare(getText(b.NAMA_PRODUK), 'id'))
  }, [productSectorData, productData, sector])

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

  const ytdMonth = useMemo(() => {
    if (!activeYear) return 0
    const months = combinedSalesData
      .filter(
        (row) =>
          getYearFromPeriod(getText(row.PERIODE)) === activeYear &&
          getText(row.SEKTOR_ID) === sector &&
          getText(row.JENIS_DATA).toUpperCase() === 'REALISASI',
      )
      .map((row) => getMonthFromPeriod(getText(row.PERIODE)))
      .filter((m) => m >= 1 && m <= 12)
    return months.length > 0 ? Math.max(...months) : 12
  }, [combinedSalesData, activeYear, sector])

  const categoryProductIds = useMemo(() => {
    const sectorProductIds = new Set(
      productSectorData.filter((i) => getText(i.SEKTOR_ID) === sector).map((i) => getText(i.PRODUK_ID)),
    )
    const matchCategory = (product: DataRecord, keyword: string) => {
      const nameOrCat = (getText(product.KATEGORI) || getText(product.NAMA_PRODUK)).toUpperCase()
      const inSector = sectorProductIds.size === 0 || sectorProductIds.has(getText(product.PRODUK_ID))
      return inSector && isRowActive(product) && nameOrCat.includes(keyword)
    }
    return {
      UREA: productData.filter((p) => matchCategory(p, 'UREA')).map((p) => getText(p.PRODUK_ID)),
      NPK: productData.filter((p) => matchCategory(p, 'NPK')).map((p) => getText(p.PRODUK_ID)),
    }
  }, [productData, productSectorData, sector])

  function calculateCategoryKPI(category: 'UREA' | 'NPK'): CategoryKPI {
    const productIds = categoryProductIds[category]
    const available = productIds.length > 0
    const currentRows = combinedSalesData.filter((row) => {
      const year = getYearFromPeriod(getText(row.PERIODE))
      const month = getMonthFromPeriod(getText(row.PERIODE))
      return year === activeYear && month >= 1 && month <= ytdMonth && getText(row.SEKTOR_ID) === sector && productIds.includes(getText(row.PRODUK_ID))
    })
    const previousYear = String(Number(activeYear) - 1)
    const previousRows = combinedSalesData.filter((row) => {
      const year = getYearFromPeriod(getText(row.PERIODE))
      const month = getMonthFromPeriod(getText(row.PERIODE))
      return year === previousYear && month >= 1 && month <= ytdMonth && getText(row.SEKTOR_ID) === sector && productIds.includes(getText(row.PRODUK_ID)) && getText(row.JENIS_DATA).toUpperCase() === 'REALISASI'
    })

    let realisasi = 0
    let alokasi = 0
    let previousRealization = 0
    currentRows.forEach((row) => {
      const jenis = getText(row.JENIS_DATA).toUpperCase()
      const tonase = parseNumber(row.TONASE)
      if (jenis === 'REALISASI') realisasi += tonase
      if (jenis === 'ALOKASI') alokasi += tonase
    })
    previousRows.forEach((row) => { previousRealization += parseNumber(row.TONASE) })

    return {
      category,
      available,
      realisasi,
      alokasi,
      achievement: alokasi > 0 ? (realisasi / alokasi) * 100 : 0,
      growth: previousRealization > 0 ? (realisasi / previousRealization - 1) * 100 : null,
    }
  }

  const kpiUrea = useMemo(() => calculateCategoryKPI('UREA'), [combinedSalesData, activeYear, sector, ytdMonth, categoryProductIds])
  const kpiNpk = useMemo(() => calculateCategoryKPI('NPK'), [combinedSalesData, activeYear, sector, ytdMonth, categoryProductIds])
  const productName = (id: string) => getText(productData.find((i) => getText(i.PRODUK_ID) === id)?.NAMA_PRODUK) || id

  const trendOption = useMemo(() => {
    const monthly = Array.from({ length: 12 }, () => ({ alokasi: 0, realisasi: 0, stok: 0 }))
    filteredSales.forEach((row) => {
      const match = /^(\d{4})-(\d{1,2})$/.exec(getText(row.PERIODE))
      if (!match || match[1] !== activeYear) return
      const m = Number(match[2])
      if (m < 1 || m > 12) return
      const jenis = getText(row.JENIS_DATA).toUpperCase()
      if (jenis === 'ALOKASI') monthly[m - 1].alokasi += parseNumber(row.TONASE)
      if (jenis === 'REALISASI') monthly[m - 1].realisasi += parseNumber(row.TONASE)
    })
    filteredStock.forEach((row) => {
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
      series: [
        { name: 'Alokasi', type: 'line', smooth: true, data: monthly.map((i) => i.alokasi), symbolSize: 6 },
        { name: 'Realisasi', type: 'line', smooth: true, data: monthly.map((i) => i.realisasi), symbolSize: 6 },
        { name: 'Stok', type: 'line', smooth: true, data: monthly.map((i) => i.stok), symbolSize: 7 },
      ],
    }
  }, [filteredSales, filteredStock, activeYear])

  const productOption = useMemo(() => {
    const totals: Record<string, number> = {}
    filteredSalesBySector.forEach((row) => {
      if (getText(row.JENIS_DATA).toUpperCase() !== 'REALISASI') return
      const id = getText(row.PRODUK_ID)
      if (id) totals[id] = (totals[id] ?? 0) + parseNumber(row.TONASE)
    })
    const data = Object.entries(totals).map(([id, value]) => ({ name: productName(id), value })).filter((i) => i.value > 0)
    return {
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
  }, [filteredSalesBySector, productData])

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <LoaderCircle size={38} className="mx-auto animate-spin text-emerald-700" />
          <p className="mt-4 text-sm font-medium text-slate-600">Memeriksa sesi APP Bisa V2...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#102b22] p-5">
        <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl sm:p-9">
          <div className="mb-7 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-700 text-white"><BarChart3 size={32} /></div>
            <h1 className="mt-5 text-2xl font-bold text-slate-900">APP Bisa V2</h1>
            <p className="mt-2 text-sm text-slate-500">Sistem Informasi Pemasaran dan Penjualan</p>
            <div className="mt-3 text-xs font-semibold tracking-widest text-emerald-700">PT PUPUK SRIWIDJAJA PALEMBANG</div>
          </div>

          <div className="mb-6 border-t border-slate-100 pt-6">
            <h2 className="text-lg font-bold text-slate-800">Selamat Datang</h2>
            <p className="mt-1 text-sm text-slate-500">Silakan login untuk mengakses aplikasi.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">Username</label>
              <div className="relative">
                <UserCircle size={18} className="absolute left-3 top-3 text-slate-400" />
                <input type="text" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} placeholder="Masukkan username" autoComplete="username" required disabled={loginLoading} className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-3 text-sm outline-none focus:border-emerald-600" />
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">Password</label>
              <div className="relative">
                <LockKeyhole size={18} className="absolute left-3 top-3 text-slate-400" />
                <input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Masukkan password" autoComplete="current-password" required disabled={loginLoading} className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-3 text-sm outline-none focus:border-emerald-600" />
              </div>
            </div>
            {loginError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loginError}</div>}
            <button type="submit" disabled={loginLoading || !loginUsername.trim() || !loginPassword} className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
              {loginLoading ? <><LoaderCircle size={18} className="animate-spin" /> Memproses Login...</> : 'Login ke APP Bisa V2'}
            </button>
          </form>

          <div className="mt-7 border-t border-slate-100 pt-5 text-center">
            <p className="text-xs text-slate-400">Akses sistem dilindungi autentikasi dan keamanan server.</p>
            <p className="mt-2 text-xs text-slate-400">APP Bisa V2 · Versi 2.0</p>
          </div>
        </div>
      </div>
    )
  }

  const kpiCards = [
    { title: 'Realisasi Urea', data: kpiUrea, icon: TrendingUp },
    { title: 'Realisasi NPK', data: kpiNpk, icon: Package },
  ]
  const ytdLabel = ytdMonth > 0 ? `YTD s.d. ${MONTH_SHORT_NAMES[ytdMonth - 1]} ${activeYear}` : `YTD ${activeYear || '—'}`

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {mobileMenu && <button aria-label="Tutup menu" className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={() => setMobileMenu(false)} />}

      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#102b22] text-white transition-transform duration-300 lg:translate-x-0 ${mobileMenu ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[76px] items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500"><BarChart3 size={23} /></div>
            <div>
              <div className="text-lg font-bold tracking-wide">APP Bisa</div>
              <div className="text-[10px] tracking-[2px] text-emerald-300">VERSION 2.0</div>
            </div>
          </div>
          <button className="rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden" onClick={() => setMobileMenu(false)} aria-label="Tutup sidebar"><X size={20} /></button>
        </div>

        <div className="border-b border-white/10 px-5 py-5">
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200"><Activity size={16} /> Sistem Monitoring</div>
            <p className="mt-1 text-xs leading-5 text-slate-300">Pemasaran & Penjualan Pusri</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          {groups.map((group) => {
            const groupItems = navigation.filter((item) => {
              if (item.group !== group) return false
              if (user.role !== 'ADMIN' && ['Manajemen Data', 'Log Aktivitas', 'Pengaturan'].includes(item.label)) return false
              return true
            })
            if (!groupItems.length) return null
            return (
              <div key={group} className="mb-6">
                <div className="mb-2 px-3 text-[10px] font-bold tracking-[1.5px] text-slate-400">{group}</div>
                <div className="space-y-1">
                  {groupItems.map((item) => {
                    const Icon = item.icon
                    const active = activePage === item.label
                    return (
                      <button
                        key={item.label}
                        onClick={() => { setActivePage(item.label); setMobileMenu(false) }}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${active ? 'bg-emerald-600 font-semibold text-white shadow-lg' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                      >
                        <Icon size={18} />
                        {item.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300"><ShieldCheck size={19} /></div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{user.display_name}</div>
              <div className="text-xs text-emerald-300">{user.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setMobileMenu(false); void handleLogout() }}
            disabled={logoutLoading}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-red-400/20 px-3 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-500/10 hover:text-white disabled:opacity-60"
          >
            {logoutLoading ? <LoaderCircle size={17} className="animate-spin" /> : <LogOut size={17} />}
            {logoutLoading ? 'Memproses Logout...' : 'Logout'}
          </button>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileMenu(true)} aria-label="Buka menu"><Menu size={22} /></button>
            <div className="min-w-0">
              <div className="truncate text-base font-bold text-slate-800 sm:text-lg">{activePage}</div>
              <div className="hidden text-xs text-slate-500 sm:block">Sistem Informasi Pemasaran dan Penjualan</div>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden text-right md:block">
              <div className="text-xs font-semibold text-slate-700">{currentDate}</div>
              <div className="text-[11px] text-slate-400">Palembang, Indonesia</div>
            </div>
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              disabled={dataLoading}
              title="Muat ulang seluruh data"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={15} className={dataLoading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Sinkronkan</span>
            </button>
            <button type="button" aria-label="Notifikasi" className="relative rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50">
              <Bell size={18} />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] p-4 sm:p-7">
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
            <div className="mb-5 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700">
              <LoaderCircle size={17} className="animate-spin" />
              Menyinkronkan seluruh modul data dari Google Sheets V2...
            </div>
          )}

          {activePage === 'Dashboard' ? (
            <>
              <div className="mb-7 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
                <div>
                  <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" /> Executive Overview
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Dashboard Manajemen</h1>
                  <p className="mt-1 text-sm text-slate-500">Ringkasan kinerja pemasaran dan penjualan pupuk.</p>
                </div>

                <section className="w-full rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4 xl:w-auto xl:min-w-[470px]">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                    <div className="min-w-0">
                      <label htmlFor="dashboard-year-filter" className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                        <CalendarDays size={13} className="text-emerald-700" /> Periode Tahun
                      </label>
                      <div className="group relative">
                        <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-emerald-700"><CalendarDays size={17} /></div>
                        <select
                          id="dashboard-year-filter"
                          value={activeYear}
                          onChange={(e) => setSelectedYear(e.target.value)}
                          className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-sm font-bold tabular-nums text-slate-800 outline-none hover:border-emerald-300 focus:border-emerald-500"
                        >
                          {availableYears.length === 0 ? <option value="">Tahun tidak tersedia</option> : availableYears.map((y) => <option key={y} value={y}>{y}</option>)}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400"><ChevronDown size={17} /></div>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <label htmlFor="dashboard-sector-filter" className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                        <Factory size={13} className="text-emerald-700" /> Sektor Bisnis
                      </label>
                      <div className="group relative">
                        <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-emerald-700"><Factory size={17} /></div>
                        <select
                          id="dashboard-sector-filter"
                          value={sector}
                          onChange={(e) => { setSector(e.target.value); setSelectedProduct('') }}
                          className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-sm font-semibold text-slate-800 outline-none hover:border-emerald-300 focus:border-emerald-500"
                        >
                          {sectorData.filter(isRowActive).sort((a, b) => getText(a.SEKTOR_ID).localeCompare(getText(b.SEKTOR_ID)))
                            .map((item) => <option key={getText(item.SEKTOR_ID)} value={getText(item.SEKTOR_ID)}>{getText(item.NAMA_SEKTOR)}</option>)}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400"><ChevronDown size={17} /></div>
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-sm font-bold text-slate-800">Indikator Kinerja Utama</h2>
                  <p className="mt-1 text-[11px] text-slate-400">Realisasi, alokasi, pencapaian, dan pertumbuhan penjualan</p>
                </div>
                <span className="text-[11px] text-slate-400">{ytdLabel} · Sumber: Google Sheets V2</span>
              </div>

              <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
                {kpiCards.map((item) => {
                  const Icon = item.icon
                  const data = item.data
                  const isUrea = item.title.includes('Urea')
                  const growth = data.growth
                  const positive = growth !== null && growth >= 0

                  return (
                    <section key={item.title} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md sm:p-6">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-500">{item.title}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{ytdLabel}</p>
                        </div>
                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${isUrea ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}><Icon size={22} /></div>
                      </div>
                      <div className="mt-5">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{dataLoading ? '...' : data.available ? formatTon(data.realisasi) : '—'}</span>
                          <span className="text-sm font-medium text-slate-400">ton</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">Total realisasi penjualan</p>
                      </div>
                      <div className="mt-6">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-500">Pencapaian alokasi</span>
                          <span className={`text-sm font-bold ${isUrea ? 'text-emerald-700' : 'text-blue-700'}`}>{dataLoading ? '...' : data.available ? formatPercent(data.achievement) : '—'}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full transition-all duration-500 ${isUrea ? 'bg-emerald-600' : 'bg-blue-600'}`} style={{ width: `${data.available ? Math.min(Math.max(data.achievement, 0), 100) : 0}%` }} />
                        </div>
                      </div>
                      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400">Alokasi</p>
                          <p className="mt-1 break-words text-base font-bold text-slate-800">{dataLoading ? '...' : data.available ? formatTon(data.alokasi) : '—'}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">Ton</p>
                        </div>
                        <div className="min-w-0 border-l border-slate-100 pl-4">
                          <p className="text-[11px] font-medium text-slate-400">Growth YoY</p>
                          <div className={`mt-1 flex flex-wrap items-center gap-1 text-base font-bold ${growth === null ? 'text-slate-400' : positive ? 'text-emerald-700' : 'text-red-600'}`}>
                            {dataLoading ? <span>...</span> : !data.available || growth === null ? <span>—</span> : <><span>{positive ? '↑' : '↓'}</span><span>{growth >= 0 ? '+' : ''}{formatPercent(growth)}</span></>}
                          </div>
                          <p className="mt-0.5 text-[10px] text-slate-400">Dibandingkan tahun sebelumnya</p>
                        </div>
                      </div>
                    </section>
                  )
                })}
              </div>

              <section className="mb-7 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Package size={20} /></div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Analisis Berdasarkan Produk</h2>
                      <p className="mt-1 text-xs leading-5 text-slate-500">Pilih produk untuk memperbarui grafik tren penjualan dan stok di bawah.</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {availableProducts.map((product) => {
                      const productId = getText(product.PRODUK_ID)
                      const isActive = activeProduct === productId
                      return (
                        <button
                          key={productId}
                          type="button"
                          onClick={() => setSelectedProduct(productId)}
                          className={`rounded-lg px-4 py-2.5 text-xs font-semibold transition-all ${isActive ? 'bg-[#102b22] text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50'
                            }`}
                        >
                          {getText(product.NAMA_PRODUK)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>

              <div className="mb-7 grid grid-cols-1 gap-5 xl:grid-cols-3">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Tren Penjualan & Stok</h2>
                      <p className="mt-1 text-xs text-slate-400">Alokasi, realisasi, dan stok Januari–Desember {activeYear}</p>
                    </div>
                    <BarChart3 className="text-emerald-700" size={21} />
                  </div>
                  {filteredSales.length > 0 || filteredStock.length > 0 ? (
                    <ReactECharts option={trendOption} style={{ height: 290, width: '100%' }} notMerge lazyUpdate />
                  ) : (
                    <div className="flex min-h-[230px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">Belum ada data penjualan atau stok</div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Komposisi Produk</h2>
                      <p className="mt-1 text-xs text-slate-400">Distribusi realisasi berdasarkan produk</p>
                    </div>
                    <Activity className="text-emerald-700" size={21} />
                  </div>
                  {filteredSalesBySector.some((r) => getText(r.JENIS_DATA).toUpperCase() === 'REALISASI') ? (
                    <ReactECharts option={productOption} style={{ height: 290, width: '100%' }} notMerge lazyUpdate />
                  ) : (
                    <div className="flex min-h-[230px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">Belum ada data realisasi</div>
                  )}
                </section>
              </div>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-sm font-bold text-slate-800">Ringkasan Data Operasional</h2>
                    <p className="mt-1 text-xs text-slate-400">Klik modul untuk membuka analisis detail</p>
                  </div>
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari modul..." className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 sm:w-48" />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[550px] text-left text-xs">
                    <thead>
                      <tr className="border-y border-slate-100 text-slate-500">
                        <th className="px-3 py-3 font-semibold">Modul</th>
                        <th className="px-3 py-3 font-semibold">Sumber Data</th>
                        <th className="px-3 py-3 font-semibold">Jumlah Data</th>
                        <th className="px-3 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sourceStatus
                        .filter((item) => item.name.toLowerCase().includes(search.toLowerCase()))
                        .map((item) => (
                          <tr
                            key={item.name}
                            onClick={() => {
                              if (item.targetPage === 'Manajemen Data' && user.role !== 'ADMIN') return
                              setActivePage(item.targetPage)
                            }}
                            className="cursor-pointer border-b border-slate-50 transition-colors last:border-0 hover:bg-emerald-50/40"
                          >
                            <td className="px-3 py-3 font-semibold text-slate-700">{item.name}</td>
                            <td className="px-3 py-3 text-slate-500">{item.source}</td>
                            <td className="px-3 py-3 font-medium tabular-nums text-slate-700">
                              {item.count !== undefined ? new Intl.NumberFormat('id-ID').format(item.count) : '—'}
                            </td>
                            <td className="px-3 py-3">
                              {item.status === 'success' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700"><CheckCircle2 size={12} /> Terhubung</span>
                              ) : item.status === 'loading' ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700"><LoaderCircle size={12} className="animate-spin" /> Memuat</span>
                              ) : (
                                <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-semibold text-red-700">Gagal</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 flex flex-col justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-400 sm:flex-row">
                  <span>{lastUpdated ? `Terakhir diperbarui: ${lastUpdated}` : 'Data belum berhasil dimuat'}</span>
                  <span>8 Sumber Data Terintegrasi · API APP Bisa V2</span>
                </div>
              </section>
            </>
          ) : OPERATIONAL_MODULES.includes(activePage as ModulType) ? (
            <ModulOperasional
              modul={activePage as ModulType}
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
            />
          ) : activePage === 'Manajemen Data' ? (
            <ManajemenData />
          ) : activePage === 'Log Aktivitas' ? (
            <LogAktivitas />
          ) : activePage === 'Pengaturan' ? (
            <Pengaturan currentUserId={user.id} />
          ) : null}

          <footer className="mt-8 flex flex-col justify-between gap-2 border-t border-slate-200 py-5 text-[11px] text-slate-400 sm:flex-row">
            <span>© {new Date().getFullYear()} APP Bisa V2 · PT Pupuk Sriwidjaja Palembang</span>
            <span>Executive Dashboard · Versi 2.0</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default App
