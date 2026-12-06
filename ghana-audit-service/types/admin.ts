import type { HeroSlide } from './index'
import type { AppTranslation } from '../utils/serviceApps'
import type { TheServiceContent } from '../utils/theServicePage'
import type { SiteStatSection, SiteStatSource } from '../utils/siteStats'
import type { AuditedEntityInput } from '../utils/departmentAuditedEntities'
import type { SeasonalThemeSettings } from '../utils/seasonalTheme'

// Admin Dashboard Types

/**
 * Functional area a user may operate in. Orthogonal to `role`: the role sets
 * CRUD depth, modules scope which areas. Admins implicitly have all modules.
 */
export type ModuleKey =
  'reports' | 'content' | 'careers' | 'organization' | 'media' | 'analytics' | 'communications'

export const ALL_MODULES: ModuleKey[] = [
  'reports',
  'content',
  'careers',
  'organization',
  'media',
  'analytics',
  'communications'
]

export type UserStatus = 'pending' | 'active' | 'inactive'

export interface AdminUser {
  id: number
  email: string
  name: string
  role: 'admin' | 'editor' | 'viewer'
  modules: ModuleKey[]
  isActive: boolean
  status: UserStatus
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

export type Permission = 'read' | 'create' | 'update' | 'delete' | 'manage_users'

export interface SessionTiming {
  createdAt: string
  lastActivityAt: string
  idleExpiresAt: string
  absoluteExpiresAt: string
  /** Soonest of idle/absolute expiry — what the client counts down to. */
  expiresAt: string
  /** Lead time (ms) before `expiresAt` to show the warning modal. */
  warningBeforeMs: number
}

export interface LoginResponse {
  user: AdminUser
  token: string
  expiresAt: string | null
  session?: SessionTiming
}

export interface RefreshResponse {
  session: SessionTiming
  expiresAt: string
}

export interface MeResponse {
  user: AdminUser
  session?: SessionTiming
}

export interface AdminSessionInfo {
  id: number
  current: boolean
  createdAt: string
  lastActivityAt: string
  absoluteExpiresAt: string
  ipAddress: string | null
  userAgent: string | null
}

export interface AuthContext {
  user: AdminUser
  token: string
}

// Pagination
export interface PaginationMeta {
  total: number
  page: number
  perPage: number
  lastPage: number
}

export interface PaginatedResponse<T> {
  data: T[]
  meta: PaginationMeta
}

// Translation structure
export interface Translations<T> {
  en: T
  ak?: T
}

// Audit log entry
export interface AuditLogEntry {
  id: number
  user: {
    id: number
    name: string
    email: string
  } | null
  action: 'create' | 'update' | 'delete' | 'restore' | 'login' | 'logout' | 'export'
  entityType: string
  entityId: number | null
  changes: Record<string, unknown>
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

// Upload response
export interface UploadResponse {
  success: boolean
  filename: string
  originalName: string
  size: number
  mimeType: string
  url: string
}

// Mirrors ReportUploadJobDTO in server/utils/reportUploadJobs.ts — the
// persistent record of a background A-G report upload (store → thumbnail →
// optimize). Polled by the dashboard and the upload modal.
export type ReportUploadJobStatus =
  'queued' | 'storing' | 'thumbnail' | 'optimizing' | 'completed' | 'failed'

export type UploadJobKind = 'report' | 'publication'

export interface ReportUploadJob {
  id: string
  /**
   * What the PDF is. Optional because a replica still on an older build
   * omits it during a rolling deploy; absent means an A-G report.
   */
  kind?: UploadJobKind
  status: ReportUploadJobStatus
  active: boolean
  progress: number
  phase: string | null
  page: number
  totalPages: number
  originalName: string
  filename: string
  fileUrl: string
  mimeType: string
  size: number
  finalSize: number | null
  preset: 'screen' | 'ebook' | 'printer'
  thumbnailUrl: string | null
  optimizationJobId: string | null
  optimizationStatus: 'pending' | 'success' | 'error'
  optimizationResult: ReportOptimizationMeta | null
  error: string | null
  errorCode: string | null
  /**
   * Pipeline runs so far; above 1 means it was resumed after a server
   * restart. Optional because a replica still on an older build omits it
   * (and interruptedAt) during a rolling deploy.
   */
  attempts?: number
  /** Set while the job waits for another server to resume it. */
  interruptedAt?: string | null
  reportId: number | null
  reportTitle: string | null
  /** The saved publication using this file (kind = publication). */
  publicationId?: number | null
  publicationTitle?: string | null
  user: { id: number; name: string } | null
  dismissedAt: string | null
  createdAt: string
  updatedAt: string
  completedAt: string | null
}

export interface ReportUploadResponse extends UploadResponse {
  jobId: string
  job: ReportUploadJob
}

// ── Admin notification center ─────────────────────────────────────────────
// One feed (the bell in the admin header) for anything an admin should hear
// about: background report uploads (persisted server-side), PDF
// optimizations, and client-side tasks such as bulk image uploads.

/** `running` is in progress; the others are outcomes. */
export type AdminNotificationStatus = 'running' | 'success' | 'warning' | 'error' | 'info'

/** Picks the icon shown while a notification is running. */
export type AdminNotificationCategory = 'upload' | 'optimization' | 'general'

export interface AdminNotificationNote {
  text: string
  tone: 'muted' | 'success' | 'warning' | 'error'
}

export interface AdminNotificationAction {
  label: string
  /** In-app route, rendered as a link. */
  to: string | { path: string; query?: Record<string, string> }
}

export interface AdminNotification {
  /** Stable across updates, e.g. `upload:<jobId>` or `local:<uuid>`. */
  id: string
  /** Where the record lives — decides how it is dismissed. */
  source: 'report-upload' | 'local'
  category: AdminNotificationCategory
  status: AdminNotificationStatus
  /** Headline, e.g. "Uploading report" or "Report upload complete". */
  title: string
  /** What it is about — usually a file name or report title. */
  subject: string | null
  /** Secondary detail such as the file size. */
  meta: string | null
  /** 0–100 while running; null shows an indeterminate bar. */
  progress: number | null
  /** Current step while running, e.g. "Classifying pages…". */
  progressLabel: string | null
  /** Fine-grained position, e.g. "Page 3 of 10". */
  progressDetail: string | null
  thumbnailUrl: string | null
  notes: AdminNotificationNote[]
  actions: AdminNotificationAction[]
  createdAt: string
  updatedAt: string
  /** When it reached its outcome; null while running. */
  finishedAt: string | null
}

// Content type categories
export type AuditCategory =
  'financial' | 'compliance' | 'it' | 'performance' | 'technical' | 'follow-up' | 'special'
export type PublicationType =
  'press-statement' | 'bulletin' | 'guideline' | 'manual' | 'strategy' | 'law'
export type VacancyType = 'full-time' | 'part-time' | 'contract'
export type TenderStatus = 'open' | 'closed' | 'awarded' | 'cancelled'
export type SubmissionStatus = 'pending' | 'read' | 'responded' | 'archived'

// Snapshot of the last successful PDF optimization run for a report.
// Mirrors ReportOptimizationMeta in server/database/schema/audit-reports.ts.
export interface ReportOptimizationMeta {
  preset: 'screen' | 'ebook' | 'printer'
  originalSize: number
  optimizedSize: number
  savedBytes: number
  pageCount: number
  nativePages: number
  scannedPages: number
  ocrFailedPages: number
  skippedCompression: boolean
  /** The PDF had bookmarks, so it was compressed as one document to keep them. */
  bookmarksKept?: boolean
  /** Scanned pages left without OCR because the bookmarks were kept. */
  ocrSkippedPages?: number
}

// Admin content types with translations
export interface AdminAuditReport {
  id: number
  slug: string
  category: AuditCategory
  fileUrl: string
  fileSize: number | null
  thumbnail: string | null
  isPublished: boolean
  publishedAt: string | null
  optimizedAt: string | null
  optimizationMeta: ReportOptimizationMeta | null
  createdBy: number
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    summary?: string | null
  }>
}

export interface AdminPublication {
  id: number
  slug: string
  type: PublicationType
  fileUrl: string | null
  fileSize: number | null
  thumbnail: string | null
  isPublished: boolean
  publishedAt: string | null
  createdBy: number
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    excerpt?: string | null
    content?: string | null
  }>
}

