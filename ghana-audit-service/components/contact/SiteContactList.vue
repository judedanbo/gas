<template>
  <!--
    The "contact us" list that ends the legal pages: the head office's email
    addresses, phone numbers and physical address (/admin/offices, through
    useSiteContact()). A detail the office leaves empty has no row. With none
    of the three, the list points at the contact page, so the sentence that
    introduces it is never left without an ending.
  -->
  <ul>
    <li v-if="contact.emails.length">
      Email:
      <template v-for="(email, i) in contact.emails" :key="email.href">
        <a :href="email.href">{{ email.display }}</a
        >{{ comma(i, contact.emails) }}
      </template>
    </li>
    <li v-if="contact.phones.length">
      Phone:
      <template v-for="(phone, i) in contact.phones" :key="phone.href">
        <a :href="phone.href">{{ phone.display }}</a
        >{{ comma(i, contact.phones) }}
      </template>
    </li>
    <li v-if="contact.addressLines.length">Address: {{ contact.addressLines.join(', ') }}</li>
    <li v-if="isEmpty">
      <NuxtLink :to="localePath('/contact')">{{ $t('contact.title') }}</NuxtLink>
    </li>
  </ul>
</template>

<script setup lang="ts">
  const localePath = useLocalePath()
  const { contact } = useSiteContact()

  /** ", " after every entry but the last — kept tight against the link. */
  const comma = (index: number, entries: unknown[]) => (index < entries.length - 1 ? ', ' : '')

  const isEmpty = computed(
    () =>
      !contact.value.emails.length &&
      !contact.value.phones.length &&
      !contact.value.addressLines.length
  )
</script>
