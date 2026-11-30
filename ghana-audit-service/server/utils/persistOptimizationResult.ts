import { and, eq, isNull } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import type { ReportOptimizationMeta } from '../database/schema/audit-reports'
import type { CompressionPreset, OptimizeResult } from './pdfOptimizer'
import { UPLOAD_JOB_URL_PREFIX } from './uploadJobKinds'
import { logError } from './logger'

/** The snapshot of an optimization run that is stored with the file's row and job. */
export function toOptimizationMeta(
  preset: CompressionPreset,
  result: OptimizeResult
): ReportOptimizationMeta {
  return {
    preset,
    originalSize: result.originalSize,
    optimizedSize: result.optimizedSize,
    savedBytes: result.savedBytes,
    pageCount: result.pageCount,
    nativePages: result.nativePages,
    scannedPages: result.scannedPages,
    ocrFailedPages: result.ocrFailedPages,
    skippedCompression: result.skippedCompression,
    bookmarksKept: result.bookmarksKept,
    ocrSkippedPages: result.ocrSkippedPages
  }
}

/**
 * Record a successful optimization run on the row that uses the file.
 *
 * A-G reports get the new file size (unless compression was skipped),
 * optimizedAt, and the result snapshot. Two targeting modes:
 * - reportId (edit flow): the job was started for a saved report.
 * - fileUrl fallback (create flow): no reportId existed when the job started;
 *   if the admin has saved the report in the meantime, the row is found by
 *   its file URL. If it doesn't exist yet, the create form carries the
 *   metadata instead (AdminFileModal's update:optimization emit).
 *
 * Publications only store a size, found by file URL (the upload job keeps
 * the snapshot).
 *
 * Persistence failures are logged but never fail the job — the optimized
 * file itself is already stored at this point.
 */
export async function persistOptimizationResult(
  fileUrl: string,
  reportId: number | null,
  preset: CompressionPreset,
  result: OptimizeResult
): Promise<void> {
  try {
    const db = getDatabase()

    if (!reportId && fileUrl.startsWith(UPLOAD_JOB_URL_PREFIX.publication)) {
      if (result.skippedCompression) return
      await db
        .update(schema.publications)
        .set({ fileSize: String(result.optimizedSize) })
        .where(and(eq(schema.publications.fileUrl, fileUrl), isNull(schema.publications.deletedAt)))
      return
    }

    const values: {
      optimizedAt: Date
      optimizationMeta: ReportOptimizationMeta
      fileSize?: string
    } = {
      optimizedAt: new Date(),
      optimizationMeta: toOptimizationMeta(preset, result)
    }
    if (!result.skippedCompression) {
      values.fileSize = String(result.optimizedSize)
    }

    if (reportId) {
      await db.update(schema.auditReports).set(values).where(eq(schema.auditReports.id, reportId))
    } else {
      await db
        .update(schema.auditReports)
        .set(values)
        .where(and(eq(schema.auditReports.fileUrl, fileUrl), isNull(schema.auditReports.deletedAt)))
    }
  } catch (err) {
    logError('pdfOptimizer', err)
  }
}