export interface AdminNewsArticle {
  id: number
  slug: string
  author: string | null
  thumbnail: string | null
  category: string | null
  isPublished: boolean
  publishedAt: string | null
  createdBy: number
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    excerpt?: string | null
    content?: string | null
  }>
  tags: Array<{ id: number; name: string; slug: string }>
}

export interface AdminEvent {
  id: number
  slug: string
  startDate: string
  endDate: string | null
  isVirtual: boolean
  registrationUrl: string | null
  thumbnail: string | null
  isPublished: boolean
  createdBy: number
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    description?: string | null
    location?: string | null
  }>
}

export interface AdminVacancy {
  id: number
  slug: string
  departmentId: number | null
  location: string
  type: VacancyType
  deadline: string
  publishedAt: string | null
  isActive: boolean
  createdBy: number
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    description?: string | null
  }>
  requirements?: Array<{
    id?: number
    displayOrder: number
    translations: Translations<{
      description: string
    }>
  }>
}

export interface AdminTender {
  id: number
  slug: string
  referenceNumber: string
  category: string
  submissionDeadline: string
  openingDate: string | null
  documentUrl: string | null
  publishedAt: string | null
  status: TenderStatus
  createdBy: number
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    description?: string | null
  }>
}

export interface AdminDepartment {
  id: number
  slug: string
  headId: number | null
  displayOrder: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    name: string
    description?: string | null
  }>
  /** How many functions the department has. List endpoint only. */
  functionsCount?: number
  /** The functions themselves. Detail endpoint only — the list sends `functionsCount`. */
  functions?: Array<{
    id?: number
    displayOrder: number
    translations: Translations<{
      description: string
    }>
  }>
  /** "Entities Audited" on the Departmental Profile page. Detail endpoint only. */
  auditedEntities?: Array<{
    id?: number
    displayOrder: number
    translations: Translations<{
      name: string
    }>
  }>
}

