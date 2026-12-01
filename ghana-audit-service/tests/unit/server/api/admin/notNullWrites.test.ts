import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, it, expect } from 'vitest'
import { getTableConfig, MySqlTable } from 'drizzle-orm/mysql-core'
import * as schema from '~/server/database/schema'

// Admin create/update routes write their rows with raw SQL and turn a field
// left blank in the form into NULL (`value || null`). Bound to a NOT NULL
// column that is a MySQL error and the admin gets a 500 — creating an event
// with no description did exactly that. Such columns take '' instead
// (`value ?? ''`). This reads every raw INSERT/UPDATE under server/api/admin,
// pairs each column with the value bound to it, and fails on a NULL bound to
// a NOT NULL column.

const ROOT = join(__dirname, '../../../../..')
const ADMIN_API = join(ROOT, 'server/api/admin')

/** NOT NULL columns per table, from the Drizzle schema. */
function notNullColumns(): Map<string, Set<string>> {
  const tables = new Map<string, Set<string>>()
  for (const value of Object.values(schema)) {
    if (!(value instanceof MySqlTable)) continue
    const config = getTableConfig(value)
    tables.set(config.name, new Set(config.columns.filter((c) => c.notNull).map((c) => c.name)))
  }
  return tables
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return path.endsWith('.ts') ? [path] : []
  })
}

/** Split on commas outside brackets, parentheses, braces and strings. */
function splitTopLevel(list: string): string[] {
  const parts: string[] = []
  let depth = 0
  let quote: string | null = null
  let current = ''
  for (const char of list) {
    if (quote) {
      if (char === quote) quote = null
    } else if (char === "'" || char === '"' || char === '`') {
      quote = char
    } else if ('([{'.includes(char)) {
      depth++
    } else if (')]}'.includes(char)) {
      depth--
    } else if (char === ',' && depth === 0) {
      parts.push(current.trim())
      current = ''
      continue
    }
    current += char
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

interface Write {
  file: string
  table: string
  /** column → bound expression */
  bindings: Array<[string, string]>
}

/** Raw `execute(`INSERT …`, [ … ])` / `execute(`UPDATE …`, [ … ])` calls. */
function rawWrites(): { writes: Write[]; unparsed: string[] } {
  const writes: Write[] = []
  const unparsed: string[] = []
  const call = /\.execute\(\s*`([^`]*)`\s*,\s*\[([\s\S]*?)\]\s*\)/g
  for (const path of sourceFiles(ADMIN_API)) {
    const file = relative(ROOT, path)
    const source = readFileSync(path, 'utf8')
    for (const [, sql, params] of source.matchAll(call)) {
      const statement = sql.replace(/\s+/g, ' ').trim()
      const values = splitTopLevel(params)
      const insert = statement.match(/^INSERT INTO `?(\w+)`? \(([^)]*)\) VALUES \(([^)]*)\)/i)
      const update = statement.match(/^UPDATE `?(\w+)`? SET (.*?) WHERE /i)
      if (insert) {
        const columns = insert[2].split(',').map((c) => c.trim().replace(/`/g, ''))
        const slots = insert[3].split(',').map((s) => s.trim())
        if (slots.some((s) => s !== '?') || slots.length !== values.length) {
          unparsed.push(`${file}: ${statement}`)
          continue
        }
        writes.push({
          file,
          table: insert[1],
          bindings: columns.map((c, i) => [c, values[i]] as [string, string])
        })
      } else if (update) {
        const sets = update[2].split(',').map((s) => s.trim())
        const bound = sets.filter((s) => /^`?\w+`? = \?$/.test(s))
        if (bound.length > values.length) {
          unparsed.push(`${file}: ${statement}`)
          continue
        }
        writes.push({
          file,
          table: update[1],
          bindings: bound.map(
            (s, i) => [s.split(' ')[0].replace(/`/g, ''), values[i]] as [string, string]
          )
        })
      }
    }
  }
  return { writes, unparsed }
}

/** An expression that can evaluate to NULL for a value the form may leave blank. */
function canBeNull(expression: string): boolean {
  return expression === 'null' || /(\|\||\?\?)\s*null$/.test(expression)
}

describe('admin raw SQL writes', () => {
  const tables = notNullColumns()
  const { writes, unparsed } = rawWrites()

  it('finds and understands the raw writes it checks', () => {
    // Guards the guard: a parser that silently matched nothing would pass.
    expect(unparsed).toEqual([])
    const written = new Set(writes.map((w) => w.table))
    for (const table of ['event_translations', 'vacancy_translations', 'tender_translations']) {
      expect(written).toContain(table)
    }
    for (const write of writes) expect(tables.has(write.table), write.table).toBe(true)
  })

  it('never binds a NULL-able value to a NOT NULL column', () => {
    const problems = writes.flatMap(({ file, table, bindings }) =>
      bindings
        .filter(([column, value]) => tables.get(table)?.has(column) && canBeNull(value))
        .map(([column, value]) => `${file}: ${table}.${column} ← ${value}`)
    )
    expect(problems).toEqual([])
  })
})
