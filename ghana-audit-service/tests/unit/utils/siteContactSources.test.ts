import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { HEAD_OFFICE_CONTACT_DEFAULTS, splitLines } from '~/utils/officeContact'

/**
 * The organisation's phone numbers, addresses and working hours are the head
 * office's, entered at /admin/offices and read through useSiteContact(). A
 * page that writes one out keeps showing it after an admin changes it, so
 * nothing the public site is built from may — the only copy in the code is
 * the built-in fallback, HEAD_OFFICE_CONTACT_DEFAULTS in utils/officeContact.ts.
 */
const root = resolve(process.cwd())

/** Where a visitor-facing detail could be written. The admin panel is not public. */
const PUBLIC_SOURCE_DIRS = ['pages', 'components', 'composables', 'layouts', 'plugins']
const PUBLIC_SOURCE_FILES = ['app.vue', 'error.vue']

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === 'admin' ? [] : sourceFiles(path)
    return /\.(vue|ts)$/.test(name) ? [path] : []
  })
}

const sources = [
  ...PUBLIC_SOURCE_DIRS.flatMap((dir) => sourceFiles(join(root, dir))),
  ...PUBLIC_SOURCE_FILES.map((file) => join(root, file))
].map((path) => ({ file: relative(root, path), source: readFileSync(path, 'utf8') }))

const literal = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')

/** What may not be written into a page, and what it would be. */
const HARD_CODED: { what: string; pattern: RegExp }[] = [
  // The built-in details themselves, in any of the forms they were typed in
  // ("+233 (302) 664929", "tel:+233302664929", "+233-302-664929", "664928/9").
  ...HEAD_OFFICE_CONTACT_DEFAULTS.phones.map((phone) => ({
    what: `the phone number ${phone}`,
    pattern: literal(phone.replace(/\D/g, '').slice(-6))
  })),
  // "Accra, Ghana" alone is not the address; the lines that say where are.
  ...[
    ...splitLines(HEAD_OFFICE_CONTACT_DEFAULTS.address),
    ...splitLines(HEAD_OFFICE_CONTACT_DEFAULTS.postalAddress)
  ]
    .filter((line) => /\d/.test(line) || !/^Accra\b/i.test(line))
    .map((line) => ({ what: `the address line "${line}"`, pattern: literal(line) })),
  {
    what: `the digital address ${HEAD_OFFICE_CONTACT_DEFAULTS.digitalAddress}`,
    pattern: literal(HEAD_OFFICE_CONTACT_DEFAULTS.digitalAddress)
  },
  // …and anything else of the same kind.
  { what: 'a phone number', pattern: /\+233[\s\-(]*\d/ },
  { what: 'a phone link', pattern: /tel:\+?\d/ },
  { what: 'a postal address', pattern: /P\.?\s?O\.?\s?Box\s+\w/i },
  { what: 'a digital (GhanaPost GPS) address', pattern: /\b[A-Z]{2}-\d{3,4}-\d{4}\b/ },
  { what: 'a street address', pattern: /Starlets|Old Race Course|Ministries Block/i },
  { what: 'opening hours', pattern: /\b\d{1,2}:\d{2}\s?[AP]M\b/i }
]

describe('the organisation’s contact details', () => {
  it('are looked for in the pages, components and composables', () => {
    const files = sources.map((s) => s.file)
    expect(files.length).toBeGreaterThan(100)
    expect(files).toEqual(
      expect.arrayContaining([
        'components/common/AppHeader.vue',
        'components/common/MobileMenu.vue',
        'composables/useSchemaOrg.ts',
        'pages/contact.vue',
        'pages/terms.vue',
        'error.vue'
      ])
    )
    expect(files.some((file) => file.includes('admin/'))).toBe(false)
  })

  it('would be found in the forms they used to be written in', () => {
    const found = (text: string) => HARD_CODED.filter(({ pattern }) => pattern.test(text))
    for (const text of [
      '<a href="tel:+233302664929">+233 (302) 664929</a>',
      "telephone: '+233-302-664929'",
      'Phone: +233 (302) 664928/9',
      'Address: No. 12 Starlets 91 Road, Opposite African Union, Accra',
      'P.O. Box M96, Ministries Accra, Ghana',
      'streetAddress: "Ministries Block \'O\', 1 Old Race Course Drive"',
      'Digital Address: GA-110-8787',
      'open Monday through Friday from 8:00 AM to 5:00 PM'
    ]) {
      expect(found(text), text).not.toEqual([])
    }
    // Ordinary copy is not mistaken for one.
    for (const text of [
      'Accra, Ghana',
      'a two-day workshop in Accra',
      'Published 12:30 on 4 March',
      "phone.href.replace(/^tel:/, '')"
    ]) {
      expect(found(text), text).toEqual([])
    }
  })

  it.each(sources)('$file writes none of them out', ({ source }) => {
    const written = HARD_CODED.filter(({ pattern }) => pattern.test(source)).map(({ what }) => what)
    expect(written).toEqual([])
  })

  it('are read from the head office where they used to be written out', () => {
    const readers = sources
      .filter(({ source }) => /useSiteContact\(/.test(source))
      .map(({ file }) => file)
    expect(readers).toEqual(
      expect.arrayContaining([
        'components/common/AppFooter.vue',
        'components/common/AppHeader.vue',
        'components/common/MobileMenu.vue',
        'components/contact/SiteContactList.vue',
        'composables/useSchemaOrg.ts',
        'error.vue',
        'pages/careers/tenders.vue',
        'pages/citizenseye/privacy.vue',
        'pages/contact.vue'
      ])
    )
    // The legal pages show them through the shared list.
    for (const page of ['pages/accessibility.vue', 'pages/privacy-policy.vue', 'pages/terms.vue']) {
      expect(sources.find((s) => s.file === page)?.source).toContain('<ContactSiteContactList />')
    }
  })
})
