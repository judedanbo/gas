import { execFile } from 'node:child_process'
import { existsSync, statSync, promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'

// External-process runner. Injectable so unit tests can swap in a fake
// without trying to mock the node:child_process module (which is unreliable
// for transitive imports under vitest).
export interface ExecResult {
  stdout: string
  stderr: string
}

export type ExecRunner = (
  bin: string,
  args: string[],
  options?: {
    timeout?: number
    maxBuffer?: number
    env?: NodeJS.ProcessEnv
    signal?: AbortSignal
  }
) => Promise<ExecResult>

const defaultExecRunner: ExecRunner = (bin, args, options = {}) =>
  new Promise<ExecResult>((resolve, reject) => {
    execFile(bin, args, options, (err, stdout, stderr) => {
      if (err) {
        reject(err)
        return
      }
      resolve({
        stdout: typeof stdout === 'string' ? stdout : String(stdout ?? ''),
        stderr: typeof stderr === 'string' ? stderr : String(stderr ?? '')
      })
    })
  })

let currentExecRunner: ExecRunner = defaultExecRunner

/**
 * Test helper. Swap the underlying execFile runner with a fake. Always call
 * with `null` (or the default) in afterEach to restore production behaviour.
 */
export function __setExecRunnerForTests(runner: ExecRunner | null): void {
  currentExecRunner = runner ?? defaultExecRunner
}

const execFileAsync: ExecRunner = (bin, args, options) => currentExecRunner(bin, args, options)

// External binaries the pipeline depends on. Resolved at runtime via execFile
// so missing tools surface as a clear error instead of a child-process crash.
const BIN = {
  qpdf: 'qpdf',
  pdfinfo: 'pdfinfo',
  pdftotext: 'pdftotext',
  pdffonts: 'pdffonts',
  pdfimages: 'pdfimages',
  pdftoppm: 'pdftoppm',
  tesseract: 'tesseract',
  gs: 'gs'
} as const

// Hard timeouts per child invocation. The per-page tools work on one split
// page whatever the size of the document; qpdf's split/merge and Ghostscript
// read or write the whole file, so theirs scale with the upload limit
// (PDF_UPLOAD_MAX_BYTES, 200 MB). Measured on synthetic 200 MB PDFs with two
// cores, qpdf takes under a second and Ghostscript 10–40 s, a small fraction
// of these budgets (OCR, the slow part at ~3 s a page, is per page). The
// headroom is for the pod's CPU limit, which the optimizer shares with the
// web server, and for PDFs that are harder than their size suggests: a
// timeout here leaves a 200 MB file unoptimized. Ghostscript is the
// longest-tail call.
const TIMEOUT = {
  pdfinfo: 30_000,
  qpdfInfo: 60_000,
  qpdfSplit: 10 * 60_000,
  qpdfMerge: 10 * 60_000,
  pdftotext: 60_000,
  pdffonts: 30_000,
  pdfimages: 30_000,
  pdftoppm: 90_000,
  tesseract: 90_000,
  gs: 20 * 60_000
} as const

/**
 * The longest a single tool may run before it is killed. While one runs the
 * optimizer emits no progress events, so anything that watches a job for
 * signs of life (pdfOptimizationJobs' stall watchdog) has to wait longer
 * than this before calling it dead.
 */
export const LONGEST_TOOL_TIMEOUT_MS = Math.max(...Object.values(TIMEOUT))

// At most this many scanned pages OCR in parallel — Tesseract is single-thread
// per page but CPU-hungry, so we cap to keep dev hosts responsive.
const OCR_CONCURRENCY = 2

// Tesseract is built with OpenMP and sizes its thread pool from the host's CPU
// count, not the pod's CPU quota. With OCR_CONCURRENCY processes running at
// once the threads oversubscribe the CPU and spin-wait each other: a page that
// OCRs in ~4s alone ran past the 90s timeout. One thread per process keeps
// "single-thread per page" true (ocrmypdf does the same).
const TESSERACT_THREAD_ENV = { OMP_THREAD_LIMIT: '1' }

// Scanned pages are rasterized at this resolution for OCR, and Tesseract must
// be told the same: pdftoppm writes PGM, which carries no DPI, so Tesseract's
// PDF renderer falls back to 70 DPI — the OCRed page comes out ~4x A4 (35x50in)
// and Ghostscript never downsamples its "70 DPI" image.
const OCR_DPI = 300

// Ghostscript's memory grows with every page it reads in one run: measured at
// about 1.5 MB per OCRed page (each carries its own copy of Tesseract's
// font) and 0.25 MB per native page, on top of ~35 MB. A 137-page scan peaks
// at ~250 MB; a 500-page one would need ~800 MB, more than the pod has to
// spare beside the web server (1Gi between them), and an OOM kill takes every
// in-flight upload with it. So a long document is compressed in runs of at
// most this many pages (~270 MB at worst) and the results are joined. Shorter
// documents — the usual case — are one run, exactly as before.
export const COMPRESS_RUN_PAGES = 150

// qpdf exits 3 when it had to repair the input (e.g. a wrong xref offset) but
// still wrote correct output; such PDFs open fine in every viewer. Treat that
// as success — real errors still exit 2.
const QPDF_TOLERATE_WARNINGS = '--warning-exit-0'

// pdftotext output threshold (printable chars) that classifies a page as
// "native" — anything below and we look for embedded fonts / images.
const NATIVE_TEXT_THRESHOLD = 20

export type CompressionPreset = 'screen' | 'ebook' | 'printer'
export type PageKind = 'native' | 'scanned'

export interface OptimizeOptions {
  preset?: CompressionPreset
  ocrLanguage?: string
  onProgress?: (event: ProgressEvent) => void
  // What to do with a PDF that has bookmarks. The page-by-page route (split,
  // OCR, merge) cannot carry them over — qpdf --pages drops the outline. By
  // default such a PDF is therefore only compressed, as one document, which
  // keeps its bookmarks but leaves scanned pages without OCR. Set this to run
  // the page-by-page route anyway and lose the bookmarks.
  allowDropBookmarks?: boolean
  // Stop early: kills the running tool and rejects at the next step. Once
  // aborted, the input file is never replaced — a background upload handed
  // off at shutdown may already be resuming from it on another server.
  signal?: AbortSignal
}

export type ProgressEvent =
  | { phase: 'inspect'; pageCount: number; hasBookmarks: boolean }
  | { phase: 'split' }
  | { phase: 'classify'; page: number; totalPages: number; kind: PageKind; reason: string }
  | { phase: 'ocr'; page: number; totalPages: number; failed?: boolean }
  | { phase: 'merge' }
  | { phase: 'compress' }
  | {
      phase: 'done'
      originalSize: number
      optimizedSize: number
      savedBytes: number
      skippedCompression: boolean
      nativePages: number
      scannedPages: number
      ocrFailedPages: number
      bookmarksKept?: boolean
      ocrSkippedPages?: number
    }

export interface OptimizeResult {
  originalSize: number
  optimizedSize: number
  savedBytes: number
  skippedCompression: boolean
  nativePages: number
  /** Pages that are scans: OCRed, unless counted in ocrSkippedPages. */
  scannedPages: number
  ocrFailedPages: number
  pageCount: number
  /** The PDF had bookmarks and was compressed as one document to keep them. */
  bookmarksKept: boolean
  /** Scanned pages left without OCR because the bookmarks were kept. */
  ocrSkippedPages: number
}

export class PdfOptimizerError extends Error {
  code:
    | 'MISSING_BINARY'
    | 'HAS_BOOKMARKS'
    | 'INSPECT_FAILED'
    | 'SPLIT_FAILED'
    | 'MERGE_FAILED'
    | 'COMPRESS_FAILED'
    | 'PAGE_COUNT_MISMATCH'
    | 'NO_INPUT'
    | 'REPLACE_FAILED'
  constructor(code: PdfOptimizerError['code'], message: string) {
    super(message)
    this.code = code
    this.name = 'PdfOptimizerError'
  }
}

interface PdfInfo {
  pageCount: number
}

// Map our public preset names to Ghostscript /PDFSETTINGS and DPI choices.
// Note: gs only downsamples raster images — vector text/lines/shapes are
// always preserved at full fidelity regardless of preset.
const PRESET_TO_GS: Record<
  CompressionPreset,
  { pdfsettings: string; colorDpi: number; grayDpi: number; monoDpi: number }
> = {
  screen: { pdfsettings: '/screen', colorDpi: 72, grayDpi: 72, monoDpi: 300 },
  ebook: { pdfsettings: '/ebook', colorDpi: 150, grayDpi: 150, monoDpi: 300 },
  printer: { pdfsettings: '/printer', colorDpi: 300, grayDpi: 300, monoDpi: 1200 }
}

/**
 * Optimize an audit-report PDF in place:
 *  - page 1 (cover) is never OCRed
 *  - pages 2..N are classified per-page; only flat scans are rasterized + OCRed
 *  - vector pages (tables, charts, native text) pass through structurally intact
 *  - the merged result is recompressed by Ghostscript with image-only downsampling
 *
 * A PDF with bookmarks skips the OCR and merge steps: Ghostscript compresses
 * the original as one document, which keeps the bookmarks (and reports the
 * scanned pages it left without OCR). See OptimizeOptions.allowDropBookmarks.
 *
 * Replaces the input file when the output is strictly smaller; otherwise leaves
 * the original alone and reports skippedCompression: true.
 */
export async function optimizeReportPdf(
  pdfPath: string,
  opts: OptimizeOptions = {}
): Promise<OptimizeResult> {
  if (!existsSync(pdfPath)) {
    throw new PdfOptimizerError('NO_INPUT', `Input PDF not found: ${pdfPath}`)
  }

  const preset = opts.preset ?? 'ebook'
  const ocrLanguage = opts.ocrLanguage ?? 'eng'
  const emit = opts.onProgress ?? (() => {})
  const signal = opts.signal
  signal?.throwIfAborted()

  // Per-job temp dir keeps concurrent optimizations isolated and lets us nuke
  // everything in one rmrf at the end.
  const workDir = join(tmpdir(), `gas-pdf-${randomUUID()}`)
  await fs.mkdir(workDir, { recursive: true })

  const originalSize = statSync(pdfPath).size

  try {
    // 1. Inspect ---------------------------------------------------------
    const info = await readPdfInfo(pdfPath, signal)
    const bookmarks = await readOutline(pdfPath, signal)
    // Tool failures can read as "no bookmarks"; make sure an abort doesn't.
    signal?.throwIfAborted()
    emit({ phase: 'inspect', pageCount: info.pageCount, hasBookmarks: bookmarks.entries > 0 })

    // Bookmarks survive Ghostscript but not the split/merge around OCR, so a
    // PDF with working bookmarks is compressed whole unless the caller gave
    // them up. An outline whose entries all lead nowhere is not worth that.
    const keepBookmarks = bookmarks.targets > 0 && !opts.allowDropBookmarks

    if (info.pageCount <= 0) {
      throw new PdfOptimizerError('INSPECT_FAILED', 'PDF has no pages')
    }

    // 2. Split -----------------------------------------------------------
    emit({ phase: 'split' })
    const splitDir = join(workDir, 'pages')
    await fs.mkdir(splitDir, { recursive: true })
    await splitByPage(pdfPath, splitDir, signal)

    // qpdf names files with zero-padded indices to keep lexical ordering
    // matching numeric ordering ("page-001.pdf"). Read them back in order.
    const pageFiles = await listSplitPages(splitDir)
    if (pageFiles.length !== info.pageCount) {
      throw new PdfOptimizerError(
        'SPLIT_FAILED',
        `qpdf produced ${pageFiles.length} pages but pdfinfo expected ${info.pageCount}`
      )
    }

    // Cover (page 1) is always preserved untouched. The pipeline only acts
    // on pages 2..N — but the cover still counts as a (native) kept page so the
    // native + scanned tally equals the total page count rather than N-1.
    let nativePages = 1
    let scannedPages = 0

    // 3. Classify + 4. OCR scanned pages --------------------------------
    const finalPagePaths: string[] = [pageFiles[0]]
    const bodyClassifications: Array<{ idx: number; kind: PageKind; reason: string; src: string }> =
      []

    for (let i = 1; i < pageFiles.length; i++) {
      const src = pageFiles[i]
      const { kind, reason } = await classifyPage(src, signal)
      // classifyPage reads tool failures as "native"; an abort is not one.
      signal?.throwIfAborted()
      bodyClassifications.push({ idx: i, kind, reason, src })
      emit({
        phase: 'classify',
        page: i + 1,
        totalPages: pageFiles.length,
        kind,
        reason
      })
    }

    const scannedJobs = bodyClassifications.filter((c) => c.kind === 'scanned')
    const optimizedPath = join(workDir, 'optimized.pdf')

    // Steps 7–8, shared by both routes below: check what Ghostscript wrote
    // at optimizedPath, swap it in if it is smaller, and report.
    const finish = async (ocr: {
      ocrFailedPages: number
      ocrSkippedPages: number
    }): Promise<OptimizeResult> => {
      // 7. Sanity check --------------------------------------------------
      const finalInfo = await readPdfInfo(optimizedPath, signal)
      if (finalInfo.pageCount !== info.pageCount) {
        throw new PdfOptimizerError(
          'PAGE_COUNT_MISMATCH',
          `Ghostscript output has ${finalInfo.pageCount} pages, expected ${info.pageCount}`
        )
      }

      const optimizedSize = statSync(optimizedPath).size

      // 8. Replace -------------------------------------------------------
      // Last chance to stop: past this point the input file changes.
      signal?.throwIfAborted()
      // gs can grow an already-tight native PDF: then the original is kept.
      const skippedCompression = optimizedSize >= originalSize
      if (!skippedCompression) await replaceFile(optimizedPath, pdfPath)
      const finalSize = skippedCompression ? originalSize : optimizedSize

      const result: OptimizeResult = {
        originalSize,
        optimizedSize: finalSize,
        savedBytes: originalSize - finalSize,
        skippedCompression,
        nativePages,
        scannedPages,
        ocrFailedPages: ocr.ocrFailedPages,
        pageCount: info.pageCount,
        bookmarksKept: keepBookmarks,
        ocrSkippedPages: ocr.ocrSkippedPages
      }

      emit({
        phase: 'done',
        originalSize,
        optimizedSize: finalSize,
        savedBytes: result.savedBytes,
        skippedCompression,
        nativePages,
        scannedPages,
        ocrFailedPages: result.ocrFailedPages,
        bookmarksKept: result.bookmarksKept,
        ocrSkippedPages: result.ocrSkippedPages
      })

      return result
    }

    if (keepBookmarks) {
      // Compress the original as one document. Nothing is rasterized, so the
      // scanned pages stay scans (they are only counted, for the admin), and
      // the per-page files above are not used any further.
      nativePages += bodyClassifications.length - scannedJobs.length
      scannedPages = scannedJobs.length

      signal?.throwIfAborted()
      emit({ phase: 'compress' })
      await runGhostscript(pdfPath, optimizedPath, preset, signal)

      // The whole point of this route: never swap in a file that lost them.
      // A count that cannot be read fails the same way, leaving the original.
      // Only bookmarks that lead to a page count: Ghostscript drops entries
      // that were already broken (their page is gone), which loses nothing.
      const kept = await readOutline(optimizedPath, signal)
      signal?.throwIfAborted()
      if (kept.targets < bookmarks.targets) {
        throw new PdfOptimizerError(
          'HAS_BOOKMARKS',
          `Compression kept ${kept.targets} of ${bookmarks.targets} bookmarks; the original was left as it is. Pass allowDropBookmarks=true to optimize without them.`
        )
      }

      return await finish({ ocrFailedPages: 0, ocrSkippedPages: scannedJobs.length })
    }

    // OCR scanned pages with bounded concurrency. Native pages don't need any
    // work — their split file IS the final page file. A single page failing
    // OCR (timeout on a dense scan, damaged stream) must not abort the whole
    // job: the page falls back to its original split file. MISSING_BINARY is
    // the exception — every page would fail, so the job-level error is right.
    const ocrOutputs = new Map<number, string>()
    let ocrFailedPages = 0

    await runWithConcurrency(scannedJobs, OCR_CONCURRENCY, async (job) => {
      try {
        signal?.throwIfAborted()
        const out = await ocrPage(job.src, workDir, job.idx, ocrLanguage, signal)
        ocrOutputs.set(job.idx, out)
        emit({
          phase: 'ocr',
          page: job.idx + 1,
          totalPages: pageFiles.length
        })
      } catch (err) {
        if (signal?.aborted) throw err
        if (err instanceof PdfOptimizerError && err.code === 'MISSING_BINARY') {
          throw err
        }
        ocrFailedPages++
        emit({
          phase: 'ocr',
          page: job.idx + 1,
          totalPages: pageFiles.length,
          failed: true
        })
      }
    })

    for (const c of bodyClassifications) {
      if (c.kind === 'scanned') {
        const ocrPath = ocrOutputs.get(c.idx)
        if (!ocrPath) {
          // OCR failed for this page — keep the original page file.
          finalPagePaths.push(c.src)
          nativePages++
        } else {
          finalPagePaths.push(ocrPath)
          scannedPages++
        }
      } else {
        finalPagePaths.push(c.src)
        nativePages++
      }
    }

    // 5. Concatenate + 6. Compress ---------------------------------------
    // One run of pages at a time (see COMPRESS_RUN_PAGES); a document that
    // fits in one run has Ghostscript write the final file directly.
    const runs = inRunsOf(finalPagePaths, COMPRESS_RUN_PAGES)
    const parts: string[] = []
    for (const [i, pages] of runs.entries()) {
      const combinedPath = join(workDir, `combined-${i}.pdf`)
      const partPath = runs.length === 1 ? optimizedPath : join(workDir, `part-${i}.pdf`)

      signal?.throwIfAborted()
      if (i === 0) emit({ phase: 'merge' })
      await concatenatePages(pages, combinedPath, signal)

      signal?.throwIfAborted()
      // Emitted for every run: it is also the sign of life the stall watchdog
      // needs between two long Ghostscript calls.
      emit({ phase: 'compress' })
      await runGhostscript(combinedPath, partPath, preset, signal)
      parts.push(partPath)

      // As large as the run's pages together; not needed once compressed.
      await fs.rm(combinedPath, { force: true }).catch(() => {
        /* best-effort; the work dir is removed at the end anyway */
      })
    }
    if (parts.length > 1) {
      signal?.throwIfAborted()
      await concatenatePages(parts, optimizedPath, signal)
    }

    return await finish({ ocrFailedPages, ocrSkippedPages: 0 })
  } finally {
    // 9. Cleanup ---------------------------------------------------------
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {
      /* best-effort */
    })
  }
}

