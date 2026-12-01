/**
 * Contact details of an office, as entered at /admin/offices: any number of
 * phone numbers and email addresses, a physical and a postal address, a
 * digital (GhanaPost GPS) address and working hours.
 *
 * The office of type "Head Office" supplies the "Get In Touch" section of
 * /contact and the contact block in the footer (see useSiteContact()). Shared
 * by the admin form, the server-side validation, the transforms and the
 * public pages so they all agree on limits and on how the text is split up.
 */

import type { Coordinates } from './officeLocation'

/** Slug of the office type whose first office is the public contact. */
export const HEAD_OFFICE_TYPE_SLUG = 'head-office'

export const OFFICE_CONTACT_LIMITS = {
  /** Phone numbers per office, and email addresses per office. */
  entries: 10,
  phone: 50,
  email: 255,
  digitalAddress: 50,
  /** Physical address, postal address and working hours (multi-line text). */
  text: 1000,
  workingHoursNote: 255
} as const

/** A phone number as shown, and the `tel:` link that dials it. */
export interface ContactPhone {
  display: string
  href: string
}

/** An email address as shown, and its `mailto:` link. */
export interface ContactEmail {
  display: string
  href: string
}

/** What the public site shows as the organisation's contact details. */
export interface SiteContact {
  phones: ContactPhone[]
  emails: ContactEmail[]
  /** Physical address, one entry per line. */
  addressLines: string[]
  digitalAddress: string
  /** Postal address, one entry per line. */
  postalLines: string[]
  /** Working hours, one entry per line. */
  workingHours: string[]
  /** Shown under the hours in smaller text, e.g. when the office is closed. */
  workingHoursNote: string
  /**
   * Where the office is, for the "View on map" link; absent when it has no
   * complete location (and in the built-in details).
   */
  coordinates?: Coordinates
}

/**
 * GET /api/site-contact. `contact` is null when there is no head office to
 * take the details from.
 */
export interface SiteContactResponse {
  contact: SiteContact | null
}

/** An office's contact details as stored (multi-line text, plain strings). */
export interface OfficeContactText {
  phones: string[]
  emails: string[]
  digitalAddress: string
  address: string
  postalAddress: string
  workingHours: string
  workingHoursNote: string
}

/**
 * The head office's details as they stood when they were hard-coded in the
 * site. Migration 0020 writes exactly these into the head office (a test
 * keeps the two in step) and the office seed uses them; the public site only
 * falls back to them when no head office can be read at all, so a database
 * outage or a deleted office never leaves the contact page empty.
 */
export const HEAD_OFFICE_CONTACT_DEFAULTS: OfficeContactText = {
  phones: ['+233 (302) 664929', '+233 (302) 664928'],
  emails: ['info@audit.gov.gh'],
  digitalAddress: 'GA-110-8787',
  address: 'No. 12 Starlets 91 Road\nOpposite African Union\nAccra, Ghana',
  postalAddress: 'P.O. Box MB 96\nAccra, Ghana',
  workingHours: 'Monday - Friday: 8:00 AM - 5:00 PM',
  workingHoursNote: 'Closed on weekends and public holidays'
}

/** Multi-line text as its non-empty, trimmed lines. */
export function splitLines(text: string | null | undefined): string[] {
  if (!text) return []
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

/** Multi-line text on one line ("No. 12 Starlets 91 Road, Opposite …"). */
export function joinLines(text: string | null | undefined): string {
  return splitLines(text).join(', ')
}

/** Trimmed, non-empty entries with repeats removed (first occurrence wins). */
export function cleanEntries(values: readonly unknown[] | null | undefined): string[] {
  if (!Array.isArray(values)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    if (typeof value !== 'string') continue
    const entry = value.trim()
    if (!entry || seen.has(entry.toLowerCase())) continue
    seen.add(entry.toLowerCase())
    result.push(entry)
  }
  return result
}

/**
 * The `tel:` link for a phone number as an admin typed it: digits only, with
 * a leading "+" kept ("+233 (302) 664929" → "tel:+233302664929").
 */
export function phoneHref(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `tel:${phone.trim().startsWith('+') ? '+' : ''}${digits}`
}

/** Why a phone number can't be saved, or null when it can. */
export function phoneProblem(phone: string): string | null {
  const value = phone.trim()
  if (value.length > OFFICE_CONTACT_LIMITS.phone) {
    return `Use at most ${OFFICE_CONTACT_LIMITS.phone} characters`
  }
  if (!/^[\d\s()+\-./]+$/.test(value) || value.replace(/\D/g, '').length < 3) {
    return 'Enter a phone number, e.g. +233 (302) 664929'
  }
  return null
}

/** Stored contact details in the shape the public pages render. */
export function toSiteContact(details: OfficeContactText): SiteContact {
  return {
    phones: cleanEntries(details.phones).map((phone) => ({
      display: phone,
      href: phoneHref(phone)
    })),
    emails: cleanEntries(details.emails).map((email) => ({
      display: email,
      href: `mailto:${email}`
    })),
    addressLines: splitLines(details.address),
    digitalAddress: details.digitalAddress.trim(),
    postalLines: splitLines(details.postalAddress),
    workingHours: splitLines(details.workingHours),
    workingHoursNote: details.workingHoursNote.trim()
  }
}

/** The built-in details, shown only when no head office can be read. */
export function defaultSiteContact(): SiteContact {
  return toSiteContact(HEAD_OFFICE_CONTACT_DEFAULTS)
}
