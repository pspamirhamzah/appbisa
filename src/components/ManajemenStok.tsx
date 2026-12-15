import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle, CheckCircle2, ChevronLeft, ChevronRight,
  LoaderCircle, Pencil, Plus, RefreshCw, Search, Trash2, X,
} from 'lucide-react'
import {
  getStok, getMasters, createStok, updateStok, deleteStok,
  type DataRecord, type StokInput,
} from '../lib/api'

type MasterData = Record<string, DataRecord[]>
const PAGE_SIZE = 25

const emptyForm = {
  PERIODE: new Date().toISOString().slice(0, 7),
  SEKTOR_ID: '',
  PRODUK_ID: '',
  WILAYAH_ID: '',
  JENIS_STOK: 'AKTUAL' as const,
  TONASE: '',
}

function valueOf(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

function isRowActive(row: DataRecord): boolean {
  const status = valueOf(row.STATUS).trim().toUpperCase()
  return !status || status === 'AKTIF'
}

function parseNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  let text = valueOf(value).trim()
  if (!text) return 0
  if (text.includes(',') && text.includes('.')) text = text.replace(/\./g, '').replace(',', '.')
  else if (text.includes(',')) text = text.replace(',', '.')
  const n = Number(text)
  return Number.isFinite(n) ? n : 0
}

function formatNumber(value: unknown): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(parseNumber(value))
}

function formatPeriod(value: unknown): string {
  const period = valueOf(value)
  if (!/^\d{4}-\d{2}$/.test(period)) return period || '—'
  const [year, month] = period.split('-')
  return new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: 'numeric',
  }).format(new Date(Number(year), Number(month) - 1, 1))
}

