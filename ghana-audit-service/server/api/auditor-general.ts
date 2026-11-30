import type { AuditorGeneralMessage } from '~/types'
import { fetchServingAuditorGeneral } from '../utils/servingAuditorGeneral'
import { transformAuditorGeneralMessage } from '../utils/transformAuditorGeneral'
import { getLocaleFromRequest } from '../utils/locale'

export default defineEventHandler(async (event): Promise<AuditorGeneralMessage | null> => {
  const locale = getLocaleFromRequest(event)

  const serving = await fetchServingAuditorGeneral()
  if (!serving) return null

  return transformAuditorGeneralMessage(serving, locale)
})
