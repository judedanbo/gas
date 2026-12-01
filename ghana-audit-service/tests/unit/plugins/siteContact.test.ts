import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Pages prerendered at build time (/about, /search, the legal pages) carry
 * whatever contact details the build could read — normally the built-in ones,
 * since the build has no database. The plugin refreshes them in the browser;
 * pages rendered at runtime already hold the head office and are left alone.
 */
type Plugin = {
  name: string
  setup: (nuxtApp: {
    payload: { prerenderedAt?: number }
    hook: (name: string, callback: () => void) => void
  }) => void
}

const refreshNuxtData = vi.fn(() => Promise.resolve())
vi.stubGlobal('defineNuxtPlugin', (plugin: Plugin) => plugin)
vi.stubGlobal('refreshNuxtData', refreshNuxtData)

async function runPlugin(payload: { prerenderedAt?: number }) {
  const plugin = (await import('~/plugins/site-contact.client')).default as unknown as Plugin
  const hooks: Record<string, () => void> = {}
  plugin.setup({ payload, hook: (name, callback) => (hooks[name] = callback) })
  return hooks
}

describe('site-contact plugin', () => {
  beforeEach(() => {
    refreshNuxtData.mockClear()
  })

  it('refreshes the contact details once a prerendered page has mounted', async () => {
    const hooks = await runPlugin({ prerenderedAt: 1796120188159 })
    expect(refreshNuxtData).not.toHaveBeenCalled()

    hooks['app:mounted']()
    expect(refreshNuxtData).toHaveBeenCalledTimes(1)
    expect(refreshNuxtData).toHaveBeenCalledWith('site-contact')
  })

  it('leaves pages rendered at runtime alone', async () => {
    const hooks = await runPlugin({})
    expect(hooks['app:mounted']).toBeUndefined()
    expect(refreshNuxtData).not.toHaveBeenCalled()
  })
})
