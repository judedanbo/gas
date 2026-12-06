<template>
  <UiBaseModal
    :model-value="modelValue"
    title="Describe this picture"
    size="lg"
    :close-on-backdrop="!saving"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div v-if="loading" class="flex items-center justify-center py-10 text-sm text-gray-500">
      <div
        class="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent"
      />
      Loading…
    </div>

    <form v-else-if="image" :id="formId" class="space-y-4" @submit.prevent="save">
      <div class="flex gap-4">
        <UiBaseImage
          :src="image.url"
          alt=""
          class="h-24 w-24 flex-shrink-0 rounded-lg bg-gray-100 object-cover dark:bg-gray-700"
        />
        <p class="text-sm text-gray-600 dark:text-gray-400">
          Say what the picture shows — who is in it, what is happening. Visitors see it under the
          picture when they open it, and screen readers read it out. It is optional: a picture
          without a description shows the album's description instead.
        </p>
      </div>

      <AdminFormAdminTranslationTabs
        v-model="translations"
        :fields="fields"
        :errors="translationErrors"
      />

      <p class="text-xs text-gray-500 dark:text-gray-400">
        A change can take about ten minutes to show on the public site.
      </p>
    </form>

    <p v-if="error" class="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">
      {{ error }}
    </p>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost"
          :disabled="saving"
          @click="$emit('update:modelValue', false)"
        >
          Cancel
        </button>
        <button
          type="submit"
          :form="formId"
          class="btn btn-primary"
          :disabled="saving || loading || !image"
        >
          {{ saving ? 'Saving…' : 'Save description' }}
        </button>
      </div>
    </template>
  </UiBaseModal>
</template>

<script setup lang="ts">
  import type { AdminGalleryImage, Translations } from '~/types/admin'
  import { PHOTO_DESCRIPTION_MAX_LENGTH, cleanPhotoDescription } from '~/utils/galleryPhotos'

  /**
   * Add, change or remove the description of one gallery picture — its only
   * text, and optional (see utils/galleryPhotos.ts).
   */
  interface Props {
    modelValue: boolean
    imageId: number | null
  }

  const props = defineProps<Props>()
  const emit = defineEmits<{
    'update:modelValue': [value: boolean]
    saved: [image: AdminGalleryImage]
  }>()

  const api = useAdminApi()
  const formId = `${useId()}-form`

  const image = ref<AdminGalleryImage | null>(null)
  const translations = ref<Translations<{ caption?: string | null }>>({ en: { caption: '' } })
  const loading = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const fieldErrors = ref<Record<string, string>>({})

  const fields = [
    {
      key: 'caption',
      label: 'Description',
      type: 'textarea' as const,
      rows: 3,
      placeholder: 'e.g. The Auditor-General presenting long-service awards to staff',
      helpText: `Optional — up to ${PHOTO_DESCRIPTION_MAX_LENGTH} characters. Leave it empty to remove the description.`
    }
  ]

  // 'translations.en.caption' → { en: { caption: message } }
  const translationErrors = computed(() => {
    const result: Record<string, Record<string, string>> = {}
    for (const [key, message] of Object.entries(fieldErrors.value)) {
      const match = key.match(/^translations\.(\w+)\.(\w+)$/)
      if (!match) continue
      const [, locale, field] = match
      if (!result[locale]) result[locale] = {}
      result[locale][field] = message
    }
    return result
  })

  function messageOf(e: unknown, fallback: string): string {
    const err = e as { data?: { message?: string }; message?: string }
    return err.data?.message || err.message || fallback
  }

  // Read the picture again each time the dialog opens: the copy in the list
  // may be a page-load old, and saving sends the whole picture back.
  async function load(id: number) {
    loading.value = true
    error.value = null
    fieldErrors.value = {}
    image.value = null
    try {
      const fresh = await api.get<AdminGalleryImage>(`gallery/${id}`)
      // Closed, or opened for another picture, while this was on its way.
      if (!props.modelValue || props.imageId !== id) return
      image.value = fresh
      translations.value = {
        en: { caption: fresh.translations?.en?.caption || '' },
        ak: { caption: fresh.translations?.ak?.caption || '' }
      }
    } catch (e: unknown) {
      error.value = messageOf(e, 'Failed to load the picture')
    } finally {
      loading.value = false
    }
  }

  watch(
    () => [props.modelValue, props.imageId] as const,
    ([open, id]) => {
      if (open && id != null) load(id)
    },
    { immediate: true }
  )

  async function save() {
    if (!image.value || saving.value) return

    const problems: Record<string, string> = {}
    for (const locale of ['en', 'ak'] as const) {
      const length = (translations.value[locale]?.caption || '').trim().length
      if (length > PHOTO_DESCRIPTION_MAX_LENGTH) {
        problems[`translations.${locale}.caption`] =
          `At most ${PHOTO_DESCRIPTION_MAX_LENGTH} characters (this is ${length})`
      }
    }
    fieldErrors.value = problems
    if (Object.keys(problems).length > 0) return

    saving.value = true
    error.value = null
    try {
      // Only the descriptions are sent: the server keeps the rest of each
      // translation as it is, and an empty one clears that language's text.
      const updated = await api.put<AdminGalleryImage>(`gallery/${image.value.id}`, {
        url: image.value.url,
        category: image.value.category,
        albumId: image.value.albumId,
        translations: {
          en: { caption: cleanPhotoDescription(translations.value.en?.caption) },
          ak: { caption: cleanPhotoDescription(translations.value.ak?.caption) }
        }
      })
      emit('saved', updated)
      emit('update:modelValue', false)
    } catch (e: unknown) {
      const err = e as { data?: { errors?: Record<string, string> } }
      if (err.data?.errors) fieldErrors.value = err.data.errors
      error.value = messageOf(e, 'Failed to save the description')
    } finally {
      saving.value = false
    }
  }
</script>
