import { createPortal } from 'react-dom'
import { useEffect, useState, type FormEvent } from 'react'
import {
    AlertCircle, Briefcase, CheckCircle2, Crown, KeyRound, LoaderCircle, MoreVertical, Pencil, Plus,
    RefreshCw, Search, SlidersHorizontal, Trash2, UserCheck, UserPlus, Users, UserX, X,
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

// Daftar default username pimpinan yang ditampilkan sebagai role Executive
const DEFAULT_EXECUTIVE_USERNAMES = ['kris', 'nico']
const EXECUTIVE_STORAGE_KEY = 'appbisa_executive_usernames_v1'

function loadExecutiveUsernames(): Set<string> {
    try {
        const raw = localStorage.getItem(EXECUTIVE_STORAGE_KEY)
        if (!raw) return new Set(DEFAULT_EXECUTIVE_USERNAMES)
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
            return new Set(parsed.map((v) => String(v).trim().toLowerCase()).filter(Boolean))
        }
    } catch {
        // ignore storage errors
    }
    return new Set(DEFAULT_EXECUTIVE_USERNAMES)
}

function saveExecutiveUsernames(next: Set<string>) {
    try {
        localStorage.setItem(EXECUTIVE_STORAGE_KEY, JSON.stringify(Array.from(next)))
    } catch {
        // ignore storage errors
    }
}

type RoleTier = 'OWNER' | 'EXECUTIVE' | 'EDITOR' | 'VIEWER'

function getRoleTier(
    u: Pick<ManagedUser, 'username' | 'role' | 'tier' | 'is_super_admin'>,
    executiveSet: Set<string>,
): RoleTier {
    const uname = u.username.toLowerCase()
    if (uname === 'admin' || u.is_super_admin === true) return 'OWNER'
    if (u.role === 'ADMIN') {
        if (u.tier === 'EXECUTIVE') return 'EXECUTIVE'
        if (u.tier === null) return 'EDITOR'
        if (executiveSet.has(uname)) return 'EXECUTIVE'
        return 'EDITOR'
    }
    return 'VIEWER'
}

const ROLE_META: Record<RoleTier, { label: string; badgeClass: string; desc: string }> = {
    OWNER: {
        label: 'Owner',
        badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200/80',
        desc: 'Akses penuh seluruh data, Kelola Akun & Log Aktivitas.',
    },
    EXECUTIVE: {
        label: 'Executive',
        badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200/80',
        desc: 'Pimpinan dengan akses monitoring & kendali data sesuai izin.',
    },
    EDITOR: {
        label: 'Editor',
        badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80',
        desc: 'PIC yang dapat input, edit, dan hapus pada tab data yang diizinkan.',
    },
    VIEWER: {
        label: 'Viewer',
        badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200/80',
        desc: 'Hanya melihat Dashboard & data operasional (plus Feedback jika diizinkan).',
    },
}

