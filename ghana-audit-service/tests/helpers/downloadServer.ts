import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { Readable } from 'node:stream'
import { createApp, createRouter, toNodeListener, type EventHandler } from 'h3'

export interface DownloadReply {
  status: number
  headers: http.IncomingHttpHeaders
  body: Buffer
}

/**
 * Put a download handler behind a real HTTP server, so headers and streaming
 * behave as they do in production. Redirects are returned, not followed.
 *
 * Every request goes over one kept-alive connection, the way a reverse proxy
 * talks to the app: the next request is sent as soon as the previous body is
 * complete, which can be before the server has ended that response.
 */
export async function serveDownloads(route: string, handler: EventHandler) {
  const router = createRouter().get(route, handler)
  const server = http.createServer(toNodeListener(createApp().use(router)))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 })

  return {
    get(path: string): Promise<DownloadReply> {
      return new Promise((resolve, reject) => {
        http
          .get(`${origin}${path}`, { agent }, (res) => {
            const chunks: Buffer[] = []
            res.on('data', (chunk: Buffer) => chunks.push(chunk))
            res.on('end', () =>
              resolve({
                status: res.statusCode ?? 0,
                headers: res.headers,
                body: Buffer.concat(chunks)
              })
            )
            res.on('error', reject)
          })
          .on('error', reject)
      })
    },
    close: () => {
      agent.destroy()
      return new Promise((resolve) => server.close(resolve))
    }
  }
}

/**
 * A stream that hands over all of `content` at once and ends `endDelayMs`
 * later: the gap there always is between the last byte of a file and the end
 * of its stream, made wide enough to act in.
 */
function streamEndingLate(content: Buffer, endDelayMs: number): Readable {
  const stream = new Readable({ read() {} })
  stream.push(content)
  setTimeout(() => stream.push(null), endDelayMs)
  return stream
}

/**
 * Fake Azure ContainerClient holding `blobs` (key → content), for
 * `__setContainerClientForTests`. `requested` lists the keys that were asked
 * for; `failWith` makes every download fail with that error (an outage);
 * `endDelayMs` delays the end of each download stream (see streamEndingLate).
 */
export function fakeBlobContainer(
  blobs: Record<string, Buffer>,
  { failWith, endDelayMs }: { failWith?: Error; endDelayMs?: number } = {}
) {
  const requested: string[] = []
  const client = {
    getBlobClient(key: string) {
      return {
        async download() {
          requested.push(key)
          if (failWith) throw failWith
          if (!(key in blobs)) {
            throw Object.assign(new Error('BlobNotFound'), { statusCode: 404 })
          }
          return {
            readableStreamBody: endDelayMs
              ? streamEndingLate(blobs[key], endDelayMs)
              : Readable.from([blobs[key]], { objectMode: false }),
            contentLength: blobs[key].length,
            contentType: 'application/pdf'
          }
        }
      }
    }
  }
  return { client, requested }
}
