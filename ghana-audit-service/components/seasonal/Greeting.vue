<template>
  <p class="truncate text-sm text-white" :title="text" data-testid="seasonal-greeting">
    <NuxtLink
      v-if="isInternal"
      :to="localePath(linkUrl as string)"
      class="text-white underline-offset-2 hover:underline"
    >
      {{ text }}
    </NuxtLink>
    <a v-else-if="linkUrl" :href="linkUrl" class="text-white underline-offset-2 hover:underline">
      {{ text }}
    </a>
    <template v-else>{{ text }}</template>
  </p>
</template>

<script setup lang="ts">
  /**
   * The seasonal greeting in the top bar: one line of admin-written text,
   * optionally a link. Rendered as text, never HTML; white on the green bar
   * (6.61:1 — gold would fail at this size). Cut short with an ellipsis when it
   * doesn't fit; the tooltip has it all.
   */
  const props = defineProps<{ text: string; linkUrl?: string | null }>()

  const localePath = useLocalePath()
  const isInternal = computed(() => Boolean(props.linkUrl?.startsWith('/')))
</script>