export default function Pengaturan({
    currentUserId,
    isSuperAdmin = false,
    ownerLabel,
    userLabels,
    onSaveUserBadge,
}: {
    currentUserId: string
    isSuperAdmin?: boolean
    ownerLabel?: string
    userLabels?: Record<string, string>
    onSaveUserBadge?: (username: string, label: string, oldUsername?: string) => Promise<void>
}) {
    const getRoleLabel = (tier: RoleTier) => (tier === 'OWNER' ? (ownerLabel?.trim() || 'Owner') : ROLE_META[tier].label)
    const getUserBadgeLabel = (u: ManagedUser) => {
        const custom = userLabels?.[u.username.toLowerCase()]?.trim()
        return custom || getRoleLabel(getRoleTier(u, executiveUsernames))
    }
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
    const [executiveUsernames, setExecutiveUsernames] = useState<Set<string>>(() => loadExecutiveUsernames())
    const [role, setRole] = useState<'USER' | 'ADMIN' | 'EXECUTIVE'>('USER')
    const [createTabs, setCreateTabs] = useState<DataTabPermission[]>([...ALL_DATA_TABS])

    const [accessTarget, setAccessTarget] = useState<ManagedUser | null>(null)
    const [editRole, setEditRole] = useState<'USER' | 'ADMIN' | 'EXECUTIVE'>('ADMIN')
    const [editTabs, setEditTabs] = useState<DataTabPermission[]>([])

    const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null)
    const [newPassword, setNewPassword] = useState('')

    const [editUserTarget, setEditUserTarget] = useState<ManagedUser | null>(null)
    const [editUsernameVal, setEditUsernameVal] = useState('')
    const [editDisplayNameVal, setEditDisplayNameVal] = useState('')
    const [editBadgeLabelVal, setEditBadgeLabelVal] = useState('')

    const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null)
    const [searchQuery, setSearchQuery] = useState('')
    const [roleFilter, setRoleFilter] = useState<'ALL' | RoleTier>('ALL')
    const [actionMenu, setActionMenu] = useState<{
        user: ManagedUser
        top: number
        left: number
        openUp: boolean
    } | null>(null)

    useEffect(() => {
        if (!actionMenu) return
        const close = () => setActionMenu(null)
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') close()
        }
        window.addEventListener('resize', close)
        window.addEventListener('scroll', close, true)
        document.addEventListener('keydown', onKey)
        return () => {
            window.removeEventListener('resize', close)
            window.removeEventListener('scroll', close, true)
            document.removeEventListener('keydown', onKey)
        }
    }, [actionMenu])

    function openRowActionMenu(e: React.MouseEvent<HTMLButtonElement>, u: ManagedUser) {
        if (actionMenu?.user.id === u.id) {
            setActionMenu(null)
            return
        }
        const rect = e.currentTarget.getBoundingClientRect()
        const menuWidth = 200
        const estimatedHeight = 220
        const spaceBelow = window.innerHeight - rect.bottom
        const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight
        const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12))
        const top = openUp ? rect.top - 6 : rect.bottom + 6
        setActionMenu({ user: u, top, left, openUp })
    }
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
            const cleanUsername = username.trim().toLowerCase()
            const backendRole: 'USER' | 'ADMIN' = role === 'USER' ? 'USER' : 'ADMIN'
            const res = await createUserAccount({
                username: cleanUsername,
                display_name: displayName.trim(),
                password,
                role: backendRole,
                tier: role === 'EXECUTIVE' ? 'EXECUTIVE' : null,
                allowed_tabs: backendRole === 'ADMIN' ? createTabs.filter((t) => ALL_DATA_TABS.includes(t)) : createTabs.filter((t) => USER_VIEW_TABS.includes(t)),
            })
            if (!res.success) throw new Error(res.message || 'Gagal membuat akun.')
            if (role === 'EXECUTIVE') {
                const next = new Set(executiveUsernames)
                next.add(cleanUsername)
                setExecutiveUsernames(next)
                saveExecutiveUsernames(next)
            } else if (executiveUsernames.has(cleanUsername)) {
                const next = new Set(executiveUsernames)
                next.delete(cleanUsername)
                setExecutiveUsernames(next)
                saveExecutiveUsernames(next)
            }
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
        setEditRole(getRoleTier(u, executiveUsernames) === 'EXECUTIVE' ? 'EXECUTIVE' : u.role)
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
            const backendRole: 'USER' | 'ADMIN' = editRole === 'USER' ? 'USER' : 'ADMIN'
            const res = await updateUserPermissions(
                accessTarget.id,
                backendRole,
                backendRole === 'ADMIN' ? editTabs.filter((t) => ALL_DATA_TABS.includes(t)) : editTabs.filter((t) => USER_VIEW_TABS.includes(t)),
                editRole === 'EXECUTIVE' ? 'EXECUTIVE' : null
            )
            if (!res.success) throw new Error(res.message || 'Gagal memperbarui hak akses.')
            const uname = accessTarget.username.toLowerCase()
            const nextExec = new Set(executiveUsernames)
            if (editRole === 'EXECUTIVE') nextExec.add(uname)
            else nextExec.delete(uname)
            setExecutiveUsernames(nextExec)
            saveExecutiveUsernames(nextExec)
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
            const oldUname = editUserTarget.username.toLowerCase()
            const newUname = editUsernameVal.trim().toLowerCase()
            if (oldUname !== newUname && executiveUsernames.has(oldUname)) {
                const nextExec = new Set(executiveUsernames)
                nextExec.delete(oldUname)
                nextExec.add(newUname)
                setExecutiveUsernames(nextExec)
                saveExecutiveUsernames(nextExec)
            }
            if (onSaveUserBadge) {
                const prevBadge = userLabels?.[oldUname]?.trim() || ''
                const nextBadge = editBadgeLabelVal.trim().slice(0, 24)
                if (prevBadge !== nextBadge || oldUname !== newUname) {
                    await onSaveUserBadge(newUname, nextBadge, oldUname)
                }
            }
            setNotice(res.message || 'Data akun & badge berhasil diperbarui.')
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

    const roleCounts = users.reduce(
        (acc, u) => {
            acc[getRoleTier(u, executiveUsernames)] += 1
            return acc
        },
        { OWNER: 0, EXECUTIVE: 0, EDITOR: 0, VIEWER: 0 } as Record<RoleTier, number>,
    )

    const filteredUsers = users.filter((u) => {
        if (roleFilter !== 'ALL' && getRoleTier(u, executiveUsernames) !== roleFilter) return false
        const q = searchQuery.trim().toLowerCase()
        if (!q) return true
        return u.username.toLowerCase().includes(q) || u.display_name.toLowerCase().includes(q)
    })

    return (
        <div className="appbisa-enter space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([
                    { tier: 'OWNER' as RoleTier, Icon: Crown, iconCls: 'bg-amber-100/80 text-amber-700' },
                    { tier: 'EXECUTIVE' as RoleTier, Icon: Briefcase, iconCls: 'bg-indigo-100/80 text-indigo-700' },
                    { tier: 'EDITOR' as RoleTier, Icon: SlidersHorizontal, iconCls: 'bg-sky-100/80 text-sky-700' },
                    { tier: 'VIEWER' as RoleTier, Icon: UserCheck, iconCls: 'bg-slate-100 text-slate-600' },
                ]).map(({ tier, Icon, iconCls }) => {
                    const meta = ROLE_META[tier]
                    const isSelected = roleFilter === tier
                    return (
                        <button
                            key={tier}
                            type="button"
                            onClick={() => setRoleFilter((prev) => (prev === tier ? 'ALL' : tier))}
                            className={`flex flex-col justify-between rounded-2xl border p-4 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.985] ${isSelected
                                ? 'border-[#25A6D9] bg-[#25A6D9]/[0.06] ring-1 ring-[#25A6D9]/40'
                                : 'border-slate-200/80 bg-white'
                                }`}
                        >
                            <div className="flex w-full items-center justify-between gap-2">
                                <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconCls}`}>
                                    <Icon size={15} />
                                </span>
                                <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold tabular-nums text-slate-900">
                                    {roleCounts[tier]}
                                </span>
                            </div>
                            <div className="mt-3">
                                <div className="text-xs font-bold text-slate-900">{meta.label}</div>
                                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">{meta.desc}</p>
                            </div>
                        </button>
                    )
                })}
            </div>

            {notice && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 size={16} className="shrink-0" />
                    <span className="flex-1">{notice}</span>
                    <button type="button" onClick={() => setNotice('')} className="rounded-lg p-0.5 hover:bg-emerald-100"><X size={15} /></button>
                </div>
            )}
            {error && (
                <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                    <AlertCircle size={16} className="shrink-0" />
                    <span className="flex-1">{error}</span>
                    <button type="button" onClick={() => setError('')} className="rounded-lg p-0.5 hover:bg-rose-100"><X size={15} /></button>
                </div>
            )}

            <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
                    <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#204473]/10 text-[#204473]">
                            <Users size={16} />
                        </span>
                        <div>
                            <h2 className="text-sm font-bold text-slate-900">
                                Daftar Akun ({filteredUsers.length}{filteredUsers.length !== users.length ? ` / ${users.length}` : ''})
                            </h2>
                            <p className="text-[11px] text-slate-500">Klik kartu role di atas untuk memfilter daftar</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-initial">
                            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Cari nama / username..."
                                className="w-full rounded-full border border-slate-200 bg-slate-50/70 py-2 pl-8 pr-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#25A6D9] focus:bg-white"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => void loadUsers()}
                            disabled={loading || saving}
                            title="Muat ulang daftar akun"
                            aria-label="Muat ulang daftar akun"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:-translate-y-0.5 hover:bg-slate-50 hover:text-[#204473] active:scale-95"
                        >
                            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setError('')
                                setRole('USER')
                                setCreateTabs([...ALL_DATA_TABS])
                                setModalOpen(true)
                            }}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#204473] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#19365c] hover:shadow-md active:scale-95"
                        >
                            <Plus size={15} /> Buat Akun
                        </button>
                    </div>
                </div>
                {roleFilter !== 'ALL' && (
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-2 text-[11px]">
                        <span className="font-medium text-slate-600">
                            Menampilkan role <strong className="text-slate-900">{getRoleLabel(roleFilter)}</strong>
                        </span>
                        <button
                            type="button"
                            onClick={() => setRoleFilter('ALL')}
                            className="font-semibold text-[#25A6D9] hover:underline"
                        >
                            Tampilkan Semua
                        </button>
                    </div>
                )}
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
                            {filteredUsers.map((u) => {
                                const active = Number(u.is_active) === 1
                                const isSuper = u.username.toLowerCase() === 'admin' || u.is_super_admin === true
                                const tabs = Array.isArray(u.allowed_tabs) ? u.allowed_tabs : []
                                return (
                                    <div key={u.id} className="space-y-3 p-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="truncate text-sm font-bold text-slate-900">{u.display_name}</div>
                                                <div className="truncate text-xs font-medium text-slate-500">@{u.username}</div>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${ROLE_META[getRoleTier(u, executiveUsernames)].badgeClass}`}>
                                                        {getUserBadgeLabel(u)}
                                                    </span>
                                                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${active ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70' : 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/70'}`}>
                                                        {active ? 'Aktif' : 'Nonaktif'}
                                                    </span>
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={saving}
                                                    aria-label={`Menu aksi @${u.username}`}
                                                    aria-haspopup="menu"
                                                    aria-expanded={actionMenu?.user.id === u.id}
                                                    onClick={(e) => openRowActionMenu(e, u)}
                                                    className={`ml-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ${actionMenu?.user.id === u.id
                                                        ? 'bg-slate-200/80 text-slate-900'
                                                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                                                        }`}
                                                >
                                                    <MoreVertical size={16} />
                                                </button>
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

                                    </div>
                                )
                            })}
                        </div>

                        {/* Tampilan Desktop (>= sm): Tabel */}
                        <div className="hidden overflow-x-auto sm:block">
                            <table className="w-full min-w-[680px] text-left text-xs">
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
                                    {filteredUsers.map((u) => {
                                        const active = Number(u.is_active) === 1
                                        const isSuper = u.username.toLowerCase() === 'admin' || u.is_super_admin === true
                                        const tabs = Array.isArray(u.allowed_tabs) ? u.allowed_tabs : []
                                        return (
                                            <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                                                <td className="px-4 py-3 font-semibold text-slate-800">@{u.username}</td>
                                                <td className="px-4 py-3 text-slate-700">{u.display_name}</td>
                                                <td className="px-4 py-3">
                                                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${ROLE_META[getRoleTier(u, executiveUsernames)].badgeClass}`}>
                                                        {getUserBadgeLabel(u)}
                                                    </span>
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
                                                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${active ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/70' : 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/70'}`}>
                                                        {active ? 'Aktif' : 'Nonaktif'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    <button
                                                        type="button"
                                                        disabled={saving}
                                                        title={`Aksi @${u.username}`}
                                                        aria-label={`Menu aksi @${u.username}`}
                                                        aria-haspopup="menu"
                                                        aria-expanded={actionMenu?.user.id === u.id}
                                                        onClick={(e) => openRowActionMenu(e, u)}
                                                        className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ${actionMenu?.user.id === u.id
                                                            ? 'bg-slate-200/80 text-slate-900'
                                                            : 'text-slate-500 hover:bg-slate-100 hover:text-[#204473]'
                                                            }`}
                                                    >
                                                        <MoreVertical size={16} />
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                    {filteredUsers.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">
                                                Tidak ada akun yang cocok dengan filter pencarian.{' '}
                                                <button
                                                    type="button"
                                                    onClick={() => { setSearchQuery(''); setRoleFilter('ALL') }}
                                                    className="font-semibold text-[#25A6D9] hover:underline"
                                                >
                                                    Reset Filter
                                                </button>
                                            </td>
                                        </tr>
                                    )}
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
                                            const nextRole = val as 'USER' | 'ADMIN' | 'EXECUTIVE'
                                            setRole(nextRole)
                                            setCreateTabs(
                                                nextRole === 'USER'
                                                    ? ['Dashboard', 'Penjualan', 'Stok', 'Distribusi', 'Lini 1', 'Harga Global', 'Catatan']
                                                    : [...ALL_DATA_TABS]
                                            )
                                        }}
                                        options={[
                                            { value: 'USER', label: 'Viewer (Lihat saja — tanpa edit/tambah/hapus)' },
                                            { value: 'ADMIN', label: 'Editor (Kelola Data sesuai izin tab)' },
                                            { value: 'EXECUTIVE', label: 'Executive (Pimpinan — monitoring & akses data)' },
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
                                            Akun Viewer tetap hanya lihat untuk data operasional. Khusus Feedback, jika dicentang user dapat ikut mengirim obrolan.
                                        </p>
                                    </div>
                                )}
                                {role !== 'USER' && (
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
                                            const nextRole = val as 'USER' | 'ADMIN' | 'EXECUTIVE'
                                            setEditRole(nextRole)
                                            if (nextRole !== 'USER' && editTabs.length === 0) {
                                                setEditTabs([...ALL_DATA_TABS])
                                            }
                                        }}
                                        options={[
                                            { value: 'USER', label: 'Viewer (Lihat saja)' },
                                            { value: 'ADMIN', label: 'Editor (Kelola Data sesuai izin tab)' },
                                            { value: 'EXECUTIVE', label: 'Executive (Pimpinan — monitoring & akses data)' },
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
                                            Menu/tab yang tidak dicentang akan disembunyikan. Akun Viewer tetap tidak bisa mengedit atau menghapus data.
                                        </p>
                                    </div>
                                )}
                                {editRole !== 'USER' && (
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




            {editUserTarget && createPortal((() => {
                const isEditOwner = editUserTarget.username.toLowerCase() === 'admin' || editUserTarget.is_super_admin === true
                return (
                    <div className="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-slate-900/5 p-0 backdrop-blur-xs sm:items-center sm:p-4">
                        <div className="appbisa-modal flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 sm:rounded-2xl">
                            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                                <div className="font-bold text-slate-900">
                                    {isEditOwner ? `Edit Nama @${editUserTarget.username}` : `Edit Username @${editUserTarget.username}`}
                                </div>
                                <button type="button" onClick={() => setEditUserTarget(null)} className="rounded-lg p-1 text-slate-400"><X size={18} /></button>
                            </div>
                            <form onSubmit={handleUpdateUsername} className="space-y-4 p-5">
                                <label className="block text-xs font-semibold text-slate-600">Username
                                    <input
                                        required
                                        minLength={3}
                                        maxLength={50}
                                        disabled={isEditOwner}
                                        value={editUsernameVal}
                                        onChange={(e) => setEditUsernameVal(e.target.value)}
                                        placeholder="Huruf kecil, angka, titik, _ atau -"
                                        className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                    {isEditOwner && (
                                        <span className="mt-1 block text-[11px] font-normal text-slate-400">
                                            Username @{editUserTarget.username} dikunci untuk keamanan akses Owner.
                                        </span>
                                    )}
                                </label>
                                <label className="block text-xs font-semibold text-slate-600">Nama Tampilan
                                    <input required maxLength={100} value={editDisplayNameVal} onChange={(e) => setEditDisplayNameVal(e.target.value)} placeholder="Nama tampilan" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal" />
                                </label>
                                {onSaveUserBadge && (
                                    <label className="block text-xs font-semibold text-slate-600">Label Badge (Opsional)
                                        <input
                                            maxLength={24}
                                            value={editBadgeLabelVal}
                                            onChange={(e) => setEditBadgeLabelVal(e.target.value)}
                                            placeholder={`Default: ${getRoleLabel(getRoleTier(editUserTarget, executiveUsernames))}`}
                                            className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal"
                                        />
                                        <span className="mt-1 block text-[11px] font-normal text-slate-400">
                                            Kosongkan untuk kembali ke badge bawaan. Tampil untuk semua user.
                                        </span>
                                    </label>
                                )}
                                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                                    <button type="button" onClick={() => setEditUserTarget(null)} disabled={saving} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-600">Batal</button>
                                    <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#204473] px-5 py-2 text-sm font-semibold text-white hover:bg-[#19365c]">
                                        {saving && <LoaderCircle size={15} className="animate-spin" />} Simpan
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )
            })(),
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

            {actionMenu && createPortal((() => {
                const u = actionMenu.user
                const active = Number(u.is_active) === 1
                const isSelf = u.id === currentUserId
                const isSuper = u.username.toLowerCase() === 'admin' || u.is_super_admin === true
                return (
                    <>
                        <div
                            className="fixed inset-0 z-[110]"
                            onMouseDown={() => setActionMenu(null)}
                            onTouchStart={() => setActionMenu(null)}
                        />
                        <div
                            style={{
                                top: actionMenu.top,
                                left: actionMenu.left,
                                transform: actionMenu.openUp ? 'translateY(-100%)' : undefined,
                            }}
                            className="fixed z-[111] w-[200px]"
                        >
                            <div
                                role="menu"
                                aria-label={`Opsi akun @${u.username}`}
                                style={{ transformOrigin: actionMenu.openUp ? 'bottom right' : 'top right' }}
                                className="appbisa-share-pop w-full rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/15 backdrop-blur-md"
                            >
                                {!isSuper && (
                                    <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                            setActionMenu(null)
                                            openAccessModal(u)
                                        }}
                                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100/90 hover:text-[#204473]"
                                    >
                                        <SlidersHorizontal size={14} className="shrink-0 opacity-75" />
                                        <span>Atur Akses</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                        setActionMenu(null)
                                        setEditUserTarget(u)
                                        setEditUsernameVal(u.username)
                                        setEditDisplayNameVal(u.display_name)
                                        setEditBadgeLabelVal(userLabels?.[u.username.toLowerCase()] || '')
                                    }}
                                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100/90 hover:text-[#204473]"
                                >
                                    <Pencil size={14} className="shrink-0 opacity-75" />
                                    <span>{isSuper ? 'Edit Nama' : 'Edit Username'}</span>
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                        setActionMenu(null)
                                        setResetTarget(u)
                                        setNewPassword('')
                                    }}
                                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100/90 hover:text-[#204473]"
                                >
                                    <KeyRound size={14} className="shrink-0 opacity-75" />
                                    <span>Reset Password</span>
                                </button>
                                {!isSelf && !isSuper && (
                                    <>
                                        <div className="my-1 border-t border-slate-100" />
                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                                setActionMenu(null)
                                                void handleToggle(u)
                                            }}
                                            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${active
                                                ? 'text-amber-700 hover:bg-amber-50'
                                                : 'text-emerald-700 hover:bg-emerald-50'
                                                }`}
                                        >
                                            {active ? (
                                                <>
                                                    <UserX size={14} className="shrink-0 opacity-80" />
                                                    <span>Nonaktifkan</span>
                                                </>
                                            ) : (
                                                <>
                                                    <UserCheck size={14} className="shrink-0 opacity-80" />
                                                    <span>Aktifkan</span>
                                                </>
                                            )}
                                        </button>
                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                                setActionMenu(null)
                                                setDeleteTarget(u)
                                            }}
                                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                                        >
                                            <Trash2 size={14} className="shrink-0 opacity-80" />
                                            <span>Hapus Akun</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </>
                )
            })(), document.body)}
        </div>
    )
}