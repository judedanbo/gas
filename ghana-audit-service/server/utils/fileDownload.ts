import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import type { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setHeader, type H3Event } from 'h3'
import { tryBlobSource } from './blobStorage'
import { internalError } from './errors'
import { logError } from './logger'
import { resolvePublicAsset } from './publicFiles'
import { recordDownload, type DownloadKind } from './analytics/recordDownload'

/**
 * What a stored file is sent as, by extension. Anything else goes out as an
 * opaque binary: these endpoints serve admin-supplied files from the site's
 * own origin, so a type the browser would render (HTML, SVG) must never be
 * taken from the file name.
 */
const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
}

/** Extension of a stored file URL, lowercased, ignoring any query or fragment. */
function fileExtension(fileUrl: string): string {
  return extname(fileUrl.split('?')[0].split('#')[0]).toLowerCase()
}

/** Content type a stored file is served with (see CONTENT_TYPES). */
function downloadContentType(fileUrl: string): string {
  return CONTENT_TYPES[fileExtension(fileUrl)] ?? 'application/octet-stream'
}

/**
 * File name the browser saves a download under: `baseName` plus the stored
 * file's extension, reduced to characters that are safe unquoted in a
 * Content-Disposition header.
 */
function downloadFileName(fileUrl: string, baseName: string): string {
  const name = baseName.replace(/[^\w.-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'document'
  const extension = fileExtension(fileUrl).replace(/[^.a-z0-9]/g, '')
  return `${name}${extension}`
}

export interface StoredFileDownload {
  /** Stored public-facing URL of the file, e.g. `/uploads/publications/x.pdf`. */
  fileUrl: string
  /** File name to save as, without extension (usually the record's slug). */
  baseName: string
  /** The download_events row to write once the file has been sent. */
  record: { kind: DownloadKind; targetId: number; slug?: string | null }
}

/**
 * Send the file behind a stored URL as a metered attachment: Azure Blob first,
 * then the on-disk public asset (Blob unconfigured, or a file that was never
 * migrated), the same order as the report and publication endpoints. The
 * download is logged to download_events when the response closes.
 *
 * Resolves to false, with nothing sent, when the file is in neither place, so
 * the caller decides what a missing file means. A storage failure is logged
 * and thrown as a generic 500, never passed on with the storage service's own
 * status or message.
 */
export async function sendStoredFile(
  event: H3Event,
  { fileUrl, baseName, record }: StoredFileDownload
): Promise<boolean> {
  let source: { stream: Readable; size: number } | null
  try {
    source = await openStoredFile(fileUrl)
  } catch (err) {
    throw internalError(`downloads:${record.kind}`, err)
  }
  if (!source) return false

  setHeader(event, 'Content-Type', downloadContentType(fileUrl))
  setHeader(event, 'Content-Length', source.size)
  setHeader(
    event,
    'Content-Disposition',
    `attachment; filename="${downloadFileName(fileUrl, baseName)}"`
  )
  setHeader(event, 'Cache-Control', 'private, no-store, must-revalidate')
  recordDownload(event, record)

  try {
    // pipeline(), not h3's sendStream(). sendStream() writes nothing when the
    // response has no socket yet, which is the case for a request that arrives
    // on a keep-alive connection before the previous response on it was ended
    // (a proxy reuses the connection as soon as it has the last byte): that
    // request would hang until the proxy gave up. A Node response buffers
    // until its socket is assigned. pipeline() also tears the storage read
    // down when the visitor cancels, and cuts the connection if storage fails
    // part-way, so the browser reports a failed download rather than keeping
    // a truncated file.
    await pipeline(source.stream, event.node.res)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ERR_STREAM_PREMATURE_CLOSE') {
      logError(`downloads:${record.kind}`, err)
    }
  }

  // The response was written (or abandoned) above; nothing left for h3 to send.
  event._handled = true
  return true
}

async function openStoredFile(fileUrl: string): Promise<{ stream: Readable; size: number } | null> {
  const blob = await tryBlobSource(fileUrl)
  if (blob) return { stream: blob.stream, size: blob.contentLength }

  const filePath = resolvePublicAsset(fileUrl)
  if (!filePath) return null

  // A stored URL that names a directory under public/ is not a document.
  const info = await stat(filePath)
  if (!info.isFile()) return null

  return { stream: createReadStream(filePath), size: info.size }
}
