import type { AnchorHTMLAttributes, ReactNode } from 'react'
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
  ...anchorProps
}: {
  href: string
  className?: string
  children: ReactNode
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className' | 'children' | 'onClick'>) {
  const resolvedHref = withCurrentLocaleParam(href)

  return (
    <a
      className={className}
      href={resolvedHref}
      {...anchorProps}
      onClick={(event) => {
        if (
          href.startsWith('http') ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          anchorProps.target === '_blank' ||
          anchorProps.download !== undefined
        ) {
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
