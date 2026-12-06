import { useEffect, useState, type FormEvent } from 'react'
import {
    AlertCircle, CheckCircle2, KeyRound, LoaderCircle, Plus,
    RefreshCw, Shield, UserCheck, UserPlus, UserX, X,
} from 'lucide-react'
import {
    getUsers, createUserAccount, toggleUserStatus, resetUserPassword,
    type ManagedUser,
} from '../lib/api'

export default function Pengaturan({ currentUserId }: { currentUserId: string }) {
    const [users, setUsers] = useState<ManagedUser[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')

    const [modalOpen, setModalOpen] = useState(false)
    const [username, setUsername] = useState('')
    const [displayName, setDisplayName] = useState('')
    const [password, setPassword] = useState('')
    const [role, setRole] = useState<'USER' | 'ADMIN'>('USER')

    const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null)
    const [newPassword, setNewPassword] = useState('')

    async function loadUsers() {
        setLoading(true)
        setError('')
        try {
            const res = await getUsers()
            if (!res.success) throw new Error(res.message || 'Gagal memuat daftar pengguna.')
            setUsers(res.data ?? [])
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void loadUsers()
    }, [])

    async function handleCreateUser(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        setError('')
        setNotice('')
        setSaving(true)
        try {
            const res = await createUserAccount({
                username: username.trim().toLowerCase(),
                display_name: displayName.trim(),
                password,
                role,
            })
            if (!res.success) throw new Error(res.message || 'Gagal membuat akun.')
            setNotice(res.message || 'Akun berhasil dibuat.')
            setModalOpen(false)
            setUsername('')
            setDisplayName('')
            setPassword('')
            setRole('USER')
            await loadUsers()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal membuat akun.')
        } finally {
            setSaving(false)
        }
    }

    async function handleToggle(u: ManagedUser) {
        const nextStatus = Number(u.is_active) === 1 ? 0 : 1
        const label = nextStatus === 1 ? 'aktifkan' : 'nonaktifkan'
        if (!window.confirm(`Apakah Anda yakin ingin me-${label} akun "${u.username}"?`)) return
        setSaving(true)
        setError('')
        setNotice('')
        try {
            const res = await toggleUserStatus(u.id, nextStatus)
            if (!res.success) throw new Error(res.message || 'Gagal mengubah status akun.')
            setNotice(res.message || 'Status akun diperbarui.')
            await loadUsers()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal mengubah status akun.')
        } finally {
            setSaving(false)
        }
    }

    async function handleResetPassword(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!resetTarget) return
        setSaving(true)
        setError('')
        setNotice('')
        try {
            const res = await resetUserPassword(resetTarget.id, newPassword)
            if (!res.success) throw new Error(res.message || 'Gagal memperbarui password.')
            setNotice(`Password untuk ${resetTarget.username} berhasil diperbarui.`)
            setResetTarget(null)
            setNewPassword('')
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memperbarui password.')
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Sistem & Hak Akses</div>
                    <h1 className="text-2xl font-bold text-slate-900">Pengaturan & Manajemen Akun</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Buat akun <strong>USER</strong> (hanya lihat dashboard & data operasional) atau <strong>ADMIN</strong>.
                    </p>
                </div>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => void loadUsers()}
                        disabled={loading || saving}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Muat Ulang
                    </button>
                    <button
                        type="button"
                        onClick={() => { setError(''); setModalOpen(true) }}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
                    >
                        <Plus size={17} /> Buat Akun Baru
                    </button>
                </div>
            </div>

            {notice && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                    <CheckCircle2 size={18} /> {notice}
                    <button type="button" onClick={() => setNotice('')} className="ml-auto"><X size={16} /></button>
                </div>
            )}
            {error && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <AlertCircle size={18} /> {error}
                    <button type="button" onClick={() => setError('')} className="ml-auto"><X size={16} /></button>
                </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-700">
                        <Shield size={15} /> Hak Akses ADMIN
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        Akses penuh ke Dashboard, Modul Operasional, Tambah/Edit/Hapus data, Log Aktivitas, dan Manajemen Akun.
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-blue-700">
                        <UserCheck size={15} /> Hak Akses USER (Lihat Saja)
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        Hanya dapat melihat Dashboard dan Modul Operasional. Tidak dapat menambah, mengedit, atau menghapus data.
                    </p>
                </div>
            </div>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-5 py-4">
                    <h2 className="text-sm font-bold text-slate-800">Daftar Akun Pengguna ({users.length})</h2>
                </div>
                {loading ? (
                    <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
                        <LoaderCircle size={19} className="animate-spin text-emerald-700" /> Memuat daftar akun...
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px] text-left text-xs">
                            <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Username</th>
                                    <th className="px-4 py-3">Nama Tampilan</th>
                                    <th className="px-4 py-3">Role</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3 text-center">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {users.map((u) => {
                                    const active = Number(u.is_active) === 1
                                    const isSelf = u.id === currentUserId
                                    return (
                                        <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                                            <td className="px-4 py-3 font-semibold text-slate-800">@{u.username}</td>
                                            <td className="px-4 py-3 text-slate-700">{u.display_name}</td>
                                            <td className="px-4 py-3">
                                                <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${u.role === 'ADMIN' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>
                                                    {u.role}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                                                    {active ? 'Aktif' : 'Nonaktif'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex justify-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => { setResetTarget(u); setNewPassword('') }}
                                                        disabled={saving}
                                                        title="Reset Password"
                                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                                    >
                                                        <KeyRound size={13} /> Password
                                                    </button>
                                                    {!isSelf && (
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleToggle(u)}
                                                            disabled={saving}
                                                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${active ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'}`}
                                                        >
                                                            {active ? <><UserX size={13} /> Nonaktifkan</> : <><UserCheck size={13} /> Aktifkan</>}
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {modalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="flex items-center gap-2 font-bold text-slate-900">
                                <UserPlus size={18} className="text-emerald-700" /> Buat Akun Baru
                            </div>
                            <button type="button" onClick={() => !saving && setModalOpen(false)} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleCreateUser} className="space-y-4 p-5">
                            <label className="block text-xs font-semibold text-slate-600">Username
                                <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Contoh: budi.santoso" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                            </label>
                            <label className="block text-xs font-semibold text-slate-600">Nama Tampilan
                                <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Contoh: Budi Santoso" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                            </label>
                            <label className="block text-xs font-semibold text-slate-600">Password
                                <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimal 6 karakter" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                            </label>
                            <label className="block text-xs font-semibold text-slate-600">Role Akun
                                <select value={role} onChange={(e) => setRole(e.target.value as 'USER' | 'ADMIN')} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal">
                                    <option value="USER">USER (Lihat saja — tanpa edit/tambah/hapus)</option>
                                    <option value="ADMIN">ADMIN (Akses penuh)</option>
                                </select>
                            </label>
                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white">
                                    {saving && <LoaderCircle size={15} className="animate-spin" />} Simpan Akun
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {resetTarget && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="font-bold text-slate-900">Reset Password @{resetTarget.username}</div>
                            <button type="button" onClick={() => setResetTarget(null)} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleResetPassword} className="space-y-4 p-5">
                            <label className="block text-xs font-semibold text-slate-600">Password Baru
                                <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimal 6 karakter" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                            </label>
                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button type="button" onClick={() => setResetTarget(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button type="submit" disabled={saving} className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white">Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}