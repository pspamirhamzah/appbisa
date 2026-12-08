import { useEffect, useMemo, useState, type FormEvent } from 'react'
import ReactECharts from 'echarts-for-react'
import {
  Activity,
  ArrowRight,
  BarChart3,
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
  Menu,
  Package,
  MapPin,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Warehouse,
  X,
  UserCircle,
  TrendingUp,
  AlertCircle,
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

function formatTonRounded(value: number): string {
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value)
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
  const [showPassword, setShowPassword] = useState(false)
  const [logoutLoading, setLogoutLoading] = useState(false)

  const [activePage, setActivePage] = useState('Dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [selectedYear, setSelectedYear] = useState('')
  const [sector, setSector] = useState('SEC001')
  const [selectedProduct, setSelectedProduct] = useState('')
  const [selectedProvince, setSelectedProvince] = useState('')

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

async function loadDashboardData() {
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


    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat mengambil data API.'
      setDataError(message)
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
      setSelectedYear('')
      setSector('SEC001')
      setSelectedProduct('')
      setActivePage('Dashboard')
    } catch {
      alert('Logout gagal. Periksa koneksi internet dan coba kembali.')
    } finally {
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

  const availableProducts = useMemo(() => {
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
    const currentYearRows = combinedSalesData.filter((row) => {
      const year = getYearFromPeriod(getText(row.PERIODE))
      return year === activeYear && getText(row.SEKTOR_ID) === sector && productIds.includes(getText(row.PRODUK_ID))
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
    currentYearRows.forEach((row) => {
      const jenis = getText(row.JENIS_DATA).toUpperCase()
      const tonase = parseNumber(row.TONASE)
      const month = getMonthFromPeriod(getText(row.PERIODE))
      if (jenis === 'REALISASI' && month >= 1 && month <= ytdMonth) realisasi += tonase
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
        {
          name: 'Stok',
          type: 'bar',
          barMaxWidth: 22,
          data: monthly.map((i) => i.stok),
          itemStyle: { color: '#cbd5e1', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Alokasi',
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2.5, color: '#94a3b8' },
          itemStyle: { color: '#94a3b8' },
          data: monthly.map((i) => i.alokasi),
        },
        {
          name: 'Realisasi',
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: {
            width: 3,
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
  }, [filteredSalesBySector, productData])

  const availableProvinces = useMemo(() => {
    const presentIds = new Set([
      ...filteredSales.map((r) => getText(r.WILAYAH_ID)).filter(Boolean),
      ...filteredStock.map((r) => getText(r.WILAYAH_ID)).filter(Boolean),
    ])
    const base = regionData.filter((r) => isRowActive(r) && (presentIds.size === 0 || presentIds.has(getText(r.WILAYAH_ID))))
    return base.sort((a, b) => getText(a.NAMA_WILAYAH).localeCompare(getText(b.NAMA_WILAYAH), 'id'))
  }, [regionData, filteredSales, filteredStock])

  const defaultProvinceId = useMemo(() => {
    const sumsel = availableProvinces.find((r) => getText(r.NAMA_WILAYAH).toUpperCase().includes('SUMATERA SELATAN'))
    return getText(sumsel?.WILAYAH_ID) || getText(availableProvinces[0]?.WILAYAH_ID) || ''
  }, [availableProvinces])

  const activeProvince = useMemo(() => {
    if (selectedProvince && availableProvinces.some((r) => getText(r.WILAYAH_ID) === selectedProvince)) {
      return selectedProvince
    }
    return defaultProvinceId
  }, [selectedProvince, availableProvinces, defaultProvinceId])

  const provinceSales = useMemo(
    () => filteredSales.filter((r) => getText(r.WILAYAH_ID) === activeProvince),
    [filteredSales, activeProvince],
  )
  const provinceStock = useMemo(
    () => filteredStock.filter((r) => getText(r.WILAYAH_ID) === activeProvince),
    [filteredStock, activeProvince],
  )

  const provinceTrendOption = useMemo(() => {
    const monthly = Array.from({ length: 12 }, () => ({ alokasi: 0, realisasi: 0, stok: 0 }))
    provinceSales.forEach((row) => {
      const match = /^(\d{4})-(\d{1,2})$/.exec(getText(row.PERIODE))
      if (!match || match[1] !== activeYear) return
      const m = Number(match[2])
      if (m < 1 || m > 12) return
      const jenis = getText(row.JENIS_DATA).toUpperCase()
      if (jenis === 'ALOKASI') monthly[m - 1].alokasi += parseNumber(row.TONASE)
      if (jenis === 'REALISASI') monthly[m - 1].realisasi += parseNumber(row.TONASE)
    })
    provinceStock.forEach((row) => {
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
        {
          name: 'Stok',
          type: 'bar',
          barMaxWidth: 22,
          data: monthly.map((i) => i.stok),
          itemStyle: { color: '#cbd5e1', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Alokasi',
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2.5, color: '#94a3b8' },
          itemStyle: { color: '#94a3b8' },
          data: monthly.map((i) => i.alokasi),
        },
        {
          name: 'Realisasi',
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: {
            width: 3,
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
  }, [provinceSales, provinceStock, activeYear])

  const provinceSalesBySector = useMemo(
    () => filteredSalesBySector.filter((r) => getText(r.WILAYAH_ID) === activeProvince),
    [filteredSalesBySector, activeProvince],
  )

  const activeProvinceName = useMemo(
    () => getText(availableProvinces.find((r) => getText(r.WILAYAH_ID) === activeProvince)?.NAMA_WILAYAH) || 'Provinsi',
    [availableProvinces, activeProvince],
  )

  const provinceProductOption = useMemo(() => {
    const totals: Record<string, number> = {}
    provinceSalesBySector.forEach((row) => {
      if (getText(row.JENIS_DATA).toUpperCase() !== 'REALISASI') return
      const id = getText(row.PRODUK_ID)
      if (id) totals[id] = (totals[id] ?? 0) + parseNumber(row.TONASE)
    })
    const data = Object.entries(totals).map(([id, value]) => ({ name: productName(id), value })).filter((i) => i.value > 0)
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
  }, [provinceSalesBySector, productData])

  const stockAllByScope = useMemo(
    () =>
      stockData.filter(
        (row) =>
          activeYear !== '' &&
          getYearFromPeriod(getText(row.PERIODE)) === activeYear &&
          getText(row.SEKTOR_ID) === sector &&
          activeProduct !== '' &&
          getText(row.PRODUK_ID) === activeProduct,
      ),
    [stockData, activeYear, sector, activeProduct],
  )

  const buildStockTrendOption = (rows: DataRecord[]) => {
    const monthly = Array.from({ length: 12 }, () => ({ aktual: 0, safety: 0 }))
    rows.forEach((row) => {
      const match = /^(\d{4})-(\d{1,2})$/.exec(getText(row.PERIODE))
      if (!match || match[1] !== activeYear) return
      const m = Number(match[2])
      if (m < 1 || m > 12) return
      const jenis = getText(row.JENIS_STOK).toUpperCase()
      if (jenis === 'AKTUAL') monthly[m - 1].aktual += parseNumber(row.TONASE)
      if (jenis === 'SAFETY') monthly[m - 1].safety += parseNumber(row.TONASE)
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
        {
          name: 'Stok Aktual',
          type: 'bar',
          barMaxWidth: 22,
          data: monthly.map((i) => i.aktual),
          itemStyle: { color: '#cbd5e1', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Stok Safety',
          type: 'line',
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2.5, color: '#fb7185' },
          itemStyle: { color: '#fb7185' },
          data: monthly.map((i) => i.safety),
        },
      ],
    }
  }

  const stockNationalOption = useMemo(() => buildStockTrendOption(stockAllByScope), [stockAllByScope, activeYear])
  const stockProvinceRows = useMemo(
    () => stockAllByScope.filter((r) => getText(r.WILAYAH_ID) === activeProvince),
    [stockAllByScope, activeProvince],
  )
  const stockProvinceOption = useMemo(() => buildStockTrendOption(stockProvinceRows), [stockProvinceRows, activeYear])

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
    if (activePage !== 'Stok') return sectorChips
    const stockSectorIds = new Set(stockData.map((r) => getText(r.SEKTOR_ID)).filter(Boolean))
    const matched = sectorChips.filter((s) => stockSectorIds.has(s.id))
    return matched.length > 0 ? matched : sectorChips
  }, [activePage, sectorChips, stockData])

  useEffect(() => {
    if (activePage === 'Stok' && visibleSectorChips.length > 0 && !visibleSectorChips.some((s) => s.id === sector)) {
      setSector(visibleSectorChips[0].id)
    }
  }, [activePage, visibleSectorChips, sector])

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
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-7">
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#204473] text-white shadow-sm">
                <BarChart3 size={22} />
              </div>
              <div>
                <div className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#204473]">APP Bisa V2</div>
                <div className="text-[11px] font-medium text-slate-500">Adm Pemasaran & Penjualan</div>
              </div>
            </div>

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

              <button
                type="submit"
                disabled={loginLoading || !loginUsername.trim() || !loginPassword}
                className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#204473] to-[#25A6D9] py-3.5 text-sm font-bold text-white shadow-lg shadow-[#204473]/25 transition hover:opacity-95 disabled:opacity-60"
              >
                {loginLoading ? (
                  <>
                    <LoaderCircle size={18} className="animate-spin" /> Memproses Login...
                  </>
                ) : (
                  <>
                    <span>Masuk ke Dashboard</span>
                    <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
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
    { title: 'Realisasi Urea', data: kpiUrea, icon: TrendingUp },
    { title: 'Realisasi NPK', data: kpiNpk, icon: Package },
  ]
  const ytdLabel = ytdMonth > 0 ? `YTD s.d. ${MONTH_SHORT_NAMES[ytdMonth - 1]} ${activeYear}` : `YTD ${activeYear || '—'}`

  const activeNavGroup = navigation.find((n) => n.label === activePage)?.group ?? 'UTAMA'
  const pageKicker = activeNavGroup === 'UTAMA' ? 'EXECUTIVE OVERVIEW' : activeNavGroup
  const pageTitle = activePage === 'Dashboard' ? 'Dashboard Manajemen' : activePage
  const showSectorChips = activePage === 'Dashboard' || activePage === 'Penjualan' || activePage === 'Stok'
  const showYearDock = activePage === 'Dashboard' || OPERATIONAL_MODULES.includes(activePage as ModulType)
  const showProductDock = showSectorChips && availableProducts.length > 0

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F2F2F2] via-[#edf4fa] to-[#e2eef8] text-slate-800">
      {sidebarOpen && (
        <button
          aria-label="Tutup menu"
          className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-xs transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#204473]/10 bg-gradient-to-b from-[#e8f1fa] via-[#eff5fb] to-[#F2F2F2] text-slate-800 shadow-2xl transition-transform duration-300 ease-out sm:rounded-r-3xl ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[74px] shrink-0 items-center justify-between border-b border-[#204473]/10 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#204473] text-white shadow-sm">
              <BarChart3 size={22} />
            </div>
            <div>
              <div className="font-['Plus_Jakarta_Sans'] text-base font-extrabold tracking-wide text-[#204473]">APP Bisa</div>
              <div className="text-[10px] font-bold tracking-[2px] text-[#25A6D9]">VERSION 2.0</div>
            </div>
          </div>
          <button
            className="rounded-xl p-2 text-slate-500 transition hover:bg-[#204473]/10 hover:text-[#204473]"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="shrink-0 border-b border-[#204473]/10 px-5 py-4">
          <div className="rounded-2xl border border-[#204473]/10 bg-white/80 p-3 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-[#204473]">
              <Activity size={15} className="text-[#25A6D9]" /> Sistem Monitoring
            </div>
            <p className="mt-1 text-[11px] leading-4 text-slate-500">Adm Pemasaran & Penjualan</p>
          </div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto overscroll-contain scroll-smooth px-3.5 py-4 [scrollbar-color:rgba(32,68,115,0.2)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#204473]/20 hover:[&::-webkit-scrollbar-thumb]:bg-[#204473]/35 [&::-webkit-scrollbar-track]:bg-transparent">
          {groups.map((group) => {
            const groupItems = navigation.filter((item) => {
              if (item.group !== group) return false
              if (user.role !== 'ADMIN' && ['Manajemen Data', 'Log Aktivitas', 'Pengaturan'].includes(item.label)) return false
              return true
            })
            if (!groupItems.length) return null
            return (
              <div key={group}>
                <div className="mb-2 px-3 text-[10px] font-bold tracking-[1.6px] text-slate-400">{group}</div>
                <div className="space-y-1">
                  {groupItems.map((item) => {
                    const Icon = item.icon
                    const active = activePage === item.label
                    return (
                      <button
                        key={item.label}
                        onClick={() => { setActivePage(item.label); setSidebarOpen(false) }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition ${
                          active
                            ? 'bg-[#204473] font-semibold text-white shadow-sm'
                            : 'text-slate-600 hover:bg-[#204473]/10 hover:text-[#204473]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon size={18} className={active ? 'text-[#25A6D9]' : 'text-slate-400'} />
                          {item.label}
                        </span>
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-[#25A6D9]" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        <div className="shrink-0 border-t border-[#204473]/10 bg-white/70 p-4 backdrop-blur-xs">
          <div className="flex items-center gap-3 rounded-2xl border border-[#204473]/10 bg-white p-3 shadow-xs">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#25A6D9]/15 text-[#204473]">
              <ShieldCheck size={19} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-[#204473]">{user.display_name}</div>
              <div className="text-[11px] font-bold text-[#55A63F]">{user.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setSidebarOpen(false); void handleLogout() }}
            disabled={logoutLoading}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-60"
          >
            {logoutLoading ? <LoaderCircle size={17} className="animate-spin" /> : <LogOut size={17} />}
            {logoutLoading ? 'Memproses Logout...' : 'Logout'}
          </button>
        </div>
      </aside>

      <div className="min-h-screen">
        <main className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-8 sm:pt-8">
          {/* Judul Halaman Tanpa Header Putih */}
          <div className={showSectorChips ? 'mb-4' : 'mb-6'}>
            <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#204473]">
              <span className="h-2 w-2 rounded-full bg-[#25A6D9]" /> {pageKicker}
            </div>
            <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-tight text-[#204473] sm:text-3xl">{pageTitle}</h1>
          </div>

          {/* Sticky Floating Pill Sektor (selalu terlihat saat scroll) */}
          {showSectorChips && (
            <div className="sticky top-4 z-20 mb-6 flex justify-center">
              <div className={`grid w-full max-w-sm ${visibleSectorChips.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} items-center gap-1 rounded-full border border-slate-200/90 bg-white/90 p-1.5 shadow-lg shadow-slate-900/10 backdrop-blur-md sm:inline-flex sm:w-auto sm:max-w-none`}>
                {visibleSectorChips.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { setSector(s.id); setSelectedProduct('') }}
                    className={`rounded-full px-4 py-1.5 text-center text-xs font-bold transition ${
                      sector === s.id
                        ? 'bg-[#204473] text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          )}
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
              <div className="mb-3 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-sm font-bold text-slate-800">Indikator Kinerja Utama</h2>
                  <p className="mt-1 text-[11px] text-slate-400">Realisasi, alokasi, pencapaian, dan pertumbuhan penjualan</p>
                </div>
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
                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${isUrea ? 'bg-[#204473]/10 text-[#204473]' : 'bg-[#25A6D9]/15 text-[#204473]'}`}><Icon size={22} /></div>
                      </div>
                      <div className="mt-5">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{dataLoading ? '...' : data.available ? formatTonRounded(data.realisasi) : '—'}</span>
                          <span className="text-sm font-medium text-slate-400">ton</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">Total realisasi penjualan</p>
                      </div>
                      <div className="mt-6">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-500">Pencapaian alokasi</span>
                          <span className={`text-sm font-bold ${isUrea ? 'text-[#204473]' : 'text-[#25A6D9]'}`}>{dataLoading ? '...' : data.available ? formatPercent(data.achievement) : '—'}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full transition-all duration-500 ${isUrea ? 'bg-[#204473]' : 'bg-[#25A6D9]'}`} style={{ width: `${data.available ? Math.min(Math.max(data.achievement, 0), 100) : 0}%` }} />
                        </div>
                      </div>
                      <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400">Alokasi</p>
                          <p className="mt-1 break-words text-base font-bold text-slate-800">{dataLoading ? '...' : data.available ? formatTonRounded(data.alokasi) : '—'}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">Ton</p>
                        </div>
                        <div className="min-w-0 border-l border-slate-100 pl-4">
                          <p className="text-[11px] font-medium text-slate-400">Growth YoY</p>
                          <div className={`mt-1 flex flex-wrap items-center gap-1 text-base font-bold ${growth === null ? 'text-slate-400' : positive ? 'text-[#55A63F]' : 'text-rose-600'}`}>
                            {dataLoading ? <span>...</span> : !data.available || growth === null ? <span>—</span> : <><span>{positive ? '↑' : '↓'}</span><span>{growth >= 0 ? '+' : ''}{formatPercent(growth)}</span></>}
                          </div>
                          <p className="mt-0.5 text-[10px] text-slate-400">Dibandingkan tahun sebelumnya</p>
                        </div>
                      </div>
                    </section>
                  )
                })}
              </div>

              <div className="mb-7 grid grid-cols-1 gap-5 xl:grid-cols-3">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Tren Nasional</h2>
                      <p className="mt-1 text-xs text-slate-400">Alokasi, realisasi, dan stok {activeProduct ? productName(activeProduct) : 'Produk'} {activeYear}</p>
                    </div>
                    <BarChart3 className="text-[#25A6D9]" size={21} />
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
                      <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">NASIONAL</p>
                    </div>
                    <Activity className="text-[#25A6D9]" size={21} />
                  </div>
                  {filteredSalesBySector.some((r) => getText(r.JENIS_DATA).toUpperCase() === 'REALISASI') ? (
                    <ReactECharts option={productOption} style={{ height: 290, width: '100%' }} notMerge lazyUpdate />
                  ) : (
                    <div className="flex min-h-[230px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">Belum ada data realisasi</div>
                  )}
                </section>
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                  <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Tren per Provinsi</h2>
                      <p className="mt-1 text-xs text-slate-400">Alokasi, realisasi, dan stok {activeProduct ? productName(activeProduct) : 'Produk'} {activeYear}</p>
                    </div>

                    {availableProvinces.length > 0 && (
                      <div className="group relative inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-2.5 pr-8 transition hover:border-emerald-300 focus-within:border-emerald-500 sm:self-auto">
                        <MapPin size={15} className="shrink-0 text-emerald-700" />
                        <select
                          aria-label="Filter Provinsi"
                          value={activeProvince}
                          onChange={(e) => setSelectedProvince(e.target.value)}
                          className="cursor-pointer appearance-none bg-transparent text-xs font-bold text-slate-800 outline-none"
                        >
                          {availableProvinces.map((r) => (
                            <option key={getText(r.WILAYAH_ID)} value={getText(r.WILAYAH_ID)}>
                              {getText(r.NAMA_WILAYAH)}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      </div>
                    )}
                  </div>

                  {provinceSales.length > 0 || provinceStock.length > 0 ? (
                    <ReactECharts option={provinceTrendOption} style={{ height: 290, width: '100%' }} notMerge lazyUpdate />
                  ) : (
                    <div className="flex min-h-[230px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                      Belum ada data penjualan atau stok untuk provinsi ini
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Komposisi Produk</h2>
                      <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-400">{activeProvinceName}</p>
                    </div>
                    <Activity className="text-[#25A6D9]" size={21} />
                  </div>
                  {provinceSalesBySector.some((r) => getText(r.JENIS_DATA).toUpperCase() === 'REALISASI') ? (
                    <ReactECharts option={provinceProductOption} style={{ height: 290, width: '100%' }} notMerge lazyUpdate />
                  ) : (
                    <div className="flex min-h-[230px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                      Belum ada data realisasi untuk provinsi ini
                    </div>
                  )}
                </section>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Tren Stok Nasional</h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Stok aktual & safety {activeProduct ? productName(activeProduct) : 'Produk'} {activeYear}
                      </p>
                    </div>
                    <Warehouse className="text-[#25A6D9]" size={21} />
                  </div>
                  {stockAllByScope.length > 0 ? (
                    <ReactECharts option={stockNationalOption} style={{ height: 270, width: '100%' }} notMerge lazyUpdate />
                  ) : (
                    <div className="flex min-h-[210px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                      Belum ada data stok
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Tren Stok per Provinsi</h2>
                      <p className="mt-1 text-xs text-slate-400">
                        {activeProvinceName} · {activeProduct ? productName(activeProduct) : 'Produk'} {activeYear}
                      </p>
                    </div>
                    <Warehouse className="text-[#fb7185]" size={21} />
                  </div>
                  {stockProvinceRows.length > 0 ? (
                    <ReactECharts option={stockProvinceOption} style={{ height: 270, width: '100%' }} notMerge lazyUpdate />
                  ) : (
                    <div className="flex min-h-[210px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
                      Belum ada data stok untuk provinsi ini
                    </div>
                  )}
                </section>
              </div>
            </>
          ) : OPERATIONAL_MODULES.includes(activePage as ModulType) ? (
            <ModulOperasional
              modul={activePage as ModulType}
              selectedYear={activeYear}
              selectedSector={sector}
              selectedProduct={activeProduct}
              userRole={user.role}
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
            />
          ) : activePage === 'Manajemen Data' ? (
            <ManajemenData />
          ) : activePage === 'Log Aktivitas' ? (
            <LogAktivitas />
          ) : activePage === 'Pengaturan' ? (
            <Pengaturan currentUserId={user.id} />
          ) : null}

          <footer className="mt-8 flex flex-col items-center justify-center gap-1 border-t border-slate-200 py-5 text-center text-[11px] text-slate-400">
            <span>© {new Date().getFullYear()} Adm Pemasaran & Penjualan</span>
            <span>Developed by 00.0034</span>
          </footer>
        </main>
      </div>

      {/* Unified Bottom Floating Dock: Hamburger + Tahun + Produk */}
      <div className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2">
        <div className="flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/15 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Buka menu navigasi"
            title="Menu Navigasi"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-[#25A6D9]/10 hover:text-[#204473]"
          >
            <Menu size={18} />
          </button>

          {showYearDock && (
            <>
              <div className="h-5 w-px bg-slate-200" />
              <div className="relative flex items-center">
                <CalendarDays size={14} className="pointer-events-none absolute left-2.5 text-[#25A6D9]" />
                <select
                  aria-label="Filter Tahun Global"
                  value={activeYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="h-9 cursor-pointer appearance-none rounded-full bg-transparent pl-8 pr-7 text-xs font-bold tabular-nums text-slate-800 outline-none transition hover:bg-slate-100"
                >
                  {availableYears.length === 0 ? (
                    <option value="">—</option>
                  ) : (
                    availableYears.map((y) => <option key={y} value={y}>{y}</option>)
                  )}
                </select>
                <ChevronDown size={13} className="pointer-events-none absolute right-2.5 text-slate-400" />
              </div>
            </>
          )}

          {showProductDock && (
            <>
              <div className="h-5 w-px bg-slate-200" />
              <div className="flex items-center gap-1 pr-0.5">
                {availableProducts.map((product) => {
                  const productId = getText(product.PRODUK_ID)
                  const isActive = activeProduct === productId
                  return (
                    <button
                      key={productId}
                      type="button"
                      onClick={() => setSelectedProduct(productId)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        isActive
                          ? 'bg-[#204473] text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {getText(product.NAMA_PRODUK)}
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
