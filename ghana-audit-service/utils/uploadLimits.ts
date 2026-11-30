/**
 * Admin upload size limits, shared by the browser (AdminFileUpload checks a
 * file before sending it) and the server (server/utils/fileUpload.ts enforces
 * the same number as the bytes arrive), so the two can never drift apart.
 */

const MB = 1024 * 1024

/**
 * A-G reports and publications. Files this large are only accepted because
 * every one of them goes through the background optimization pipeline
 * (server/utils/reportUploadPipeline.ts) before visitors download it.
 *
 * Raising this is not a one-line change:
 * - the ingress `proxy-body-size` (k8s/overlays/*, k8s/components/prelaunch)
 *   must stay above it, or nginx answers 413 before the app sees the file
 *   (tests/unit/utils/uploadLimits.test.ts checks this);
 * - the optimizer's per-tool timeouts (server/utils/pdfOptimizer.ts) were
 *   sized against PDFs of this size.
 */
export const PDF_UPLOAD_MAX_BYTES = 200 * MB

/** PDFs stored as they are sent (tender documents): no optimization, so kept small. */
export const DOCUMENT_UPLOAD_MAX_BYTES = 10 * MB

export const IMAGE_UPLOAD_MAX_BYTES = 5 * MB

export const THUMBNAIL_UPLOAD_MAX_BYTES = 2 * MB

export type UploadType = 'report' | 'publication' | 'document' | 'image' | 'thumbnail' | 'popup'

export const UPLOAD_MAX_BYTES: Record<UploadType, number> = {
  report: PDF_UPLOAD_MAX_BYTES,
  publication: PDF_UPLOAD_MAX_BYTES,
  document: DOCUMENT_UPLOAD_MAX_BYTES,
  image: IMAGE_UPLOAD_MAX_BYTES,
  thumbnail: THUMBNAIL_UPLOAD_MAX_BYTES,
  popup: IMAGE_UPLOAD_MAX_BYTES
}

/**
 * Upload types that are PDFs handled by the background pipeline: stored,
 * thumbnailed and optimized server-side, tracked as a job. They are never
 * stored through the plain synchronous upload.
 */
export const PIPELINE_UPLOAD_TYPES = ['report', 'publication'] as const

export type PipelineUploadType = (typeof PIPELINE_UPLOAD_TYPES)[number]

export function isPipelineUploadType(type: string): type is PipelineUploadType {
  return (PIPELINE_UPLOAD_TYPES as readonly string[]).includes(type)
}
