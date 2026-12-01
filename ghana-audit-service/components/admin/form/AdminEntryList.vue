<template>
  <!--
    A list of one-line entries (phone numbers, email addresses): one input per
    entry with move up / down / remove, and a button to add another. The first
    entry is the main one wherever only one is shown.
  -->
  <fieldset ref="root" class="form-group">
    <legend class="form-label">{{ label }}</legend>

    <p v-if="modelValue.length === 0" class="text-sm text-gray-500 dark:text-gray-400 mb-3">
      {{ emptyText }}
    </p>

    <ol v-else class="space-y-2 list-none p-0 m-0 mb-3">
      <li v-for="(entry, index) in modelValue" :key="keys[index]">
        <div class="flex items-center gap-1">
          <input
            :id="`${idPrefix}-${index}`"
            :type="type"
            :value="entry"
            :placeholder="placeholder"
            :maxlength="maxLength"
            :autocomplete="type === 'email' ? 'off' : undefined"
            :aria-label="`${itemLabel} ${index + 1}`"
            :aria-invalid="errors[index] ? 'true' : undefined"
            :aria-describedby="errors[index] ? `${idPrefix}-${index}-error` : undefined"
            :class="[
              'form-input w-full min-w-0',
              errors[index] ? 'border-red-500 focus:border-red-500 focus:ring-red-500' : ''
            ]"
            @input="update(index, ($event.target as HTMLInputElement).value)"
          />
          <button
            type="button"
            class="p-2 rounded text-gray-500 hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
            :disabled="index === 0"
            :aria-label="`Move ${itemLabel.toLowerCase()} ${index + 1} up`"
            @click="move(index, -1)"
          >
            <svg
              class="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M5 15l7-7 7 7"
              />
            </svg>
          </button>
          <button
            type="button"
            class="p-2 rounded text-gray-500 hover:text-primary hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
            :disabled="index === modelValue.length - 1"
            :aria-label="`Move ${itemLabel.toLowerCase()} ${index + 1} down`"
            @click="move(index, 1)"
          >
            <svg
              class="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
          <button
            type="button"
            class="p-2 rounded text-gray-500 hover:text-red-600 hover:bg-gray-100 dark:hover:bg-gray-700"
            :aria-label="`Remove ${itemLabel.toLowerCase()} ${index + 1}`"
            @click="remove(index)"
          >
            <svg
              class="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
        <p
          v-if="errors[index]"
          :id="`${idPrefix}-${index}-error`"
          class="mt-1 text-sm text-error dark:text-error-light"
          role="alert"
        >
          {{ errors[index] }}
        </p>
      </li>
    </ol>

    <button
      :id="`${idPrefix}-add`"
      ref="addButton"
      type="button"
      class="btn btn-outline btn-sm inline-flex items-center gap-2"
      :disabled="modelValue.length >= max"
      @click="add"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
      </svg>
      {{ addLabel }}
    </button>

    <p v-if="error" class="mt-2 text-sm text-error dark:text-error-light" role="alert">
      {{ error }}
    </p>
    <p v-else-if="helpText" class="mt-2 text-sm text-gray-500 dark:text-gray-400">
      {{ helpText }}
    </p>
  </fieldset>
</template>

<script setup lang="ts">
  interface Props {
    modelValue: string[]
    /** Heading of the list, e.g. "Phone numbers". */
    label: string
    /** One entry, e.g. "Phone number" — used to name each input and button. */
    itemLabel: string
    addLabel: string
    idPrefix: string
    type?: 'text' | 'tel' | 'email'
    placeholder?: string
    emptyText?: string
    helpText?: string
    max?: number
    maxLength?: number
    /** Error for the list as a whole. */
    error?: string
    /** Errors per entry, by position. */
    errors?: Record<number, string>
  }

  const props = withDefaults(defineProps<Props>(), {
    type: 'text',
    placeholder: undefined,
    emptyText: 'None added yet.',
    helpText: undefined,
    max: 10,
    maxLength: undefined,
    error: undefined,
    errors: () => ({})
  })

  const emit = defineEmits<{
    'update:modelValue': [value: string[]]
    /** The entries changed position or number, so per-entry errors are stale. */
    change: []
  }>()

  // Stable keys so an input keeps its focus and state when entries move.
  let nextKey = 0
  const keys = ref<number[]>(props.modelValue.map(() => nextKey++))
  watch(
    () => props.modelValue.length,
    (length) => {
      while (keys.value.length < length) keys.value.push(nextKey++)
      keys.value.length = length
    }
  )

  const root = ref<HTMLFieldSetElement | null>(null)
  const addButton = ref<HTMLButtonElement | null>(null)

  // Looked up when needed rather than kept per position: entries are keyed, so
  // a removed row would otherwise leave its neighbour's slot empty.
  function inputAt(index: number): HTMLInputElement | undefined {
    return root.value?.querySelectorAll<HTMLInputElement>('ol input')[index]
  }

  function update(index: number, value: string) {
    const next = [...props.modelValue]
    next[index] = value
    emit('update:modelValue', next)
  }

  async function add() {
    if (props.modelValue.length >= props.max) return
    keys.value.push(nextKey++)
    emit('update:modelValue', [...props.modelValue, ''])
    emit('change')
    await nextTick()
    inputAt(props.modelValue.length - 1)?.focus()
  }

  async function remove(index: number) {
    keys.value.splice(index, 1)
    emit(
      'update:modelValue',
      props.modelValue.filter((_, i) => i !== index)
    )
    emit('change')
    // Keep the keyboard where the entry was: the next one, the last, or "Add".
    await nextTick()
    const target = inputAt(Math.min(index, props.modelValue.length - 1))
    if (target) target.focus()
    else addButton.value?.focus()
  }

  async function move(index: number, direction: -1 | 1) {
    const to = index + direction
    if (to < 0 || to >= props.modelValue.length) return
    const next = [...props.modelValue]
    ;[next[index], next[to]] = [next[to], next[index]]
    ;[keys.value[index], keys.value[to]] = [keys.value[to], keys.value[index]]
    emit('update:modelValue', next)
    emit('change')
    await nextTick()
    inputAt(to)?.focus()
  }
</script>
