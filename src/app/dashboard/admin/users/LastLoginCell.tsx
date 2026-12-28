'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Clock, History } from 'lucide-react'

export interface LoginLogEntry {
  loggedInAt: string
  method: string
}

interface LastLoginCellProps {
  lastLoginAt?: string | null
  firstLoginAt?: string | null
  recentLogins?: LoginLogEntry[]
}

function getMethodBadge(method: string): { label: string; className: string } {
  switch ((method || '').toLowerCase()) {
    case 'password':
      return { label: 'Clave', className: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30' }
    case 'magiclink':
      return { label: 'Magic Link', className: 'bg-violet-500/20 text-violet-300 border-violet-400/30' }
    case 'recovery':
      return { label: 'Recuperación', className: 'bg-amber-500/20 text-amber-300 border-amber-400/30' }
    case 'session':
      return { label: 'Sesión activa', className: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' }
    case 'historico':
      return { label: 'Histórico', className: 'bg-slate-500/20 text-slate-300 border-slate-400/30' }
    default:
      return { label: 'Login', className: 'bg-sky-500/20 text-sky-300 border-sky-400/30' }
  }
}

function formatRelativeTime(isoDate: string): { label: string; dotClass: string } {
  const diffMs = Date.now() - new Date(isoDate).getTime()
  const mins = Math.floor(diffMs / 60000)
  const hours = Math.floor(diffMs / 3600000)
  const days = Math.floor(diffMs / 86400000)

  if (mins < 5) return { label: 'Ahora mismo', dotClass: 'bg-emerald-500' }
  if (mins < 60) return { label: `Hace ${mins} min`, dotClass: 'bg-emerald-500' }
  if (hours < 24) return { label: `Hace ${hours} h`, dotClass: 'bg-emerald-500' }
  if (days === 1) return { label: 'Ayer', dotClass: 'bg-emerald-500' }
  if (days <= 7) return { label: `Hace ${days} días`, dotClass: 'bg-emerald-500' }
  if (days <= 30) return { label: `Hace ${days} días`, dotClass: 'bg-amber-500' }
  const months = Math.floor(days / 30)
  return {
    label: months === 1 ? 'Hace 1 mes' : `Hace ${months} meses`,
    dotClass: 'bg-slate-400',
  }
}

function formatDateTime(isoDate: string): string {
  return new Date(isoDate).toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function LastLoginCell({
  lastLoginAt,
  firstLoginAt,
  recentLogins = [],
}: LastLoginCellProps) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number; openAbove: boolean } | null>(null)
  const triggerRef = useRef<HTMLDivElement>(null)
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current)
    }
  }, [])

  // Effective list of up to 10 entries; fallback to lastLoginAt if logs are empty
  const entries: LoginLogEntry[] =
    recentLogins.length > 0
      ? recentLogins.slice(0, 10)
      : lastLoginAt
        ? [{ loggedInAt: lastLoginAt, method: 'historico' }]
        : []

  const effectiveLast = lastLoginAt || entries[0]?.loggedInAt || null

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const tooltipWidth = 324
    const estimatedHeight = Math.min(340, 110 + Math.max(entries.length, 1) * 28)
    const spaceBelow = window.innerHeight - rect.bottom
    const openAbove = spaceBelow < estimatedHeight + 16 && rect.top > estimatedHeight

    const left = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - tooltipWidth - 12)
    )
    const top = openAbove ? Math.max(12, rect.top - 8) : rect.bottom + 8
    setCoords({ top, left, openAbove })
  }, [entries.length])

  const handleOpen = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current)
      closeTimeoutRef.current = null
    }
    updatePosition()
    setOpen(true)
  }

  const handleCloseDelayed = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current)
    closeTimeoutRef.current = setTimeout(() => {
      setOpen(false)
    }, 140)
  }

  useEffect(() => {
    if (!open) return
    const handleScrollOrResize = () => updatePosition()
    window.addEventListener('scroll', handleScrollOrResize, true)
    window.addEventListener('resize', handleScrollOrResize)
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true)
      window.removeEventListener('resize', handleScrollOrResize)
    }
  }, [open, updatePosition])

  if (!effectiveLast) {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600">
        <span className="h-2 w-2 rounded-full bg-amber-500/80 shrink-0" />
        <span>Nunca ingresó</span>
      </div>
    )
  }

  const rel = formatRelativeTime(effectiveLast)

  return (
    <div
      ref={triggerRef}
      onMouseEnter={handleOpen}
      onMouseLeave={handleCloseDelayed}
      onClick={() => (open ? setOpen(false) : handleOpen())}
      className="inline-flex flex-col cursor-pointer group select-none"
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground group-hover:text-brand transition-colors">
        <span className={`h-2 w-2 rounded-full shrink-0 ${rel.dotClass}`} />
        <span>{formatDateTime(effectiveLast)}</span>
      </div>
      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted-foreground">
        <span>{rel.label}</span>
        <span className="inline-flex items-center gap-0.5 rounded bg-muted px-1.5 py-0.2 text-[10px] font-medium text-foreground/80 group-hover:bg-brand/10 group-hover:text-brand transition-colors">
          <History className="w-2.5 h-2.5" />
          {entries.length}
        </span>
      </div>

      {mounted && open && coords && createPortal(
        <div
          onMouseEnter={handleOpen}
          onMouseLeave={handleCloseDelayed}
          style={{
            position: 'fixed',
            top: coords.top,
            left: coords.left,
            transform: coords.openAbove ? 'translateY(-100%)' : undefined,
            zIndex: 9999,
            width: 324,
          }}
          className="rounded-xl bg-[#0F172A] text-slate-100 border border-slate-700/90 shadow-2xl p-3.5 text-xs animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
            <div className="flex items-center gap-1.5 font-bold text-white">
              <Clock className="w-3.5 h-3.5 text-[#FCA5A5]" />
              <span>Últimas 10 Conexiones</span>
            </div>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
              {entries.length} / 10
            </span>
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
            {entries.map((entry, idx) => {
              const badge = getMethodBadge(entry.method)
              return (
                <div
                  key={`${entry.loggedInAt}-${idx}`}
                  className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${
                    idx === 0 ? 'bg-white/10' : 'bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`font-mono text-[10px] font-bold w-5 shrink-0 ${idx === 0 ? 'text-[#FCA5A5]' : 'text-slate-400'}`}>
                      #{idx + 1}
                    </span>
                    <span className={`truncate tabular-nums ${idx === 0 ? 'font-semibold text-white' : 'text-slate-200'}`}>
                      {formatDateTime(entry.loggedInAt)}
                    </span>
                  </div>
                  <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${badge.className}`}>
                    {badge.label}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-400">
            <span>
              Primer acceso:{' '}
              <strong className="text-slate-200">
                {firstLoginAt ? new Date(firstLoginAt).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/D'}
              </strong>
            </span>
            {entries.length < 10 && (
              <span className="text-slate-500">Historial en curso</span>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