// ---------------------------------------------------------------------------
// Pipeline helpers
// ---------------------------------------------------------------------------

/**
 * Swap the optimized file in for the original. The work dir is in tmpdir(),
 * but the original may live on another filesystem — the on-disk fallback keeps
 * report PDFs on a mounted Azure share — where rename() fails with EXDEV. Then
 * copy to a staging file beside the target and rename that: the swap stays
 * atomic on the target filesystem, and a failed copy never truncates the
 * original.
 */
async function replaceFile(src: string, dest: string): Promise<void> {
  try {
    await fs.rename(src, dest)
    return
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EXDEV') {
      throw replaceError(dest, err)
    }
  }

  const staging = join(dirname(dest), `.${basename(dest)}.${randomUUID()}.tmp`)
  try {
    await fs.copyFile(src, staging)
    await fs.rename(staging, dest)
  } catch (err) {
    await fs.rm(staging, { force: true }).catch(() => {
      /* best-effort */
    })
    throw replaceError(dest, err)
  }
}

function replaceError(dest: string, err: unknown): PdfOptimizerError {
  const message = err instanceof Error ? err.message : String(err)
  return new PdfOptimizerError('REPLACE_FAILED', `Could not replace ${dest}: ${message}`)
}

async function readPdfInfo(path: string, signal?: AbortSignal): Promise<PdfInfo> {
  let stdout: string
  try {
    ;({ stdout } = await execFileAsync(BIN.pdfinfo, [path], {
      timeout: TIMEOUT.pdfinfo,
      signal
    }))
  } catch (err) {
    throw wrapMissingBinaryError(err, BIN.pdfinfo, 'INSPECT_FAILED')
  }

  const pages = matchKey(stdout, 'Pages')
  const pageCount = pages ? parseInt(pages, 10) : NaN
  if (!Number.isFinite(pageCount)) {
    throw new PdfOptimizerError('INSPECT_FAILED', 'Could not read page count from pdfinfo')
  }

  return { pageCount }
}

