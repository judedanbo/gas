import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  DOCUMENT_UPLOAD_MAX_BYTES,
  PDF_UPLOAD_MAX_BYTES,
  PIPELINE_UPLOAD_TYPES,
  UPLOAD_MAX_BYTES,
  isPipelineUploadType
} from '~/utils/uploadLimits'
import { uploadConfigs, uploadUrlFor } from '~/server/utils/fileUpload'
import { UPLOAD_JOB_URL_PREFIX } from '~/server/utils/reportUploadJobs'
import { LONGEST_TOOL_TIMEOUT_MS } from '~/server/utils/pdfOptimizer'
import { RUNNING_STALL_TIMEOUT_MS } from '~/server/utils/pdfOptimizationJobs'

const MB = 1024 * 1024

describe('upload limits', () => {
  it('lets A-G reports and publications be up to 200 MB', () => {
    expect(PDF_UPLOAD_MAX_BYTES).toBe(200 * MB)
    expect(UPLOAD_MAX_BYTES.report).toBe(200 * MB)
    expect(UPLOAD_MAX_BYTES.publication).toBe(200 * MB)
  })

  it('enforces on the server exactly what the browser checks', () => {
    for (const [type, config] of Object.entries(uploadConfigs)) {
      expect(config.maxSize, type).toBe(UPLOAD_MAX_BYTES[type as keyof typeof UPLOAD_MAX_BYTES])
    }
  })

  // The large limit is only acceptable because those files are optimized.
  it('only allows large PDFs for the types the optimization pipeline handles', () => {
    expect([...PIPELINE_UPLOAD_TYPES]).toEqual(['report', 'publication'])
    for (const [type, config] of Object.entries(uploadConfigs)) {
      if (isPipelineUploadType(type)) continue
      expect(config.maxSize, type).toBeLessThanOrEqual(DOCUMENT_UPLOAD_MAX_BYTES)
    }
    expect(isPipelineUploadType('report')).toBe(true)
    expect(isPipelineUploadType('publication')).toBe(true)
    expect(isPipelineUploadType('document')).toBe(false)
    expect(isPipelineUploadType('image')).toBe(false)
  })

  it('finds a pipeline upload job by the URL prefix its files are stored under', () => {
    for (const kind of PIPELINE_UPLOAD_TYPES) {
      expect(UPLOAD_JOB_URL_PREFIX[kind]).toBe(uploadUrlFor(uploadConfigs[kind], ''))
    }
  })
})

describe('ingress body size', () => {
  // nginx answers 413 for anything above proxy-body-size before the app sees
  // it, so the app's limit is only real if every ingress allows more.
  const k8s = resolve(process.cwd(), '..', 'k8s')
  const ingresses = [
    'overlays/staging/ingress.yaml',
    'overlays/production/ingress.yaml',
    'components/prelaunch/ingress.yaml'
  ]

  /** nginx size → bytes ("205m", "1g", "512k", or plain bytes). */
  function nginxBytes(value: string): number {
    const match = /^(\d+)([kmg]?)$/i.exec(value.trim())
    if (!match) throw new Error(`Unreadable proxy-body-size: ${value}`)
    const unit = { '': 1, k: 1024, m: MB, g: 1024 * MB }[match[2].toLowerCase()]!
    return Number(match[1]) * unit
  }

  // The manifests live outside the app directory; an image build that only
  // copies the app has nothing to check.
  it.skipIf(!existsSync(k8s))('is above the PDF upload limit on every ingress', () => {
    for (const file of ingresses) {
      const yaml = readFileSync(resolve(k8s, file), 'utf8')
      const match = /proxy-body-size:\s*"?([0-9]+[kmgKMG]?)"?/.exec(yaml)
      expect(match, `${file} sets proxy-body-size`).not.toBeNull()
      // Room for the multipart envelope around the file itself.
      expect(nginxBytes(match![1]), file).toBeGreaterThanOrEqual(PDF_UPLOAD_MAX_BYTES + MB)
    }
  })
})

describe('optimizer timeouts', () => {
  // A tool that is still running emits nothing; the watchdog must not call
  // the job dead before the tool's own timeout would have ended it.
  it('waits longer than the slowest tool before calling an optimization stalled', () => {
    expect(LONGEST_TOOL_TIMEOUT_MS).toBe(20 * 60_000)
    expect(RUNNING_STALL_TIMEOUT_MS).toBeGreaterThan(LONGEST_TOOL_TIMEOUT_MS)
  })
})
