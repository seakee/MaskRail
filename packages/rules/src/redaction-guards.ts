const SINGLE_REDACTED_TOKEN_SOURCE =
  '(?:(?:Bearer|Basic|Token|Digest)[ \\t]+|(?:sk-ant-|sk-|(?:sk|rk)_(?:live|test)_|whsec_|xox[a-z]-|AKIA|ASIA|LTAI|AKID))?\\[REDACTED_[A-Z0-9_]+\\]'

const PARTIAL_MASK_SOURCE =
  '(?:\\d{6}\\*{10,12}[\\dX]|\\+?\\d[\\d\\s-]*\\*{3,}\\d{2,4})'

const SINGLE_REDACTED_ITEM_PATTERN = new RegExp(
  `^(?:${SINGLE_REDACTED_TOKEN_SOURCE}|${PARTIAL_MASK_SOURCE})$`,
  'i',
)

const REDACTED_TOKEN_LIST_PATTERN = new RegExp(
  `^(?:${SINGLE_REDACTED_TOKEN_SOURCE}|\\d{6}\\*{10,12}[\\dX])(?:(?:[ \\t]*[,;][ \\t]*|[ \\t]+)(?:${SINGLE_REDACTED_TOKEN_SOURCE}|\\d{6}\\*{10,12}[\\dX]))*$`,
  'i',
)

const INNER_KEY_PLACEHOLDER_PATTERN = new RegExp(
  `^(?:\\/\\/[^\\s"'=]+\\/?:_authToken|[A-Z0-9_.-]+)\\s*[:=]\\s*["']?(?:${SINGLE_REDACTED_TOKEN_SOURCE}|${PARTIAL_MASK_SOURCE})["']?$`,
  'i',
)

const TOKEN_DELIMITER_PATTERN = /[\s"'<>,;()|]/

export function stripMatchingQuotes(raw: string): string {
  const trimmed = raw.trim()
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed
}

export function isRedactedPlaceholderValue(raw: string): boolean {
  const unquoted = stripMatchingQuotes(raw)
  if (!unquoted) {
    return false
  }
  if (
    SINGLE_REDACTED_ITEM_PATTERN.test(unquoted) ||
    REDACTED_TOKEN_LIST_PATTERN.test(unquoted) ||
    INNER_KEY_PLACEHOLDER_PATTERN.test(unquoted)
  ) {
    return true
  }
  if (/[,;]/.test(unquoted)) {
    const parts = unquoted.split(/[ \t]*[,;][ \t]*/)
    if (parts.length > 1 && parts.every((part) => SINGLE_REDACTED_ITEM_PATTERN.test(part))) {
      return true
    }
  }
  return false
}

function extractTokenContext(
  value: string,
  input: string,
  match: RegExpExecArray,
): { tokenPrefix: string; tokenSuffix: string } {
  const start = match.index
  const end = start + value.length

  let tokenStart = start
  while (tokenStart > 0 && !TOKEN_DELIMITER_PATTERN.test(input[tokenStart - 1])) {
    tokenStart -= 1
  }
  let tokenEnd = end
  while (tokenEnd < input.length && !TOKEN_DELIMITER_PATTERN.test(input[tokenEnd])) {
    tokenEnd += 1
  }

  return {
    tokenPrefix: input.slice(tokenStart, start),
    tokenSuffix: input.slice(end, tokenEnd),
  }
}

export function isInsideRedactedUrlBase(
  value: string,
  input: string,
  match: RegExpExecArray,
): boolean {
  const { tokenPrefix, tokenSuffix } = extractTokenContext(value, input, match)

  const hasNoSecondSchemeInPrefix = !/^.*https?:\/\/.*https?:\/\//i.test(tokenPrefix)
  const hasNoSchemeInSuffix = !/https?:\/\//i.test(tokenSuffix)

  // Preserved URL or relative Nginx request-target base preceding ?[REDACTED_QUERY_...]
  if (
    hasNoSecondSchemeInPrefix &&
    hasNoSchemeInSuffix &&
    /^(?:[A-Za-z0-9_.-]+=)?(?:https?:\/\/|\/)[^\s"'<>,;()|?]*$/i.test(tokenPrefix) &&
    /^[^\s"'<>,;()|?]*\?\[REDACTED_[A-Z0-9_]+\]$/.test(tokenSuffix)
  ) {
    return true
  }

  // Preserved URL base whose authority already holds redacted userinfo credentials
  if (
    hasNoSecondSchemeInPrefix &&
    hasNoSchemeInSuffix &&
    /^(?:[A-Za-z0-9_.-]+=)?(?:https?|postgres|postgresql|mysql|mariadb|mongodb(?:\+srv)?|sqlserver|rediss?):\/\/\[REDACTED_[A-Z0-9_]+\]@[^\s"'<>,;()|?]*$/i.test(
      tokenPrefix,
    )
  ) {
    return true
  }

  return false
}

export function isDomainInsideRedactedSpan(
  value: string,
  input: string,
  match: RegExpExecArray,
): boolean {
  const start = match.index
  const end = start + value.length
  const before = input.slice(Math.max(0, start - 64), start)
  const after = input.slice(end, Math.min(input.length, end + 160))

  // Masked email or GCP service account client_email (e.g. u***@example.com)
  if (/\*\*\*@$/.test(before)) {
    return true
  }

  // Masked userinfo / credential directly preceding hostname (e.g. postgres://[REDACTED_...]@db.example.com/...)
  if (/\[REDACTED_[A-Z0-9_]+\]@$/.test(before)) {
    return true
  }

  if (isInsideRedactedUrlBase(value, input, match)) {
    return true
  }

  const { tokenPrefix } = extractTokenContext(value, input, match)

  // Masked .npmrc authToken line (e.g. //registry.npmjs.org/:_authToken=[REDACTED_NPM_AUTH_TOKEN_1])
  if (
    /(?:^|[=:(,])(?:https?:)?\/\/$/i.test(tokenPrefix) &&
    /^(?:\/[^\s"'<>,;()|:=]*)?:_authToken\s*=\s*["']?\[REDACTED_[A-Z0-9_]+\]["']?/i.test(after)
  ) {
    return true
  }

  return false
}