interface OutlineNode {
  kids?: OutlineNode[]
  /** 1-based page the entry leads to; null when its target does not exist. */
  destpageposfrom1?: number | null
}

interface Outline {
  /** Every entry of the outline, nested ones included. */
  entries: number
  /** Those that lead to a page of the document — the ones that work. */
  targets: number
}

const NO_OUTLINE: Outline = { entries: 0, targets: 0 }

function tallyOutline(nodes: unknown): Outline {
  if (!Array.isArray(nodes)) return NO_OUTLINE
  return (nodes as OutlineNode[]).reduce<Outline>((total, node) => {
    const kids = tallyOutline(node?.kids)
    return {
      entries: total.entries + 1 + kids.entries,
      targets: total.targets + (typeof node?.destpageposfrom1 === 'number' ? 1 : 0) + kids.targets
    }
  }, NO_OUTLINE)
}

// Count the entries of the PDF's outline (its bookmarks). poppler `pdfinfo`
// does not reliably emit a "Bookmarks:" line, so we ask qpdf — already a
// pipeline dependency — for the document's `outlines` tree. A qpdf failure
// other than a missing binary degrades to "no bookmarks": the split step
// surfaces genuine qpdf problems, and we'd rather optimize than block on an
// outline-read quirk. Repair warnings must not count as a failure here, or a
// damaged-but-readable PDF would skip the bookmark guard.
async function readOutline(path: string, signal?: AbortSignal): Promise<Outline> {
  let stdout: string
  try {
    ;({ stdout } = await execFileAsync(
      BIN.qpdf,
      [QPDF_TOLERATE_WARNINGS, '--json=2', '--json-key=outlines', path],
      { timeout: TIMEOUT.qpdfInfo, signal }
    ))
  } catch (err) {
    if (isMissingBinaryError(err, BIN.qpdf)) {
      throw new PdfOptimizerError(
        'MISSING_BINARY',
        `Required tool not found: ${BIN.qpdf}. Install it (apk add poppler-utils tesseract-ocr ghostscript qpdf).`
      )
    }
    return NO_OUTLINE
  }
  try {
    return tallyOutline((JSON.parse(stdout) as { outlines?: unknown }).outlines)
  } catch {
    return NO_OUTLINE
  }
}

