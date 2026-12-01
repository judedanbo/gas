/**
 * The data half of migration 0018: gives every office its phone and email
 * lists, makes sure a head office exists, and writes the contact details the
 * site used to hard-code (HEAD_OFFICE_CONTACT_DEFAULTS) into it.
 *
 * Generated from the same constant the public fallback and the office seed
 * use, and checked against the migration file by a unit test, so the three
 * cannot drift apart.
 */
import {
  HEAD_OFFICE_CONTACT_DEFAULTS,
  HEAD_OFFICE_TYPE_SLUG,
  splitLines
} from '../../../../utils/officeContact'

const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`

/** Multi-line text as SQL that does not depend on backslash escapes. */
function lines(text: string): string {
  const parts = splitLines(text).map(quote)
  return parts.length === 1 ? parts[0] : `CONCAT_WS(CHAR(10 USING utf8mb4), ${parts.join(', ')})`
}

const jsonArray = (values: string[]) => `JSON_ARRAY(${values.map(quote).join(', ')})`

/**
 * The office the public site reads: the first live office of type
 * "head-office" by display order, then id (as findHeadOffice() does at run
 * time). Wrapped in a derived table so it can sit inside an UPDATE of the
 * same table.
 */
const HEAD_OFFICE =
  '(SELECT `o`.`id` FROM `offices` `o` INNER JOIN `office_types` `t` ON `t`.`id` = `o`.`type_id` ' +
  `WHERE \`t\`.\`slug\` = ${quote(HEAD_OFFICE_TYPE_SLUG)} AND \`o\`.\`deleted_at\` IS NULL ` +
  'ORDER BY `o`.`display_order`, `o`.`id` LIMIT 1) AS `_head`'

export function headOfficeContactSql(): string {
  const d = HEAD_OFFICE_CONTACT_DEFAULTS
  const type = quote(HEAD_OFFICE_TYPE_SLUG)
  const text = [lines(d.address), lines(d.postalAddress), lines(d.workingHours)]
  const note = quote(d.workingHoursNote)

  return [
    // Every office: the lists start as the one phone / email it already has.
    "UPDATE `offices` SET `phones` = JSON_ARRAY(TRIM(`phone`)) WHERE `phones` IS NULL AND TRIM(COALESCE(`phone`, '')) <> '';",
    "UPDATE `offices` SET `emails` = JSON_ARRAY(TRIM(`email`)) WHERE `emails` IS NULL AND TRIM(COALESCE(`email`, '')) <> '';",

    // A database that never had the office seed: add the type and the office.
    `INSERT INTO \`office_types\` (\`slug\`, \`name\`, \`display_order\`) SELECT ${type}, 'Head Office', 0 FROM (SELECT 1 AS \`n\`) AS \`_stub\` WHERE NOT EXISTS (SELECT 1 FROM \`office_types\` WHERE \`slug\` = ${type});`,
    `INSERT INTO \`offices\` (\`slug\`, \`type_id\`, \`region\`, \`display_order\`) SELECT ${type}, \`t\`.\`id\`, 'Greater Accra', 0 FROM \`office_types\` \`t\` WHERE \`t\`.\`slug\` = ${type} AND NOT EXISTS (SELECT 1 FROM \`offices\` \`o\` WHERE \`o\`.\`type_id\` = \`t\`.\`id\` AND \`o\`.\`deleted_at\` IS NULL) AND NOT EXISTS (SELECT 1 FROM \`offices\` \`s\` WHERE \`s\`.\`slug\` = ${type});`,

    // The head office: the details from the "Get In Touch" section.
    `UPDATE \`offices\` SET \`phones\` = ${jsonArray(d.phones)}, \`phone\` = ${quote(d.phones[0])}, \`emails\` = ${jsonArray(d.emails)}, \`email\` = ${quote(d.emails[0])}, \`digital_address\` = ${quote(d.digitalAddress)} WHERE \`id\` = (SELECT \`id\` FROM ${HEAD_OFFICE});`,
    `UPDATE \`office_translations\` SET \`address\` = ${text[0]}, \`postal_address\` = ${text[1]}, \`working_hours\` = ${text[2]}, \`working_hours_note\` = ${note} WHERE \`locale\` = 'en' AND \`office_id\` = (SELECT \`id\` FROM ${HEAD_OFFICE});`,
    `INSERT INTO \`office_translations\` (\`office_id\`, \`locale\`, \`name\`, \`address\`, \`postal_address\`, \`working_hours\`, \`working_hours_note\`) SELECT \`_head\`.\`id\`, 'en', 'Head Office', ${text.join(', ')}, ${note} FROM ${HEAD_OFFICE} WHERE NOT EXISTS (SELECT 1 FROM \`office_translations\` \`x\` WHERE \`x\`.\`office_id\` = \`_head\`.\`id\` AND \`x\`.\`locale\` = 'en');`
  ].join('--> statement-breakpoint\n')
}
