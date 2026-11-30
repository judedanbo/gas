import { handleBackgroundPdfUpload } from '../../../utils/pdfUploadHandler'

/**
 * Upload a publication PDF (press statement, bulletin, manual, …). Works
 * exactly like an A-G report upload: it returns as soon as the bytes have
 * arrived, and the file is then stored, thumbnailed and optimized in the
 * background — see handleBackgroundPdfUpload.
 */
export default defineEventHandler((event) => handleBackgroundPdfUpload(event, 'publication'))
