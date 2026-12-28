'use client'

import { useState, useMemo } from 'react'
import { Search, MoreVertical, CheckCircle2, XCircle, Shield, ShieldOff, Loader2, ArrowUpRight, KeyRound, Copy, Check, Mail, ArrowUpDown } from 'lucide-react'
import { deactivateUser, reactivateUser } from './actions'
import { resetUserPassword, sendTrialReminderManually } from './user-actions'
import PromoteUserModal from './PromoteUserModal'
import LastLoginCell, { type LoginLogEntry } from './LastLoginCell'

type UIUser = {
  id: string
  name: string
  email: string
  role: string
  status: string
  isActive: boolean
  createdAt: string
  firstLoginAt?: string | null
  lastLoginAt?: string | null
  recentLogins?: LoginLogEntry[]
  trialReminderSentAt?: string | null
}

export default function UsersClient({ initialUsers, currentUserRole }: { initialUsers: UIUser[], currentUserRole?: string }) {
  const [users, setUsers] = useState<UIUser[]>(initialUsers)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortByLogin, setSortByLogin] = useState<'none' | 'desc' | 'asc'>('none')
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [promoteUser, setPromoteUser] = useState<UIUser | null>(null)
  const [resetResult, setResetResult] = useState<{ userName: string, tempPassword: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const isSuperAdmin = currentUserRole === 'SUPERADMIN'

  const handlePromoteSuccess = (userId: string) => {
    setUsers(prev => prev.filter(u => u.id !== userId))
  }

  const filteredUsers = useMemo(() => {
    const base = users.filter(u =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase())
    )
    if (sortByLogin === 'none') return base
    return [...base].sort((a, b) => {
      const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0
      const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0
      return sortByLogin === 'desc' ? tb - ta : ta - tb
    })
  }, [users, searchQuery, sortByLogin])

  const cycleLoginSort = () => {
    setSortByLogin(prev => (prev === 'none' ? 'desc' : prev === 'desc' ? 'asc' : 'none'))
  }

  const handleDeactivate = async (id: string) => {
    setLoadingId(id)
    const res = await deactivateUser(id)
    if (res.success) {
      setUsers(prev => prev.map(u => u.id === id ? { ...u, status: 'CANCELED' } : u))
    }
    setLoadingId(null)
  }

  const handleReactivate = async (id: string) => {
    setLoadingId(id)
    const res = await reactivateUser(id)
    if (res.success) {
      setUsers(prev => prev.map(u => u.id === id ? { ...u, status: 'ACTIVE' } : u))
    }
    setLoadingId(null)
  }

  const handleResetPassword = async (user: UIUser) => {
    if (!confirm(`¿Generar contraseña para ${user.name || user.email}? Se le asignará una contraseña temporal para ingresar directamente.`)) return
    setLoadingId(user.id)
    const res = await resetUserPassword(user.id)
    setLoadingId(null)
    if (res.success && res.tempPassword) {
      setResetResult({ userName: user.name || user.email, tempPassword: res.tempPassword })
      setCopied(false)
    } else {
      alert(res.error || 'Error al resetear la contraseña')
    }
  }

  const handleSendReminder = async (user: UIUser) => {
    if (!confirm(`¿Enviar correo de aviso de cobro / fin de prueba a ${user.name || user.email}?`)) return
    setLoadingId(user.id)
    const res = await sendTrialReminderManually(user.id)
    setLoadingId(null)
    if (res.success) {
      alert(res.message || 'Recordatorio de prueba enviado exitosamente.')
      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, trialReminderSentAt: new Date().toISOString() } : u))
    } else {
      alert(res.error || 'Error al enviar recordatorio.')
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
      
      {/* Buscador */}
      <div className="p-4 border-b border-border bg-muted/30">
        <div className="relative max-w-md">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <Search className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          </div>
          <input
            type="text"
            className="block w-full rounded-xl border-0 py-2.5 pl-10 pr-3 text-foreground bg-background ring-1 ring-inset ring-border placeholder:text-muted-foreground focus:ring-2 focus:ring-inset focus:ring-brand sm:text-sm sm:leading-6"
            placeholder="Buscar por nombre o correo electrónico..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Tabla */}
      <div className="flex-1 overflow-x-auto">
        <table className="min-w-full divide-y divide-border">
          <thead className="bg-muted/50">
            <tr>
              <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-foreground sm:pl-6">
                Usuario
              </th>
              <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-foreground">
                Rol
              </th>
              <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-foreground">
                Estado Suscripción
              </th>
              <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-foreground">
                <button
                  type="button"
                  onClick={cycleLoginSort}
                  className="inline-flex items-center gap-1.5 hover:text-brand transition-colors cursor-pointer"
                  title="Ordenar por última conexión"
                >
                  Último Acceso
                  <ArrowUpDown className={`h-3.5 w-3.5 ${sortByLogin !== 'none' ? 'text-brand' : 'text-muted-foreground'}`} />
                </button>
              </th>
              <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-foreground">
                Fecha Registro
              </th>
              <th scope="col" className="relative py-3.5 pl-3 pr-4 sm:pr-6">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-transparent">
            {filteredUsers.map((user) => (
              <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                <td className="whitespace-nowrap py-4 pl-4 pr-3 text-sm sm:pl-6">
                  <div className="flex items-center">
                    <div className="h-10 w-10 flex-shrink-0 rounded-full bg-brand/10 flex items-center justify-center font-bold text-brand uppercase">
                      {user.name.charAt(0) || user.email.charAt(0)}
                    </div>
                    <div className="ml-4">
                      <div className="font-medium text-foreground">{user.name}</div>
                      <div className="text-muted-foreground">{user.email}</div>
                      {user.firstLoginAt ? (
                        <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
                          ✓ Accedió: {new Date(user.firstLoginAt).toLocaleDateString('es-ES')}
                        </div>
                      ) : (
                        <div className="text-[11px] text-amber-600 font-medium mt-0.5">
                          ⚠️ Nunca ha ingresado
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-4 text-sm text-muted-foreground">
                  {user.role === 'ADMIN' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-purple-500/10 px-2 py-1 text-xs font-medium text-purple-600 ring-1 ring-inset ring-purple-500/20">
                      <Shield className="h-3 w-3" /> Admin
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-gray-500/10 px-2 py-1 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/20">
                      Usuario
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-4 text-sm text-muted-foreground">
                  {user.status === 'ACTIVE' && <span className="inline-flex items-center gap-1.5 rounded-md bg-green-500/10 px-2 py-1 text-xs font-medium text-green-600 ring-1 ring-inset ring-green-500/20">Activa</span>}
                  {user.status === 'TRIAL' && <span className="inline-flex items-center gap-1.5 rounded-md bg-yellow-500/10 px-2 py-1 text-xs font-medium text-yellow-600 ring-1 ring-inset ring-yellow-500/20">Prueba</span>}
                  {user.status === 'CANCELED' && <span className="inline-flex items-center gap-1.5 rounded-md bg-red-500/10 px-2 py-1 text-xs font-medium text-red-600 ring-1 ring-inset ring-red-500/20">Cancelada</span>}
                  {user.status === 'INCOMPLETE' && <span className="inline-flex items-center gap-1.5 rounded-md bg-gray-500/10 px-2 py-1 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/20">Incompleta</span>}
                  {user.status === 'PAST_DUE' && <span className="inline-flex items-center gap-1.5 rounded-md bg-orange-500/10 px-2 py-1 text-xs font-medium text-orange-600 ring-1 ring-inset ring-orange-500/20">Atrasada</span>}
                  {!user.isActive && <span className="ml-2 inline-flex items-center gap-1.5 rounded-md bg-red-500/10 px-2 py-1 text-xs font-medium text-red-600 ring-1 ring-inset ring-red-500/20">Desactivado Manual</span>}
                  {user.trialReminderSentAt && (
                    <span className="block text-[10px] text-blue-600 mt-1">
                      Aviso enviado: {new Date(user.trialReminderSentAt).toLocaleDateString('es-ES')}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-4 text-sm">
                  <LastLoginCell
                    lastLoginAt={user.lastLoginAt}
                    firstLoginAt={user.firstLoginAt}
                    recentLogins={user.recentLogins}
                  />
                </td>
                <td className="whitespace-nowrap px-3 py-4 text-sm text-muted-foreground">
                  {new Date(user.createdAt).toLocaleDateString('es-ES')}
                </td>
                <td className="relative whitespace-nowrap py-4 pl-3 pr-4 text-right text-sm font-medium sm:pr-6">
                  <div className="flex items-center justify-end gap-3">
                    {loadingId === user.id ? (
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground inline-block" />
                    ) : (
                      <>
                        {isSuperAdmin && (
                          <button
                            onClick={() => setPromoteUser(user)}
                            className="text-amber-600 hover:text-amber-700 flex items-center gap-1"
                            title="Promover a Legacy"
                          >
                            <ArrowUpRight className="h-4 w-4" /> Promover
                          </button>
                        )}
                        <button
                          onClick={() => handleResetPassword(user)}
                          className="text-amber-600 hover:text-amber-700 flex items-center gap-1"
                          title="Asignar o resetear contraseña"
                        >
                          <KeyRound className="h-4 w-4" /> Password
                        </button>
                        {user.status === 'TRIAL' && (
                          <button
                            onClick={() => handleSendReminder(user)}
                            className="text-blue-600 hover:text-blue-700 flex items-center gap-1"
                            title={user.trialReminderSentAt ? `Aviso enviado el ${new Date(user.trialReminderSentAt).toLocaleDateString('es-ES')}` : "Enviar aviso de cobro por vencer"}
                          >
                            <Mail className="h-4 w-4" /> {user.trialReminderSentAt ? 'Reenviar Aviso' : 'Aviso Cobro'}
                          </button>
                        )}
                        {user.status === 'CANCELED' ? (
                          <button
                            onClick={() => handleReactivate(user.id)}
                            className="text-brand hover:text-brand-hover flex items-center gap-1.5"
                            title="Reactivar Usuario"
                          >
                            <CheckCircle2 className="h-4 w-4" /> Reactivar
                          </button>
                        ) : (
                          <button
                            onClick={() => handleDeactivate(user.id)}
                            className="text-[#E05C50] hover:text-[#E05C50]/80 flex items-center gap-1.5"
                            title="Desactivar Usuario"
                          >
                            <XCircle className="h-4 w-4" /> Desactivar
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filteredUsers.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-muted-foreground text-sm">
                  No se encontraron usuarios.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <PromoteUserModal
        isOpen={!!promoteUser}
        onClose={() => setPromoteUser(null)}
        user={promoteUser}
        onSuccess={handlePromoteSuccess}
      />

      {/* Modal Contraseña Asignada */}
      {resetResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm bg-surface rounded-2xl shadow-2xl border border-border p-6 text-center animate-in zoom-in-95">
            <div className="h-12 w-12 rounded-xl bg-amber-500/10 flex items-center justify-center mx-auto mb-3">
              <KeyRound className="h-6 w-6 text-amber-600" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Contraseña Generada</h3>
            <p className="text-xs text-muted-foreground mt-1">Para {resetResult.userName}</p>

            <div className="my-4 p-3 bg-muted rounded-xl flex items-center justify-between font-mono text-sm border border-border">
              <span>{resetResult.tempPassword}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`Contraseña para ${resetResult.userName}:\n${resetResult.tempPassword}\n\nIngresa en: https://www.agora-lexlatin.com/login`)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                }}
                className="p-1.5 hover:bg-background rounded-lg transition-colors text-muted-foreground hover:text-foreground"
                title="Copiar"
              >
                {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>

            <p className="text-[11px] text-muted-foreground mb-4">
              Copia esta contraseña y compártela con el usuario. Ya podrá acceder directamente en /login con su correo.
            </p>

            <button
              onClick={() => setResetResult(null)}
              className="w-full py-2.5 bg-brand text-white text-sm font-semibold rounded-xl hover:bg-brand-hover transition-colors"
            >
              Listo
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
