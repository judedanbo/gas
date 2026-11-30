import { existsSync } from 'node:fs'
import { cp, readdir, rm, stat, unlink } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { defineNuxtModule, useLogger } from '@nuxt/kit'
import { DOWNLOAD_ONLY_UPLOAD_DIRS } from '../server/utils/staticAssets'

/**
 * Keeps Nitro's static asset manifest in step with what a production build
 * actually ships, for the files that are downloads rather than assets.
 *
 * Nitro (`compressPublicAssets`) copies everything in `public/` to
 * `.output/public`, writes `.gz` and `.br` copies of every compressible MIME
 * type, then compiles a manifest of that directory into the server. Its static
 * handler answers from the manifest and runs ahead of all server middleware.
 * Two things go wrong for PDFs:
 *
 * 1. `application/pdf` is on Nitro's (hardcoded) compressible list, though a
 *    PDF is already compressed: the copies are the same size as the original,
 *    tripling the image for nothing. They used to be deleted by a `postbuild`
 *    script, after the manifest was compiled, so the manifest still listed
 *    them: any client that accepted gzip or brotli (every browser) was pointed
 *    at a deleted file and got an error, while a client that sent no
 *    Accept-Encoding got the PDF.
 * 2. The PDFs committed under `public/uploads/publications/` must only be
 *    downloaded through `/api/downloads/**`, which meters and records them
 *    (`BLOCKED_DIRECT_PATHS`, server/utils/staticAssets.ts). In the manifest,
 *    they were served by the static handler before the middleware that
 *    refuses those paths could run.
 *
 * So, on a production build:
 *
 * - The download-only folders are excluded from Nitro's public assets
 *   (`nitro.ignore`): never copied, compressed or listed.
 * - `nitro:build:public-assets` — after Nitro has copied and compressed the
 *   public assets, before it builds the server and the manifest — deletes the
 *   compressed copies of any other already-compressed file, and makes sure no
 *   download-only file is there to be listed.
 * - Nitro's `compiled` hook — the server and its manifest are written — copies
 *   the download-only folders into `.output/public` after all.
 *
 * That last step is why they are excluded from the manifest but not from the
 * build output: the files still have to be in the image. In Kubernetes the
 * `seed-public` init container copies `.output/public/uploads` onto the
 * uploads share, and `/api/downloads/**` reads them from there, or straight
 * from `.output/public` under Docker Compose (server/utils/publicFiles.ts),
 * whenever a file is not in Blob storage. Once every baked file is in Blob
 * (`npm run pdf:migrate-blob public/uploads`) and none is added to the
 * repository any more, the copy can go and the image shrinks by their size.
 *
 * `nuxt dev` is not affected: its dev server serves `public/` as it is.
 */

/** The download-only folders, relative to a public directory. */
export const DOWNLOAD_ONLY_PUBLIC_DIRS: readonly string[] = DOWNLOAD_ONLY_UPLOAD_DIRS.map(
  (dir) => `uploads/${dir}`
)

// Formats that are compressed already, so their .gz/.br copies are pure waste.
// Of these Nitro only compresses PDFs today (images, video, zip and woff are
// not on its list); the rest are here in case that list grows.
const COMPRESSED_FORMATS = ['.pdf', '.zip', '.mp4', '.webm', '.woff', '.woff2']
const COMPRESSED_COPY_SUFFIXES = ['.gz', '.br']

export interface FileTally {
  files: number
  bytes: number
}

