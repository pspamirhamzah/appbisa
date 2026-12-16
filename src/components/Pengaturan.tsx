import { createPortal } from 'react-dom'
import { useEffect, useState, type FormEvent } from 'react'
import {
    AlertCircle, CheckCircle2, KeyRound, LoaderCircle, Pencil, Plus,
    RefreshCw, Shield, SlidersHorizontal, Trash2, UserCheck, UserPlus, Users, UserX, X,
} from 'lucide-react'
import FilterSelect from './FilterSelect'
import {
    ALL_DATA_TABS,
    USER_VIEW_TABS,
    getUsers, createUserAccount, toggleUserStatus, resetUserPassword, updateUserPermissions,
    updateUsername, deleteUserAccount,
    type DataTabPermission,
    type ManagedUser,
} from '../lib/api'

export default function Pengaturan({ currentUserId, isSuperAdmin = false }: { currentUserId: string; isSuperAdmin?: boolean }) {
    const [users, setUsers] = useState<ManagedUser[]>([])
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')
    const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
    const [toggleTarget, setToggleTarget] = useState<ManagedUser | null>(null)

    useEffect(() => {
        if (notice) setToast({ type: 'success', text: notice })
    }, [notice])

    useEffect(() => {
        if (error) setToast({ type: 'error', text: error })
    }, [error])

    useEffect(() => {
        if (!toast || toast.type === 'error') return
        const timer = window.setTimeout(() => setToast(null), 3500)
        return () => window.clearTimeout(timer)
    }, [toast])

    const [modalOpen, setModalOpen] = useState(false)
    const [username, setUsername] = useState('')
    const [displayName, setDisplayName] = useState('')
    const [password, setPassword] = useState('')
    const [role, setRole] = useState<'USER' | 'ADMIN'>('USER')
    const [createTabs, setCreateTabs] = useState<DataTabPermission[]>([...ALL_DATA_TABS])

    const [accessTarget, setAccessTarget] = useState<ManagedUser | null>(null)
    const [editRole, setEditRole] = useState<'USER' | 'ADMIN'>('ADMIN')
    const [editTabs, setEditTabs] = useState<DataTabPermission[]>([])

    const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null)
    const [newPassword, setNewPassword] = useState('')

    const [editUserTarget, setEditUserTarget] = useState<ManagedUser | null>(null)
    const [editUsernameVal, setEditUsernameVal] = useState('')
    const [editDisplayNameVal, setEditDisplayNameVal] = useState('')

    const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null)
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
        void isSuperAdmin
        void loadUsers()
    }, [isSuperAdmin])

    function toggleTabSelection(
        tab: DataTabPermission,
        list: DataTabPermission[],
        setter: (next: DataTabPermission[]) => void
    ) {
        if (list.includes(tab)) {
            setter(list.filter((item) => item !== tab))
        } else {
            setter([...list, tab])
        }
    }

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
                allowed_tabs: role === 'ADMIN' ? createTabs.filter((t) => ALL_DATA_TABS.includes(t)) : createTabs.filter((t) => USER_VIEW_TABS.includes(t)),
            })
            if (!res.success) throw new Error(res.message || 'Gagal membuat akun.')
            setNotice(res.message || 'Akun berhasil dibuat.')
            setModalOpen(false)
            setUsername('')
            setDisplayName('')
            setPassword('')
            setRole('USER')
            setCreateTabs([...ALL_DATA_TABS])
            await loadUsers()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal membuat akun.')
        } finally {
            setSaving(false)
        }
    }

    function openAccessModal(u: ManagedUser) {
        setError('')
        setAccessTarget(u)
        setEditRole(u.role)
        setEditTabs(
            Array.isArray(u.allowed_tabs)
                ? u.allowed_tabs
                : u.role === 'ADMIN'
                    ? [...ALL_DATA_TABS]
                    : ['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Catatan']
        )
    }

    async function handleSaveAccess(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!accessTarget) return
        setSaving(true)
        setError('')
        setNotice('')
        try {
            const res = await updateUserPermissions(
                accessTarget.id,
                editRole,
                editRole === 'ADMIN' ? editTabs.filter((t) => ALL_DATA_TABS.includes(t)) : editTabs.filter((t) => USER_VIEW_TABS.includes(t))
            )
            if (!res.success) throw new Error(res.message || 'Gagal memperbarui hak akses.')
            setNotice(res.message || `Hak akses @${accessTarget.username} diperbarui.`)
            setAccessTarget(null)
            await loadUsers()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memperbarui hak akses.')
        } finally {
            setSaving(false)
        }
    }

    function handleToggle(u: ManagedUser) {
        setToggleTarget(u)
    }

    async function confirmToggle() {
        if (!toggleTarget) return
        const nextStatus = Number(toggleTarget.is_active) === 1 ? 0 : 1
        setSaving(true)
        setError('')
        setNotice('')
        try {
            const res = await toggleUserStatus(toggleTarget.id, nextStatus)
            if (!res.success) throw new Error(res.message || 'Gagal mengubah status akun.')
            setNotice(res.message || `Akun @${toggleTarget.username} berhasil di${nextStatus === 1 ? 'aktifkan' : 'nonaktifkan'}.`)
            setToggleTarget(null)
            await loadUsers()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal mengubah status akun.')
        } finally {
            setSaving(false)
        }
    }

    async function handleUpdateUsername(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!editUserTarget) return
        setError('')
        setNotice('')
        setSaving(true)
        try {
            const res = await updateUsername(
                editUserTarget.id,
                editUsernameVal.trim().toLowerCase(),
                editDisplayNameVal.trim()
            )
            if (!res.success) throw new Error(res.message || 'Gagal memperbarui username.')
            setNotice(res.message || 'Username berhasil diperbarui.')
            setEditUserTarget(null)
            await loadUsers()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memperbarui username.')
        } finally {
            setSaving(false)
        }
    }

    async function handleDeleteUser() {
        if (!deleteTarget) return
        setError('')
        setNotice('')
        setSaving(true)
        try {
            const res = await deleteUserAccount(deleteTarget.id)
            if (!res.success) throw new Error(res.message || 'Gagal menghapus akun.')
            setNotice(res.message || 'Akun berhasil dihapus.')
            setDeleteTarget(null)
            await loadUsers()
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menghapus akun.')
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
        <div className="appbisa-enter space-y-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#204473]">Khusus @admin · Sistem & Hak Akses</div>
                    <h1 className="text-2xl font-bold text-slate-900">Pengaturan & Manajemen Akun</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Daftarkan akun <strong>USER</strong> (lihat saja) atau <strong>ADMIN</strong> dengan izin input/edit/hapus per bagian data.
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
                        onClick={() => {
                            setError('')
                            setRole('USER')
                            setCreateTabs([...ALL_DATA_TABS])
                            setModalOpen(true)
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#204473] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#19365c]"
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#204473]">
                        <Shield size={15} /> Super Admin (@admin)
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        Akses penuh ke seluruh data, Manajemen Akun, pengaturan izin PIC, dan menu Log Aktivitas.
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#204473]">
                        <SlidersHorizontal size={15} /> ADMIN (PIC Data)
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        Dapat input, edit, dan hapus hanya pada bagian data yang diizinkan oleh @admin.
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-blue-700">
                        <UserCheck size={15} /> USER (Lihat Saja)
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        Hanya dapat melihat Dashboard dan Data Operasional tanpa akses ubah data.
                    </p>
                </div>
            </div>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-5 py-4">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800"><Users size={17} className="shrink-0 text-[#204473]" /> Daftar Akun Pengguna ({users.length})</h2>
                </div>
                {loading ? (
                    <div className="space-y-3 p-4">
                        <div className="space-y-2.5 sm:hidden">
                            {Array.from({ length: 4 }).map((_, idx) => (
                                <div key={idx} className="rounded-xl border border-slate-100 p-3.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="appbisa-shimmer h-4 w-32 rounded-md" />
                                        <div className="appbisa-shimmer h-5 w-16 rounded-full" />
                                    </div>
                                    <div className="appbisa-shimmer mt-2 h-3 w-24 rounded-md" />
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                        <div className="appbisa-shimmer h-8 rounded-lg" />
                                        <div className="appbisa-shimmer h-8 rounded-lg" />
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="hidden space-y-2.5 sm:block">
                            {Array.from({ length: 5 }).map((_, idx) => (
                                <div key={idx} className="appbisa-shimmer h-11 w-full rounded-xl" />
                            ))}
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Tampilan HP (< sm): Card Daftar Akun */}
                        <div className="divide-y divide-slate-100 sm:hidden">
                            {users.map((u) => {
                                const active = Number(u.is_active) === 1
                                const isSelf = u.id === currentUserId
                                const isSuper = u.username.toLowerCase() === 'admin' || u.is_super_admin === true
                                const tabs = Array.isArray(u.allowed_tabs) ? u.allowed_tabs : []
                                return (
                                    <div key={u.id} className="space-y-3 p-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-bold text-slate-900">{u.display_name}</div>
                                                <div className="truncate text-xs font-medium text-slate-500">@{u.username}</div>
                                            </div>
                                            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                                                {isSuper ? (
                                                    <span className="rounded-md bg-[#204473]/10 px-2 py-0.5 text-[10px] font-bold text-[#204473]">
                                                        SUPER ADMIN
                                                    </span>
                                                ) : (
                                                    <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${u.role === 'ADMIN' ? 'bg-emerald-50 text-[#204473]' : 'bg-blue-50 text-blue-700'}`}>
                                                        {u.role}
                                                    </span>
                                                )}
                                                <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${active ? 'bg-emerald-50 text-[#204473]' : 'bg-red-50 text-red-700'}`}>
                                                    {active ? 'Aktif' : 'Nonaktif'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="rounded-xl bg-slate-50/80 px-3 py-2">
                                            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                                Izin Input / Edit / Hapus
                                            </div>
                                            {isSuper ? (
                                                <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                                    Semua Data + Log + Akun
                                                </span>
                                            ) : u.role !== 'ADMIN' ? (
                                                <div className="space-y-1">
                                                    <div className="text-[11px] font-semibold text-slate-500">
                                                        Lihat saja ({tabs.length}/{USER_VIEW_TABS.length} menu)
                                                    </div>
                                                    {tabs.length > 0 && (
                                                        <div className="flex flex-wrap gap-1">
                                                            {tabs.map((tab) => (
                                                                <span
                                                                    key={tab}
                                                                    className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200/80"
                                                                >
                                                                    {tab}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : tabs.length === 0 ? (
                                                <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                                                    Belum ada tab aktif
                                                </span>
                                            ) : tabs.length === ALL_DATA_TABS.length ? (
                                                <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#204473]">
                                                    Semua ({ALL_DATA_TABS.length} tab)
                                                </span>
                                            ) : (
                                                <div className="flex flex-wrap gap-1">
                                                    {tabs.map((tab) => (
                                                        <span
                                                            key={tab}
                                                            className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200/80"
                                                        >
                                                            {tab}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            {!isSuper && (
                                                <button
                                                    type="button"
                                                    onClick={() => openAccessModal(u)}
                                                    disabled={saving}
                                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#204473] transition hover:bg-slate-50 disabled:opacity-50"
                                                >
                                                    <SlidersHorizontal size={13} /> Akses
                                                </button>
                                            )}
                                            {!isSuper && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditUserTarget(u)
                                                        setEditUsernameVal(u.username)
                                                        setEditDisplayNameVal(u.display_name)
                                                    }}
                                                    disabled={saving}
                                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                                                >
                                                    <Pencil size={13} /> Username
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => { setResetTarget(u); setNewPassword('') }}
                                                disabled={saving}
                                                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 ${isSuper || isSelf ? 'col-span-2' : ''}`}
                                            >
                                                <KeyRound size={13} /> Password
                                            </button>
                                            {!isSelf && !isSuper && (
                                                <button
                                                    type="button"
                                                    onClick={() => void handleToggle(u)}
                                                    disabled={saving}
                                                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${active ? 'border-amber-200 bg-white text-amber-700 hover:bg-amber-50' : 'border-emerald-200 bg-white text-[#204473] hover:bg-emerald-50'}`}
                                                >
                                                    {active ? <><UserX size={13} /> Nonaktifkan</> : <><UserCheck size={13} /> Aktifkan</>}
                                                </button>
                                            )}
                                            {!isSelf && !isSuper && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteTarget(u)}
                                                    disabled={saving}
                                                    className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                                >
                                                    <Trash2 size={13} /> Hapus Akun
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        {/* Tampilan Desktop (>= sm): Tabel */}
                        <div className="hidden overflow-x-auto sm:block">
                            <table className="w-full min-w-[820px] text-left text-xs">
                                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">Username</th>
                                        <th className="px-4 py-3">Nama Tampilan</th>
                                        <th className="px-4 py-3">Role</th>
                                        <th className="px-4 py-3">Izin Input / Edit / Hapus</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-center">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.map((u) => {
                                        const active = Number(u.is_active) === 1
                                        const isSelf = u.id === currentUserId
                                        const isSuper = u.username.toLowerCase() === 'admin' || u.is_super_admin === true
                                        const tabs = Array.isArray(u.allowed_tabs) ? u.allowed_tabs : []
                                        return (
                                            <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                                                <td className="px-4 py-3 font-semibold text-slate-800">@{u.username}</td>
                                                <td className="px-4 py-3 text-slate-700">{u.display_name}</td>
                                                <td className="px-4 py-3">
                                                    {isSuper ? (
                                                        <span className="rounded-md bg-[#204473]/10 px-2.5 py-1 text-[10px] font-bold text-[#204473]">
                                                            SUPER ADMIN
                                                        </span>
                                                    ) : (
                                                        <span className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${u.role === 'ADMIN' ? 'bg-emerald-50 text-[#204473]' : 'bg-blue-50 text-blue-700'}`}>
                                                            {u.role}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    {isSuper ? (
                                                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700">
                                                            Semua Data + Log + Akun
                                                        </span>
                                                    ) : u.role !== 'ADMIN' ? (
                                                        <div className="flex flex-wrap items-center gap-1">
                                                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                                                Lihat ({tabs.length}/{USER_VIEW_TABS.length})
                                                            </span>
                                                            {tabs.includes('Feedback') && (
                                                                <span className="rounded-md bg-[#25A6D9]/15 px-2 py-0.5 text-[10px] font-semibold text-[#204473]">
                                                                    + Feedback
                                                                </span>
                                                            )}
                                                        </div>
                                                    ) : tabs.length === 0 ? (
                                                        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">
                                                            Belum ada tab aktif
                                                        </span>
                                                    ) : tabs.length === ALL_DATA_TABS.length ? (
                                                        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-[#204473]">
                                                            Semua ({ALL_DATA_TABS.length} tab)
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap gap-1">
                                                            {tabs.map((tab) => (
                                                                <span
                                                                    key={tab}
                                                                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                                                                >
                                                                    {tab}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${active ? 'bg-emerald-50 text-[#204473]' : 'bg-red-50 text-red-700'}`}>
                                                        {active ? 'Aktif' : 'Nonaktif'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex justify-center gap-2">
                                                        {!isSuper && (
                                                            <button
                                                                type="button"
                                                                onClick={() => openAccessModal(u)}
                                                                disabled={saving}
                                                                title="Atur Hak Akses"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-[#204473] hover:bg-slate-50"
                                                            >
                                                                <SlidersHorizontal size={13} /> Akses
                                                            </button>
                                                        )}
                                                        {!isSuper && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditUserTarget(u)
                                                                    setEditUsernameVal(u.username)
                                                                    setEditDisplayNameVal(u.display_name)
                                                                }}
                                                                disabled={saving}
                                                                title="Edit Username"
                                                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                                            >
                                                                <Pencil size={13} /> Username
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => { setResetTarget(u); setNewPassword('') }}
                                                            disabled={saving}
                                                            title="Reset Password"
                                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                                        >
                                                            <KeyRound size={13} /> Password
                                                        </button>
                                                        {!isSelf && !isSuper && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => void handleToggle(u)}
                                                                    disabled={saving}
                                                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${active ? 'border-amber-200 text-amber-700 hover:bg-amber-50' : 'border-emerald-200 text-[#204473] hover:bg-emerald-50'}`}
                                                                >
                                                                    {active ? <><UserX size={13} /> Nonaktifkan</> : <><UserCheck size={13} /> Aktifkan</>}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setDeleteTarget(u)}
                                                                    disabled={saving}
                                                                    title="Hapus Akun"
                                                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                                                                >
                                                                    <Trash2 size={13} /> Hapus
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </section>

            {modalOpen && createPortal(
                <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-0 backdrop-blur-xs sm:items-center sm:p-4">
                    <div className="appbisa-modal flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl">
                        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="flex items-center gap-2 font-bold text-slate-900">
                                <UserPlus size={18} className="text-[#204473]" /> Buat Akun Baru
                            </div>
                            <button type="button" onClick={() => !saving && setModalOpen(false)} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleCreateUser} className="flex min-h-0 flex-1 flex-col">
                            <div className="flex-1 space-y-4 overflow-y-auto p-5">
                                <label className="block text-xs font-semibold text-slate-600">Username
                                    <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Contoh: budi.santoso" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                                </label>
                                <label className="block text-xs font-semibold text-slate-600">Nama Tampilan
                                    <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Contoh: Budi Santoso" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                                </label>
                                <label className="block text-xs font-semibold text-slate-600">Password
                                    <input type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimal 6 karakter" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                                </label>
                                <div className="block text-xs font-semibold text-slate-600">
                                    <span className="mb-1.5 block">Role Akun</span>
                                    <FilterSelect
                                        ariaLabel="Pilih Role Akun"
                                        value={role}
                                        onChange={(val) => {
                                            const nextRole = val as 'USER' | 'ADMIN'
                                            setRole(nextRole)
                                            setCreateTabs(
                                                nextRole === 'ADMIN'
                                                    ? [...ALL_DATA_TABS]
                                                    : ['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Catatan']
                                            )
                                        }}
                                        options={[
                                            { value: 'USER', label: 'USER (Lihat saja — tanpa edit/tambah/hapus)' },
                                            { value: 'ADMIN', label: 'ADMIN (PIC Manajemen Data)' },
                                        ]}
                                        buttonClassName="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 hover:border-[#25A6D9]"
                                    />
                                </div>
                                {role === 'USER' && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                                        <div className="mb-2.5 flex items-center justify-between">
                                            <span className="text-xs font-bold text-slate-700">Menu & Tab yang Boleh Dilihat</span>
                                            <div className="flex gap-2 text-[11px] font-semibold">
                                                <button type="button" onClick={() => setCreateTabs([...USER_VIEW_TABS])} className="text-[#25A6D9] hover:underline">Pilih Semua</button>
                                                <span className="text-slate-300">|</span>
                                                <button type="button" onClick={() => setCreateTabs([])} className="text-slate-500 hover:underline">Kosongkan</button>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {USER_VIEW_TABS.map((tab) => {
                                                const checked = createTabs.includes(tab)
                                                return (
                                                    <label
                                                        key={`cu-${tab}`}
                                                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${checked
                                                            ? 'border-[#25A6D9]/50 bg-[#25A6D9]/10 text-[#204473]'
                                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                                            }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleTabSelection(tab, createTabs, setCreateTabs)}
                                                            className="h-3.5 w-3.5 accent-[#204473]"
                                                        />
                                                        <span>{tab}</span>
                                                    </label>
                                                )
                                            })}
                                        </div>
                                        <p className="mt-2.5 text-[11px] text-slate-500">
                                            Akun USER tetap hanya lihat untuk data operasional. Khusus Feedback, jika dicentang user dapat ikut mengirim obrolan.
                                        </p>
                                    </div>
                                )}
                                {role === 'ADMIN' && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                                        <div className="mb-2.5 flex items-center justify-between">
                                            <span className="text-xs font-bold text-slate-700">Izin Input / Edit / Hapus Data</span>
                                            <div className="flex gap-2 text-[11px] font-semibold">
                                                <button type="button" onClick={() => setCreateTabs([...ALL_DATA_TABS])} className="text-[#25A6D9] hover:underline">Pilih Semua</button>
                                                <span className="text-slate-300">|</span>
                                                <button type="button" onClick={() => setCreateTabs([])} className="text-slate-500 hover:underline">Kosongkan</button>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {ALL_DATA_TABS.map((tab) => {
                                                const checked = createTabs.includes(tab)
                                                return (
                                                    <label
                                                        key={tab}
                                                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${checked
                                                            ? 'border-[#25A6D9]/50 bg-[#25A6D9]/10 text-[#204473]'
                                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                                            }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleTabSelection(tab, createTabs, setCreateTabs)}
                                                            className="h-3.5 w-3.5 accent-[#204473]"
                                                        />
                                                        <span>{tab}</span>
                                                    </label>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white px-5 py-3.5">
                                <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#204473] px-5 py-2 text-sm font-semibold text-white hover:bg-[#19365c]">
                                    {saving && <LoaderCircle size={15} className="animate-spin" />} Simpan Akun
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {accessTarget && createPortal(
                <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-0 backdrop-blur-xs sm:items-center sm:p-4">
                    <div className="appbisa-modal flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl">
                        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="flex items-center gap-2 font-bold text-slate-900">
                                <SlidersHorizontal size={18} className="text-[#204473]" /> Atur Akses @{accessTarget.username}
                            </div>
                            <button type="button" onClick={() => !saving && setAccessTarget(null)} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleSaveAccess} className="flex min-h-0 flex-1 flex-col">
                            <div className="flex-1 space-y-4 overflow-y-auto p-5">
                                <div className="block text-xs font-semibold text-slate-600">
                                    <span className="mb-1.5 block">Role Akun</span>
                                    <FilterSelect
                                        ariaLabel="Edit Role Akun"
                                        value={editRole}
                                        onChange={(val) => {
                                            const nextRole = val as 'USER' | 'ADMIN'
                                            setEditRole(nextRole)
                                            if (nextRole === 'ADMIN' && editTabs.length === 0) {
                                                setEditTabs([...ALL_DATA_TABS])
                                            }
                                        }}
                                        options={[
                                            { value: 'USER', label: 'USER (Lihat saja)' },
                                            { value: 'ADMIN', label: 'ADMIN (PIC Manajemen Data)' },
                                        ]}
                                        buttonClassName="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 hover:border-[#25A6D9]"
                                    />
                                </div>
                                {editRole === 'USER' && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                                        <div className="mb-2.5 flex items-center justify-between">
                                            <span className="text-xs font-bold text-slate-700">Menu & Tab yang Boleh Dilihat</span>
                                            <div className="flex gap-2 text-[11px] font-semibold">
                                                <button type="button" onClick={() => setEditTabs([...USER_VIEW_TABS])} className="text-[#25A6D9] hover:underline">Pilih Semua</button>
                                                <span className="text-slate-300">|</span>
                                                <button type="button" onClick={() => setEditTabs([])} className="text-slate-500 hover:underline">Kosongkan</button>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {USER_VIEW_TABS.map((tab) => {
                                                const checked = editTabs.includes(tab)
                                                return (
                                                    <label
                                                        key={`eu-${tab}`}
                                                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${checked
                                                            ? 'border-[#25A6D9]/50 bg-[#25A6D9]/10 text-[#204473]'
                                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                                            }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleTabSelection(tab, editTabs, setEditTabs)}
                                                            className="h-3.5 w-3.5 accent-[#204473]"
                                                        />
                                                        <span>{tab}</span>
                                                    </label>
                                                )
                                            })}
                                        </div>
                                        <p className="mt-2.5 text-[11px] text-slate-500">
                                            Menu/tab yang tidak dicentang akan disembunyikan. Akun USER tetap tidak bisa mengedit atau menghapus data.
                                        </p>
                                    </div>
                                )}
                                {editRole === 'ADMIN' && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                                        <div className="mb-2.5 flex items-center justify-between">
                                            <span className="text-xs font-bold text-slate-700">Izin Input / Edit / Hapus Data</span>
                                            <div className="flex gap-2 text-[11px] font-semibold">
                                                <button type="button" onClick={() => setEditTabs([...ALL_DATA_TABS])} className="text-[#25A6D9] hover:underline">Pilih Semua</button>
                                                <span className="text-slate-300">|</span>
                                                <button type="button" onClick={() => setEditTabs([])} className="text-slate-500 hover:underline">Kosongkan</button>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {ALL_DATA_TABS.map((tab) => {
                                                const checked = editTabs.includes(tab)
                                                return (
                                                    <label
                                                        key={tab}
                                                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${checked
                                                            ? 'border-[#25A6D9]/50 bg-[#25A6D9]/10 text-[#204473]'
                                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                                            }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleTabSelection(tab, editTabs, setEditTabs)}
                                                            className="h-3.5 w-3.5 accent-[#204473]"
                                                        />
                                                        <span>{tab}</span>
                                                    </label>
                                                )
                                            })}
                                        </div>
                                        <p className="mt-2.5 text-[11px] text-slate-500">
                                            Tab yang tidak dicentang akan disembunyikan dari halaman Manajemen Data & Edit Cepat akun ini.
                                        </p>
                                    </div>
                                )}
                            </div>
                            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white px-5 py-3.5">
                                <button type="button" onClick={() => setAccessTarget(null)} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#204473] px-5 py-2 text-sm font-semibold text-white hover:bg-[#19365c]">
                                    {saving && <LoaderCircle size={15} className="animate-spin" />} Simpan Akses
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}




            {editUserTarget && createPortal(
                <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-0 backdrop-blur-xs sm:items-center sm:p-4">
                    <div className="appbisa-modal flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="font-bold text-slate-900">Edit Username @{editUserTarget.username}</div>
                            <button type="button" onClick={() => setEditUserTarget(null)} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleUpdateUsername} className="space-y-4 p-5">
                            <label className="block text-xs font-semibold text-slate-600">Username Baru
                                <input required minLength={3} maxLength={50} value={editUsernameVal} onChange={(e) => setEditUsernameVal(e.target.value)} placeholder="Huruf kecil, angka, titik, _ atau -" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                            </label>
                            <label className="block text-xs font-semibold text-slate-600">Nama Tampilan
                                <input required maxLength={100} value={editDisplayNameVal} onChange={(e) => setEditDisplayNameVal(e.target.value)} placeholder="Nama tampilan" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                            </label>
                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button type="button" onClick={() => setEditUserTarget(null)} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#204473] px-5 py-2 text-sm font-semibold text-white hover:bg-[#19365c]">
                                    {saving && <LoaderCircle size={15} className="animate-spin" />} Simpan
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {deleteTarget && createPortal(
                <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-0 backdrop-blur-xs sm:items-center sm:p-4">
                    <div className="appbisa-modal flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="font-bold text-red-700">Hapus Akun @{deleteTarget.username}?</div>
                            <button type="button" onClick={() => setDeleteTarget(null)} disabled={saving} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <div className="space-y-4 p-5">
                            <p className="text-sm text-slate-600">
                                Akun <strong>{deleteTarget.display_name}</strong> (<span className="font-mono">@{deleteTarget.username}</span>) dan seluruh sesi loginnya akan dihapus permanen dari sistem.
                            </p>
                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button type="button" onClick={() => setDeleteTarget(null)} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button type="button" onClick={() => void handleDeleteUser()} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700">
                                    {saving && <LoaderCircle size={15} className="animate-spin" />} Hapus Permanen
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {toggleTarget && createPortal(
                <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/15 p-0 backdrop-blur-xs sm:items-center sm:p-4">
                    <div className="appbisa-modal flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="font-bold text-slate-900">
                                {Number(toggleTarget.is_active) === 1 ? 'Nonaktifkan' : 'Aktifkan'} Akun @{toggleTarget.username}?
                            </div>
                            <button type="button" onClick={() => setToggleTarget(null)} disabled={saving} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <div className="space-y-4 p-5">
                            <p className="text-sm text-slate-600">
                                {Number(toggleTarget.is_active) === 1
                                    ? <>Akun <strong>{toggleTarget.display_name}</strong> (<span className="font-mono">@{toggleTarget.username}</span>) tidak akan bisa login sementara hingga diaktifkan kembali.</>
                                    : <>Akun <strong>{toggleTarget.display_name}</strong> (<span className="font-mono">@{toggleTarget.username}</span>) akan kembali dapat login ke aplikasi.</>}
                            </p>
                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button type="button" onClick={() => setToggleTarget(null)} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button
                                    type="button"
                                    onClick={() => void confirmToggle()}
                                    disabled={saving}
                                    className={`inline-flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold text-white ${Number(toggleTarget.is_active) === 1 ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#204473] hover:bg-[#19365c]'
                                        }`}
                                >
                                    {saving && <LoaderCircle size={15} className="animate-spin" />}
                                    {Number(toggleTarget.is_active) === 1 ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {toast && createPortal(
                <div
                    className={`appbisa-toast fixed bottom-5 left-4 right-4 z-[110] flex items-center gap-2.5 rounded-2xl border bg-white px-4 py-3 text-xs font-semibold shadow-xl sm:left-auto sm:right-5 sm:max-w-sm ${toast.type === 'success'
                        ? 'border-[#55A63F]/30 text-slate-800'
                        : 'border-rose-200 text-rose-700'
                        }`}
                >
                    {toast.type === 'success' ? (
                        <CheckCircle2 size={17} className="shrink-0 text-[#55A63F]" />
                    ) : (
                        <AlertCircle size={17} className="shrink-0 text-rose-600" />
                    )}
                    <span className="leading-snug">{toast.text}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                        <X size={14} />
                    </button>
                </div>,
                document.body
            )}

            {resetTarget && createPortal(
                <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-0 backdrop-blur-xs sm:items-center sm:p-4">
                    <div className="appbisa-modal flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div className="font-bold text-slate-900">Reset Password @{resetTarget.username}</div>
                            <button type="button" onClick={() => setResetTarget(null)} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={handleResetPassword} className="space-y-4 p-5">
                            <label className="block text-xs font-semibold text-slate-600">Password Baru
                                <input type="password" autoComplete="new-password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimal 6 karakter" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                            </label>
                            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                <button type="button" onClick={() => setResetTarget(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                <button type="submit" disabled={saving} className="rounded-lg bg-[#204473] px-5 py-2 text-sm font-semibold text-white hover:bg-[#19365c]">Simpan</button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    )
}