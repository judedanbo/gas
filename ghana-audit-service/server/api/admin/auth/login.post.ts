import type { H3Event } from 'h3'
import { eq, and, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { getDatabase, schema } from '../../../database'
import { safeError } from '../../../utils/errors'
import { verifyPassword } from '../../../utils/password'
import { signToken } from '../../../utils/jwt'
import { resolveUserModules } from '../../../utils/modules'
import { createSession } from '../../../utils/sessions'
import { getSessionConfig } from '../../../utils/duration'
import { checkRateLimit, createRateLimitKey, getClientIP } from '../../../utils/rateLimiter'
import { recordIncident } from '../../../utils/analytics/recordIncident'
import { recordIncidentDeduped } from '../../../utils/analytics/recordIncidentDeduped'
import { isAccountLocked, nextFailureState, lockoutResetState } from '../../../utils/loginLockout'

/**
 * Records a failed_login incident for the Abuse tab. A single wrong password
 * is routine (info); an attempt on an account that is already locked shows
 * someone keeps trying (warning); the attempt that locks an account is a
 * lockout, which the Abuse tab counts and lists as critical.
 *
 * `userId` names the account the attempt was against when it exists, so the
 * Abuse tab can show attempts per account — which is what reveals password
 * guessing spread over many IPs. Attempts on unknown addresses record
 * nothing about the address.
 */
function recordFailedLogin(
  event: Parameters<typeof setHeader>[0],
  reason: string,
  options: { severity?: 'info' | 'warning' | 'critical'; userId?: number } = {}
) {
  // Stash is populated by the capture middleware (00-analytics.ts). Fall
  // back to nulls for the rare case where the middleware didn't run.
  const stash = event.context.analytics
  recordIncident({
    kind: 'failed_login',
    severity: options.severity ?? 'info',
    ipHash: stash?.ipHash ?? null,
    ip: stash?.ip ?? null,
    uaHash: stash?.uaHash ?? null,
    routePattern: '/api/admin/auth/login',
    routePath: '/api/admin/auth/login',
    details: options.userId ? { reason, userId: options.userId } : { reason }
  })
}

/**
 * An attempt the per-IP login limit turned away before any password was
 * checked. Recorded as a failed_login (warning), at most once a minute per
 * IP, so sustained guessing still shows on the Abuse tab and in the score
 * without one row per refused request.
 */
function recordRefusedLogin(event: Parameters<typeof setHeader>[0]) {
  const stash = event.context.analytics
  recordIncidentDeduped(
    {
      kind: 'failed_login',
      severity: 'warning',
      ipHash: stash?.ipHash ?? null,
      ip: stash?.ip ?? null,
      uaHash: stash?.uaHash ?? null,
      routePattern: '/api/admin/auth/login',
      routePath: '/api/admin/auth/login',
      details: { reason: 'rate_limited' }
    },
    'rate_limited',
    60
  )
}

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required')
})

// Stricter rate limit for login attempts: 5 per 15 minutes
const LOGIN_RATE_LIMIT = {
  limit: 5,
  windowMs: 15 * 60 * 1000
}

export default defineEventHandler(async (event) => {
  try {
    return await handleLogin(event)
  } catch (error) {
    // Intentional 4xx (validation/auth/lockout) pass through untouched; any
    // unexpected failure (e.g. a DB error) becomes a generic, logged 500 so no
    // technical detail reaches the login form or the console.
    throw safeError('admin:login', error)
  }
})

