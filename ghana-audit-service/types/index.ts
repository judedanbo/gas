import type { AppContent } from '../utils/serviceApps'
import type { SiteStatSection } from '../utils/siteStats'
import type { Coordinates } from '../utils/officeLocation'
import type { EffectPages, SeasonalThemeKey } from '../utils/seasonalTheme'

/**
 * Ghana Audit Service - TypeScript Type Definitions
 */

// ============================================
// Navigation Types
// ============================================

export interface NavItem {
  label: string
  href: string
  icon?: string
  children?: NavItem[]
  isExternal?: boolean
}

export interface Breadcrumb {
  label: string
  href?: string
}

// ============================================
// Content Types
// ============================================

export interface AuditReport {
  id: string
  title: string
  slug: string
  category: AuditCategory
  publishedAt: string
  year: number
  fileUrl: string
  fileSize: string
  summary?: string
  thumbnail?: string
}

export type AuditCategory =
  'financial' | 'compliance' | 'it' | 'performance' | 'technical' | 'follow-up' | 'special'

export interface Publication {
  id: string
  title: string
  slug: string
  type: PublicationType
  publishedAt: string
  fileUrl?: string
  content?: string
  excerpt?: string
  thumbnail?: string
}

export type PublicationType =
  'press-statement' | 'bulletin' | 'guideline' | 'manual' | 'strategy' | 'law'

export interface NewsArticleImage {
  url: string
  alt: string
  caption?: string
}

export interface NewsArticle {
  id: string
  title: string
  slug: string
  content: string
  excerpt: string
  publishedAt: string
  author?: string
  thumbnail?: string
  category?: string
  tags?: string[]
  images?: NewsArticleImage[]
}

export interface EventImage {
  url: string
  alt: string
  caption?: string
}

export interface Event {
  id: string
  title: string
  slug: string
  description: string
  content?: string
  startDate: string
  endDate?: string
  location?: string
  isVirtual?: boolean
  registrationUrl?: string
  thumbnail?: string
  images?: EventImage[]
}

// ============================================
// Organization Types
// ============================================

export interface TeamMember {
  id: string
  name: string
  position: string
  department?: string
  bio?: string
  photo?: string
  email?: string
  phone?: string
  order: number
}

/** A department as managed at /admin/departments (GET /api/departments). */
export interface Department {
  id: string
  slug: string
  name: string
  /** Rich text (HTML) from the admin editor — sanitize before rendering. Empty when not set. */
  description: string
  /** The "Department Head" chosen in the admin, when one is set. */
  head?: Pick<TeamMember, 'id' | 'name' | 'position'>
  functions: string[]
  /** "Entities Audited", in the admin's order. Empty when none are listed. */
  auditedEntities: string[]
  order: number
}

/** Public shape of an entry on /about/past-auditors-general. */
export interface PastAuditorGeneral {
  id: number
  name: string
  /** Four-digit years, e.g. "2016" and "2020". */
  tenureStart: string
  tenureEnd: string
  photo?: string
  description?: string
}

export interface ManagementTeamMember {
  id: string
  slug: string
  role:
    | 'auditor-general'
    | 'deputy-auditor-general'
    | 'regional-auditor'
    | 'district-auditor'
    | 'sector-head'
    | 'branch-head'
  name: string
  title?: string
  bio?: string
  icon?: string
  photo?: string
  email?: string
  phone?: string
  responsibilities: string[]
  order: number
  isActive: boolean
  officeId?: number
  officeName?: string
  departmentId?: number
  departmentName?: string
}

export interface BoardMember {
  id: string
  slug: string
  role: 'chairperson' | 'member'
  name: string
  title?: string
  bio?: string
  photo?: string
  email?: string
  phone?: string
  order: number
  isActive: boolean
}

// ============================================
// Auditor-General Message Types
// ============================================

/**
 * Public shape of the serving Auditor-General: the home page A-G section,
 * /about/auditor-general and the current card on /about/past-auditors-general.
 */
export interface AuditorGeneralMessage {
  id: number
  photo?: string
  /** Year they took office, e.g. "2021". */
  tenureStart?: string
  name: string
  title: string
  excerpt: string
  fullMessage: string
}

// ============================================
// Site Pop-up Types
// ============================================

/** Public shape of the pop-up shown on page load (/api/announcement). */
export interface SitePopup {
  id: number
  title: string
  imageUrl: string
  altText: string
  linkUrl?: string
  openInNewTab: boolean
  displaySeconds: number
  isDismissible: boolean
}

export interface SitePopupResponse {
  popup: SitePopup | null
}

// ============================================
// Seasonal theme (festive decorations, /admin/seasonal-theme)
// ============================================

/** The live seasonal theme as the public site gets it (/api/seasonal-theme). */
export interface PublicSeasonalTheme {
  key: SeasonalThemeKey
  /** e.g. "christmas-2026": a visitor's "turn off" choice lasts this season. */
  season: string
  /** When it ends (ISO), so a page left open drops the decorations; null = until switched off. */
  endsAt: string | null
  /** Null when there's no snow. */
  snow: { pages: EffectPages } | null
  /** String lights along the top bar (never together with `bunting`). */
  lights: boolean
  /**
   * Null when there's no confetti. `burst`: a few seconds when a visitor
   * arrives, once per visit; `continuous`: falling the whole time, on `pages`.
   */
  confetti: { burst: boolean; continuous: boolean; pages: EffectPages } | null
  /** Flag-colour pennants along the top bar (never together with `lights`). */
  bunting: boolean
  /** Null when there's no greeting. `ak` is null when no Akan text was entered. */
  greeting: { en: string; ak: string | null; linkUrl: string | null } | null
}

