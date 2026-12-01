import { describe, it, expect } from 'vitest'
import {
  HEAD_OFFICE_CONTACT_DEFAULTS,
  OFFICE_CONTACT_LIMITS,
  cleanEntries,
  defaultSiteContact,
  joinLines,
  phoneHref,
  phoneProblem,
  splitLines,
  toSiteContact
} from '~/utils/officeContact'

describe('splitLines / joinLines', () => {
  it('gives the non-empty lines, trimmed', () => {
    expect(
      splitLines('No. 12 Starlets 91 Road\r\n  Opposite African Union \n\nAccra, Ghana\n')
    ).toEqual(['No. 12 Starlets 91 Road', 'Opposite African Union', 'Accra, Ghana'])
  })

  it('treats nothing as no lines', () => {
    expect(splitLines(null)).toEqual([])
    expect(splitLines(undefined)).toEqual([])
    expect(splitLines('  \n ')).toEqual([])
  })

  it('puts multi-line text on one line', () => {
    expect(joinLines('P.O. Box MB 96\nAccra, Ghana')).toBe('P.O. Box MB 96, Accra, Ghana')
    expect(joinLines('Bechem, Ahafo Region')).toBe('Bechem, Ahafo Region')
    expect(joinLines(null)).toBe('')
  })
})

describe('cleanEntries', () => {
  it('trims, drops blanks and repeats, and keeps the order', () => {
    expect(
      cleanEntries([' +233 (302) 664929 ', '', '+233 (302) 664928', '+233 (302) 664929'])
    ).toEqual(['+233 (302) 664929', '+233 (302) 664928'])
    expect(cleanEntries(['Info@audit.gov.gh', 'info@audit.gov.gh'])).toEqual(['Info@audit.gov.gh'])
  })

  it('ignores anything that is not a list of strings', () => {
    expect(cleanEntries(null)).toEqual([])
    expect(cleanEntries(undefined)).toEqual([])
    expect(cleanEntries([null, 5, 'a'])).toEqual(['a'])
    expect(cleanEntries('0302664929' as unknown as string[])).toEqual([])
  })
})

describe('phoneHref', () => {
  it('keeps the digits and a leading plus', () => {
    expect(phoneHref('+233 (302) 664929')).toBe('tel:+233302664929')
    expect(phoneHref('0277 435 555')).toBe('tel:0277435555')
    expect(phoneHref(' +233-302-664928 ')).toBe('tel:+233302664928')
  })
})

describe('phoneProblem', () => {
  it('accepts numbers as people write them', () => {
    for (const phone of ['+233 (302) 664929', '0277435555', '0302-664 928', '030 2664929/8']) {
      expect(phoneProblem(phone)).toBeNull()
    }
  })

  it('rejects text, too few digits and overlong entries', () => {
    expect(phoneProblem('call the front desk')).toMatch(/phone number/)
    expect(phoneProblem('+ ()')).toMatch(/phone number/)
    expect(phoneProblem('1'.repeat(OFFICE_CONTACT_LIMITS.phone + 1))).toMatch(/at most/)
  })
})

describe('toSiteContact', () => {
  it('turns stored details into what the pages render', () => {
    expect(
      toSiteContact({
        phones: ['+233 (302) 664929', ' 0277 435 555 '],
        emails: ['info@audit.gov.gh'],
        digitalAddress: ' GA-110-8787 ',
        address: 'No. 12 Starlets 91 Road\nAccra, Ghana',
        postalAddress: 'P.O. Box MB 96',
        workingHours: 'Monday - Friday: 8:00 AM - 5:00 PM\nSaturday: 9:00 AM - 1:00 PM',
        workingHoursNote: ' Closed on public holidays '
      })
    ).toEqual({
      phones: [
        { display: '+233 (302) 664929', href: 'tel:+233302664929' },
        { display: '0277 435 555', href: 'tel:0277435555' }
      ],
      emails: [{ display: 'info@audit.gov.gh', href: 'mailto:info@audit.gov.gh' }],
      addressLines: ['No. 12 Starlets 91 Road', 'Accra, Ghana'],
      digitalAddress: 'GA-110-8787',
      postalLines: ['P.O. Box MB 96'],
      workingHours: ['Monday - Friday: 8:00 AM - 5:00 PM', 'Saturday: 9:00 AM - 1:00 PM'],
      workingHoursNote: 'Closed on public holidays'
    })
  })

  it('leaves out what an office has not been given', () => {
    expect(
      toSiteContact({
        phones: [],
        emails: [],
        digitalAddress: '',
        address: '',
        postalAddress: '',
        workingHours: '',
        workingHoursNote: ''
      })
    ).toEqual({
      phones: [],
      emails: [],
      addressLines: [],
      digitalAddress: '',
      postalLines: [],
      workingHours: [],
      workingHoursNote: ''
    })
  })
})

describe('built-in contact details', () => {
  // What the "Get In Touch" section of /contact showed while it was hard-coded.
  it('are the details the contact page used to hard-code', () => {
    expect(defaultSiteContact()).toEqual({
      phones: [
        { display: '+233 (302) 664929', href: 'tel:+233302664929' },
        { display: '+233 (302) 664928', href: 'tel:+233302664928' }
      ],
      emails: [{ display: 'info@audit.gov.gh', href: 'mailto:info@audit.gov.gh' }],
      addressLines: ['No. 12 Starlets 91 Road', 'Opposite African Union', 'Accra, Ghana'],
      digitalAddress: 'GA-110-8787',
      postalLines: ['P.O. Box MB 96', 'Accra, Ghana'],
      workingHours: ['Monday - Friday: 8:00 AM - 5:00 PM'],
      workingHoursNote: 'Closed on weekends and public holidays'
    })
  })

  it('fit the limits of the admin form', () => {
    const d = HEAD_OFFICE_CONTACT_DEFAULTS
    expect(d.phones.every((phone) => phoneProblem(phone) === null)).toBe(true)
    expect(d.digitalAddress.length).toBeLessThanOrEqual(OFFICE_CONTACT_LIMITS.digitalAddress)
    expect(d.workingHoursNote.length).toBeLessThanOrEqual(OFFICE_CONTACT_LIMITS.workingHoursNote)
  })
})
