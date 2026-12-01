<template>
  <!--
    A list of short names in English and, optionally, Akan (a department's
    "Entities Audited"): one row per entry with both inputs, move up / down /
    remove, and a button to add another. The order is the order on the site.
  -->
  <fieldset class="min-w-0">
    <legend class="text-lg font-semibold text-gray-900 dark:text-white mb-1">{{ label }}</legend>
    <p
      v-if="helpText"
      :id="`${idPrefix}-help`"
      class="text-sm text-gray-500 dark:text-gray-400 mb-4"
    >
      {{ helpText }}
    </p>

    <p
      v-if="modelValue.length === 0"
      class="text-center py-6 text-gray-500 dark:text-gray-400 mb-4"
    >
      {{ emptyText }}
    </p>

    <ol v-else class="space-y-3 list-none p-0 m-0 mb-4">
      <li
        v-for="(item, index) in modelValue"
        :key="keys[index]"
        class="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
      >
        <div class="flex items-start gap-2">
          <div class="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div v-for="lang in LANGUAGES" :key="lang.code" class="min-w-0">
              <label
                :for="inputId(index, lang.code)"
                class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                <span class="sr-only">{{ itemLabel }} {{ index + 1 }}, </span>{{ lang.label }}
                <span v-if="lang.code === 'en'" class="text-error" aria-hidden="true">*</span>
              </label>
              <input
                :id="inputId(index, lang.code)"
                type="text"
                :value="item[lang.code]"
                :placeholder="lang.code === 'en' ? placeholder : 'Akan translation (optional)'"
                :maxlength="maxLength"
                :required="lang.code === 'en'"
                :aria-invalid="errorFor(index, lang.code) ? 'true' : undefined"
                :aria-describedby="
                  errorFor(index, lang.code) ? `${inputId(index, lang.code)}-error` : undefined
                "
                :class="[
                  'form-input w-full',
                  errorFor(index, lang.code)
                    ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                    : ''
                ]"
                @input="update(index, lang.code, ($event.target as HTMLInputElement).value)"
              />
              <p
                v-if="errorFor(index, lang.code)"
                :id="`${inputId(index, lang.code)}-error`"
                class="mt-1 text-sm text-error dark:text-error-light"
                role="alert"
              >
                {{ errorFor(index, lang.code) }}
              </p>
            </div>
          </div>

          <div class="flex flex-col items-center gap-1 pt-6">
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
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </button>
          </div>
        </div>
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
    <p
      v-if="modelValue.length >= max"
      class="mt-2 text-sm text-gray-500 dark:text-gray-400"
      role="status"
    >
      {{ max }} is the most that can be listed.
    </p>

    <p v-if="error" class="mt-2 text-sm text-error dark:text-error-light" role="alert">
      {{ error }}
    </p>
  </fieldset>
</template>

<script setup lang="ts">
  type Language = 'en' | 'ak'

  interface TranslatedListItem {
    en: string
    ak: string
  }

  interface Props {
    modelValue: TranslatedListItem[]
    /** Heading of the list, e.g. "Entities Audited". */
    label: string
    /** One entry, e.g. "Entity" — used to name each input and button. */
    itemLabel: string
    addLabel: string
    idPrefix: string
    /** Placeholder of the English input. */
    placeholder?: string
    emptyText?: string
    helpText?: string
    max?: number
    maxLength?: number
    /** Error for the list as a whole. */
    error?: string
    /** Errors per entry, by position and language. */
    errors?: Record<number, { en?: string; ak?: string }>
  }

  const LANGUAGES: ReadonlyArray<{ code: Language; label: string }> = [
    { code: 'en', label: 'English' },
    { code: 'ak', label: 'Akan (optional)' }
  ]

  const props = withDefaults(defineProps<Props>(), {
    placeholder: undefined,
    emptyText: 'None added yet.',
    helpText: undefined,
    max: 20,
    maxLength: undefined,
    error: undefined,
    errors: () => ({})
  })

  const emit = defineEmits<{
    'update:modelValue': [value: TranslatedListItem[]]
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

  const addButton = ref<HTMLButtonElement | null>(null)

  function inputId(index: number, language: Language): string {
    return `${props.idPrefix}-${index}-${language}`
  }

  function errorFor(index: number, language: Language): string | undefined {
    return props.errors[index]?.[language]
  }

  // Looked up by id when needed rather than kept per position: entries are
  // keyed, so a removed row would otherwise leave its neighbour's slot empty.
  function englishInputAt(index: number): HTMLInputElement | null {
    return document.getElementById(inputId(index, 'en')) as HTMLInputElement | null
  }

  function update(index: number, language: Language, value: string) {
    const next = props.modelValue.map((item) => ({ ...item }))
    next[index][language] = value
    emit('update:modelValue', next)
  }

  async function add() {
    if (props.modelValue.length >= props.max) return
    keys.value.push(nextKey++)
    emit('update:modelValue', [...props.modelValue, { en: '', ak: '' }])
    emit('change')
    await nextTick()
    englishInputAt(props.modelValue.length - 1)?.focus()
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
    const target = englishInputAt(Math.min(index, props.modelValue.length - 1))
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
    englishInputAt(to)?.focus()
  }
</script>
