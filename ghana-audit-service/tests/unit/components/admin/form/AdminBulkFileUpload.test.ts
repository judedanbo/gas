import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { ref, computed, onUnmounted } from 'vue'
import AdminBulkFileUpload from '~/components/admin/form/AdminBulkFileUpload.vue'

// Auto-imported in Nuxt; absent under plain Vitest.
vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('onUnmounted', onUnmounted)

const upload = vi.fn()
const task = { update: vi.fn(), succeed: vi.fn(), fail: vi.fn(), warn: vi.fn() }
vi.stubGlobal('useAdminApi', () => ({ upload }))
vi.stubGlobal('useAdminNotifications', () => ({ startTask: () => task }))

// A phone's name for a photo — what used to be turned into its alt text.
const FILE_NAME = 'IMG-20240312-WA0012.jpg'

function pickFiles(wrapper: VueWrapper, names: string[]) {
  const files = names.map((name) => new File(['jpeg-bytes'], name, { type: 'image/jpeg' }))
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  return input.trigger('change')
}

const descriptionInputs = (wrapper: VueWrapper) =>
  wrapper.findAll<HTMLInputElement>('input[type="text"]')

describe('AdminBulkFileUpload', () => {
  beforeEach(() => {
    let n = 0
    upload.mockReset()
    upload.mockImplementation(async () => ({ url: `/uploads/images/stored-${++n}.jpg` }))
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('asks for one thing about each picture: an optional description, empty to begin with', async () => {
    const wrapper = mount(AdminBulkFileUpload)
    await pickFiles(wrapper, [FILE_NAME])

    const inputs = descriptionInputs(wrapper)
    expect(inputs).toHaveLength(1)
    // Not pre-filled from the file name, which visitors would then be shown.
    expect(inputs[0].element.value).toBe('')
    expect(inputs[0].attributes('placeholder')).toContain('optional')
    expect(inputs[0].attributes('maxlength')).toBe('500')

    // Labelled, so the field is announced with the file it describes.
    const label = wrapper.find(`label[for="${inputs[0].attributes('id')}"]`)
    expect(label.text()).toBe(`Description of ${FILE_NAME} (optional)`)
  })

  it('saves a picture left undescribed with no text at all', async () => {
    const wrapper = mount(AdminBulkFileUpload)
    await pickFiles(wrapper, [FILE_NAME])

    await wrapper.find('button.btn-primary').trigger('click')
    await flushPromises()

    const [payload] = wrapper.emitted('complete')![0] as [unknown[]]
    expect(payload).toEqual([
      { url: '/uploads/images/stored-1.jpg', translations: { en: { caption: null } } }
    ])
    expect(JSON.stringify(payload)).not.toContain('IMG')
  })

  it('saves the description the admin typed, trimmed', async () => {
    const wrapper = mount(AdminBulkFileUpload)
    await pickFiles(wrapper, ['a.jpg', 'b.jpg'])

    await descriptionInputs(wrapper)[1].setValue('  The choir leading the opening hymn ')
    await wrapper.find('button.btn-primary').trigger('click')
    await flushPromises()

    const [payload] = wrapper.emitted('complete')![0] as [unknown[]]
    expect(payload).toEqual([
      { url: '/uploads/images/stored-1.jpg', translations: { en: { caption: null } } },
      {
        url: '/uploads/images/stored-2.jpg',
        translations: { en: { caption: 'The choir leading the opening hymn' } }
      }
    ])
  })

  it('offers no description field for a file it will not upload', async () => {
    const wrapper = mount(AdminBulkFileUpload)
    const input = wrapper.find('input[type="file"]')
    const pdf = new File(['%PDF'], 'minutes.pdf', { type: 'application/pdf' })
    Object.defineProperty(input.element, 'files', { value: [pdf], configurable: true })
    await input.trigger('change')

    expect(wrapper.text()).toContain('Unsupported file type')
    expect(descriptionInputs(wrapper)).toHaveLength(0)
  })
})
