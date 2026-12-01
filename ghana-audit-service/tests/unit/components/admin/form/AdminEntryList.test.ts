import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref, watch } from 'vue'
import AdminEntryList from '~/components/admin/form/AdminEntryList.vue'

// The component relies on Nuxt auto-imports; provide them as globals.
vi.stubGlobal('ref', ref)
vi.stubGlobal('watch', watch)
vi.stubGlobal('nextTick', nextTick)

/** Mounted the way the office form uses it, with v-model held by a parent. */
function mountList(initial: string[], props: Record<string, unknown> = {}) {
  const entries = ref(initial)
  const wrapper = mount(
    {
      components: { AdminEntryList },
      setup: () => ({ entries, props }),
      template: `<AdminEntryList
        v-model="entries"
        label="Phone numbers"
        item-label="Phone number"
        add-label="Add phone number"
        id-prefix="office-phone"
        type="tel"
        v-bind="props"
      />`
    },
    { attachTo: document.body }
  )
  const values = () =>
    wrapper.findAll('input').map((input) => (input.element as HTMLInputElement).value)
  return { wrapper, entries, values }
}

describe('AdminEntryList', () => {
  it('shows one named input per entry', () => {
    const { wrapper, values } = mountList(['0302 664929', '0302 664928'])
    expect(wrapper.find('legend').text()).toBe('Phone numbers')
    expect(values()).toEqual(['0302 664929', '0302 664928'])
    expect(wrapper.findAll('input').map((input) => input.attributes('aria-label'))).toEqual([
      'Phone number 1',
      'Phone number 2'
    ])
    expect(wrapper.find('input').attributes('type')).toBe('tel')
    wrapper.unmount()
  })

  it('says so when there is nothing yet', () => {
    const { wrapper } = mountList([], { emptyText: 'No phone number added yet.' })
    expect(wrapper.text()).toContain('No phone number added yet.')
    expect(wrapper.findAll('input')).toHaveLength(0)
    wrapper.unmount()
  })

  it('adds an entry and puts the keyboard in it', async () => {
    const { wrapper, entries, values } = mountList(['0302 664929'])
    await wrapper.find('#office-phone-add').trigger('click')
    await nextTick()
    expect(entries.value).toEqual(['0302 664929', ''])
    expect(values()).toEqual(['0302 664929', ''])
    expect(document.activeElement?.id).toBe('office-phone-1')

    await wrapper.find('#office-phone-1').setValue('0302 664928')
    expect(entries.value).toEqual(['0302 664929', '0302 664928'])
    wrapper.unmount()
  })

  it('stops adding at the limit', async () => {
    const { wrapper, entries } = mountList(['1', '2'], { max: 2 })
    expect(wrapper.find('#office-phone-add').attributes('disabled')).toBeDefined()
    await wrapper.find('#office-phone-add').trigger('click')
    expect(entries.value).toEqual(['1', '2'])
    wrapper.unmount()
  })

  it('removes an entry and keeps the keyboard in the list', async () => {
    const { wrapper, entries } = mountList(['a', 'b', 'c'])
    await wrapper.find('button[aria-label="Remove phone number 2"]').trigger('click')
    await nextTick()
    expect(entries.value).toEqual(['a', 'c'])
    expect(document.activeElement?.id).toBe('office-phone-1')

    await wrapper.find('button[aria-label="Remove phone number 2"]').trigger('click')
    await wrapper.find('button[aria-label="Remove phone number 1"]').trigger('click')
    await nextTick()
    expect(entries.value).toEqual([])
    expect(document.activeElement?.id).toBe('office-phone-add')
    wrapper.unmount()
  })

  it('moves an entry up and down', async () => {
    const { wrapper, entries, values } = mountList(['a', 'b', 'c'])
    await wrapper.find('button[aria-label="Move phone number 3 up"]').trigger('click')
    await nextTick()
    expect(entries.value).toEqual(['a', 'c', 'b'])
    expect(values()).toEqual(['a', 'c', 'b'])
    expect(document.activeElement?.id).toBe('office-phone-1')

    await wrapper.find('button[aria-label="Move phone number 1 down"]').trigger('click')
    expect(entries.value).toEqual(['c', 'a', 'b'])

    // The ends cannot move further.
    expect(
      wrapper.find('button[aria-label="Move phone number 1 up"]').attributes('disabled')
    ).toBeDefined()
    expect(
      wrapper.find('button[aria-label="Move phone number 3 down"]').attributes('disabled')
    ).toBeDefined()
    wrapper.unmount()
  })

  it('tells the form when positions change, so stale errors can be cleared', async () => {
    const onChange = vi.fn()
    const { wrapper } = mountList(['a', 'b'], { onChange })
    await wrapper.find('#office-phone-0').setValue('x')
    expect(onChange).not.toHaveBeenCalled()
    await wrapper.find('button[aria-label="Remove phone number 1"]').trigger('click')
    expect(onChange).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('ties an error to its entry', () => {
    const { wrapper } = mountList(['0302 664929', 'front desk'], {
      errors: { 1: 'Enter a phone number, e.g. +233 (302) 664929' }
    })
    const [first, second] = wrapper.findAll('input')
    expect(first.attributes('aria-invalid')).toBeUndefined()
    expect(second.attributes('aria-invalid')).toBe('true')
    const error = wrapper.find(`#${second.attributes('aria-describedby')}`)
    expect(error.text()).toBe('Enter a phone number, e.g. +233 (302) 664929')
    expect(error.attributes('role')).toBe('alert')
    wrapper.unmount()
  })
})