export interface SeasonalThemeResponse {
  theme: PublicSeasonalTheme | null
}

// ============================================
// Audit Service Apps (CitizensEye, Tracker, …)
// ============================================

/** An app as listed on the /apps hub and the home page (/api/apps). */
export interface ServiceAppSummary {
  slug: string
  /** Landing page on this site, e.g. /citizenseye. */
  path: string
  /** Where the app itself lives (opened in a new tab). */
  url: string
  /** The app's logo, or the GAS logo when it has none. */
  logoUrl: string
  name: string
  tagline: string | null
  summary: string
  /** Button text for opening the app; null means the default "Open {name}". */
  launchLabel: string | null
}

/** Everything the landing page needs (/api/apps/[slug]). */
export interface ServiceApp extends ServiceAppSummary {
  headline: string | null
  /** Rich text HTML — sanitize before rendering. */
  body: string | null
  imageUrl: string | null
  imageAlt: string
  privacyUrl: string | null
  ctaTitle: string | null
  ctaText: string | null
  content: AppContent
}

// ============================================
// Site Statistics Types
// ============================================

export type { SiteStatSection }

/** Public shape consumed by HomeStatsCounter and UiStatGrid. */
export interface SiteStat {
  section: SiteStatSection
  statKey: string
  icon?: string
  value: number
  label: string
  suffix: string
}

// ============================================
// Career & Procurement Types
// ============================================

export interface Vacancy {
  id: string
  title: string
  slug: string
  department: string
  location: string
  type: 'full-time' | 'part-time' | 'contract'
  description: string
  requirements: string[]
  deadline: string
  publishedAt: string
  isActive: boolean
}

export interface Tender {
  id: string
  title: string
  slug: string
  referenceNumber: string
  description: string
  category: string
  submissionDeadline: string
  openingDate?: string
  documentUrl?: string
  publishedAt: string
  status: 'open' | 'closed' | 'awarded'
}

// ============================================
// Contact & Form Types
// ============================================

export interface ContactInfo {
  phones: string[]
  email: string
  postalAddress: string
  physicalAddress: string
  digitalAddress: string
  workingHours?: string
}

export interface ContactFormData {
  name: string
  email: string
  phone?: string
  subject: string
  message: string
}

/** An office as the public site lists it; managed at /admin/offices. */
export interface Office {
  id: string
  name: string
  type: string
  /** `office_types.slug` ("regional-office"). Tell types apart by this; `type` is the name shown. */
  typeSlug: string
  region: string
  /** Physical address on one line (`addressLines` joined with commas). */
  address: string
  addressLines: string[]
  /** GhanaPost GPS address. */
  digitalAddress?: string
  postalLines: string[]
  /** Working hours, one entry per line. */
  workingHours: string[]
  workingHoursNote?: string
  phones: string[]
  emails: string[]
  /** The first phone number / email address. Prefer `phones` and `emails`. */
  phone?: string
  email?: string
  /** Where the office is, for the "View on map" link; absent when it has no complete location. */
  coordinates?: Coordinates
}

/** @deprecated Use Office instead */
export type RegionalOffice = Office

// ============================================
// Statistics Types
// ============================================

export interface OrganizationStats {
  yearsOfExistence: number
  staffCount: number
  departments: number
  regions: number
  branches: number
  districts: number
}

export interface StatItem {
  label: string
  value: number
  suffix?: string
  icon?: string
}

// ============================================
// Slideshow Types
// ============================================

export interface HeroSlide {
  id: string
  type: 'news' | 'event' | 'gallery' | 'report'
  image: string
  imageAlt: string
  title: string
  excerpt: string
  linkUrl: string
  linkLabel: string
  categoryLabel?: string
  publishedAt?: string
}

// ============================================
// Media Types
// ============================================

export interface GalleryImage {
  id: string
  url: string
  /** Text alternative: the picture's description, else its album's title. Never a file name. */
  alt: string
  /** What an admin wrote about this picture, when they wrote anything. */
  description?: string
  category?: string
  uploadedAt: string
}

export interface GalleryAlbumPublic {
  id: string
  slug: string
  title: string
  description?: string
  imageCount: number
  publishedAt: string
  previewImages: string[]
}

export interface Video {
  id: string
  title: string
  description?: string
  url: string
  thumbnail?: string
  duration?: string
  publishedAt: string
  isLive?: boolean
}

export interface LiveEvent {
  videoId: string
  title: string
  thumbnail?: string
  url: string
  watchUrl: string
  startedAt?: string
}

export interface LiveEventStatus {
  isLive: boolean
  events: LiveEvent[]
  checkedAt: string
}

// ============================================
// API Response Types
// ============================================

export interface PaginatedResponse<T> {
  data: T[]
  meta: {
    total: number
    page: number
    perPage: number
    lastPage: number
    typeCounts?: Record<string, number>
  }
}

export interface ApiError {
  message: string
  code?: string
  errors?: Record<string, string[]>
}

// ============================================
// Search Types
// ============================================

export interface SearchResult {
  id: string
  type:
    | 'report'
    | 'publication'
    | 'news'
    | 'event'
    | 'tender'
    | 'vacancy'
    | 'video'
    | 'gallery'
    | 'team'
    | 'office'
    | 'page'
  title: string
  excerpt: string
  url: string
  publishedAt?: string
}

export interface SearchFilters {
  query: string
  type?: string
  category?: string
  dateFrom?: string
  dateTo?: string
  page?: number
  perPage?: number
}
