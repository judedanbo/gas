/**
 * Move the serving Auditor-General to the Past Auditors-General list when they
 * leave office. See moveServingAuditorGeneralToPast() for what changes; the
 * admin then enters the successor's details at /admin/auditor-general and
 * switches the record back on.
 */
import { requirePermission } from '../../../utils/adminHelpers'
import { logAuditAction, sanitizeForAudit } from '../../../utils/auditLogger'
import { auditorGeneralHandoverSchema, validateBody } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import { findPastAuditorGeneral } from '../../../utils/pastAuditorsGeneral'
import {
  fetchServingAuditorGeneral,
  moveServingAuditorGeneralToPast,
  NoServingAuditorGeneralError
} from '../../../utils/servingAuditorGeneral'

function noServingAuditorGeneral() {
  return createError({
    statusCode: 409,
    statusMessage: 'Conflict',
    message:
      'There is no serving Auditor-General to move: the record is switched off. ' +
      'Add the entry under Past Auditors-General instead.'
  })
}

export default defineEventHandler(async (event) => {
  // It adds a past entry and edits the serving record, so it needs both.
  requirePermission(event, 'create')
  requirePermission(event, 'update')

  const input = validateBody(auditorGeneralHandoverSchema, await readBody(event))

  const serving = await fetchServingAuditorGeneral()
  if (!serving) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'Auditor-General record not found — run npm run db:seed:auditor-general'
    })
  }
  if (!serving.isActive || !serving.translations.en) throw noServingAuditorGeneral()

  let outcome
  try {
    outcome = await moveServingAuditorGeneralToPast(serving, input)
  } catch (error) {
    if (error instanceof NoServingAuditorGeneralError) throw noServingAuditorGeneral()
    throw safeError('admin:auditor-general', error)
  }

  const pastAuditorGeneral = await findPastAuditorGeneral(outcome.pastAuditorGeneralId)

  await logAuditAction(event, 'create', 'past_auditor_general', outcome.pastAuditorGeneralId, {
    after: sanitizeForAudit(pastAuditorGeneral as unknown as Record<string, unknown>),
    movedFrom: 'auditor_general_message'
  })
  await logAuditAction(event, 'update', 'auditor_general_message', serving.id, {
    before: { isActive: true, tenureStart: serving.tenureStart },
    after: { isActive: false, tenureStart: null },
    movedToPastAuditorGeneralId: outcome.pastAuditorGeneralId
  })
  for (const profileId of outcome.hiddenProfileIds) {
    await logAuditAction(event, 'update', 'management_team', profileId, {
      before: { isActive: true },
      after: { isActive: false },
      movedToPastAuditorGeneralId: outcome.pastAuditorGeneralId
    })
  }

  return {
    pastAuditorGeneral,
    managementProfilesHidden: outcome.hiddenProfileIds.length
  }
})
