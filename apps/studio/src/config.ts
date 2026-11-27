const rawGithubUrl = import.meta.env.VITE_MASKRAIL_GITHUB_URL?.trim() || 'https://github.com/seakee/MaskRail'

export const githubUrl = rawGithubUrl.replace(/\/$/, '')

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
