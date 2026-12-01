/**
 * Seed script for site statistics (the figures edited at /admin/site-stats)
 * Run with: npx tsx server/database/seeds/site-stats.ts
 *
 * Adds whichever of the fixed figures (DEFAULT_SITE_STATS in utils/siteStats.ts)
 * the database does not have yet and leaves the rest alone, so it is safe to
 * run at any time. Migration 0018 already does the same, so on a migrated
 * database this normally finds nothing to add.
 *
 * Use --force to throw away every figure, admin edits included, and start again
 * from the built-in values:
 *   npx tsx server/database/seeds/site-stats.ts --force
 */

import 'dotenv/config'
import mysql from 'mysql2/promise'
import type { ResultSetHeader } from 'mysql2/promise'
import { insertMissingSiteStatsStatements } from './data/site-stats'
import { logError } from '../../utils/logger'

const force = process.argv.includes('--force')

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ghana_audit_service'
}

async function seed() {
  console.log('Connecting to database...')

  const connection = await mysql.createConnection(dbConfig)

  try {
    if (force) {
      const [cleared] = await connection.query<ResultSetHeader>('DELETE FROM `site_stats`')
      console.log(`Cleared ${cleared.affectedRows} existing site stats (--force).`)
    }

    console.log('Seeding site statistics...')

    const statements = insertMissingSiteStatsStatements()
    let created = 0
    for (const statement of statements) {
      const [result] = await connection.query<ResultSetHeader>(statement)
      created += result.affectedRows
    }

    console.log('\nSeed completed successfully!')
    console.log(`  - ${created} site stats added`)
    console.log(`  - ${statements.length - created} already present, left as they are`)
  } catch (error) {
    logError('seed:site-stats', error)
    throw error
  } finally {
    await connection.end()
    console.log('Database connection closed.')
  }
}

seed().catch((error) => {
  logError('seed:site-stats', error)
  process.exit(1)
})
