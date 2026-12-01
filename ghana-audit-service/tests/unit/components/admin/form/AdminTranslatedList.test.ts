import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref, watch } from 'vue'
import AdminTranslatedList from '~/components/admin/form/AdminTranslatedList.vue'

// The component relies on Nuxt auto-imports; provide them as globals.
vi.stubGlobal('ref', ref)
vi.stubGlobal('watch', watch)
vi.stubGlobal('nextTick', nextTick)

type Item = { en: string; ak: string }

/** Mounted the way the department form uses it, with v-model held by a parent. */
function mountList(initial: Item[], props: Record<string, unknown> = {}) {
  const items = ref(initial)
  const wrapper = mount(
    {
      components: { AdminTranslatedList },
      setup: () => ({ items, props }),
      template: `<AdminTranslatedList
        v-model="items"
        label="Entities Audited"
        item-label="Entity"
        add-label="Add entity"
        id-prefix="audited-entity"
        v-bind="props"
      />`
    },
    { attachTo: document.body }
  )
  const values = () =>
    wrapper.findAll('input').map((input) => (input.element as HTMLInputElement).value)
  return { wrapper, items, values }
}

const ministries = { en: 'Ministries', ak: 'Asoɛfie' }
const agencies = { en: 'Agencies', ak: '' }

describe('AdminTranslatedList', () => {
  it('shows an English and an Akan input per entry, each with its own label', () => {
    const { wrapper, values } = mountList([ministries, agencies])
    expect(wrapper.find('legend').text()).toBe('Entities Audited')
    expect(values()).toEqual(['Ministries', 'Asoɛfie', 'Agencies', ''])

    const labels = wrapper.findAll('label').map((label) => ({
      for: label.attributes('for'),
      text: label.text().replace(/\s+/g, ' ')
    }))
    expect(labels).toEqual([
      { for: 'audited-entity-0-en', text: 'Entity 1, English *' },
      { for: 'audited-entity-0-ak', text: 'Entity 1, Akan (optional)' },
      { for: 'audited-entity-1-en', text: 'Entity 2, English *' },
      { for: 'audited-entity-1-ak', text: 'Entity 2, Akan (optional)' }
    ])
    // Only the English name is required.
    expect(wrapper.find('#audited-entity-0-en').attributes('required')).toBeDefined()
    expect(wrapper.find('#audited-entity-0-ak').attributes('required')).toBeUndefined()
    wrapper.unmount()
  })

  it('says so when there is nothing yet', () => {
    const { wrapper } = mountList([], { emptyText: 'No entities listed yet.' })
    expect(wrapper.text()).toContain('No entities listed yet.')
    expect(wrapper.findAll('input')).toHaveLength(0)
    wrapper.unmount()
  })

  it('updates the name typed in', async () => {
    const { wrapper, items } = mountList([ministries, agencies])
    await wrapper.find('#audited-entity-1-ak').setValue('Adwumayɛfoɔ')
    expect(items.value).toEqual([ministries, { en: 'Agencies', ak: 'Adwumayɛfoɔ' }])
    // The entry it came from is left as it was.
    expect(agencies.ak).toBe('')
    wrapper.unmount()
  })

  it('adds an entry and puts the keyboard in it', async () => {
    const { wrapper, items } = mountList([ministries])
    await wrapper.find('#audited-entity-add').trigger('click')
    await nextTick()
    expect(items.value).toEqual([ministries, { en: '', ak: '' }])
    expect(document.activeElement?.id).toBe('audited-entity-1-en')
    wrapper.unmount()
  })

  it('stops adding at the limit and says why', async () => {
    const { wrapper, items } = mountList([ministries, agencies], { max: 2 })
    const add = wrapper.find('#audited-entity-add')
    expect(add.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('2 is the most that can be listed.')
    await add.trigger('click')
    expect(items.value).toHaveLength(2)
    wrapper.unmount()
  })

  it('removes an entry and keeps the keyboard in the list', async () => {
    const { wrapper, items } = mountList([ministries, agencies])
    await wrapper.find('[aria-label="Remove entity 1"]').trigger('click')
    await nextTick()
    expect(items.value).toEqual([agencies])
    expect(document.activeElement?.id).toBe('audited-entity-0-en')

    await wrapper.find('[aria-label="Remove entity 1"]').trigger('click')
    await nextTick()
    expect(items.value).toEqual([])
    expect(document.activeElement?.id).toBe('audited-entity-add')
    wrapper.unmount()
  })

  it('moves an entry up and down', async () => {
    const { wrapper, items, values } = mountList([ministries, agencies])
    expect(wrapper.find('[aria-label="Move entity 1 up"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[aria-label="Move entity 2 down"]').attributes('disabled')).toBeDefined()

    await wrapper.find('[aria-label="Move entity 2 up"]').trigger('click')
    await nextTick()
    expect(items.value).toEqual([agencies, ministries])
    expect(values()).toEqual(['Agencies', '', 'Ministries', 'Asoɛfie'])
    expect(document.activeElement?.id).toBe('audited-entity-0-en')

    await wrapper.find('[aria-label="Move entity 1 down"]').trigger('click')
    expect(items.value).toEqual([ministries, agencies])
    wrapper.unmount()
  })

  it('tells the form when positions change, so stale errors can be cleared', async () => {
    const { wrapper } = mountList([ministries, agencies])
    const list = wrapper.findComponent(AdminTranslatedList)
    await wrapper.find('[aria-label="Move entity 2 up"]').trigger('click')
    await wrapper.find('[aria-label="Remove entity 1"]').trigger('click')
    await wrapper.find('#audited-entity-add').trigger('click')
    expect(list.emitted('change')).toHaveLength(3)
    wrapper.unmount()
  })

  it('ties an error to the input it is about', () => {
    const { wrapper } = mountList([ministries, agencies], {
      errors: { 1: { en: 'Enter a name' } },
      error: 'List at most 20 entities'
    })
    const input = wrapper.find('#audited-entity-1-en')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe('audited-entity-1-en-error')
    expect(wrapper.find('#audited-entity-1-en-error').text()).toBe('Enter a name')
    expect(wrapper.find('#audited-entity-0-en').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.text()).toContain('List at most 20 entities')
    wrapper.unmount()
  })
})
