import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertCircle, CheckCircle2, ChevronLeft, ChevronRight,
  LoaderCircle, Pencil, Plus, RefreshCw, Search, Trash2, X,
} from 'lucide-react'
import {
  getMasters, getKorporasi, getDistribusi, getLini1, getHargaGlobal,
  createKorporasi, updateKorporasi, deleteKorporasi,
  createDistribusi, updateDistribusi, deleteDistribusi,
  createLini1, updateLini1, deleteLini1,
  createHargaGlobal, updateHargaGlobal, deleteHargaGlobal,
  type DataRecord, type ApiResponse, type DataResponse,
  type KorporasiInput, type DistribusiInput, type Lini1Input, type HargaGlobalInput,
} from '../lib/api'

type Masters = Record<string, DataRecord[]>
type Values = Record<string, string>
type Field = {
  key: string
  label: string
  type?: string
  options?: (masters: Masters) => { value: string; label: string }[]
}

type Config = {
  title: string
  description: string
  fields: Field[]
  get: () => Promise<DataResponse>
  create: (data: Values) => Promise<ApiResponse>
  update: (id: string, data: Values) => Promise<ApiResponse>
  remove: (id: string) => Promise<ApiResponse>
}

const valueOf = (value: unknown) => (value === null || value === undefined ? '' : String(value))
const isRowActive = (row: DataRecord) => {
  const status = valueOf(row.STATUS).trim().toUpperCase()
  return !status || status === 'AKTIF'
}

const parseNum = (value: unknown) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  let text = valueOf(value).trim()
  if (!text) return 0
  if (text.includes(',') && text.includes('.')) text = text.replace(/\./g, '').replace(',', '.')
  else if (text.includes(',')) text = text.replace(',', '.')
  const n = Number(text)
  return Number.isFinite(n) ? n : 0
}

const periodNow = new Date().toISOString().slice(0, 7)
const numberFields = ['TONASE', 'PRODUKSI', 'CURAH', 'SUBSIDI', 'NON_SUBSIDI', 'HARGA']

const activeOptions = (rows: DataRecord[], idKey: string, nameKey: string) =>
  rows.filter(isRowActive).map((item) => ({ value: valueOf(item[idKey]), label: valueOf(item[nameKey]) }))

