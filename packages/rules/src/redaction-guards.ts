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

const TOKEN_DELIMITER_PATTERN = /[\s"'<>,;()|\\]/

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

export function buildAssignedSecretPattern(keysSource: string, minLength: number): RegExp {
  const key = `(?:\\\\"\\b(?:${keysSource})\\b\\\\"|"\\b(?:${keysSource})\\b"|'\\b(?:${keysSource})\\b'|\\b(?:${keysSource})\\b)`
  const escapedDoubleQuoted = `\\\\"(?:\\\\\\\\(?:\\\\\\\\|\\\\"|[^"\\\\\\s])|\\\\[^"\\\\\\s]|[^"\\\\\\s]){${minLength},}\\\\"`
  const doubleQuoted = `"(?:\\\\[^\\s]|[^"\\\\\\s]){${minLength},}"`
  const singleQuoted = `'[^'\\s]{${minLength},}'`
  const unquoted = `[A-Za-z0-9._~+/=-]{${minLength},}`
  return new RegExp(
    `${key}\\s*[:=]\\s*(?:${escapedDoubleQuoted}|${doubleQuoted}|${singleQuoted}|${unquoted})`,
    'gi',
  )
}

export function validateAssignedSecretValue(value: string): boolean {
  const sepMatch = /[:=：]/.exec(value)
  if (!sepMatch) {
    return false
  }
  const rawRhs = value.slice(sepMatch.index + 1).trim()
  let inner = rawRhs
  let isEscapedQuoted = false
  let isNormalDoubleQuoted = false
  if (rawRhs.length >= 4 && rawRhs.startsWith('\\"') && rawRhs.endsWith('\\"')) {
    inner = rawRhs.slice(2, -2)
    isEscapedQuoted = true
  } else if (rawRhs.length >= 2 && rawRhs.startsWith('"') && rawRhs.endsWith('"')) {
    inner = rawRhs.slice(1, -1)
    isNormalDoubleQuoted = true
  } else if (rawRhs.length >= 2 && rawRhs.startsWith("'") && rawRhs.endsWith("'")) {
    inner = rawRhs.slice(1, -1)
  }
  const trimmedInner = inner.trim()
  if (!trimmedInner || /\s/.test(inner)) {
    return false
  }
  if (isEscapedQuoted && /(?:^|[^\\])(?:\\\\\\\\)*\\\\[nrt]/.test(inner)) {
    return false
  }
  if (isNormalDoubleQuoted && /(?:^|[^\\])(?:\\\\)*\\[nrt]/.test(inner)) {
    return false
  }
  if (/\[REDACTED_[A-Z0-9_]+\]/.test(trimmedInner)) {
    return false
  }
  return !isRedactedPlaceholderValue(trimmedInner)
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

type FlatJsonSpan = {
  open: number
  close: number
  obj: Record<string, unknown> | null
}

let cachedFlatInput: string | null = null
let cachedFlatRadius = 8192
let cachedFlatSpans: FlatJsonSpan[] = []
let cachedFlatLastIdx = -1
let cachedFlatResetScheduled = false

function scheduleFlatCacheReset(): void {
  if (cachedFlatResetScheduled) {
    return
  }
  cachedFlatResetScheduled = true
  const clear = () => {
    cachedFlatResetScheduled = false
    cachedFlatInput = null
    cachedFlatSpans = []
    cachedFlatLastIdx = -1
  }
  void Promise.resolve().then(clear)
}

function lookupCachedFlatSpan(matchStart: number, matchEnd: number): FlatJsonSpan | undefined {
  if (cachedFlatLastIdx >= 0 && cachedFlatLastIdx < cachedFlatSpans.length) {
    const last = cachedFlatSpans[cachedFlatLastIdx]
    if (last.open < matchStart && matchEnd <= last.close) {
      return last
    }
  }

  let lo = 0
  let hi = cachedFlatSpans.length - 1
  let candidateIdx = -1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    if (cachedFlatSpans[mid].open < matchStart) {
      candidateIdx = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }

  if (candidateIdx !== -1 && matchEnd <= cachedFlatSpans[candidateIdx].close) {
    cachedFlatLastIdx = candidateIdx
    return cachedFlatSpans[candidateIdx]
  }
  return undefined
}

function insertCachedFlatSpan(entry: FlatJsonSpan): void {
  const len = cachedFlatSpans.length
  if (len === 0 || cachedFlatSpans[len - 1].close < entry.open) {
    cachedFlatSpans.push(entry)
    cachedFlatLastIdx = len
    return
  }

  let lo = 0
  let hi = len
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (cachedFlatSpans[mid].open < entry.open) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  if (
    (lo > 0 && cachedFlatSpans[lo - 1].close >= entry.open) ||
    (lo < len && entry.close >= cachedFlatSpans[lo].open)
  ) {
    return
  }
  cachedFlatSpans.splice(lo, 0, entry)
  cachedFlatLastIdx = lo
}

export function extractEnclosingFlatJsonObject(
  input: string,
  matchStart: number,
  matchEnd: number,
  maxRadius = 8192,
): Record<string, unknown> | null {
  if (matchStart <= 0 || matchEnd > input.length || input[matchStart - 1] === '\\') {
    return null
  }

  const minStart = Math.max(0, matchStart - maxRadius)
  let prevIdx = matchStart - 1
  while (prevIdx >= minStart && /\s/.test(input[prevIdx])) {
    prevIdx -= 1
  }
  if (prevIdx < minStart || (input[prevIdx] !== '{' && input[prevIdx] !== ',')) {
    return null
  }

  const maxEnd = Math.min(input.length, matchEnd + maxRadius)
  let nextIdx = matchEnd
  while (nextIdx < maxEnd && /\s/.test(input[nextIdx])) {
    nextIdx += 1
  }
  if (nextIdx >= maxEnd || (input[nextIdx] !== ',' && input[nextIdx] !== '}')) {
    return null
  }

  if (input !== cachedFlatInput || maxRadius !== cachedFlatRadius) {
    cachedFlatInput = input
    cachedFlatRadius = maxRadius
    cachedFlatSpans = []
    cachedFlatLastIdx = -1
    scheduleFlatCacheReset()
  } else {
    const cached = lookupCachedFlatSpan(matchStart, matchEnd)
    if (cached) {
      return matchStart - cached.open <= maxRadius && cached.close - matchEnd <= maxRadius
        ? cached.obj
        : null
    }
  }

  let openIdx = -1
  if (input[prevIdx] === '{') {
    openIdx = prevIdx
  } else {
    let inString = false
    for (let i = prevIdx - 1; i >= minStart; i -= 1) {
      const ch = input[i]
      if (inString) {
        if (ch === '"') {
          let bsCount = 0
          let k = i - 1
          while (k >= minStart && input[k] === '\\') {
            bsCount += 1
            k -= 1
          }
          if (k < minStart && minStart > 0 && input[minStart - 1] === '\\') {
            return null
          }
          if (bsCount % 2 === 1) {
            i = k + 1
          } else {
            inString = false
          }
        }
        continue
      }

      if (ch === '"') {
        inString = true
      } else if (ch === '{') {
        openIdx = i
        break
      } else if (ch === '}' || ch === '[' || ch === ']') {
        return null
      }
    }
  }
  if (openIdx === -1) {
    return null
  }

  let closeIdx = -1
  if (input[nextIdx] === '}') {
    closeIdx = nextIdx
  } else {
    let inString = false
    for (let j = nextIdx + 1; j < maxEnd; j += 1) {
      const ch = input[j]
      if (inString) {
        if (ch === '\\') {
          j += 1
        } else if (ch === '"') {
          inString = false
        }
        continue
      }

      if (ch === '"') {
        inString = true
      } else if (ch === '}') {
        closeIdx = j
        break
      } else if (ch === '{' || ch === '[' || ch === ']') {
        return null
      }
    }
  }
  if (closeIdx === -1) {
    return null
  }

  let obj: Record<string, unknown> | null = null
  try {
    const parsed: unknown = JSON.parse(input.slice(openIdx, closeIdx + 1))
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      obj = parsed as Record<string, unknown>
    }
  } catch {
    obj = null
  }

  if (obj !== null) {
    insertCachedFlatSpan({ open: openIdx, close: closeIdx, obj })
  } else {
    const innerBrace = input.indexOf('{', openIdx + 1)
    if (innerBrace === -1 || innerBrace >= closeIdx) {
      insertCachedFlatSpan({ open: openIdx, close: closeIdx, obj: null })
    }
  }

  return obj
}
