import type { UploadJobKind } from '../database/schema/report-upload-jobs'

export type { UploadJobKind }

/**
 * Where each kind of background PDF upload stores its files (the URL
 * uploadUrlFor() gives uploadConfigs[kind]). A job's fileUrl always starts
 * with its kind's prefix, which is how a save — or a finished optimization —
 * tells what a file is when it was not told.
 */
export const UPLOAD_JOB_URL_PREFIX: Record<UploadJobKind, string> = {
  report: '/pdf/reports/',
  publication: '/uploads/publications/'
}
