import prisma from '@/lib/prisma'

export type LoginMethod = 'password' | 'magiclink' | 'recovery' | 'session' | 'historico'

/**
 * Records a user login/session connection:
 * - Always updates `user.lastLoginAt` (and `firstLoginAt` if null).
 * - Inserts a row in `UserLoginLog` unless another log was already written
 *   within `throttleMinutes` (prevents duplicate session logs on rapid page loads).
 *
 * Safe by design: catches errors internally so login telemetry never breaks auth.
 */
export async function recordUserLoginById(
  userId: string,
  method: LoginMethod,
  throttleMinutes = 0,
  knownFirstLoginAt?: Date | null
): Promise<void> {
  try {
    const now = new Date()

    const needsFirstLogin =
      knownFirstLoginAt === undefined
        ? !(await prisma.user.findUnique({ where: { id: userId }, select: { firstLoginAt: true } }))?.firstLoginAt
        : !knownFirstLoginAt

    await prisma.user.update({
      where: { id: userId },
      data: {
        ...(needsFirstLogin ? { firstLoginAt: now } : {}),
        lastLoginAt: now,
      },
    })

    if (throttleMinutes > 0) {
      const latest = await prisma.userLoginLog.findFirst({
        where: { userId },
        orderBy: { loggedInAt: 'desc' },
        select: { loggedInAt: true },
      })
      if (latest && now.getTime() - latest.loggedInAt.getTime() < throttleMinutes * 60 * 1000) {
        return
      }
    }

    await prisma.userLoginLog.create({
      data: {
        userId,
        loggedInAt: now,
        method,
      },
    })
  } catch (err) {
    console.error('[RECORD_USER_LOGIN_ERROR]', err)
  }
}

export async function recordUserLoginByEmail(
  email: string,
  method: LoginMethod,
  throttleMinutes = 0
): Promise<void> {
  try {
    const cleanEmail = email.trim()
    if (!cleanEmail) return
    const user = await prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
      select: { id: true, firstLoginAt: true },
    })
    if (!user) return
    await recordUserLoginById(user.id, method, throttleMinutes, user.firstLoginAt)
  } catch (err) {
    console.error('[RECORD_USER_LOGIN_EMAIL_ERROR]', err)
  }
}
