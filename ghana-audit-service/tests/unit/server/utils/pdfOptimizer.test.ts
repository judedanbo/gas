import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  existsSync,
  readdirSync,
  promises as fs
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  COMPRESS_RUN_PAGES,
  optimizeReportPdf,
  PdfOptimizerError,
  __setExecRunnerForTests,
  type ExecResult,
  type ExecRunner
} from '~/server/utils/pdfOptimizer'

type ExecOptions = Parameters<ExecRunner>[2]

// Each matcher consumes one execFile call in order. Handlers can throw, are
// responsible for writing any files the real binary would have produced, and
// can return either an ExecResult or a Promise<ExecResult>.
type Matcher = (
  bin: string,
  args: string[],
  options?: ExecOptions
) => ExecResult | Promise<ExecResult>

let queue: Matcher[] = []
let workDirs: string[] = []

function programExec(matchers: Matcher[]) {
  queue = matchers
}

function trackTmp(): string {
  const dir = mkdtempSync(join(tmpdir(), 'gas-pdftest-'))
  workDirs.push(dir)
  return dir
}

beforeEach(() => {
  queue = []
  workDirs = []
  __setExecRunnerForTests(async (bin, args, options) => {
    const handler = queue.shift()
    if (!handler) {
      throw new Error(`Unexpected execFile call: ${bin} ${args.join(' ')}`)
    }
    const res = await handler(bin, args, options)
    return { stdout: res.stdout ?? '', stderr: res.stderr ?? '' }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  __setExecRunnerForTests(null)
  for (const d of workDirs) {
    rmSync(d, { recursive: true, force: true })
  }
})

function makeInputPdf(size = 1024): string {
  const dir = trackTmp()
  const file = join(dir, 'in.pdf')
  // Bytes don't matter — we never call the real toolchain.
  writeFileSync(file, Buffer.alloc(size, 0x25))
  return file
}

function pdfinfoResult(pages: number): string {
  return [
    'Creator:        test',
    'Producer:       test',
    `Pages:          ${pages}`,
    'Page size:      612 x 792 pts'
  ].join('\n')
}

// qpdf --json=2 --json-key=outlines output. A non-empty `outlines` array means
// the document has bookmarks: `count` top-level entries that each lead to a
// page, `nested` more under the first, and `broken` whose page no longer
// exists (qpdf reports those with a null target).
function qpdfOutlines(count = 0, nested = 0, broken = 0): string {
  return JSON.stringify({
    version: 2,
    outlines: [
      ...Array.from({ length: count }, (_, i) => ({
        title: `Item ${i + 1}`,
        destpageposfrom1: i + 1,
        kids:
          i === 0
            ? Array.from({ length: nested }, (_, k) => ({
                title: `Item 1.${k + 1}`,
                destpageposfrom1: 1,
                kids: []
              }))
            : []
      })),
      ...Array.from({ length: broken }, (_, i) => ({
        title: `Gone ${i + 1}`,
        destpageposfrom1: null,
        kids: []
      }))
    ]
  })
}

function writeSplitPages(outDir: string, pages: number) {
  mkdirSync(outDir, { recursive: true })
  for (let i = 1; i <= pages; i++) {
    writeFileSync(join(outDir, `page-${i}.pdf`), `PAGE-${i}`)
  }
}

describe('optimizeReportPdf', () => {
  it('rejects when the input file does not exist', async () => {
    await expect(optimizeReportPdf('/tmp/does-not-exist-12345.pdf')).rejects.toBeInstanceOf(
      PdfOptimizerError
    )
  })

  // A 3-page PDF with bookmarks: page 2 is native, page 3 a scan. By default
  // it is compressed whole — Ghostscript reads the input itself, nothing is
  // OCRed or merged — and `outlinesAfter` is what qpdf then finds in the
  // result (which Ghostscript wrote 800 bytes long).
  function bookmarkedProgram(
    gsCalls: string[][],
    outlinesAfter: string,
    outlinesBefore = qpdfOutlines(2, 1)
  ): Matcher[] {
    return [
      () => ({ stdout: pdfinfoResult(3), stderr: '' }),
      // qpdf outlines → by default 2 bookmarks, one with a nested entry: 3 in all
      () => ({ stdout: outlinesBefore, stderr: '' }),
      (_b, args) => {
        writeSplitPages(args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, ''), 3)
        return { stdout: '', stderr: '' }
      },
      // classify page 2: pdftotext → native
      () => ({ stdout: 'Plenty of vector text here for the classifier.', stderr: '' }),
      // classify page 3: no text, no fonts, one image → scanned
      () => ({ stdout: '', stderr: '' }),
      () => ({
        stdout: 'name type encoding emb sub uni object ID\n--- --- --- --- --- --- ---',
        stderr: ''
      }),
      () => ({
        stdout:
          'page num  type  width height\n--- ---  ---  ----- ------\n   3   0 image  2480  3508',
        stderr: ''
      }),
      // gs, straight on the input
      (bin, args) => {
        gsCalls.push([bin, ...args])
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(800, 0x21))
        return { stdout: '', stderr: '' }
      },
      // qpdf outlines of the compressed file
      () => ({ stdout: outlinesAfter, stderr: '' }),
      () => ({ stdout: pdfinfoResult(3), stderr: '' })
    ]
  }

  it('compresses a PDF with bookmarks as one document, so they are kept (default)', async () => {
    const input = makeInputPdf(2048)
    const gsCalls: string[][] = []
    programExec(bookmarkedProgram(gsCalls, qpdfOutlines(2, 1)))

    const phases: string[] = []
    const result = await optimizeReportPdf(input, { onProgress: (e) => phases.push(e.phase) })

    // Ghostscript read the original, not a page-by-page reassembly (which
    // would have lost the outline) — and no page was rasterized for OCR:
    // the exec queue holds no pdftoppm, tesseract or merge call.
    expect(gsCalls).toHaveLength(1)
    expect(gsCalls[0][0]).toBe('gs')
    expect(gsCalls[0].at(-1)).toBe(input)
    expect(phases).toEqual(['inspect', 'split', 'classify', 'classify', 'compress', 'done'])

    expect(result).toMatchObject({
      bookmarksKept: true,
      // The scan stays a scan, and is reported so the admin can choose OCR.
      ocrSkippedPages: 1,
      scannedPages: 1,
      nativePages: 2,
      ocrFailedPages: 0,
      pageCount: 3,
      skippedCompression: false,
      optimizedSize: 800
    })
    expect((await fs.stat(input)).size).toBe(800)
  })

  it('leaves the original alone (HAS_BOOKMARKS) when compression would lose bookmarks', async () => {
    const input = makeInputPdf(2048)
    // Ghostscript's output has only the two top-level entries left.
    programExec(bookmarkedProgram([], qpdfOutlines(2, 0)))

    await expect(optimizeReportPdf(input)).rejects.toMatchObject({ code: 'HAS_BOOKMARKS' })

    // Smaller result in hand, but the input was never replaced.
    expect((await fs.stat(input)).size).toBe(2048)
  })

  // PDFs cut down with a page-extraction tool keep bookmarks to the pages
  // that were removed. Ghostscript drops those; nothing of use is lost, so
  // they must not leave the file unoptimized.
  it('does not hold a PDF back over bookmarks that were already broken', async () => {
    const input = makeInputPdf(2048)
    programExec(
      bookmarkedProgram(
        [],
        // after: the three working bookmarks, the broken one gone
        qpdfOutlines(2, 1),
        // before: three working bookmarks and one to a page that is gone
        qpdfOutlines(2, 1, 1)
      )
    )

    const result = await optimizeReportPdf(input)

    expect(result).toMatchObject({ bookmarksKept: true, skippedCompression: false })
    expect((await fs.stat(input)).size).toBe(800)
  })

  it('takes the page-by-page route when no bookmark leads anywhere', async () => {
    const input = makeInputPdf(1024)
    const events: Array<{ phase: string; hasBookmarks?: boolean }> = []

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      // An outline, but every entry points at a page that is gone.
      () => ({ stdout: qpdfOutlines(0, 0, 2), stderr: '' }),
      (_b, args) => {
        writeSplitPages(args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, ''), 2)
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: 'enough text to call native here.', stderr: '' }),
      // qpdf merge, then gs on the merged pages: the full route
      (_b, args) => {
        writeFileSync(args[args.length - 1], Buffer.alloc(800, 0x21))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(500, 0x21))
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    const result = await optimizeReportPdf(input, { onProgress: (e) => events.push(e) })

    expect(result).toMatchObject({ bookmarksKept: false, ocrSkippedPages: 0 })
    expect(events.map((e) => e.phase)).toContain('merge')
    // Still reported as having an outline, for what that is worth.
    expect(events[0]).toMatchObject({ phase: 'inspect', hasBookmarks: true })
  })

  it('does not swap in a compressed file whose bookmarks cannot be read back', async () => {
    const input = makeInputPdf(2048)
    programExec(bookmarkedProgram([], 'not json'))

    await expect(optimizeReportPdf(input)).rejects.toMatchObject({ code: 'HAS_BOOKMARKS' })
    expect((await fs.stat(input)).size).toBe(2048)
  })

  it('reports MISSING_BINARY when qpdf is not installed', async () => {
    const input = makeInputPdf()
    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      // qpdf outlines (first qpdf call) → ENOENT
      () => {
        const err = Object.assign(new Error('spawn qpdf ENOENT'), {
          code: 'ENOENT',
          path: 'qpdf'
        })
        throw err
      }
    ])
    await expect(optimizeReportPdf(input)).rejects.toMatchObject({
      code: 'MISSING_BINARY'
    })
  })

  it('treats a fully-native PDF as native and skips OCR', async () => {
    const input = makeInputPdf(2048)

    programExec([
      // 1. pdfinfo (2 pages)
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      // 2. qpdf outlines → none
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      // 3. qpdf split -> emulate by writing both pages
      (_bin, args) => {
        const outPattern = args[args.length - 1]
        const outDir = outPattern.replace(/[\\/]page-%d\.pdf$/, '')
        writeSplitPages(outDir, 2)
        return { stdout: '', stderr: '' }
      },
      // 4. classify page 2: pdftotext returns plenty of text → native
      () => ({
        stdout: 'Lorem ipsum dolor sit amet consectetur adipiscing elit.',
        stderr: ''
      }),
      // 5. qpdf concat -> emulate writing combined.pdf
      (_b, args) => {
        const out = args[args.length - 1]
        writeFileSync(out, Buffer.alloc(1500, 0x21))
        return { stdout: '', stderr: '' }
      },
      // 6. gs -> write a smaller optimized.pdf
      (_b, args) => {
        const outArg = args.find((a) => a.startsWith('-sOutputFile='))!
        const out = outArg.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(800, 0x21))
        return { stdout: '', stderr: '' }
      },
      // 7. pdfinfo sanity check on optimized.pdf
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    const events: string[] = []
    const result = await optimizeReportPdf(input, {
      onProgress: (e) => events.push(`${e.phase}:${'kind' in e ? e.kind : ''}`)
    })

    expect(result.pageCount).toBe(2)
    expect(result.scannedPages).toBe(0)
    expect(result.nativePages).toBe(2) // cover + 1 body page
    expect(result.nativePages + result.scannedPages).toBe(result.pageCount)
    expect(result.optimizedSize).toBeLessThan(result.originalSize)
    expect(result.skippedCompression).toBe(false)
    expect(events).toContain('classify:native')
    expect(events.some((e) => e.startsWith('ocr:'))).toBe(false)
  })

  it('OCRs a scanned page (no text, no fonts, has images)', async () => {
    const input = makeInputPdf(4096)

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      (_b, args) => {
        const outDir = args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, '')
        writeSplitPages(outDir, 2)
        return { stdout: '', stderr: '' }
      },
      // classify page 2: pdftotext → empty
      () => ({ stdout: '', stderr: '' }),
      // classify page 2: pdffonts → header only
      () => ({
        stdout: 'name type encoding emb sub uni object ID\n--- --- --- --- --- --- ---',
        stderr: ''
      }),
      // classify page 2: pdfimages → 1 image row
      () => ({
        stdout:
          'page num  type  width height\n--- ---  ---  ----- ------\n   2   0 image  2480  3508',
        stderr: ''
      }),
      // ocr page 2: pdftoppm → write .pgm
      (_b, args) => {
        const prefix = args[args.length - 1]
        const renderDir = prefix.substring(0, prefix.lastIndexOf('/'))
        const base = prefix.substring(prefix.lastIndexOf('/') + 1)
        mkdirSync(renderDir, { recursive: true })
        writeFileSync(join(renderDir, `${base}-1.pgm`), 'P5\n')
        return { stdout: '', stderr: '' }
      },
      // ocr page 2: tesseract → write {prefix}.pdf
      (_b, args) => {
        const prefix = args[1]
        writeFileSync(`${prefix}.pdf`, Buffer.alloc(256, 0xff))
        return { stdout: '', stderr: '' }
      },
      // qpdf merge
      (_b, args) => {
        writeFileSync(args[args.length - 1], Buffer.alloc(2000, 0x22))
        return { stdout: '', stderr: '' }
      },
      // gs → smaller
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(1024, 0x22))
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    const result = await optimizeReportPdf(input)

    expect(result.scannedPages).toBe(1)
    expect(result.nativePages).toBe(1) // cover page (preserved) counts as native
    expect(result.nativePages + result.scannedPages).toBe(result.pageCount)
    expect(result.optimizedSize).toBeLessThan(result.originalSize)
  })

  it('falls back to the original page when OCR fails for a single page', async () => {
    const input = makeInputPdf(4096)

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      (_b, args) => {
        const outDir = args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, '')
        writeSplitPages(outDir, 2)
        return { stdout: '', stderr: '' }
      },
      // classify page 2: pdftotext → empty, pdffonts → none, pdfimages → 1 image
      () => ({ stdout: '', stderr: '' }),
      () => ({
        stdout: 'name type encoding emb sub uni object ID\n--- --- --- --- --- --- ---',
        stderr: ''
      }),
      () => ({
        stdout:
          'page num  type  width height\n--- ---  ---  ----- ------\n   2   0 image  2480  3508',
        stderr: ''
      }),
      // ocr page 2: pdftoppm → write .pgm
      (_b, args) => {
        const prefix = args[args.length - 1]
        const renderDir = prefix.substring(0, prefix.lastIndexOf('/'))
        const base = prefix.substring(prefix.lastIndexOf('/') + 1)
        mkdirSync(renderDir, { recursive: true })
        writeFileSync(join(renderDir, `${base}-1.pgm`), 'P5\n')
        return { stdout: '', stderr: '' }
      },
      // ocr page 2: tesseract → transient failure (NOT a missing binary)
      () => {
        throw new Error('tesseract timed out on dense page')
      },
      // qpdf merge — job continues with the original page file
      (_b, args) => {
        writeFileSync(args[args.length - 1], Buffer.alloc(2000, 0x22))
        return { stdout: '', stderr: '' }
      },
      // gs → smaller
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(1024, 0x22))
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    const ocrEvents: Array<{ page: number; failed?: boolean }> = []
    const result = await optimizeReportPdf(input, {
      onProgress: (e) => {
        if (e.phase === 'ocr') ocrEvents.push({ page: e.page, failed: e.failed })
      }
    })

    expect(result.ocrFailedPages).toBe(1)
    // The failed page fell back to its original split file and counts as kept.
    expect(result.scannedPages).toBe(0)
    expect(result.nativePages).toBe(2)
    expect(result.nativePages + result.scannedPages).toBe(result.pageCount)
    expect(ocrEvents).toEqual([{ page: 2, failed: true }])
  })

  it('still fails the whole job when tesseract itself is missing', async () => {
    const input = makeInputPdf(4096)

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      (_b, args) => {
        const outDir = args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, '')
        writeSplitPages(outDir, 2)
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: '', stderr: '' }),
      () => ({
        stdout: 'name type encoding emb sub uni object ID\n--- --- --- --- --- --- ---',
        stderr: ''
      }),
      () => ({
        stdout:
          'page num  type  width height\n--- ---  ---  ----- ------\n   2   0 image  2480  3508',
        stderr: ''
      }),
      (_b, args) => {
        const prefix = args[args.length - 1]
        const renderDir = prefix.substring(0, prefix.lastIndexOf('/'))
        const base = prefix.substring(prefix.lastIndexOf('/') + 1)
        mkdirSync(renderDir, { recursive: true })
        writeFileSync(join(renderDir, `${base}-1.pgm`), 'P5\n')
        return { stdout: '', stderr: '' }
      },
      // tesseract → ENOENT: every page would fail, so the job must error
      () => {
        throw Object.assign(new Error('spawn tesseract ENOENT'), {
          code: 'ENOENT',
          path: 'tesseract'
        })
      }
    ])

    await expect(optimizeReportPdf(input)).rejects.toMatchObject({
      code: 'MISSING_BINARY'
    })
  })

  it('keeps the original when Ghostscript output grows the file', async () => {
    const input = makeInputPdf(1024)

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      (_b, args) => {
        const outDir = args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, '')
        writeSplitPages(outDir, 2)
        return { stdout: '', stderr: '' }
      },
      () => ({
        stdout: 'Plenty of vector text here for the classifier to call native.',
        stderr: ''
      }),
      (_b, args) => {
        writeFileSync(args[args.length - 1], Buffer.alloc(900, 0x21))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(2048, 0x21))
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    const result = await optimizeReportPdf(input)
    expect(result.skippedCompression).toBe(true)
    expect(result.optimizedSize).toBe(result.originalSize)
    expect(result.savedBytes).toBe(0)
    // Original file should still be on disk untouched.
    expect(existsSync(input)).toBe(true)
    const stat = await fs.stat(input)
    expect(stat.size).toBe(1024)
  })

  it('aborts when gs returns a different page count (sanity check)', async () => {
    const input = makeInputPdf(2048)
    programExec([
      () => ({ stdout: pdfinfoResult(3), stderr: '' }),
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      (_b, args) => {
        const outDir = args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, '')
        writeSplitPages(outDir, 3)
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: 'Long enough text to call native.', stderr: '' }),
      () => ({ stdout: 'Long enough text to call native.', stderr: '' }),
      (_b, args) => {
        writeFileSync(args[args.length - 1], Buffer.alloc(900, 0x21))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(800, 0x22))
        return { stdout: '', stderr: '' }
      },
      // pdfinfo sanity → wrong page count (2 instead of 3)
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    await expect(optimizeReportPdf(input)).rejects.toMatchObject({
      code: 'PAGE_COUNT_MISMATCH'
    })
  })

  it('allows optimization to proceed when allowDropBookmarks is set', async () => {
    const input = makeInputPdf(1024)

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      // qpdf outlines → bookmarks present, but allowDropBookmarks overrides
      () => ({ stdout: qpdfOutlines(2), stderr: '' }),
      (_b, args) => {
        const outDir = args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, '')
        writeSplitPages(outDir, 2)
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: 'enough text to call native here.', stderr: '' }),
      (_b, args) => {
        writeFileSync(args[args.length - 1], Buffer.alloc(800, 0x21))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(500, 0x21))
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    // The page-by-page route ran (split, classify, merge, gs): the queue is
    // only consumed in full that way.
    const result = await optimizeReportPdf(input, { allowDropBookmarks: true })
    expect(result.optimizedSize).toBeLessThan(result.originalSize)
    expect(result).toMatchObject({ bookmarksKept: false, ocrSkippedPages: 0 })
  })

  describe('long documents', () => {
    const NATIVE_TEXT = { stdout: 'Plenty of vector text here for the classifier.', stderr: '' }

    /** Runs a native PDF of `pages` pages; records each qpdf merge and gs call. */
    async function optimizeNative(pages: number) {
      const input = makeInputPdf(4096)
      const merges: Array<{ inputs: string[]; out: string }> = []
      const gsInputs: string[] = []

      __setExecRunnerForTests(async (bin, args) => {
        if (bin === 'pdfinfo') return { stdout: pdfinfoResult(pages), stderr: '' }
        if (bin === 'pdftotext') return NATIVE_TEXT
        if (bin === 'gs') {
          const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
          gsInputs.push(args.at(-1)!)
          writeFileSync(out, Buffer.alloc(100, 0x21))
          return { stdout: '', stderr: '' }
        }
        if (bin === 'qpdf' && args.includes('--json-key=outlines')) {
          return { stdout: qpdfOutlines(0), stderr: '' }
        }
        if (bin === 'qpdf' && args.includes('--split-pages=1')) {
          writeSplitPages(args.at(-1)!.replace(/[\\/]page-%d\.pdf$/, ''), pages)
          return { stdout: '', stderr: '' }
        }
        if (bin === 'qpdf' && args.includes('--pages')) {
          const inputs = args.slice(args.indexOf('--pages') + 1, args.indexOf('--'))
          merges.push({ inputs, out: args.at(-1)! })
          writeFileSync(args.at(-1)!, Buffer.alloc(200, 0x21))
          return { stdout: '', stderr: '' }
        }
        throw new Error(`Unexpected execFile call: ${bin} ${args.join(' ')}`)
      })

      const phases: string[] = []
      const result = await optimizeReportPdf(input, {
        onProgress: (e) => e.phase !== 'classify' && phases.push(e.phase)
      })
      return { result, merges, gsInputs, phases }
    }

    const pageNumber = (path: string) => Number(/page-(\d+)\.pdf$/.exec(path)![1])

    it('compresses a document that fits one run in a single Ghostscript call', async () => {
      const { merges, gsInputs, phases } = await optimizeNative(COMPRESS_RUN_PAGES)

      expect(merges).toHaveLength(1)
      expect(merges[0].inputs).toHaveLength(COMPRESS_RUN_PAGES)
      expect(gsInputs).toEqual([merges[0].out])
      expect(phases).toEqual(['inspect', 'split', 'merge', 'compress', 'done'])
    })

    // Ghostscript's memory grows with every page of a run; unbounded, a long
    // scan gets the pod OOM-killed and is never optimized at all.
    it('compresses a longer document in bounded runs of pages and joins them in order', async () => {
      const pages = COMPRESS_RUN_PAGES * 2 + 5
      const { result, merges, gsInputs, phases } = await optimizeNative(pages)

      // Three runs of pages, then one merge of the three compressed parts.
      expect(merges).toHaveLength(4)
      const [first, second, third, join] = merges
      expect(first.inputs).toHaveLength(COMPRESS_RUN_PAGES)
      expect(second.inputs).toHaveLength(COMPRESS_RUN_PAGES)
      expect(third.inputs).toHaveLength(5)
      // No run was handed more pages than the bound, and no page was lost,
      // repeated or reordered on the way.
      expect([...first.inputs, ...second.inputs, ...third.inputs].map(pageNumber)).toEqual(
        Array.from({ length: pages }, (_, i) => i + 1)
      )

      // Each run was compressed on its own…
      expect(gsInputs).toEqual([first.out, second.out, third.out])
      // …and the final file is the compressed parts, in page order.
      expect(join.inputs.map((path) => /part-(\d+)\.pdf$/.exec(path)![1])).toEqual(['0', '1', '2'])

      // A progress event per run keeps the stall watchdog informed.
      expect(phases).toEqual([
        'inspect',
        'split',
        'merge',
        'compress',
        'compress',
        'compress',
        'done'
      ])
      expect(result).toMatchObject({
        pageCount: pages,
        nativePages: pages,
        skippedCompression: false
      })
    })
  })

  // A 2-page native run whose Ghostscript output (800 bytes) is smaller than
  // a 2048-byte input, so the replace step runs. Records every qpdf argv.
  function nativeShrinkProgram(qpdfCalls: string[][]): Matcher[] {
    return [
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      (_b, args) => {
        qpdfCalls.push(args)
        return { stdout: qpdfOutlines(0), stderr: '' }
      },
      (_b, args) => {
        qpdfCalls.push(args)
        writeSplitPages(args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, ''), 2)
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: 'Plenty of vector text here for the classifier.', stderr: '' }),
      (_b, args) => {
        qpdfCalls.push(args)
        writeFileSync(args[args.length - 1], Buffer.alloc(1500, 0x21))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(800, 0x21))
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ]
  }

  it('treats qpdf "succeeded with warnings" (exit 3) as success on every qpdf call', async () => {
    // A PDF with e.g. a wrong startxref offset: qpdf repairs it, writes correct
    // output and exits 3 — which used to fail the job with SPLIT_FAILED.
    const input = makeInputPdf(2048)
    const qpdfCalls: string[][] = []
    programExec(nativeShrinkProgram(qpdfCalls))

    await optimizeReportPdf(input)

    expect(qpdfCalls).toHaveLength(3) // outlines, split, merge
    for (const args of qpdfCalls) expect(args).toContain('--warning-exit-0')
  })

  it('runs Tesseract single-threaded at the render DPI and frees each page render', async () => {
    const input = makeInputPdf(4096)
    let renderedPath = ''
    let pdftoppmArgs: string[] = []
    let tesseract: { args: string[]; options?: ExecOptions } | null = null

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      (_b, args) => {
        writeSplitPages(args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, ''), 2)
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: '', stderr: '' }),
      () => ({
        stdout: 'name type encoding emb sub uni object ID\n--- --- --- --- --- --- ---',
        stderr: ''
      }),
      () => ({
        stdout:
          'page num  type  width height\n--- ---  ---  ----- ------\n   2   0 image  2480  3508',
        stderr: ''
      }),
      (_b, args) => {
        pdftoppmArgs = args
        const prefix = args[args.length - 1]
        mkdirSync(dirname(prefix), { recursive: true })
        renderedPath = `${prefix}-1.pgm`
        writeFileSync(renderedPath, 'P5\n')
        return { stdout: '', stderr: '' }
      },
      (_b, args, options) => {
        tesseract = { args, options }
        writeFileSync(`${args[1]}.pdf`, Buffer.alloc(256, 0xff))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        // By merge time the ~9MB-per-page render must already be gone.
        expect(existsSync(renderedPath)).toBe(false)
        writeFileSync(args[args.length - 1], Buffer.alloc(2000, 0x22))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(1024, 0x22))
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: pdfinfoResult(2), stderr: '' })
    ])

    const result = await optimizeReportPdf(input)

    expect(result.scannedPages).toBe(1)
    expect(pdftoppmArgs.slice(0, 2)).toEqual(['-r', '300'])
    // PGM carries no DPI: without --dpi Tesseract lays the page out at 70 DPI.
    const { args, options } = tesseract!
    expect(args[args.indexOf('--dpi') + 1]).toBe('300')
    expect(options?.env?.OMP_THREAD_LIMIT).toBe('1')
  })

  it('replaces a source on another filesystem (EXDEV) through a staging copy', async () => {
    const input = makeInputPdf(2048)
    programExec(nativeShrinkProgram([]))
    const rename = vi.spyOn(fs, 'rename')
    rename.mockRejectedValueOnce(
      Object.assign(new Error('EXDEV: cross-device link not permitted, rename'), {
        code: 'EXDEV'
      })
    )

    const result = await optimizeReportPdf(input)

    expect(result.skippedCompression).toBe(false)
    expect((await fs.stat(input)).size).toBe(800)
    // Second rename is staging -> target, within the target's directory.
    expect(dirname(rename.mock.calls[1][0] as string)).toBe(dirname(input))
    expect(rename.mock.calls[1][1]).toBe(input)
    expect(readdirSync(dirname(input))).toEqual(['in.pdf'])
  })

  it('fails with REPLACE_FAILED and leaves the original intact when the swap fails', async () => {
    const input = makeInputPdf(2048)
    programExec(nativeShrinkProgram([]))
    vi.spyOn(fs, 'rename').mockRejectedValueOnce(
      Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
    )

    await expect(optimizeReportPdf(input)).rejects.toMatchObject({ code: 'REPLACE_FAILED' })
    expect((await fs.stat(input)).size).toBe(2048)
  })

  it('never replaces the input once aborted, even with a smaller result in hand', async () => {
    const input = makeInputPdf(2048)
    const controller = new AbortController()

    programExec([
      () => ({ stdout: pdfinfoResult(2), stderr: '' }),
      () => ({ stdout: qpdfOutlines(0), stderr: '' }),
      (_b, args) => {
        writeSplitPages(args[args.length - 1].replace(/[\\/]page-%d\.pdf$/, ''), 2)
        return { stdout: '', stderr: '' }
      },
      () => ({ stdout: 'enough text to call native here.', stderr: '' }),
      (_b, args) => {
        writeFileSync(args[args.length - 1], Buffer.alloc(800, 0x21))
        return { stdout: '', stderr: '' }
      },
      (_b, args) => {
        const out = args.find((a) => a.startsWith('-sOutputFile='))!.replace('-sOutputFile=', '')
        writeFileSync(out, Buffer.alloc(500, 0x21))
        return { stdout: '', stderr: '' }
      },
      // The upload is handed off while the final sanity check runs.
      () => {
        controller.abort()
        return { stdout: pdfinfoResult(2), stderr: '' }
      }
    ])

    await expect(optimizeReportPdf(input, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError'
    })
    // Another server may be resuming from this very file.
    expect((await fs.readFile(input)).equals(Buffer.alloc(2048, 0x25))).toBe(true)
  })

  it('hands its signal to every tool and stops instead of misreading a killed one', async () => {
    const input = makeInputPdf()
    const controller = new AbortController()
    const signals: Array<AbortSignal | undefined> = []
    __setExecRunnerForTests(async (bin, _args, options) => {
      signals.push(options?.signal)
      if (bin === 'pdfinfo') return { stdout: pdfinfoResult(3), stderr: '' }
      // Aborted while qpdf reads the outline: the killed tool would read as
      // "no bookmarks" and optimization would carry on.
      controller.abort()
      throw Object.assign(new Error('The operation was aborted'), { code: 'ABORT_ERR' })
    })

    await expect(optimizeReportPdf(input, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError'
    })
    expect(signals).toEqual([controller.signal, controller.signal])
  })
})
