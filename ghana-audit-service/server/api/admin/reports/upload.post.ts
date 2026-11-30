import { handleBackgroundPdfUpload } from '../../../utils/pdfUploadHandler'

/**
 * Upload an A-G report PDF. Returns as soon as the bytes have arrived; the
 * file is then stored, thumbnailed and optimized in the background — see
 * handleBackgroundPdfUpload.
 */
export default defineEventHandler((event) => handleBackgroundPdfUpload(event, 'report'))