async function splitByPage(input: string, outDir: string, signal?: AbortSignal): Promise<void> {
  try {
    await execFileAsync(
      BIN.qpdf,
      [QPDF_TOLERATE_WARNINGS, input, '--split-pages=1', join(outDir, 'page-%d.pdf')],
      { timeout: TIMEOUT.qpdfSplit, signal }
    )
  } catch (err) {
    throw wrapMissingBinaryError(err, BIN.qpdf, 'SPLIT_FAILED')
  }
}

async function listSplitPages(dir: string): Promise<string[]> {
  const all = await fs.readdir(dir)
  const matches = all
    .filter((n) => /^page-\d+\.pdf$/.test(n))
    .map((n) => ({
      name: n,
      idx: parseInt(n.replace(/^page-/, '').replace(/\.pdf$/, ''), 10)
    }))
    .sort((a, b) => a.idx - b.idx)
  return matches.map((m) => join(dir, m.name))
}

async function classifyPage(
  pagePath: string,
  signal?: AbortSignal
): Promise<{ kind: PageKind; reason: string }> {
  // 1) Real extractable text → native. Cheap and conclusive.
  try {
    const { stdout } = await execFileAsync(BIN.pdftotext, ['-layout', pagePath, '-'], {
      timeout: TIMEOUT.pdftotext,
      signal
    })
    const printable = stdout.replace(/\s+/g, '').trim()
    if (printable.length >= NATIVE_TEXT_THRESHOLD) {
      return { kind: 'native', reason: `pdftotext returned ${printable.length} chars` }
    }
  } catch (err) {
    // pdftotext can fail on damaged streams — fall through and try fonts.
    if (isMissingBinaryError(err, BIN.pdftotext)) {
      throw wrapMissingBinaryError(err, BIN.pdftotext, 'INSPECT_FAILED')
    }
  }

  // 2) Embedded fonts exist but no extractable text → likely text encoded with
  //    a non-standard CMap (still native; OCR would just add noise).
  try {
    const { stdout } = await execFileAsync(BIN.pdffonts, [pagePath], {
      timeout: TIMEOUT.pdffonts,
      signal
    })
    // pdffonts prints a two-line header then one row per font.
    const lines = stdout.split('\n').filter((l) => l.trim().length > 0)
    if (lines.length > 2) {
      return { kind: 'native', reason: `pdffonts lists ${lines.length - 2} font(s)` }
    }
  } catch (err) {
    if (isMissingBinaryError(err, BIN.pdffonts)) {
      throw wrapMissingBinaryError(err, BIN.pdffonts, 'INSPECT_FAILED')
    }
  }

  // 3) Page has at least one image and no fonts → treat as a scanned page.
  //    A page with no images and no text and no fonts is most likely an empty
  //    or vector-art page — default to native so we never rasterize unknown
  //    vector content away.
  try {
    const { stdout } = await execFileAsync(BIN.pdfimages, ['-list', pagePath], {
      timeout: TIMEOUT.pdfimages,
      signal
    })
    // pdfimages -list prints a header (2 lines) then one row per image.
    const dataLines = stdout.split('\n').filter((l) => /^\s*\d/.test(l))
    if (dataLines.length >= 1) {
      return { kind: 'scanned', reason: `pdfimages found ${dataLines.length} image(s), no text` }
    }
  } catch (err) {
    if (isMissingBinaryError(err, BIN.pdfimages)) {
      throw wrapMissingBinaryError(err, BIN.pdfimages, 'INSPECT_FAILED')
    }
  }

  return { kind: 'native', reason: 'no text, no fonts, no images — defaulting to native' }
}