export default function ManajemenStok() {
  const [rows, setRows] = useState<DataRecord[]>([])
  const [masters, setMasters] = useState<MasterData>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [filterPeriod, setFilterPeriod] = useState('')
  const [filterSector, setFilterSector] = useState('')
  const [filterProduct, setFilterProduct] = useState('')
  const [filterRegion, setFilterRegion] = useState('')
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [form, setForm] = useState(emptyForm)

  async function loadData() {
    setLoading(true)
    setError('')
    try {
      const [stokResponse, masterResponse] = await Promise.all([getStok(), getMasters()])
      if (!stokResponse.success) throw new Error('Gagal mengambil data stok.')
      if (!masterResponse.success) throw new Error('Gagal mengambil master data.')
      setRows(stokResponse.data ?? [])
      setMasters(masterResponse.data ?? {})
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat mengambil data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [])

  const sectors = useMemo(() => masters.MASTER_SEKTOR ?? [], [masters])
  const products = useMemo(() => masters.MASTER_PRODUK ?? [], [masters])
  const regions = useMemo(() => masters.MASTER_WILAYAH ?? [], [masters])
  const relations = useMemo(() => masters.MASTER_PRODUK_SEKTOR ?? [], [masters])

  const activeSectors = sectors.filter(isRowActive)
  const activeProducts = products.filter(isRowActive)
  const activeRegions = regions.filter(isRowActive)

  const availableProducts = activeProducts.filter((product) => {
    if (!form.SEKTOR_ID) return false
    return relations.some(
      (r) => valueOf(r.PRODUK_ID) === valueOf(product.PRODUK_ID) && valueOf(r.SEKTOR_ID) === form.SEKTOR_ID,
    )
  })

  const sectorName = useCallback(
    (id: unknown) =>
      valueOf(sectors.find((i) => valueOf(i.SEKTOR_ID) === valueOf(id))?.NAMA_SEKTOR) || valueOf(id) || '—',
    [sectors],
  )
  const productName = useCallback(
    (id: unknown) =>
      valueOf(products.find((i) => valueOf(i.PRODUK_ID) === valueOf(id))?.NAMA_PRODUK) || valueOf(id) || '—',
    [products],
  )
  const regionName = useCallback(
    (id: unknown) =>
      valueOf(regions.find((i) => valueOf(i.WILAYAH_ID) === valueOf(id))?.NAMA_WILAYAH) || valueOf(id) || '—',
    [regions],
  )

  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return rows.filter((row) => {
      const matchesSearch =
        !keyword ||
        [
          row.RECORD_ID,
          row.PERIODE,
          row.JENIS_STOK,
          sectorName(row.SEKTOR_ID),
          productName(row.PRODUK_ID),
          regionName(row.WILAYAH_ID),
        ].some((v) => valueOf(v).toLowerCase().includes(keyword))

      return (
        matchesSearch &&
        (!filterPeriod || valueOf(row.PERIODE) === filterPeriod) &&
        (!filterSector || valueOf(row.SEKTOR_ID) === filterSector) &&
        (!filterProduct || valueOf(row.PRODUK_ID) === filterProduct) &&
        (!filterRegion || valueOf(row.WILAYAH_ID) === filterRegion)
      )
    })
  }, [rows, search, filterPeriod, filterSector, filterProduct, filterRegion, sectorName, productName, regionName])

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visibleRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const periodOptions = useMemo(
    () => [...new Set(rows.map((r) => valueOf(r.PERIODE)).filter(Boolean))].sort().reverse(),
    [rows],
  )
  const totalTonnage = filteredRows.reduce((total, row) => total + parseNumber(row.TONASE), 0)

  function openAdd() {
    setEditingId('')
    setForm({
      ...emptyForm,
      SEKTOR_ID: valueOf(activeSectors[0]?.SEKTOR_ID),
      WILAYAH_ID: valueOf(activeRegions[0]?.WILAYAH_ID),
    })
    setError('')
    setNotice('')
    setModalOpen(true)
  }

  function openEdit(row: DataRecord) {
    setEditingId(valueOf(row.RECORD_ID))
    setForm({
      PERIODE: valueOf(row.PERIODE),
      SEKTOR_ID: valueOf(row.SEKTOR_ID),
      PRODUK_ID: valueOf(row.PRODUK_ID),
      WILAYAH_ID: valueOf(row.WILAYAH_ID),
      JENIS_STOK: 'AKTUAL',
      TONASE: String(parseNumber(row.TONASE)).replace('.', ','),
    })
    setError('')
    setNotice('')
    setModalOpen(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    const tonase = parseNumber(form.TONASE)

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(form.PERIODE)) {
      return setError('Periode harus menggunakan format YYYY-MM.')
    }
    if (!form.SEKTOR_ID || !form.PRODUK_ID || !form.WILAYAH_ID) {
      return setError('Sektor, produk, dan provinsi wajib dipilih.')
    }
    if (
      !relations.some(
        (r) => valueOf(r.SEKTOR_ID) === form.SEKTOR_ID && valueOf(r.PRODUK_ID) === form.PRODUK_ID,
      )
    ) {
      return setError('Produk tidak sesuai dengan sektor yang dipilih.')
    }
    if (!Number.isFinite(tonase) || tonase < 0) {
      return setError('Tonase harus berupa angka nol atau lebih.')
    }

    const payload: StokInput = {
      PERIODE: form.PERIODE,
      SEKTOR_ID: form.SEKTOR_ID,
      PRODUK_ID: form.PRODUK_ID,
      WILAYAH_ID: form.WILAYAH_ID,
      JENIS_STOK: 'AKTUAL',
      TONASE: tonase,
    }

    setSaving(true)
    try {
      const result = editingId ? await updateStok(editingId, payload) : await createStok(payload)
      if (!result.success) throw new Error(result.message || 'Gagal menyimpan data stok.')
      setNotice(editingId ? 'Data stok berhasil diperbarui.' : 'Data stok berhasil ditambahkan.')
      setModalOpen(false)
      setEditingId('')
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data stok.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(row: DataRecord) {
    const recordId = valueOf(row.RECORD_ID)
    if (!recordId) return setError('RECORD_ID tidak ditemukan.')
    if (
      !window.confirm(
        `Hapus data stok ini?\n\nPeriode: ${valueOf(row.PERIODE)}\nSektor: ${sectorName(row.SEKTOR_ID)}\nProduk: ${productName(row.PRODUK_ID)}\nTonase: ${formatNumber(row.TONASE)} ton`,
      )
    ) {
      return
    }

    setError('')
    setNotice('')
    setSaving(true)
    try {
      const result = await deleteStok(recordId)
      if (!result.success) throw new Error(result.message || 'Gagal menghapus data stok.')
      setNotice('Data stok berhasil dihapus.')
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data stok.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Administrasi Data
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Stok</h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola data stok pupuk berdasarkan periode, sektor, produk, dan provinsi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Muat Ulang
          </button>
          <button
            type="button"
            onClick={openAdd}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
          >
            <Plus size={17} /> Tambah Data
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 size={18} /> {notice}
          <button type="button" onClick={() => setNotice('')} className="ml-auto" aria-label="Tutup pemberitahuan">
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="ml-auto" aria-label="Tutup pesan kesalahan">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Total Data</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {filteredRows.length.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-xs text-slate-400">Sesuai filter aktif</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Total Tonase</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{formatNumber(totalTonnage)}</div>
          <div className="mt-1 text-xs text-slate-400">Akumulasi tonase stok</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Jenis Stok</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">AKTUAL</div>
          <div className="mt-1 text-xs text-slate-400">Jenis data stok yang dikelola</div>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Search size={17} className="text-emerald-700" /> Pencarian dan Filter
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="Cari ID, sektor, produk, provinsi..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={filterPeriod}
            onChange={(e) => { setFilterPeriod(e.target.value); setPage(1) }}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="">Semua Periode</option>
            {periodOptions.map((p) => (
              <option key={p} value={p}>{formatPeriod(p)}</option>
            ))}
          </select>
          <select
            value={filterSector}
            onChange={(e) => { setFilterSector(e.target.value); setFilterProduct(''); setPage(1) }}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="">Semua Sektor</option>
            {activeSectors.map((i) => (
              <option key={valueOf(i.SEKTOR_ID)} value={valueOf(i.SEKTOR_ID)}>
                {valueOf(i.NAMA_SEKTOR)}
              </option>
            ))}
          </select>
          <select
            value={filterProduct}
            onChange={(e) => { setFilterProduct(e.target.value); setPage(1) }}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="">Semua Produk</option>
            {activeProducts
              .filter(
                (p) =>
                  !filterSector ||
                  relations.some(
                    (r) => valueOf(r.PRODUK_ID) === valueOf(p.PRODUK_ID) && valueOf(r.SEKTOR_ID) === filterSector,
                  ),
              )
              .map((i) => (
                <option key={valueOf(i.PRODUK_ID)} value={valueOf(i.PRODUK_ID)}>
                  {valueOf(i.NAMA_PRODUK)}
                </option>
              ))}
          </select>
          <select
            value={filterRegion}
            onChange={(e) => { setFilterRegion(e.target.value); setPage(1) }}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="">Semua Provinsi</option>
            {activeRegions.map((i) => (
              <option key={valueOf(i.WILAYAH_ID)} value={valueOf(i.WILAYAH_ID)}>
                {valueOf(i.NAMA_WILAYAH)}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            Menampilkan {filteredRows.length.toLocaleString('id-ID')} dari {rows.length.toLocaleString('id-ID')} data
          </span>
          <button
            type="button"
            onClick={() => {
              setSearch('')
              setFilterPeriod('')
              setFilterSector('')
              setFilterProduct('')
              setFilterRegion('')
              setPage(1)
            }}
            className="font-semibold text-emerald-700"
          >
            Reset Filter
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex justify-between border-b border-slate-100 px-4 py-4">
          <div>
            <h2 className="font-bold text-slate-800">Daftar Data Stok</h2>
            <p className="mt-1 text-xs text-slate-400">Satuan: ton</p>
          </div>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
            <LoaderCircle size={19} className="animate-spin text-emerald-700" /> Memuat data stok...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">No.</th>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3">Sektor</th>
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-4 py-3">Provinsi</th>
                  <th className="px-4 py-3">Jenis Stok</th>
                  <th className="px-4 py-3 text-right">Tonase</th>
                  <th className="px-4 py-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row, index) => (
                  <tr key={valueOf(row.RECORD_ID) || index} className="border-t border-slate-100 hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-400">{(safePage - 1) * PAGE_SIZE + index + 1}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-700">
                      {formatPeriod(row.PERIODE)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{sectorName(row.SEKTOR_ID)}</td>
                    <td className="px-4 py-3 font-medium text-slate-700">{productName(row.PRODUK_ID)}</td>
                    <td className="px-4 py-3 text-slate-600">{regionName(row.WILAYAH_ID)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
                        {valueOf(row.JENIS_STOK) || 'AKTUAL'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-800">
                      {formatNumber(row.TONASE)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          title="Edit data"
                          disabled={saving}
                          onClick={() => openEdit(row)}
                          className="rounded-md p-2 text-blue-700 hover:bg-blue-50 disabled:opacity-40"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          title="Hapus data"
                          disabled={saving}
                          onClick={() => void handleDelete(row)}
                          className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-400">
                      Tidak ada data yang sesuai dengan pencarian atau filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-col justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center">
          <span className="text-xs text-slate-500">Halaman {safePage} dari {totalPages}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((c) => Math.max(1, c - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40"
            >
              <ChevronLeft size={15} /> Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((c) => Math.min(totalPages, c + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40"
            >
              Berikutnya <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6">
          <div className="my-auto w-full max-w-xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? 'Edit Data Stok' : 'Tambah Data Stok'}
              </h2>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
                disabled={saving}
                className="rounded-lg p-2 text-slate-400"
              >
                <X size={19} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-600">
                  Periode
                  <input
                    type="month"
                    required
                    value={form.PERIODE}
                    onChange={(e) => setForm((p) => ({ ...p, PERIODE: e.target.value }))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Sektor
                  <select
                    required
                    value={form.SEKTOR_ID}
                    onChange={(e) => setForm((p) => ({ ...p, SEKTOR_ID: e.target.value, PRODUK_ID: '' }))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                  >
                    <option value="">Pilih sektor</option>
                    {activeSectors.map((i) => (
                      <option key={valueOf(i.SEKTOR_ID)} value={valueOf(i.SEKTOR_ID)}>
                        {valueOf(i.NAMA_SEKTOR)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Produk
                  <select
                    required
                    value={form.PRODUK_ID}
                    onChange={(e) => setForm((p) => ({ ...p, PRODUK_ID: e.target.value }))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                  >
                    <option value="">Pilih produk</option>
                    {availableProducts.map((i) => (
                      <option key={valueOf(i.PRODUK_ID)} value={valueOf(i.PRODUK_ID)}>
                        {valueOf(i.NAMA_PRODUK)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-600">
                  Provinsi
                  <select
                    required
                    value={form.WILAYAH_ID}
                    onChange={(e) => setForm((p) => ({ ...p, WILAYAH_ID: e.target.value }))}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                  >
                    <option value="">Pilih provinsi</option>
                    {activeRegions.map((i) => (
                      <option key={valueOf(i.WILAYAH_ID)} value={valueOf(i.WILAYAH_ID)}>
                        {valueOf(i.NAMA_WILAYAH)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">
                  Tonase (ton)
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={form.TONASE}
                    onChange={(e) => setForm((p) => ({ ...p, TONASE: e.target.value }))}
                    placeholder="Contoh: 5.112,00"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                  />
                </label>
              </div>
              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  disabled={saving}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"
                >
                  {saving && <LoaderCircle size={16} className="animate-spin" />}
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}