export interface AdminTeamMember {
  id: number
  departmentId: number | null
  photo: string | null
  email: string | null
  phone: string | null
  displayOrder: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    name: string
    position: string
    bio?: string | null
  }>
}

export type ManagementRole =
  | 'auditor-general'
  | 'deputy-auditor-general'
  | 'regional-auditor'
  | 'district-auditor'
  | 'sector-head'
  | 'branch-head'

export interface AdminManagementTeamMember {
  id: number
  slug: string
  role: ManagementRole
  officeId: number | null
  departmentId: number | null
  icon: string | null
  photo: string | null
  email: string | null
  phone: string | null
  displayOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    name: string
    title?: string | null
    bio?: string | null
  }>
  responsibilities?: Array<{
    id?: number
    displayOrder: number
    translations: Translations<{
      description: string
    }>
  }>
  regionalOffice?: {
    id: number
    region: string
    translations: Translations<{
      name: string
    }>
  }
}

// Serving Auditor-General (singleton, edit-only)
export interface AdminAuditorGeneralMessage {
  id: number
  photo: string | null
  /** Year they took office, e.g. "2021". */
  tenureStart: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
  translations: Translations<{
    name: string
    title: string
    excerpt: string
    fullMessage: string
  }>
}

// Past Auditors-General (/admin/past-auditors-general)
export interface AdminPastAuditorGeneral {
  id: number
  /** Four-digit years, e.g. "2016" and "2020". */
  tenureStart: string
  tenureEnd: string
  photo: string | null
  displayOrder: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    name: string
    description?: string | null
  }>
}

export interface PastAuditorGeneralInput {
  tenureStart: string
  tenureEnd: string
  photo?: string | null
  translations: Translations<{
    name: string
    description?: string | null
  }>
}

/** Body of POST /api/admin/auditor-general/move-to-past. */
export interface AuditorGeneralHandoverInput {
  tenureStart: string
  tenureEnd: string
  description?: string | null
  hideManagementProfile: boolean
}

export interface AuditorGeneralHandoverResult {
  pastAuditorGeneral: AdminPastAuditorGeneral
  managementProfilesHidden: number
}

export interface AdminOffice {
  id: number
  slug: string
  typeId: number
  parentId: number | null
  typeName?: string
  typeSlug?: string
  region: string
  /** Every phone number / email address of the office, in display order. */
  phones: string[]
  emails: string[]
  /** The first entry of `phones` / `emails`. */
  phone: string | null
  email: string | null
  /** GhanaPost GPS address. */
  digitalAddress: string | null
  latitude: number | null
  longitude: number | null
  displayOrder: number
  /**
   * True for the head office the public site takes its contact details from
   * (the "Get In Touch" section of /contact and the footer).
   */
  isSiteContact?: boolean
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<OfficeTranslationText>
}

/** An office's text in one language. Multi-line fields hold one entry per line. */
export interface OfficeTranslationText {
  name: string
  /** Physical address. */
  address?: string | null
  postalAddress?: string | null
  workingHours?: string | null
  /** Shown under the hours in smaller text. */
  workingHoursNote?: string | null
}