const configs: Record<string, Config> = {
  KORPORASI: {
    title: 'Manajemen Korporasi',
    description: 'Kelola alokasi dan realisasi sektor korporasi (Dalam Negeri & Ekspor).',
    fields: [
      { key: 'PERIODE', label: 'Periode', type: 'month' },
      { key: 'SEKTOR_ID', label: 'Sektor', type: 'select', options: (m) => activeOptions(m.MASTER_SEKTOR ?? [], 'SEKTOR_ID', 'NAMA_SEKTOR') },
      { key: 'PASAR', label: 'Pasar', type: 'select', options: () => [{ value: 'DALAM NEGERI', label: 'DALAM NEGERI' }, { value: 'EKSPOR', label: 'EKSPOR' }] },
      { key: 'PRODUK_ID', label: 'Produk', type: 'select', options: (m) => activeOptions(m.MASTER_PRODUK ?? [], 'PRODUK_ID', 'NAMA_PRODUK') },
      { key: 'JENIS_DATA', label: 'Jenis Data', type: 'select', options: () => [{ value: 'ALOKASI', label: 'ALOKASI' }, { value: 'REALISASI', label: 'REALISASI' }] },
      { key: 'TONASE', label: 'Tonase (ton)', type: 'number' },
    ],
    get: getKorporasi,
    create: (d) => createKorporasi(d as unknown as KorporasiInput),
    update: (id, d) => updateKorporasi(id, d as unknown as KorporasiInput),
    remove: deleteKorporasi,
  },
  DISTRIBUSI: {
    title: 'Manajemen Distribusi',
    description: 'Kelola data distribusi berdasarkan periode, provinsi, sektor, produk, kemasan, dan transportasi.',
    fields: [
      { key: 'PERIODE', label: 'Periode', type: 'month' },
      { key: 'WILAYAH_ID', label: 'Provinsi', type: 'select', options: (m) => activeOptions(m.MASTER_WILAYAH ?? [], 'WILAYAH_ID', 'NAMA_WILAYAH') },
      { key: 'SEKTOR_ID', label: 'Sektor', type: 'select', options: (m) => activeOptions(m.MASTER_SEKTOR ?? [], 'SEKTOR_ID', 'NAMA_SEKTOR') },
      { key: 'PRODUK_ID', label: 'Produk', type: 'select', options: (m) => activeOptions(m.MASTER_PRODUK ?? [], 'PRODUK_ID', 'NAMA_PRODUK') },
      { key: 'KEMASAN', label: 'Kemasan' },
      { key: 'TRANSPORTASI', label: 'Transportasi' },
      { key: 'TONASE', label: 'Tonase (ton)', type: 'number' },
    ],
    get: getDistribusi,
    create: (d) => createDistribusi(d as unknown as DistribusiInput),
    update: (id, d) => updateDistribusi(id, d as unknown as DistribusiInput),
    remove: deleteDistribusi,
  },
  LINI1: {
    title: 'Manajemen Lini 1',
    description: 'Kelola produksi, curah, subsidi, dan non-subsidi di Lini 1.',
    fields: [
      { key: 'PERIODE', label: 'Periode', type: 'month' },
      { key: 'PRODUK_ID', label: 'Produk', type: 'select', options: (m) => activeOptions(m.MASTER_PRODUK ?? [], 'PRODUK_ID', 'NAMA_PRODUK') },
      { key: 'PRODUKSI', label: 'Produksi (ton)', type: 'number' },
      { key: 'CURAH', label: 'Curah (ton)', type: 'number' },
      { key: 'SUBSIDI', label: 'Subsidi (ton)', type: 'number' },
      { key: 'NON_SUBSIDI', label: 'Non-Subsidi (ton)', type: 'number' },
    ],
    get: getLini1,
    create: (d) => createLini1(d as unknown as Lini1Input),
    update: (id, d) => updateLini1(id, d as unknown as Lini1Input),
    remove: deleteLini1,
  },
  HARGA_GLOBAL: {
    title: 'Manajemen Harga Global',
    description: 'Kelola referensi harga produk global berdasarkan wilayah pasar dan periode.',
    fields: [
      { key: 'PERIODE', label: 'Periode', type: 'month' },
      { key: 'PRODUK', label: 'Produk' },
      { key: 'WILAYAH_PASAR', label: 'Wilayah Pasar' },
      { key: 'HARGA', label: 'Harga', type: 'number' },
    ],
    get: getHargaGlobal,
    create: (d) => createHargaGlobal(d as unknown as HargaGlobalInput),
    update: (id, d) => updateHargaGlobal(id, d as unknown as HargaGlobalInput),
    remove: deleteHargaGlobal,
  },
}

const PAGE_SIZE = 25

