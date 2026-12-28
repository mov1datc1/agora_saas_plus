import { createClient } from '@/utils/supabase/server'
import prisma from '@/lib/prisma'
import FirmsClient from './FirmsClient'

export default async function MetricsFirmsPage() {
  let isAdmin = false
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user?.email) {
      const dbUser = await prisma.user.findUnique({ where: { email: user.email }, select: { role: true } })
      isAdmin = dbUser?.role === 'ADMIN' || dbUser?.role === 'SUPERADMIN'
    }
  } catch {
    isAdmin = false
  }

  return (
    <div className="flex flex-col h-full space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <FirmsClient isAdmin={isAdmin} />
    </div>
  )
}