/** @deprecated Use AdminOffice instead */
export type AdminRegionalOffice = AdminOffice

export interface AdminGalleryImage {
  id: number
  url: string
  category: string | null
  albumId: number | null
  createdBy: number
  uploadedAt: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    /** Legacy, no longer asked for or shown (it held file names). */
    alt?: string | null
    /** The picture's description. Optional — utils/galleryPhotos.ts. */
    caption?: string | null
  }>
}

export interface AdminGalleryAlbum {
  id: number
  slug: string
  coverImageId: number | null
  publishedAt: string
  isPublished: boolean
  imageCount: number
  previewImages: string[]
  createdBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    description?: string | null
  }>
}

export interface AdminVideo {
  id: number
  url: string
  thumbnail: string | null
  duration: string | null
  isPublished: boolean
  publishedAt: string | null
  createdBy: number
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  translations: Translations<{
    title: string
    description?: string | null
  }>
}

export interface AdminTag {
  id: number
  name: string
  slug: string
  createdAt: string
}

export interface NewsletterSubscriber {
  id: number
  email: string
  confirmed: boolean
  subscribedAt: string
  unsubscribedAt: string | null
}

export interface ContactSubmission {
  id: number
  name: string
  email: string
  subject: string
  message: string
  status: SubmissionStatus
  respondedAt: string | null
  respondedBy: number | null
  submittedAt: string
}

// Form input types for create/update
export interface ReportInput {
  slug: string
  category: AuditCategory
  fileUrl: string
  fileSize?: number | null
  thumbnail?: string | null
  isPublished: boolean
  publishedAt?: string | null
  // Carried by the create flow only (see AdminFileModal's update:optimization
  // emit); the update endpoint ignores these fields.
  optimizedAt?: string | null
  optimizationMeta?: ReportOptimizationMeta | null
  // Background upload job that produced fileUrl; lets the server link the
  // saved report to it and pull the job's outputs.
  uploadJobId?: string | null
  translations: Translations<{
    title: string
    summary?: string | null
  }>
}

export interface PublicationInput {
  slug: string
  type: PublicationType
  fileUrl?: string | null
  fileSize?: number | null
  thumbnail?: string | null
  isPublished: boolean
  publishedAt?: string | null
  // Background upload job that produced fileUrl; the server links the saved
  // publication to it and applies the job's cover and optimized size.
  uploadJobId?: string | null
  translations: Translations<{
    title: string
    excerpt?: string | null
    content?: string | null
  }>
}

export interface NewsInput {
  slug: string
  author?: string | null
  thumbnail?: string | null
  category?: string | null
  isPublished: boolean
  publishedAt?: string | null
  tagIds?: number[]
  translations: Translations<{
    title: string
    excerpt?: string | null
    content?: string | null
  }>
}

export interface EventInput {
  slug: string
  startDate: string
  endDate?: string | null
  isVirtual: boolean
  registrationUrl?: string | null
  thumbnail?: string | null
  isPublished: boolean
  translations: Translations<{
    title: string
    description?: string | null
    location?: string | null
  }>
}

export interface VacancyInput {
  slug: string
  departmentId?: number | null
  location: string
  type: VacancyType
  deadline: string
  publishedAt?: string | null
  isActive: boolean
  translations: Translations<{
    title: string
    description?: string | null
  }>
  requirements?: Array<{
    displayOrder: number
    translations: Translations<{
      description: string
    }>
  }>
}

export interface TenderInput {
  slug: string
  referenceNumber: string
  category: string
  submissionDeadline: string
  openingDate?: string | null
  documentUrl?: string | null
  publishedAt?: string | null
  status: TenderStatus
  translations: Translations<{
    title: string
    description?: string | null
  }>
}

export interface DepartmentInput {
  slug: string
  headId?: number | null
  displayOrder: number
  translations: Translations<{
    name: string
    description?: string | null
  }>
  functions?: Array<{
    displayOrder: number
    translations: Translations<{
      description: string
    }>
  }>
  /** Left out, the stored list is kept; an empty list clears it. */
  auditedEntities?: AuditedEntityInput[]
}

export interface TeamMemberInput {
  departmentId?: number | null
  photo?: string | null
  email?: string | null
  phone?: string | null
  displayOrder: number
  translations: Translations<{
    name: string
    position: string
    bio?: string | null
  }>
}