export default function ManajemenTambahan({ jenis }: { jenis: keyof typeof configs }) {
  const config = configs[jenis]
  const [rows, setRows] = useState<DataRecord[]>([])
  const [masters, setMasters] = useState<Masters>({})
  const [form, setForm] = useState<Values>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [period, setPeriod] = useState('')
  const [page, setPage] = useState(1)
  const [previousJenis, setPreviousJenis] = useState(jenis)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [data, master] = await Promise.all([config.get(), getMasters()])
      if (!data.success) throw new Error(`Gagal mengambil data ${config.title}.`)
      if (!master.success) throw new Error('Gagal mengambil master data.')
      setRows(data.data ?? [])
      setMasters(master.data ?? {})
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengambil data.')
    } finally {
      setLoading(false)
    }
  }, [config])

  if (previousJenis !== jenis) {
    setPreviousJenis(jenis)
    setPage(1)
    setSearch('')
    setPeriod('')
  }

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [loadData])

  function displayCell(row: DataRecord, key: string): string {
    const val = valueOf(row[key])
    if (!val) return '—'
    if (key === 'WILAYAH_ID') return valueOf(masters.MASTER_WILAYAH?.find((i) => valueOf(i.WILAYAH_ID) === val)?.NAMA_WILAYAH) || val
    if (key === 'SEKTOR_ID') return valueOf(masters.MASTER_SEKTOR?.find((i) => valueOf(i.SEKTOR_ID) === val)?.NAMA_SEKTOR) || val
    if (key === 'PRODUK_ID') return valueOf(masters.MASTER_PRODUK?.find((i) => valueOf(i.PRODUK_ID) === val)?.NAMA_PRODUK) || val
    if (numberFields.includes(key)) {
      return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 3 }).format(parseNum(val))
    }
    return val
  }

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return rows.filter((row) => {
      const matches = !keyword || Object.values(row).some((v) => valueOf(v).toLowerCase().includes(keyword))
      return matches && (!period || valueOf(row.PERIODE) === period)
    })
  }, [rows, search, period])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const periods = [...new Set(rows.map((r) => valueOf(r.PERIODE)).filter(Boolean))].sort().reverse()

  function openAdd() {
    setEditingId('')
    setForm(Object.fromEntries(config.fields.map((f) => [f.key, f.key === 'PERIODE' ? periodNow : f.key === 'SEKTOR_ID' && jenis === 'KORPORASI' ? 'SEC003' : ''])))
    setError('')
    setNotice('')
    setModal(true)
  }

  function openEdit(row: DataRecord) {
    setEditingId(valueOf(row.RECORD_ID))
    setForm(Object.fromEntries(config.fields.map((f) => [f.key, numberFields.includes(f.key) ? String(parseNum(row[f.key])) : valueOf(row[f.key])])))
    setError('')
    setNotice('')
    setModal(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')

    for (const field of config.fields) {
      const value = (form[field.key] ?? '').trim()
      if (!value) return setError(`${field.label} wajib diisi.`)
      if (numberFields.includes(field.key)) {
        const n = parseNum(value)
        if (!Number.isFinite(n) || n < 0) return setError(`${field.label} harus berupa angka minimal nol.`)
      }
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(form.PERIODE ?? '')) {
      return setError('Periode harus menggunakan format YYYY-MM.')
    }

    const payload: Values = { ...form }
    for (const key of numberFields) {
      if (payload[key] !== undefined) payload[key] = String(parseNum(payload[key]))
    }

    setSaving(true)
    try {
      const result = editingId ? await config.update(editingId, payload) : await config.create(payload)
      if (!result.success) throw new Error(result.message || 'Gagal menyimpan data.')
      setNotice(editingId ? 'Data berhasil diperbarui.' : 'Data berhasil ditambahkan.')
      setModal(false)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(row: DataRecord) {
    const id = valueOf(row.RECORD_ID)
    if (!id) return setError('RECORD_ID tidak ditemukan.')
    if (!window.confirm(`Hapus data ini?\nPeriode: ${valueOf(row.PERIODE)}\nID: ${id}`)) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await config.remove(id)
      if (!result.success) throw new Error(result.message || 'Gagal menghapus data.')
      setNotice('Data berhasil dihapus.')
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">Administrasi Data</div>
          <h1 className="text-2xl font-bold text-slate-900">{config.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{config.description}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void loadData()} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Muat Ulang
          </button>
          <button type="button" onClick={openAdd} disabled={loading || saving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white">
            <Plus size={17} /> Tambah Data
          </button>
        </div>
      </div>

      {notice && <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={18} /> {notice}<button type="button" onClick={() => setNotice('')} className="ml-auto"><X size={16} /></button></div>}
      {error && <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={18} /> <span>{error}</span><button type="button" onClick={() => setError('')} className="ml-auto"><X size={16} /></button></div>}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800"><Search size={17} className="text-emerald-700" /> Pencarian dan Filter</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Cari data..." className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
          <select value={period} onChange={(e) => { setPeriod(e.target.value); setPage(1) }} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
            <option value="">Semua Periode</option>
            {periods.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="mt-3 flex justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>Menampilkan {filtered.length} dari {rows.length} data</span>
          <button type="button" onClick={() => { setSearch(''); setPeriod(''); setPage(1) }} className="font-semibold text-emerald-700">Reset Filter</button>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex justify-between border-b border-slate-100 px-4 py-4">
          <div><h2 className="font-bold text-slate-800">Daftar Data</h2><p className="mt-1 text-xs text-slate-400">Data tersimpan melalui Cloudflare Worker.</p></div>
          <span className="text-xs text-slate-500">{rows.length.toLocaleString('id-ID')} record</span>
        </div>
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500"><LoaderCircle size={19} className="animate-spin" /> Memuat data...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">No.</th>
                  {config.fields.map((f) => <th key={f.key} className="px-4 py-3">{f.label}</th>)}
                  <th className="px-4 py-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row, i) => (
                  <tr key={valueOf(row.RECORD_ID) || i} className="border-t border-slate-100 hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-400">{(safePage - 1) * PAGE_SIZE + i + 1}</td>
                    {config.fields.map((f) => <td key={f.key} className="px-4 py-3 text-slate-700">{displayCell(row, f.key)}</td>)}
                    <td className="px-4 py-3">
                      <div className="flex justify-center gap-1">
                        <button type="button" onClick={() => openEdit(row)} disabled={saving} title="Edit" className="rounded-lg p-2 text-blue-700 hover:bg-blue-50"><Pencil size={15} /></button>
                        <button type="button" onClick={() => void handleDelete(row)} disabled={saving} title="Hapus" className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!visible.length && (
                  <tr><td colSpan={config.fields.length + 2} className="px-4 py-12 text-center text-sm text-slate-400">Belum ada data yang sesuai.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
          <span className="text-xs text-slate-500">Halaman {safePage} dari {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs disabled:opacity-40"><ChevronLeft size={15} /> Sebelumnya</button>
            <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs disabled:opacity-40">Berikutnya <ChevronRight size={15} /></button>
          </div>
        </div>
      </section>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div><h2 className="text-lg font-bold text-slate-900">{editingId ? 'Edit Data' : 'Tambah Data'} — {config.title}</h2></div>
              <button type="button" onClick={() => !saving && setModal(false)} disabled={saving} className="rounded-lg p-2 text-slate-400"><X size={19} /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {config.fields.map((f) => (
                  <label key={f.key} className="block text-sm font-medium text-slate-700">
                    {f.label}
                    {f.type === 'select' ? (
                      <select required value={form[f.key] ?? ''} onChange={(e) => setForm((old) => ({ ...old, [f.key]: e.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
                        <option value="">Pilih {f.label.toLowerCase()}</option>
                        {(f.options?.(masters) ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : (
                      <input required type={f.type ?? 'text'} step={f.type === 'number' ? 'any' : undefined} min={f.type === 'number' ? '0' : undefined}
                        value={form[f.key] ?? ''} onChange={(e) => setForm((old) => ({ ...old, [f.key]: e.target.value }))}
                        placeholder={`Masukkan ${f.label.toLowerCase()}`} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm" />
                    )}
                  </label>
                ))}
              </div>
              {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-4 sm:flex-row">
                <button type="button" onClick={() => !saving && setModal(false)} disabled={saving} className="rounded-lg border px-4 py-2.5 text-sm font-semibold">Batal</button>
                <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white">
                  {saving && <LoaderCircle size={16} className="animate-spin" />}{saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}