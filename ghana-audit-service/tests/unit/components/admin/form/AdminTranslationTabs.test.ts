import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, watch } from 'vue'
import AdminTranslationTabs from '~/components/admin/form/AdminTranslationTabs.vue'

// Nuxt auto-imports the component relies on.
vi.stubGlobal('ref', ref)
vi.stubGlobal('watch', watch)

const fields = [{ key: 'title', label: 'Title', type: 'input' as const, required: true }]

function mountTabs() {
  return mount(AdminTranslationTabs, {
    props: { modelValue: { en: { title: 'Annual forum' } }, fields, errors: {} },
    global: {
      stubs: {
        AdminFormAdminInput: true,
        AdminFormAdminTextarea: true,
        AdminFormAdminRichText: true
      }
    }
  })
}

function tab(wrapper: ReturnType<typeof mountTabs>, label: string) {
  const button = wrapper.findAll('button').find((b) => b.text().startsWith(label))
  if (!button) throw new Error(`No ${label} tab`)
  return button
}

const isActive = (button: ReturnType<typeof tab>) => button.classes().includes('border-primary')

describe('AdminTranslationTabs', () => {
  it('opens the Akan tab when the only errors are there', async () => {
    const wrapper = mountTabs()
    expect(isActive(tab(wrapper, 'English'))).toBe(true)

    await wrapper.setProps({
      errors: { ak: { title: 'Required when the Akan version is filled in' } }
    })

    expect(isActive(tab(wrapper, 'Akan'))).toBe(true)
    expect(tab(wrapper, 'Akan').text()).toContain('(has errors)')
    expect(tab(wrapper, 'English').text()).not.toContain('(has errors)')
  })

  it('stays on the tab being shown when it has errors of its own', async () => {
    const wrapper = mountTabs()

    await wrapper.setProps({
      errors: { en: { title: 'Required' }, ak: { title: 'Required' } }
    })

    expect(isActive(tab(wrapper, 'English'))).toBe(true)
    expect(tab(wrapper, 'Akan').text()).toContain('(has errors)')
  })
})
