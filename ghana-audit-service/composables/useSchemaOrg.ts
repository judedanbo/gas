/**
 * useSchemaOrg - Composable for generating JSON-LD structured data
 */

export function useSchemaOrg() {
  const config = useRuntimeConfig()
  const siteUrl = config.public.siteUrl || 'https://audit.gov.gh'
  // Only the languages switched on at /admin/languages.
  const { languages } = useSiteLanguages()
  // Address, phone and email: the head office managed at /admin/offices.
  const { contact, primaryPhone, primaryEmail } = useSiteContact()

  /**
   * Government Organization schema.
   *
   * The address and the contact point are the head office's, so call this
   * where the result stays reactive (a computed passed to useHead): the
   * details are still loading when a page's setup runs. Each is left out
   * when the office has nothing to put in it.
   */
  function getOrganizationSchema() {
    const streetAddress = contact.value.addressLines.join(', ')
    // The number as its `tel:` link has it, without the scheme: digits only,
    // with the leading "+" and country code where the office entered them.
    const telephone = primaryPhone.value?.href.replace(/^tel:/, '')
    const email = primaryEmail.value?.display

    return {
      '@context': 'https://schema.org',
      '@type': 'GovernmentOrganization',
      '@id': `${siteUrl}/#organization`,
      name: 'Ghana Audit Service',
      alternateName: 'GAS',
      url: siteUrl,
      logo: `${siteUrl}/logo.png`,
      description:
        'The Ghana Audit Service has a constitutional mandate to audit all public accounts and report to Parliament, ensuring accountability in the use of public resources.',
      foundingDate: '1993',
      ...(streetAddress
        ? { address: { '@type': 'PostalAddress', streetAddress, addressCountry: 'GH' } }
        : {}),
      ...(telephone || email
        ? {
            contactPoint: {
              '@type': 'ContactPoint',
              ...(telephone ? { telephone } : {}),
              contactType: 'customer service',
              ...(email ? { email } : {}),
              availableLanguage: ['en', 'ak']
            }
          }
        : {}),
      sameAs: ['https://www.facebook.com/ghanaauditservice', 'https://twitter.com/GhanaAudit']
    }
  }

  /**
   * WebSite schema
   */
  function getWebSiteSchema() {
    return {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      url: siteUrl,
      name: 'Ghana Audit Service',
      description: 'Official website of the Ghana Audit Service - Protecting the Public Purse',
      publisher: {
        '@id': `${siteUrl}/#organization`
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${siteUrl}/search?q={search_term_string}`
        },
        'query-input': 'required name=search_term_string'
      },
      inLanguage: languages.value.map((language) => language.code)
    }
  }

  /**
   * NewsArticle schema
   */
  function getNewsArticleSchema(article: {
    title: string
    excerpt: string
    publishedAt: string
    author?: string
    thumbnail?: string
    slug: string
  }) {
    return {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: article.title,
      description: article.excerpt,
      datePublished: article.publishedAt,
      dateModified: article.publishedAt,
      author: {
        '@type': 'Organization',
        name: article.author || 'Ghana Audit Service',
        url: siteUrl
      },
      publisher: {
        '@id': `${siteUrl}/#organization`
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': `${siteUrl}/media/news/${article.slug}`
      },
      image: article.thumbnail || `${siteUrl}/og-image.png`
    }
  }

  /**
   * Report/Document schema
   */
  function getReportSchema(report: {
    title: string
    summary?: string
    publishedAt: string
    category: string
    fileUrl?: string
    id: string
  }) {
    return {
      '@context': 'https://schema.org',
      '@type': 'Report',
      name: report.title,
      description: report.summary || report.title,
      datePublished: report.publishedAt,
      author: {
        '@type': 'GovernmentOrganization',
        name: 'Ghana Audit Service'
      },
      publisher: {
        '@id': `${siteUrl}/#organization`
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': `${siteUrl}/reports/${report.id}`
      },
      about: {
        '@type': 'Thing',
        name: report.category
      },
      url: report.fileUrl || `${siteUrl}/reports/${report.id}`
    }
  }

  /**
   * BreadcrumbList schema
   */
  function getBreadcrumbSchema(items: Array<{ name: string; url: string }>) {
    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        item: item.url.startsWith('http') ? item.url : `${siteUrl}${item.url}`
      }))
    }
  }

  return {
    getOrganizationSchema,
    getWebSiteSchema,
    getNewsArticleSchema,
    getReportSchema,
    getBreadcrumbSchema
  }
}