async function ocrPage(
  pagePath: string,
  workDir: string,
  idx: number,
  language: string,
  signal?: AbortSignal
): Promise<string> {
  const renderDir = join(workDir, 'render')
  await fs.mkdir(renderDir, { recursive: true })
  const ppmPrefix = join(renderDir, `page-${idx}`)

  try {
    await execFileAsync(BIN.pdftoppm, ['-r', String(OCR_DPI), '-gray', pagePath, ppmPrefix], {
      timeout: TIMEOUT.pdftoppm,
      signal
    })
  } catch (err) {
    throw wrapMissingBinaryError(err, BIN.pdftoppm, 'SPLIT_FAILED')
  }

  // pdftoppm produces page-N-1.pgm for a single-page input.
  const candidates = (await fs.readdir(renderDir)).filter((n) =>
    n.startsWith(`${basename(ppmPrefix)}-`)
  )
  if (candidates.length === 0) {
    throw new PdfOptimizerError('SPLIT_FAILED', `pdftoppm produced no output for page ${idx + 1}`)
  }
  const renderedPath = join(renderDir, candidates[0])

  const ocrOutPrefix = join(workDir, `ocr-${idx}`)
  try {
    await execFileAsync(
      BIN.tesseract,
      [renderedPath, ocrOutPrefix, '--dpi', String(OCR_DPI), '-l', language, 'pdf'],
      { timeout: TIMEOUT.tesseract, env: { ...process.env, ...TESSERACT_THREAD_ENV }, signal }
    )
  } catch (err) {
    throw wrapMissingBinaryError(err, BIN.tesseract, 'SPLIT_FAILED')
  } finally {
    // ~9MB per page at 300 DPI; kept until the job ended, a 300-page scan
    // parked ~2.6GB in the pod's ephemeral storage.
    await fs.rm(renderedPath, { force: true }).catch(() => {
      /* best-effort; the work dir is removed at the end anyway */
    })
  }

  // Tesseract appends ".pdf" to the prefix.
  const ocrPath = `${ocrOutPrefix}.pdf`
  if (!existsSync(ocrPath)) {
    throw new PdfOptimizerError('SPLIT_FAILED', `Tesseract did not write ${ocrPath}`)
  }
  return ocrPath
}

