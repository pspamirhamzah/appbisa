import { createPortal } from 'react-dom'
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react'

export interface FilterSelectOption {
    value: string
    label: string
}

export default function FilterSelect({
    value,
    options,
    onChange,
    placeholder = 'Pilih...',
    ariaLabel,
    disabled = false,
    icon,
    buttonClassName = '',
    menuClassName = '',
    align = 'left',
    searchableThreshold = 8,
    emptyLabel = 'Tidak ada pilihan',
}: {
    value: string
    options: FilterSelectOption[]
    onChange: (nextValue: string) => void
    placeholder?: string
    ariaLabel?: string
    disabled?: boolean
    icon?: ReactNode
    buttonClassName?: string
    menuClassName?: string
    align?: 'left' | 'right'
    searchableThreshold?: number
    emptyLabel?: string
}) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState('')
    const triggerRef = useRef<HTMLButtonElement | null>(null)
    const menuRef = useRef<HTMLDivElement | null>(null)
    const searchInputRef = useRef<HTMLInputElement | null>(null)
    const [coords, setCoords] = useState<{
        top: number
        left: number
        minWidth: number
        openUp: boolean
    }>({ top: 0, left: 0, minWidth: 160, openUp: false })

    const selectedOption = useMemo(
        () => options.find((o) => o.value === value),
        [options, value],
    )

    const showSearch = options.length > searchableThreshold

    const filteredOptions = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q || !showSearch) return options
        return options.filter((o) => o.label.toLowerCase().includes(q))
    }, [options, search, showSearch])

    const updatePosition = () => {
        const btn = triggerRef.current
        if (!btn) return
        const rect = btn.getBoundingClientRect()
        const viewportH = window.innerHeight
        const viewportW = window.innerWidth
        const estMenuHeight = Math.min(290, options.length * 38 + (showSearch ? 52 : 16))
        const spaceBelow = viewportH - rect.bottom - 12
        const openUp = spaceBelow < estMenuHeight && rect.top > spaceBelow
        const minWidth = Math.max(rect.width, showSearch ? 210 : 140)
        let left = align === 'right' ? rect.right - minWidth : rect.left
        left = Math.max(10, Math.min(left, viewportW - minWidth - 10))
        const top = openUp ? Math.max(10, rect.top - 6) : Math.min(viewportH - 10, rect.bottom + 6)
        setCoords({ top, left, minWidth, openUp })
    }

    useLayoutEffect(() => {
        if (!open) return
        updatePosition()
    }, [open, options.length])

    useEffect(() => {
        if (!open) {
            setSearch('')
            return
        }
        if (showSearch && typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
            const t = window.setTimeout(() => searchInputRef.current?.focus(), 30)
            return () => window.clearTimeout(t)
        }
    }, [open, showSearch])

    useEffect(() => {
        if (!open) return
        const onPointerDown = (e: MouseEvent | TouchEvent) => {
            const target = e.target as Node | null
            if (
                triggerRef.current?.contains(target) ||
                menuRef.current?.contains(target)
            ) {
                return
            }
            setOpen(false)
        }
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false)
        }
        const onScrollOrResize = () => updatePosition()

        document.addEventListener('mousedown', onPointerDown)
        document.addEventListener('touchstart', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        window.addEventListener('resize', onScrollOrResize)
        window.addEventListener('scroll', onScrollOrResize, true)
        return () => {
            document.removeEventListener('mousedown', onPointerDown)
            document.removeEventListener('touchstart', onPointerDown)
            document.removeEventListener('keydown', onKeyDown)
            window.removeEventListener('resize', onScrollOrResize)
            window.removeEventListener('scroll', onScrollOrResize, true)
        }
    }, [open])

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                disabled={disabled}
                onClick={() => !disabled && setOpen((prev) => !prev)}
                className={`group flex items-center justify-between gap-2 text-left outline-none transition disabled:cursor-not-allowed disabled:opacity-50 ${buttonClassName}`}
            >
                <span className="flex min-w-0 items-center gap-2">
                    {icon && <span className="shrink-0">{icon}</span>}
                    <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
                </span>
                <ChevronDown
                    size={14}
                    className={`shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180 text-[#204473]' : ''
                        }`}
                />
            </button>

            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="listbox"
                        style={{
                            position: 'fixed',
                            top: coords.top,
                            left: coords.left,
                            minWidth: coords.minWidth,
                            maxWidth: 'calc(100vw - 20px)',
                            transform: coords.openUp ? 'translateY(-100%)' : undefined,
                            transformOrigin: coords.openUp ? 'bottom center' : 'top center',
                        }}
                        className={`appbisa-dropdown-in z-[120] overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-md ${menuClassName}`}
                    >
                        {showSearch && (
                            <div className="mb-1.5 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-1.5">
                                <Search size={13} className="shrink-0 text-slate-400" />
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Cari..."
                                    className="w-full bg-transparent text-xs font-medium text-slate-700 outline-none placeholder:text-slate-400"
                                />
                            </div>
                        )}

                        <div className="max-h-60 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
                            {filteredOptions.length === 0 ? (
                                <div className="px-3 py-2.5 text-center text-xs text-slate-400">
                                    {emptyLabel}
                                </div>
                            ) : (
                                filteredOptions.map((opt) => {
                                    const isSelected = opt.value === value
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            role="option"
                                            aria-selected={isSelected}
                                            onClick={() => {
                                                onChange(opt.value)
                                                setOpen(false)
                                            }}
                                            className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors ${isSelected
                                                ? 'bg-[#204473]/10 font-bold text-[#204473]'
                                                : 'font-medium text-slate-700 hover:bg-slate-100/80'
                                                }`}
                                        >
                                            <span className="truncate">{opt.label}</span>
                                            {isSelected && <Check size={14} className="shrink-0 text-[#204473]" />}
                                        </button>
                                    )
                                })
                            )}
                        </div>
                    </div>,
                    document.body,
                )}
        </>
    )
}

const MONTH_SHORT_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const MONTH_FULL_LABELS = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
]

export function MonthSelect({
    value,
    onChange,
    placeholder = 'Pilih Bulan & Tahun',
    ariaLabel,
    disabled = false,
    allowClear = false,
    buttonClassName = '',
    align = 'left',
}: {
    value: string
    onChange: (nextYm: string) => void
    placeholder?: string
    ariaLabel?: string
    disabled?: boolean
    allowClear?: boolean
    buttonClassName?: string
    align?: 'left' | 'right'
}) {
    const [open, setOpen] = useState(false)
    const triggerRef = useRef<HTMLButtonElement | null>(null)
    const menuRef = useRef<HTMLDivElement | null>(null)

    const parsedYear = useMemo(() => {
        const m = /^(\d{4})-(\d{2})$/.exec((value || '').trim())
        return m ? Number(m[1]) : new Date().getFullYear()
    }, [value])

    const parsedMonth = useMemo(() => {
        const m = /^(\d{4})-(\d{2})$/.exec((value || '').trim())
        return m ? Number(m[2]) : null
    }, [value])

    const [viewYear, setViewYear] = useState(parsedYear)

    useEffect(() => {
        if (open) setViewYear(parsedYear)
    }, [open, parsedYear])

    const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
        top: 0,
        left: 0,
        openUp: false,
    })

    const updatePosition = () => {
        const btn = triggerRef.current
        if (!btn) return
        const rect = btn.getBoundingClientRect()
        const viewportH = window.innerHeight
        const viewportW = window.innerWidth
        const menuW = 248
        const estH = 240
        const spaceBelow = viewportH - rect.bottom - 12
        const openUp = spaceBelow < estH && rect.top > spaceBelow
        let left = align === 'right' ? rect.right - menuW : rect.left
        left = Math.max(10, Math.min(left, viewportW - menuW - 10))
        const top = openUp ? Math.max(10, rect.top - 6) : Math.min(viewportH - 10, rect.bottom + 6)
        setCoords({ top, left, openUp })
    }

    useLayoutEffect(() => {
        if (open) updatePosition()
    }, [open])

    useEffect(() => {
        if (!open) return
        const onPointerDown = (e: MouseEvent | TouchEvent) => {
            const target = e.target as Node | null
            if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
            setOpen(false)
        }
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false)
        }
        const onScrollOrResize = () => updatePosition()
        document.addEventListener('mousedown', onPointerDown)
        document.addEventListener('touchstart', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        window.addEventListener('resize', onScrollOrResize)
        window.addEventListener('scroll', onScrollOrResize, true)
        return () => {
            document.removeEventListener('mousedown', onPointerDown)
            document.removeEventListener('touchstart', onPointerDown)
            document.removeEventListener('keydown', onKeyDown)
            window.removeEventListener('resize', onScrollOrResize)
            window.removeEventListener('scroll', onScrollOrResize, true)
        }
    }, [open])

    const displayLabel = useMemo(() => {
        if (!parsedMonth || parsedMonth < 1 || parsedMonth > 12) return ''
        return `${MONTH_FULL_LABELS[parsedMonth - 1]} ${parsedYear}`
    }, [parsedMonth, parsedYear])

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                aria-label={ariaLabel}
                aria-haspopup="dialog"
                aria-expanded={open}
                disabled={disabled}
                onClick={() => !disabled && setOpen((prev) => !prev)}
                className={`group flex items-center justify-between gap-2 text-left outline-none transition disabled:cursor-not-allowed disabled:opacity-50 ${buttonClassName}`}
            >
                <span className="flex min-w-0 items-center gap-2">
                    <CalendarDays size={14} className="shrink-0 text-[#25A6D9]" />
                    <span className={`truncate ${displayLabel ? '' : 'text-slate-400 font-normal'}`}>
                        {displayLabel || placeholder}
                    </span>
                </span>
                <ChevronDown
                    size={14}
                    className={`shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180 text-[#204473]' : ''
                        }`}
                />
            </button>

            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        style={{
                            position: 'fixed',
                            top: coords.top,
                            left: coords.left,
                            width: 248,
                            maxWidth: 'calc(100vw - 20px)',
                            transform: coords.openUp ? 'translateY(-100%)' : undefined,
                            transformOrigin: coords.openUp ? 'bottom center' : 'top center',
                        }}
                        className="appbisa-dropdown-in z-[120] overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xl shadow-slate-900/10 backdrop-blur-md"
                    >
                        <div className="mb-2.5 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => setViewYear((y) => y - 1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                                aria-label="Tahun sebelumnya"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <span className="font-['Plus_Jakarta_Sans'] text-xs font-extrabold tabular-nums text-[#204473]">
                                {viewYear}
                            </span>
                            <button
                                type="button"
                                onClick={() => setViewYear((y) => y + 1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                                aria-label="Tahun berikutnya"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                            {MONTH_SHORT_LABELS.map((label, idx) => {
                                const mm = String(idx + 1).padStart(2, '0')
                                const ym = `${viewYear}-${mm}`
                                const isSelected = value === ym
                                return (
                                    <button
                                        key={ym}
                                        type="button"
                                        onClick={() => {
                                            onChange(ym)
                                            setOpen(false)
                                        }}
                                        className={`rounded-xl py-1.5 text-center text-xs transition ${isSelected
                                            ? 'bg-[#204473] font-bold text-white shadow-xs'
                                            : 'font-medium text-slate-700 hover:bg-slate-100/90'
                                            }`}
                                    >
                                        {label}
                                    </button>
                                )
                            })}
                        </div>

                        {allowClear && value && (
                            <button
                                type="button"
                                onClick={() => {
                                    onChange('')
                                    setOpen(false)
                                }}
                                className="mt-2.5 w-full rounded-xl border border-slate-200 py-1.5 text-center text-[11px] font-semibold text-slate-500 transition hover:bg-slate-50"
                            >
                                Kosongkan
                            </button>
                        )}
                    </div>,
                    document.body,
                )}
        </>
    )
}