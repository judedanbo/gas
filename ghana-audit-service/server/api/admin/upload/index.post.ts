import { requirePermission } from '../../../utils/adminHelpers'
import {
  handleFileUpload,
  getAllowedTypes,
  getMaxFileSize,
  uploadConfigs,
  type UploadType
} from '../../../utils/fileUpload'
import { logAuditAction } from '../../../utils/auditLogger'
import { internalError } from '../../../utils/errors'
import { handleBackgroundPdfUpload } from '../../../utils/pdfUploadHandler'
import { isPipelineUploadType } from '~/utils/uploadLimits'

export default defineEventHandler(async (event) => {
  requirePermission(event, 'create')

  const query = getQuery(event)
  const type = (query.type as string) || 'image'

  // Validate upload type
  const validTypes = Object.keys(uploadConfigs)
  if (!validTypes.includes(type)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid upload type',
      message: `Type must be one of: ${validTypes.join(', ')}`
    })
  }

  // A-G report and publication PDFs are never stored as sent: whichever
  // door they come in by, they go through the background pipeline, which
  // optimizes them. The admin UI uses reports/upload and publications/upload;
  // this covers a page opened before those existed (the response is a
  // superset of the plain one) and any direct API use.
  if (isPipelineUploadType(type)) {
    return handleBackgroundPdfUpload(event, type)
  }

  try {
    const result = await handleFileUpload(event, type as UploadType)

    // Log upload action
    await logAuditAction(event, 'create', 'file_upload', null, {
      after: {
        type,
        filename: result.filename,
        originalName: result.originalName,
        size: result.size,
        mimeType: result.mimeType,
        url: result.url
      }
    })

    return {
      success: true,
      ...result
    }
  } catch (error: unknown) {
    // Re-throw client-facing H3 errors as-is (e.g. validation 4xx).
    const err = error as { statusCode?: number }
    if (err.statusCode) {
      throw error
    }

    // Unexpected failure: log the real cause, return a generic 500 to the client.
    throw internalError('upload', error, 'Upload failed')
  }
})

// Also export GET for getting upload info
export const get = defineEventHandler(async (event) => {
  requirePermission(event, 'read')

  return {
    uploadTypes: {
      report: {
        allowedTypes: getAllowedTypes('report'),
        maxSize: getMaxFileSize('report'),
        maxSizeMB: getMaxFileSize('report') / (1024 * 1024)
      },
      publication: {
        allowedTypes: getAllowedTypes('publication'),
        maxSize: getMaxFileSize('publication'),
        maxSizeMB: getMaxFileSize('publication') / (1024 * 1024)
      },
      image: {
        allowedTypes: getAllowedTypes('image'),
        maxSize: getMaxFileSize('image'),
        maxSizeMB: getMaxFileSize('image') / (1024 * 1024)
      },
      thumbnail: {
        allowedTypes: getAllowedTypes('thumbnail'),
        maxSize: getMaxFileSize('thumbnail'),
        maxSizeMB: getMaxFileSize('thumbnail') / (1024 * 1024)
      },
      popup: {
        allowedTypes: getAllowedTypes('popup'),
        maxSize: getMaxFileSize('popup'),
        maxSizeMB: getMaxFileSize('popup') / (1024 * 1024),
        dimensions: uploadConfigs.popup.dimensions
      }
    }
  }
})
