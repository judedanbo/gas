/**
 * The "Entities Audited" lists the Departmental Profile page used to hard-code,
 * by department slug, before they became admin data (/admin/departments).
 *
 * The data half of migration 0021 is generated from them, so a database that
 * already has these departments keeps showing the same lists; the department
 * seed uses them for a fresh one. A unit test checks the migration file
 * against this one, so the two cannot drift apart.
 *
 * The lists follow the Strategic Plan 2026-2030 (section 7, "The Six
 * Pillars"), which has a Local Government and an Educational Institutions
 * Audit Department where the two EIDA zones were: both sets are here, so
 * whichever of them a database has gets its list.
 *
 * Self-contained on purpose: the migrator image ships `seeds/` but not the
 * rest of the app (see the Dockerfile).
 */
export const DEPARTMENT_AUDITED_ENTITIES: Readonly<Record<string, readonly string[]>> = {
  'central-government-audit': ['Ministries', 'Departments', 'Agencies', 'Ghana Missions Abroad'],
  'commercial-audit': [
    'Statutory Boards',
    'Public Corporations',
    'State Enterprises',
    'Petroleum Revenue'
  ],
  'local-government-audit': [
    'Metropolitan Assemblies',
    'Municipal Assemblies',
    'District Assemblies',
    'Traditional Councils'
  ],
  'educational-institutions-audit': [
    'Pre-Tertiary Institutions',
    'Colleges of Education',
    'Public Universities',
    'Technical Universities'
  ],
  'eida-southern-zone': [
    'Pre-Tertiary Institutions',
    'Tertiary Institutions',
    'MMDAs (Southern Zone)',
    'Traditional Councils'
  ],
  'eida-northern-zone': [
    'Pre-Tertiary Institutions',
    'Tertiary Institutions',
    'MMDAs (Northern Zone)',
    'Traditional Councils'
  ],
  'performance-special-audit': [
    'Government Programmes',
    'Infrastructure Projects',
    'Information Systems',
    'Environmental Management'
  ]
}

/**
 * The slugs that found a list on the old page: each one as it is and with
 * "-department" on the end.
 */
function slugsFor(slug: string): string[] {
  return [slug, `${slug}-department`]
}

/** The list the old page showed for a department with this slug, if any. */
export function auditedEntitiesForSlug(slug: string): readonly string[] {
  return (
    DEPARTMENT_AUDITED_ENTITIES[slug] ??
    DEPARTMENT_AUDITED_ENTITIES[slug.replace(/-department$/, '')] ??
    []
  )
}

const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`

/**
 * Copies each list into the departments with its slug, in English (Akan is
 * entered in the admin). Only for a department that is not deleted and has no
 * audited entities yet, so entities entered in the admin are left alone and
 * the statements change nothing when run again. Two statements per list: the
 * entity rows, then their English names for the rows that have none yet.
 */
export function departmentAuditedEntitiesSql(): string {
  const statements: string[] = []

  for (const [slug, names] of Object.entries(DEPARTMENT_AUDITED_ENTITIES)) {
    const slugs = slugsFor(slug).map(quote).join(', ')
    const positions = names
      .map((_, index) => (index === 0 ? 'SELECT 0 AS `display_order`' : `SELECT ${index}`))
      .join(' UNION ALL ')

    statements.push(
      'INSERT INTO `department_audited_entities` (`department_id`, `display_order`) ' +
        `SELECT d.\`id\`, n.\`display_order\` FROM \`departments\` d JOIN (${positions}) n ` +
        `WHERE d.\`slug\` IN (${slugs}) AND d.\`deleted_at\` IS NULL ` +
        'AND NOT EXISTS (SELECT 1 FROM `department_audited_entities` e WHERE e.`department_id` = d.`id`);',
      'INSERT INTO `department_audited_entity_translations` (`entity_id`, `locale`, `name`) ' +
        `SELECT e.\`id\`, 'en', ELT(e.\`display_order\` + 1, ${names.map(quote).join(', ')}) ` +
        'FROM `department_audited_entities` e JOIN `departments` d ON d.`id` = e.`department_id` ' +
        `WHERE d.\`slug\` IN (${slugs}) AND e.\`display_order\` BETWEEN 0 AND ${names.length - 1} ` +
        'AND NOT EXISTS (SELECT 1 FROM `department_audited_entity_translations` t WHERE t.`entity_id` = e.`id`);'
    )
  }

  return statements.join('--> statement-breakpoint\n')
}