/** Every file under `dir`, as absolute paths. Empty when `dir` does not exist. */
async function listFiles(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return []
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

async function tally(files: string[]): Promise<FileTally> {
  const sizes = await Promise.all(files.map(async (file) => (await stat(file)).size))
  return { files: files.length, bytes: sizes.reduce((total, size) => total + size, 0) }
}

function isCompressedCopyOfCompressedFormat(fileName: string): boolean {
  const suffix = COMPRESSED_COPY_SUFFIXES.find((candidate) => fileName.endsWith(candidate))
  if (!suffix) return false
  const original = fileName.slice(0, -suffix.length).toLowerCase()
  return COMPRESSED_FORMATS.some((format) => original.endsWith(format))
}

/**
 * Delete the `.gz` / `.br` copies Nitro made of already-compressed files
 * (`report.pdf.br`), leaving the originals and every other compressed asset
 * (`entry.js.br`) alone.
 */
export async function stripPrecompressedBinaries(publicDir: string): Promise<FileTally> {
  const copies = (await listFiles(publicDir)).filter(isCompressedCopyOfCompressedFormat)
  const removed = await tally(copies)
  await Promise.all(copies.map((file) => unlink(file)))
  return removed
}

/**
 * Delete the download-only folders from a public directory. Returns how many
 * files were in them.
 */
export async function removeDownloadOnlyFiles(publicDir: string): Promise<number> {
  let removed = 0
  for (const dir of DOWNLOAD_ONLY_PUBLIC_DIRS) {
    const target = join(publicDir, dir)
    removed += (await listFiles(target)).length
    await rm(target, { recursive: true, force: true })
  }
  return removed
}

/** Copy the download-only folders from the source public directory to the built one. */
export async function copyDownloadOnlyFiles(
  sourcePublicDir: string,
  outputPublicDir: string
): Promise<FileTally> {
  const copied: FileTally = { files: 0, bytes: 0 }
  for (const dir of DOWNLOAD_ONLY_PUBLIC_DIRS) {
    const source = join(sourcePublicDir, dir)
    const files = await tally(await listFiles(source))
    if (files.files === 0) continue
    await cp(source, join(outputPublicDir, dir), { recursive: true })
    copied.files += files.files
    copied.bytes += files.bytes
  }
  return copied
}

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

export default defineNuxtModule({
  meta: { name: 'download-only-assets' },
  setup(_options, nuxt) {
    if (nuxt.options.dev) return

    const logger = useLogger('download-only-assets')
    const sourcePublicDir = resolve(nuxt.options.srcDir, nuxt.options.dir.public)
    const shown = (path: string) => relative(nuxt.options.rootDir, path) || '.'

    nuxt.hook('nitro:config', (config) => {
      // Absolute patterns: Nitro resolves a relative one against its srcDir
      // (server/) and silently drops any that then points outside the public
      // directory. See the note on `nitro.ignore` in nuxt.config.ts.
      config.ignore = [
        ...(config.ignore ?? []),
        ...DOWNLOAD_ONLY_PUBLIC_DIRS.map((dir) => `${join(sourcePublicDir, dir)}/**`)
      ]
    })

    nuxt.hook('nitro:build:public-assets', async (nitro) => {
      const outputPublicDir = nitro.options.output.publicDir

      // The ignore patterns above should have kept these out. A file that is
      // here now would be listed in the manifest and served to anyone who asks.
      const listed = await removeDownloadOnlyFiles(outputPublicDir)
      if (listed > 0) {
        logger.warn(
          `${listed} file(s) in the download-only folders had been copied to ${shown(outputPublicDir)} as public assets, and were removed again. The nitro.ignore patterns in modules/download-only-assets.ts no longer apply; fix them, or every build compresses these files for nothing.`
        )
      }

      const stripped = await stripPrecompressedBinaries(outputPublicDir)
      if (stripped.files > 0) {
        logger.info(
          `Removed ${stripped.files} compressed copies of already-compressed files (${megabytes(stripped.bytes)}) from ${shown(outputPublicDir)}`
        )
      }
    })

    nuxt.hook('nitro:init', (nitro) => {
      // Registered on this Nitro instance only: the prerenderer is a second
      // instance that builds first, and a copy made then would be compressed
      // and listed by the real build.
      nitro.hooks.hook('compiled', async () => {
        const outputPublicDir = nitro.options.output.publicDir
        const copied = await copyDownloadOnlyFiles(sourcePublicDir, outputPublicDir)
        if (copied.files > 0) {
          logger.info(
            `Added ${copied.files} download-only file(s) (${megabytes(copied.bytes)}) to ${shown(outputPublicDir)}, outside the static asset manifest`
          )
        }
      })
    })
  }
})
