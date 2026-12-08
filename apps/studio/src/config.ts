const rawGithubUrl = import.meta.env.VITE_MASKRAIL_GITHUB_URL?.trim() || 'https://github.com/seakee/MaskRail'
const rawOfficialSiteUrl =
  import.meta.env.VITE_MASKRAIL_OFFICIAL_URL !== undefined
    ? import.meta.env.VITE_MASKRAIL_OFFICIAL_URL.trim()
    : 'https://www.maskrail.com'
const rawDocsSiteUrl =
  import.meta.env.VITE_MASKRAIL_DOCS_URL !== undefined
    ? import.meta.env.VITE_MASKRAIL_DOCS_URL.trim()
    : 'https://doc.maskrail.com'

export const githubUrl = rawGithubUrl.replace(/\/$/, '')
export const officialSiteUrl = rawOfficialSiteUrl.replace(/\/$/, '')
export const docsSiteUrl = rawDocsSiteUrl.replace(/\/$/, '')

export function getOfficialSiteUrl(locale: string) {
  if (!officialSiteUrl) return ''
  return locale === 'zh-CN' ? `${officialSiteUrl}/zh-cn/` : `${officialSiteUrl}/`
}

export function getDocsSiteUrl(locale: string) {
  if (!docsSiteUrl) return ''
  return locale === 'zh-CN' ? `${docsSiteUrl}/zh-CN/` : `${docsSiteUrl}/en/`
}
function normalizeBasePath(value: string) {
  if (!value || value === '/') {
    return ''
  }
  return `/${value.replace(/^\/+|\/+$/g, '')}`
}

export const basePath = normalizeBasePath(import.meta.env.BASE_URL)

export function stripBasePath(pathname: string) {
  if (!basePath) {
    return pathname
  }
  if (pathname === basePath) {
    return '/'
  }
  if (pathname.startsWith(`${basePath}/`)) {
    return pathname.slice(basePath.length) || '/'
  }
  return pathname
}

export function withBasePath(pathname: string) {
  if (!basePath || pathname.startsWith('http') || pathname.startsWith('#')) {
    return pathname
  }
  return pathname === '/' ? `${basePath}/` : `${basePath}${pathname}`
}
