import prisma from '@/lib/prisma'
import { createClient } from '@/utils/supabase/server'
import AdminTabs from './AdminTabs'

export const dynamic = 'force-dynamic'

export default async function AdminUsersPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let currentUserRole = 'USER'
  if (user?.email) {
    const dbUser = await prisma.user.findUnique({ where: { email: user.email } })
    if (dbUser) currentUserRole = dbUser.role
  }

  const users = await prisma.user.findMany({
    include: {
      subscription: true,
      children: true,
      loginLogs: {
        orderBy: { loggedInAt: 'desc' },
        take: 10,
        select: {
          loggedInAt: true,
          method: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc'
    }
  })

  // Format data for the client
  const formattedUsers = users.map((u: any) => ({
    id: u.id,
    name: u.name || 'Sin nombre',
    email: u.email,
    role: u.role,
    accountType: u.accountType,
    parentId: u.parentId || null,
    status: u.subscription?.status || 'TRIAL',
    isActive: u.isActive,
    currentPeriodEnd: u.subscription?.currentPeriodEnd?.toISOString() || null,
    stripeCustomerId: u.stripeCustomerId,
    createdAt: u.createdAt.toISOString(),
    firstLoginAt: u.firstLoginAt?.toISOString() || null,
    lastLoginAt: u.lastLoginAt?.toISOString() || null,
    recentLogins: (u.loginLogs || []).map((l: any) => ({
      loggedInAt: l.loggedInAt.toISOString(),
      method: l.method || 'login',
    })),
    trialReminderSentAt: u.subscription?.trialReminderSentAt?.toISOString() || null,
  }))

  const adminUsers = formattedUsers.filter((u: any) => u.role === 'ADMIN' || u.role === 'SUPERADMIN')
  const legacyUsers = formattedUsers.filter((u: any) => u.role !== 'ADMIN' && u.role !== 'SUPERADMIN' && u.status === 'ACTIVE' && !u.stripeCustomerId)
  const saasUsers = formattedUsers.filter((u: any) => u.role !== 'ADMIN' && u.role !== 'SUPERADMIN' && !(u.status === 'ACTIVE' && !u.stripeCustomerId))

  return (
    <div className="pt-6 h-full flex flex-col">
      <h3 className="text-xl font-bold leading-6 text-foreground mb-6">Control de Usuarios</h3>
      <AdminTabs saasUsers={saasUsers} legacyUsers={legacyUsers} adminUsers={adminUsers} currentUserRole={currentUserRole} />
    </div>
  )
}
