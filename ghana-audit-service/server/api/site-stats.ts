import type { SiteStat } from '~/types'
import { asc } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import { transformSiteStats } from '../utils/transformSiteStats'

export default defineEventHandler(async (): Promise<SiteStat[]> => {
  const db = getDatabase()

  // Every row, not only the active ones: a linked figure takes its value from
  // another row, which may itself be hidden. transformSiteStats drops the
  // hidden ones from the response.
  const stats = await db
    .select()
    .from(schema.siteStats)
    .orderBy(asc(schema.siteStats.section), asc(schema.siteStats.displayOrder))

  return transformSiteStats(stats)
})