export interface OfficeInput {
  slug: string
  typeId: number
  parentId?: number | null
  region: string
  phones: string[]
  emails: string[]
  digitalAddress?: string | null
  latitude?: number | null
  longitude?: number | null
  displayOrder: number
  translations: Translations<OfficeTranslationText>
}

/** @deprecated Use OfficeInput instead */
export type RegionalOfficeInput = OfficeInput

export interface GalleryImageInput {
  url: string
  category?: string | null
  albumId?: number | null
  translations: Translations<{
    /** Legacy, no longer asked for or shown (it held file names). */
    alt?: string | null
    /** The picture's description. Optional — utils/galleryPhotos.ts. */
    caption?: string | null
  }>
}

export interface GalleryAlbumInput {
  slug: string
  coverImageId?: number | null
  publishedAt: string
  isPublished: boolean
  translations: Translations<{
    title: string
    description?: string | null
  }>
}

export interface VideoInput {
  url: string
  thumbnail?: string | null
  duration?: string | null
  isPublished: boolean
  publishedAt?: string | null
  translations: Translations<{
    title: string
    description?: string | null
  }>
}

export interface TagInput {
  name: string
  slug: string
}

export interface UserInput {
  email: string
  name: string
  role: 'admin' | 'editor' | 'viewer'
  modules?: ModuleKey[]
  // Used by the edit flow only: admins can reset a password and toggle the
  // active state. New users are invited (no admin-set password) and start
  // pending, so the create flow leaves these unset.
  password?: string
  isActive?: boolean
}

/** Response from creating a user — includes the one-time generated password. */
export interface CreateUserResponse extends AdminUser {
  generatedPassword: string
  emailSent: boolean
}

export interface ManagementTeamMemberInput {
  slug: string
  role: ManagementRole
  officeId?: number | null
  departmentId?: number | null
  icon?: string | null
  photo?: string | null
  email?: string | null
  phone?: string | null
  displayOrder: number
  isActive: boolean
  translations: Translations<{
    name: string
    title?: string | null
    bio?: string | null
  }>
  responsibilities?: Array<{
    displayOrder: number
    translations: Translations<{
      description: string
    }>
  }>
}

export type BoardRole = 'chairperson' | 'member'

