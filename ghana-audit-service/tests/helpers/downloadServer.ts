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
 */
export async function serveDownloads(route: string, handler: EventHandler) {
  const router = createRouter().get(route, handler)
  const server = http.createServer(toNodeListener(createApp().use(router)))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  return {
    get(path: string): Promise<DownloadReply> {
      return new Promise((resolve, reject) => {
        http
          .get(`${origin}${path}`, (res) => {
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
    close: () => new Promise((resolve) => server.close(resolve))
  }
}

/**
 * Fake Azure ContainerClient holding `blobs` (key → content), for
 * `__setContainerClientForTests`. `requested` lists the keys that were asked
 * for; `failWith` makes every download fail with that error (an outage).
 */
export function fakeBlobContainer(blobs: Record<string, Buffer>, failWith?: Error) {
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
            readableStreamBody: Readable.from([blobs[key]], { objectMode: false }),
            contentLength: blobs[key].length,
            contentType: 'application/pdf'
          }
        }
      }
    }
  }
  return { client, requested }
}