async function concatenatePages(
  pagePaths: string[],
  outPath: string,
  signal?: AbortSignal
): Promise<void> {
  // qpdf --empty --pages a.pdf b.pdf c.pdf -- out.pdf
  const args = [QPDF_TOLERATE_WARNINGS, '--empty', '--pages', ...pagePaths, '--', outPath]
  try {
    await execFileAsync(BIN.qpdf, args, { timeout: TIMEOUT.qpdfMerge, signal })
  } catch (err) {
    throw wrapMissingBinaryError(err, BIN.qpdf, 'MERGE_FAILED')
  }
}

async function runGhostscript(
  input: string,
  output: string,
  preset: CompressionPreset,
  signal?: AbortSignal
): Promise<void> {
  const conf = PRESET_TO_GS[preset]
  const args = [
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.6',
    `-dPDFSETTINGS=${conf.pdfsettings}`,
    '-dDetectDuplicateImages=true',
    '-dCompressFonts=true',
    '-dSubsetFonts=true',
    '-dDownsampleColorImages=true',
    '-dColorImageDownsampleType=/Bicubic',
    `-dColorImageResolution=${conf.colorDpi}`,
    '-dDownsampleGrayImages=true',
    '-dGrayImageDownsampleType=/Bicubic',
    `-dGrayImageResolution=${conf.grayDpi}`,
    '-dDownsampleMonoImages=true',
    '-dMonoImageDownsampleType=/Subsample',
    `-dMonoImageResolution=${conf.monoDpi}`,
    '-dAutoFilterColorImages=true',
    '-dAutoFilterGrayImages=true',
    '-dPassThroughJPEGImages=true',
    '-dNOPAUSE',
    '-dBATCH',
    `-sOutputFile=${output}`,
    input
  ]
  try {
    await execFileAsync(BIN.gs, args, { timeout: TIMEOUT.gs, maxBuffer: 16 * 1024 * 1024, signal })
  } catch (err) {
    throw wrapMissingBinaryError(err, BIN.gs, 'COMPRESS_FAILED')
  }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return
  let cursor = 0

  async function loop(): Promise<void> {
    while (true) {
      const idx = cursor++
      if (idx >= items.length) return
      await worker(items[idx])
    }
  }

  const workers: Promise<void>[] = []
  for (let i = 0; i < Math.min(limit, items.length); i++) {
    workers.push(loop())
  }
  await Promise.all(workers)
}

/** Split a list into consecutive runs of at most `size` items, order kept. */
function inRunsOf<T>(items: T[], size: number): T[][] {
  const runs: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    runs.push(items.slice(i, i + size))
  }
  return runs
}

function matchKey(blob: string, key: string): string | null {
  const re = new RegExp(`^${key}:\\s*(.+)$`, 'mi')
  const m = blob.match(re)
  return m ? m[1].trim() : null
}

interface ExecError extends Error {
  code?: string | number
  errno?: string | number
  path?: string
}

function isMissingBinaryError(err: unknown, expected: string): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as ExecError
  return e.code === 'ENOENT' && (!e.path || e.path === expected)
}

function wrapMissingBinaryError(
  err: unknown,
  binary: string,
  fallback: PdfOptimizerError['code']
): PdfOptimizerError {
  if (err instanceof PdfOptimizerError) return err
  if (isMissingBinaryError(err, binary)) {
    return new PdfOptimizerError(
      'MISSING_BINARY',
      `Required tool not found: ${binary}. Install it (apk add poppler-utils tesseract-ocr ghostscript qpdf).`
    )
  }
  const message = err instanceof Error ? err.message : String(err)
  return new PdfOptimizerError(fallback, `${binary} failed: ${message}`)
}