export interface AdminBoardMember {
  id: number
  slug: string
  role: BoardRole
  name: string
  title: string | null
  bio: string | null
  photo: string | null
  email: string | null
  phone: string | null
  displayOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface BoardMemberInput {
  slug: string
  role: BoardRole
  name: string
  title?: string | null
  bio?: string | null
  photo?: string | null
  email?: string | null
  phone?: string | null
  displayOrder: number
  isActive: boolean
}

/** An app as the admin panel edits it (/api/admin/apps). */
export interface AdminServiceApp {
  id: number
  slug: string
  url: string
  /** Uploaded logo; null means the GAS logo is shown (DEFAULT_APP_LOGO). */
  logoUrl: string | null
  imageUrl: string | null
  privacyUrl: string | null
  sortOrder: number
  isActive: boolean
  createdBy: number | null
  updatedBy: number | null
  createdAt: string
  updatedAt: string
  translations: Translations<AppTranslation>
}

export interface ServiceAppInput {
  slug: string
  url: string
  logoUrl: string | null
  imageUrl: string | null
  privacyUrl: string | null
  sortOrder: number
  isActive: boolean
  translations: Translations<AppTranslation>
}

/** The "The Service" page as the admin panel edits it (/api/admin/the-service). */
export interface AdminTheServicePage {
  /** Nothing has been saved yet: `translations.en` is the built-in text. */
  isDefault: boolean
  /** When the page was last saved; null while it shows the built-in text. */
  updatedAt: string | null
  translations: Translations<TheServiceContent>
}

export interface TheServicePageInput {
  translations: Translations<TheServiceContent>
}

export interface AdminPopup {
  id: number
  title: string
  imageUrl: string
  altText: string | null
  linkUrl: string | null
  openInNewTab: boolean
  startsAt: string | null
  endsAt: string | null
  displaySeconds: number
  isDismissible: boolean
  isActive: boolean
  createdBy: number | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface PopupInput {
  title: string
  imageUrl: string
  altText?: string | null
  linkUrl?: string | null
  openInNewTab: boolean
  startsAt?: string | null
  endsAt?: string | null
  displaySeconds: number
  isDismissible: boolean
  isActive: boolean
}

/** The seasonal theme as the admin panel edits it (/api/admin/seasonal-theme). */
export interface AdminSeasonalTheme {
  /** False until the first save: `settings` are the built-in defaults. */
  isStored: boolean
  /** When it was last saved; null before the first save. */
  updatedAt: string | null
  settings: SeasonalThemeSettings
}

/** Every theme's set-up, in SEASONAL_THEME_KEYS order (GET /api/admin/seasonal-theme). */
export interface AdminSeasonalThemes {
  themes: AdminSeasonalTheme[]
}

// Home page carousel (/admin/carousel)
export type CarouselItemType = 'news' | 'event' | 'report' | 'gallery'

export interface CarouselSettings {
  newsCount: number
  eventsCount: number
  reportsCount: number
}

/** A stored override: an item the admin keeps (pinned) or removed (hidden). */
export interface CarouselItemConfig {
  type: CarouselItemType
  refId: number
  mode: 'pinned' | 'hidden'
  /** Last day (YYYY-MM-DD) a kept item stays; null = until removed. */
  pinnedUntil: string | null
  /** Gallery only */
  imageCount: number | null
  imageIds: number[]
}

export interface CarouselConfigInput {
  settings: CarouselSettings
  items: CarouselItemConfig[]
}

/** A content item as shown in pickers and lists. */
export interface AdminCarouselCandidate {
  type: CarouselItemType
  refId: number
  title: string
  image: string | null
  date: string | null
  /** Published and not deleted */
  available: boolean
}

export interface AdminCarouselItem extends CarouselItemConfig {
  title: string
  image: string | null
  date: string | null
  available: boolean
  /** A kept item whose keep-until date has passed */
  expired: boolean
}

/** One slide currently on the home page. */
export interface AdminCarouselSlide {
  id: string
  type: CarouselItemType
  /** Article / event / report id, or the album id for gallery slides */
  refId: number
  source: 'pinned' | 'auto'
  title: string
  image: string
  date: string | null
  pinnedUntil: string | null
}

export interface AdminCarousel extends CarouselConfigInput {
  /** True until the carousel is saved for the first time */
  isDefault: boolean
  items: AdminCarouselItem[]
  slides: AdminCarouselSlide[]
  /** Exactly what the public carousel renders for this configuration */
  preview: HeroSlide[]
}

export interface AdminCarouselAlbumImage {
  id: number
  url: string
  alt: string
}

export type { SiteStatSection, SiteStatSource }

export interface AdminSiteStat {
  id: number
  section: SiteStatSection
  statKey: string
  label: string
  suffix: string | null
  icon: string | null
  displayOrder: number
  source: SiteStatSource
  hrMetricKey: string | null
  /** statKey of the figure this one follows when source is 'linked'. */
  linkedStatKey: string | null
  manualValue: number
  apiValue: number | null
  overrideEnabled: boolean
  apiSyncedAt: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface SiteStatUpdateInput {
  label: string
  suffix?: string | null
  icon?: string | null
  source: SiteStatSource
  hrMetricKey?: string | null
  linkedStatKey?: string | null
  manualValue: number
  overrideEnabled: boolean
  displayOrder: number
  isActive: boolean
}

// ── Site languages (/admin/languages) ────────────────────────────────────

export interface AdminLanguage {
  code: string
  /** English name */
  name: string
  /** The language's own name, shown in the public language switcher */
  nativeName: string
  dir: 'ltr' | 'rtl'
  /** English — always on, cannot be changed or removed */
  isDefault: boolean
  isEnabled: boolean
  /** Ships with translations of its own (Akan) */
  hasBundledMessages: boolean
  /** Messages that have a translation */
  translated: number
  /** Messages in total */
  total: number
  /** Translations entered in the admin panel */
  overrides: number
  updatedAt: string | null
}

/** A language that can still be added */
export interface AvailableLanguage {
  code: string
  name: string
  nativeName: string
}

export interface AdminLanguages {
  languages: AdminLanguage[]
  available: AvailableLanguage[]
}

/** One interface message and its translation into a language */
export interface TranslationEntry {
  key: string
  /** English text */
  source: string
  /** Translation that ships with the site, if any */
  bundled: string | null
  /** Translation entered in the admin panel; wins over `bundled` */
  override: string | null
}

export interface AdminTranslations {
  language: AdminLanguage
  entries: TranslationEntry[]
}

export interface AdminTranslationsSaved extends AdminTranslations {
  saved: number
  cleared: number
}
