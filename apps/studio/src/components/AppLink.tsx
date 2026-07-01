import type { ReactNode } from 'react'
import { withBasePath } from '../config'
import { getLocaleFromSearch } from '../i18n'

function withCurrentLocaleParam(href: string) {
  if (href.startsWith('http') || typeof window === 'undefined') {
    return href
  }
  const baseHref = withBasePath(href)
  const currentLocale = getLocaleFromSearch(window.location.search)
  if (!currentLocale) {
    return baseHref
  }
  const url = new URL(baseHref, window.location.origin)
  url.searchParams.set('lang', currentLocale)
  return `${url.pathname}${url.search}${url.hash}`
}

export function Link({
  href,
  className,
  children,
}: {
  href: string
  className?: string
  children: ReactNode
}) {
  const resolvedHref = withCurrentLocaleParam(href)

  return (
    <a
      className={className}
      href={resolvedHref}
      onClick={(event) => {
        if (href.startsWith('http')) {
          return
        }
        event.preventDefault()
        window.history.pushState({}, '', resolvedHref)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }}
    >
      {children}
    </a>
  )
}
