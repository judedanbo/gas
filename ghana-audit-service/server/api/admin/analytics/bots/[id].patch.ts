import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { requirePermission, getCurrentUser } from '../../../../utils/adminHelpers'
import { logAuditAction } from '../../../../utils/auditLogger'
import { classificationForScore } from '../../../../utils/analytics/score'
import { getDatabase, schema } from '../../../../database'

const PATCH_SCHEMA = z.object({
  classification: z.enum([
    'clean',
    'crawler',
    'suspicious',
    'abusive',
    'safe-allowlist',
    'automatic'
  ]),
  notes: z.string().trim().max(1000).optional().nullable()
})

/**
 * Set a bot signature's classification by hand (mark safe, force abusive,
 * etc.) with an optional note, or hand it back to the detector.
 *
 * A decision records decided_by + decided_at, and the detector then leaves
 * the row's classification alone. `classification: 'automatic'` undoes that:
 * it clears the decision and its note and reclassifies the row from its
 * current score at once (rather than waiting for the detector, which only
 * revisits visitors active in the last 24 hours).
 *
 * Requires 'update' permission (editor+). Reads any active role.
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'update')
  const user = getCurrentUser(event)

  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isFinite(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid signature id' })
  }

  const body = await readBody(event)
  const parsed = PATCH_SCHEMA.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error',
      data: parsed.error.flatten()
    })
  }

  const db = getDatabase()
  const [existing] = await db
    .select({
      id: schema.botSignatures.id,
      score: schema.botSignatures.score,
      classification: schema.botSignatures.classification,
      notes: schema.botSignatures.notes,
      decidedBy: schema.botSignatures.decidedBy
    })
    .from(schema.botSignatures)
    .where(eq(schema.botSignatures.id, id))
    .limit(1)
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Signature not found' })
  }

  const automatic = parsed.data.classification === 'automatic'
  const after = automatic
    ? {
        classification: classificationForScore(existing.score),
        notes: null,
        decidedBy: null,
        decidedAt: null
      }
    : {
        classification: parsed.data.classification,
        notes: parsed.data.notes || null,
        decidedBy: user.id,
        decidedAt: new Date()
      }

  await db.update(schema.botSignatures).set(after).where(eq(schema.botSignatures.id, id))

  await logAuditAction(event, 'update', 'bot_signature', id, {
    before: {
      classification: existing.classification,
      notes: existing.notes,
      decidedBy: existing.decidedBy
    },
    after: {
      classification: after.classification,
      notes: after.notes,
      decidedBy: after.decidedBy,
      ...(automatic ? { returnedToAutomatic: true } : {})
    }
  })

  return { ok: true, classification: after.classification }
})
