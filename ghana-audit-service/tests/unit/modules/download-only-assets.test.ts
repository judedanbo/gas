// @vitest-environment node
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DOWNLOAD_ONLY_PUBLIC_DIRS,
  copyDownloadOnlyFiles,
  removeDownloadOnlyFiles,
  stripPrecompressedBinaries
} from '~/modules/download-only-assets'
import { BLOCKED_DIRECT_PATHS } from '~/server/utils/staticAssets'

let root: string

async function write(path: string, content = 'x') {
  const file = join(root, path)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, content)
}

/** Every file under `dir` (relative to the temp root), as sorted relative paths. */
async function files(dir: string): Promise<string[]> {
  const base = join(root, dir)
  if (!existsSync(base)) return []
  const entries = await readdir(base, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(base.length + 1))
    .sort()
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'download-only-assets-'))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('stripPrecompressedBinaries', () => {
  it('deletes the compressed copies of PDFs and keeps the PDFs', async () => {
    await write('out/docs/plan.pdf', 'pdf')
    await write('out/docs/plan.pdf.gz', 'gzip')
    await write('out/docs/plan.pdf.br', 'brotli!')
    await write('out/docs/SCAN.PDF', 'pdf')
    await write('out/docs/SCAN.PDF.br', 'br')

    const removed = await stripPrecompressedBinaries(join(root, 'out'))

    expect(await files('out')).toEqual(['docs/SCAN.PDF', 'docs/plan.pdf'])
    expect(removed).toEqual({ files: 3, bytes: 'gzip'.length + 'brotli!'.length + 'br'.length })
  })

  it('leaves the compressed copies of text assets alone', async () => {
    await write('out/_nuxt/entry.js')
    await write('out/_nuxt/entry.js.gz')
    await write('out/_nuxt/entry.js.br')
    await write('out/about/index.html.br')
    // A file that merely ends in .gz is not a copy of anything.
    await write('out/data/archive.gz')

    const removed = await stripPrecompressedBinaries(join(root, 'out'))

    expect(removed).toEqual({ files: 0, bytes: 0 })
    expect(await files('out')).toHaveLength(5)
  })

  it('does nothing when the directory does not exist', async () => {
    expect(await stripPrecompressedBinaries(join(root, 'missing'))).toEqual({ files: 0, bytes: 0 })
  })
})

describe('removeDownloadOnlyFiles', () => {
  it('empties the download-only folders and nothing else', async () => {
    await write('out/uploads/publications/bulletin.pdf')
    await write('out/uploads/publications/bulletin.pdf.br')
    await write('out/uploads/reports/2025/annual.pdf')
    await write('out/uploads/images/photo.jpg')
    await write('out/uploads/thumbnails/cover.png')
    await write('out/favicon.ico')

    expect(await removeDownloadOnlyFiles(join(root, 'out'))).toBe(3)
    expect(await files('out')).toEqual([
      'favicon.ico',
      'uploads/images/photo.jpg',
      'uploads/thumbnails/cover.png'
    ])
  })

  it('reports nothing removed when the folders are not there', async () => {
    await write('out/uploads/images/photo.jpg')

    expect(await removeDownloadOnlyFiles(join(root, 'out'))).toBe(0)
    expect(await files('out')).toEqual(['uploads/images/photo.jpg'])
  })
})

describe('copyDownloadOnlyFiles', () => {
  it('copies the download-only folders, and only those, into the build output', async () => {
    await write('public/uploads/publications/bulletin.pdf', 'bulletin')
    await write('public/uploads/reports/2025/annual.pdf', 'annual report')
    await write('public/uploads/images/photo.jpg', 'photo')
    await write('public/robots.txt', 'robots')
    await write('out/uploads/images/photo.jpg', 'photo')

    const copied = await copyDownloadOnlyFiles(join(root, 'public'), join(root, 'out'))

    expect(copied).toEqual({ files: 2, bytes: 'bulletin'.length + 'annual report'.length })
    expect(await files('out')).toEqual([
      'uploads/images/photo.jpg',
      'uploads/publications/bulletin.pdf',
      'uploads/reports/2025/annual.pdf'
    ])
    expect(await readFile(join(root, 'out/uploads/publications/bulletin.pdf'), 'utf8')).toBe(
      'bulletin'
    )
  })

  it('creates nothing when the site ships no download-only files', async () => {
    await write('public/uploads/images/photo.jpg')
    await mkdir(join(root, 'public/uploads/publications'), { recursive: true })

    const copied = await copyDownloadOnlyFiles(join(root, 'public'), join(root, 'out'))

    expect(copied).toEqual({ files: 0, bytes: 0 })
    expect(existsSync(join(root, 'out'))).toBe(false)
  })
})

describe('files committed to the download-only folders', () => {
  // The build keeps these folders out of the static asset manifest, so a direct
  // request falls through to the rate-limit middleware. Each file must be one
  // it refuses, or the visitor gets the 404 page instead of being told to use
  // the download link.
  it('are all refused by the direct-request rule', async () => {
    const publicDir = fileURLToPath(new URL('../../../public', import.meta.url))

    for (const dir of DOWNLOAD_ONLY_PUBLIC_DIRS) {
      const folder = join(publicDir, dir)
      if (!existsSync(folder)) continue
      const entries = await readdir(folder, { recursive: true, withFileTypes: true })
      const urls = entries
        .filter((entry) => entry.isFile())
        .map((entry) => `/${dir}${join(entry.parentPath, entry.name).slice(folder.length)}`)

      for (const url of urls) {
        expect(BLOCKED_DIRECT_PATHS.test(url), url).toBe(true)
      }
    }
  })
})