async function handleLogin(event: H3Event) {
  const clientIP = getClientIP(event)

  // Check rate limit for login attempts
  const key = createRateLimitKey(clientIP, '/api/admin/auth/login')
  const { isLimited, remaining, resetTime } = await checkRateLimit(
    key,
    LOGIN_RATE_LIMIT.limit,
    LOGIN_RATE_LIMIT.windowMs
  )

  // Set rate limit headers
  setHeader(event, 'X-RateLimit-Limit', LOGIN_RATE_LIMIT.limit.toString())
  setHeader(event, 'X-RateLimit-Remaining', remaining.toString())
  setHeader(event, 'X-RateLimit-Reset', Math.ceil(resetTime / 1000).toString())

  if (isLimited) {
    recordRefusedLogin(event)
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'Too many login attempts. Please try again later.'
    })
  }

  // Parse and validate request body
  const body = await readBody(event)
  const parsed = loginSchema.safeParse(body)

  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error',
      message: parsed.error.issues[0].message
    })
  }

  const { email, password } = parsed.data
  const db = getDatabase()

  // Find user by email
  const [user] = await db
    .select()
    .from(schema.users)
    .where(
      and(
        eq(schema.users.email, email.toLowerCase()),
        eq(schema.users.isActive, true),
        isNull(schema.users.deletedAt)
      )
    )
    .limit(1)

  if (!user) {
    // Log failed login attempt
    await db.insert(schema.auditLogs).values({
      userId: null,
      action: 'login',
      entityType: 'user',
      entityId: null,
      changes: { email, success: false, reason: 'user_not_found' },
      ipAddress: clientIP,
      userAgent: getHeader(event, 'user-agent') || null
    })
    recordFailedLogin(event, 'user_not_found')

    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Invalid email or password'
    })
  }

  // Account lockout: if the account is locked, reject before verifying the
  // password (a correct password must not bypass an active lock).
  if (isAccountLocked(user)) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((user.lockedUntil!.getTime() - Date.now()) / 1000)
    )
    setHeader(event, 'Retry-After', retryAfterSeconds)
    await db.insert(schema.auditLogs).values({
      userId: user.id,
      action: 'login',
      entityType: 'user',
      entityId: user.id,
      changes: { email, success: false, reason: 'account_locked' },
      ipAddress: clientIP,
      userAgent: getHeader(event, 'user-agent') || null
    })
    recordFailedLogin(event, 'account_locked', { severity: 'warning', userId: user.id })

    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'Account temporarily locked due to too many failed attempts. Please try again later.'
    })
  }

  // Verify password
  const isValidPassword = await verifyPassword(password, user.passwordHash)

  if (!isValidPassword) {
    // Record the failure against the account (drives lockout + backoff).
    const failure = nextFailureState(user)
    await db.update(schema.users).set(failure).where(eq(schema.users.id, user.id))

    // Log failed login attempt
    await db.insert(schema.auditLogs).values({
      userId: user.id,
      action: 'login',
      entityType: 'user',
      entityId: user.id,
      changes: {
        email,
        success: false,
        reason: 'invalid_password',
        failedAttempts: failure.failedLoginAttempts,
        locked: failure.lockedUntil !== null
      },
      ipAddress: clientIP,
      userAgent: getHeader(event, 'user-agent') || null
    })
    if (failure.lockedUntil !== null) {
      recordFailedLogin(event, 'account_locked', { severity: 'critical', userId: user.id })
    } else {
      recordFailedLogin(event, 'invalid_password', { userId: user.id })
    }

    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Invalid email or password'
    })
  }

  // A user with a valid password but a non-active account has not yet accepted
  // their invitation (or has been disabled). Only reveal this once the
  // password has been verified, to avoid leaking account state.
  if (user.status !== 'active') {
    await db.insert(schema.auditLogs).values({
      userId: user.id,
      action: 'login',
      entityType: 'user',
      entityId: user.id,
      changes: { email, success: false, reason: `status_${user.status}` },
      ipAddress: clientIP,
      userAgent: getHeader(event, 'user-agent') || null
    })
    // The right password for a switched-off account means someone still has
    // it (a former member of staff, or a leak): worth a warning. A pending
    // invitation is just someone signing in too early.
    recordFailedLogin(event, `status_${user.status}`, {
      severity: user.status === 'inactive' ? 'warning' : 'info',
      userId: user.id
    })

    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message:
        user.status === 'pending'
          ? 'Please accept your invitation before signing in. Check your email for the invitation link.'
          : 'Your account is not active. Please contact an administrator.'
    })
  }

  // Create a server-side session and pin the JWT lifetime to the
  // absolute session cap so the token and session expire together.
  const { absoluteTimeoutMs } = getSessionConfig()
  const { sessionId, timing } = await createSession({
    userId: user.id,
    ipAddress: clientIP,
    userAgent: getHeader(event, 'user-agent') || null
  })

  const token = signToken(
    {
      userId: user.id,
      email: user.email,
      role: user.role,
      sid: sessionId
    },
    Math.floor(absoluteTimeoutMs / 1000)
  )

  // Update last login timestamp and clear any lockout state.
  await db
    .update(schema.users)
    .set({ lastLoginAt: new Date(), ...lockoutResetState() })
    .where(eq(schema.users.id, user.id))

  // Log successful login
  await db.insert(schema.auditLogs).values({
    userId: user.id,
    action: 'login',
    entityType: 'user',
    entityId: user.id,
    changes: { email, success: true },
    ipAddress: clientIP,
    userAgent: getHeader(event, 'user-agent') || null
  })

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      modules: resolveUserModules(user.role, user.modules ?? null)
    },
    token,
    expiresAt: timing.expiresAt,
    session: timing
  }
}
