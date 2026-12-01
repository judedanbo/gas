import { describe, it, expect } from 'vitest'
import { parseVisitorSearch } from '../../../../server/utils/analytics/visitorSearch'

describe('analytics/visitorSearch', () => {
  it('matches a whole IPv4 or IPv6 address exactly', () => {
    expect(parseVisitorSearch('41.66.1.4')).toEqual({ type: 'ip', value: '41.66.1.4' })
    expect(parseVisitorSearch('  2001:db8::1 ')).toEqual({ type: 'ip', value: '2001:db8::1' })
  })

  it('matches a whole 64-character hash exactly, in lower case', () => {
    const hash = 'AB'.repeat(32)
    expect(parseVisitorSearch(hash)).toEqual({ type: 'hash', value: hash.toLowerCase() })
  })

  it('treats anything else as a partial match', () => {
    expect(parseVisitorSearch('41.66.')).toEqual({ type: 'partial', pattern: '%41.66.%' })
    expect(parseVisitorSearch('abc123')).toEqual({ type: 'partial', pattern: '%abc123%' })
    // One character short of a hash.
    expect(parseVisitorSearch('a'.repeat(63))?.type).toBe('partial')
  })

  it('escapes LIKE wildcards so they match themselves', () => {
    expect(parseVisitorSearch('a_b%c\\d')).toEqual({ type: 'partial', pattern: '%a\\_b\\%c\\\\d%' })
  })

  it('caps a partial search at 64 characters', () => {
    const result = parseVisitorSearch('z'.repeat(100))
    expect(result).toEqual({ type: 'partial', pattern: `%${'z'.repeat(64)}%` })
  })

  it('ignores an empty or missing search', () => {
    expect(parseVisitorSearch('')).toBeNull()
    expect(parseVisitorSearch('   ')).toBeNull()
    expect(parseVisitorSearch(undefined)).toBeNull()
    expect(parseVisitorSearch(['1.2.3.4'])).toBeNull()
  })
})
