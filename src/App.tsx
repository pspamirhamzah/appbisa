import { useEffect, useMemo, useState, type FormEvent } from 'react'
import ReactECharts from 'echarts-for-react'
import {
  Activity,
  BarChart3,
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
  const [logoutLoading, setLogoutLoading] = useState(false)

  const [activePage, setActivePage] = useState('Dashboard')
  const [mobileMenu, setMobileMenu] = useState(false)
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
          lineStyle: { width: 2.5, color: '#0284c7' },
          itemStyle: { color: '#0284c7' },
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
                { offset: 0, color: '#047857' },
                { offset: 1, color: '#34d399' },
              ],
            },
          },
          itemStyle: { color: '#059669' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(16, 185, 129, 0.22)' },
                { offset: 1, color: 'rgba(16, 185, 129, 0.0)' },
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
          lineStyle: { width: 2.5, color: '#0284c7' },
          itemStyle: { color: '#0284c7' },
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
                { offset: 0, color: '#047857' },
                { offset: 1, color: '#34d399' },
              ],
            },
          },
          itemStyle: { color: '#059669' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(16, 185, 129, 0.22)' },
                { offset: 1, color: 'rgba(16, 185, 129, 0.0)' },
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
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
                          active ? 'bg-emerald-600 font-semibold text-white shadow-lg' : 'text-slate-300 hover:bg-white/10 hover:text-white'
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
            <div className="group relative inline-flex items-center gap-2 rounded-2xl border border-slate-200/90 bg-white py-1.5 pl-2 pr-3 shadow-sm transition hover:border-emerald-300 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-100/80">
                <CalendarDays size={16} />
              </div>
              <div className="flex flex-col pr-4">
                <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                  Tahun Data
                </span>
                <select
                  aria-label="Filter Tahun Global"
                  value={activeYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="cursor-pointer appearance-none bg-transparent text-sm font-bold tabular-nums text-slate-800 outline-none"
                >
                  {availableYears.length === 0 ? (
                    <option value="">—</option>
                  ) : (
                    availableYears.map((y) => <option key={y} value={y}>{y}</option>)
                  )}
                </select>
              </div>
              <ChevronDown
                size={15}
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 transition group-hover:text-emerald-700"
              />
            </div>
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

                <div className="grid w-full grid-cols-3 rounded-2xl border border-slate-200/90 bg-white p-1 shadow-sm sm:inline-flex sm:w-auto">
                  {sectorChips.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => { setSector(s.id); setSelectedProduct('') }}
                      className={`rounded-xl px-3 py-2 text-center text-xs font-semibold transition sm:px-4 ${
                        sector === s.id
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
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

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
                  <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="text-sm font-bold text-slate-800">Tren Penjualan & Stok per Provinsi</h2>
                      <p className="mt-1 text-xs text-slate-400">Alokasi, realisasi, dan stok Januari–Desember {activeYear}</p>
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
                      <h2 className="text-sm font-bold text-slate-800">Komposisi Produk ({activeProvinceName})</h2>
                      <p className="mt-1 text-xs text-slate-400">Distribusi realisasi berdasarkan produk</p>
                    </div>
                    <Activity className="text-emerald-700" size={21} />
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

              {/* Floating Pill Filter Produk (Dashboard) */}
              {availableProducts.length > 0 && (
                <div className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 lg:left-[calc(50%+8rem)]">
                  <div className="flex items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-md">
                    <span className="hidden pl-2.5 pr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:inline">
                      Produk
                    </span>
                    {availableProducts.map((product) => {
                      const productId = getText(product.PRODUK_ID)
                      const isActive = activeProduct === productId
                      return (
                        <button
                          key={productId}
                          type="button"
                          onClick={() => setSelectedProduct(productId)}
                          className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                            isActive
                              ? 'bg-emerald-700 text-white shadow-sm'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {getText(product.NAMA_PRODUK)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          ) : OPERATIONAL_MODULES.includes(activePage as ModulType) ? (
            <ModulOperasional
              modul={activePage as ModulType}
              selectedYear={activeYear}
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

          <footer className="mt-8 flex flex-col items-center justify-center gap-1 border-t border-slate-200 pt-5 pb-20 text-center text-[11px] text-slate-400">
            <span>© {new Date().getFullYear()} Adm Pemasaran & Penjualan PSP</span>
            <span>Developed by 00.0034</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default App
