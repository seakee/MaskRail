export function maskValue(value: string) {
  if (value.length <= 4) {
    return '*'.repeat(value.length)
  }
  if (value.length <= 10) {
    return `${value.slice(0, 1)}***${value.slice(-1)}`
  }
  return `${value.slice(0, 4)}…${value.slice(-4)}`
}

export function maskEmail(value: string) {
  const [localPart, domain] = value.split('@')
  if (!localPart || !domain) {
    return maskValue(value)
  }
  return `${localPart.slice(0, 1)}***@${domain}`
}

export function maskIp(value: string) {
  const parts = value.split('.')
  if (parts.length !== 4) {
    return maskValue(value)
  }
  return `${parts[0]}.${parts[1]}.x.x`
}

export function maskFilePath(value: string) {
  return value
    .replace(/^\/Users\/[^/\s]+/, '/Users/[USER]')
    .replace(/^\/home\/[^/\s]+/, '/home/[USER]')
    .replace(/^[A-Z]:\\Users\\[^\\\s]+/i, 'C:\\Users\\[USER]')
}

export function maskChinaPhone(value: string) {
  return value.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')
}

export function maskChinaId(value: string) {
  return value.replace(/^(\d{6})\d+([\dXx])$/, '$1************$2')
}
