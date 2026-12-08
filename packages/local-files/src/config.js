import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { TextDecoder } from 'node:util'

export const AUTO_DISCOVERY_CONFIG_FILENAMES = ['maskrail.config.json', '.maskrailrc.json']
export const MAX_CONFIG_BYTES = 1024 * 1024
export const MAX_CUSTOM_RULE_PATTERN_LENGTH = 256
export const MAX_CUSTOM_RULES = 200
export const MAX_QUANTIFIER_BOUND = 256
export const MAX_GLOB_LENGTH = 256
export const MAX_GLOB_BRACE_ALTERNATIVES = 16
const MAX_GLOB_WILDCARDS_PER_PATH = 12
const MAX_GLOB_DOUBLE_STARS = 2
const MAX_GLOB_SINGLE_STARS_PER_SEGMENT = 2

const ALLOWED_TOP_LEVEL_KEYS = new Set([
  'locale',
  'regions',
  'rulePackIds',
  'disabledPackIds',
  'disabledRuleIds',
  'allowlist',
  'customRules',
])

const ALLOWED_ALLOWLIST_KEYS = new Set(['hashes', 'literals', 'ignorePaths'])

const ALLOWED_CUSTOM_RULE_KEYS = new Set([
  'id',
  'name',
  'pattern',
  'flags',
  'risk',
  'category',
  'placeholder',
  'priority',
  'description',
])

const ALLOWED_RISKS = new Set(['high', 'medium', 'low'])
const ALLOWED_FLAGS = new Set(['i', 'm', 'u'])
const SHA256_ALLOWLIST_RE = /^sha256:[0-9a-f]{64}$/i
const RULE_ID_RE = /^[A-Za-z0-9._-]+$/
const PLACEHOLDER_RE = /^[A-Za-z0-9_-]+$/

const BLANKET_MATCH_ALL_PATTERNS = new Set([
  '.*',
  '.+',
  '.*?',
  '.+?',
  '[\\s\\S]*',
  '[\\s\\S]+',
  '[\\s\\S]*?',
  '[\\s\\S]+?',
  '[\\w\\W]*',
  '[\\w\\W]+',
  '[\\d\\D]*',
  '[\\d\\D]+',
  '[^\\n]*',
  '[^\\n]+',
  '[^\\r\\n]*',
  '[^\\r\\n]+',
  '[^]*',
  '[^]+',
])

export function createCodedError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

export function sha256FindingValue(value) {
  return `sha256:${createHash('sha256').update(String(value), 'utf8').digest('hex')}`
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

let cachedMaskRailModules
let cachedBuiltinIds

export function getBuiltinIdSets(modules) {
  const builtinPackIds = new Set()
  const builtinRuleIds = new Set()
  for (const pack of modules?.rulePacks ?? []) {
    builtinPackIds.add(pack.id)
    for (const rule of pack.rules ?? []) {
      builtinRuleIds.add(rule.id)
    }
  }
  return { builtinPackIds, builtinRuleIds }
}

export async function loadMaskRailModules() {
  if (cachedMaskRailModules) {
    return cachedMaskRailModules
  }

  try {
    const [core, rules] = await Promise.all([import('@maskrail/core'), import('@maskrail/rules')])
    cachedMaskRailModules = { ...core, ...rules }
  } catch {
    const [core, rules] = await Promise.all([import('../../core/dist/index.js'), import('../../rules/dist/index.js')])
    cachedMaskRailModules = { ...core, ...rules }
  }

  cachedBuiltinIds = getBuiltinIdSets(cachedMaskRailModules)
  return cachedMaskRailModules
}

export function isWithinRoot(filePath, root) {
  const relativePath = relative(root, filePath)
  return (
    relativePath === '' ||
    (relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath))
  )
}

async function resolveAllowedRootsLocal(allowedRoots) {
  if (!allowedRoots?.length) {
    return undefined
  }
  return Promise.all(allowedRoots.map((root) => realpath(root)))
}

function assertAllowedPathLocal(filePath, allowedRoots, label) {
  if (!allowedRoots?.length) {
    return
  }
  if (!allowedRoots.some((root) => isWithinRoot(filePath, root))) {
    throw createCodedError('OUTSIDE_ALLOWED_ROOTS', `${label} is outside MASKRAIL_ALLOWED_ROOTS`)
  }
}

function normalizeGlobStars(segment) {
  let normalized = segment.replace(/\*{3,}/g, '**')
  normalized = normalized.replace(/(?:\*\*\/)+/g, '**/')
  while (normalized.includes('**/**')) {
    normalized = normalized.replace(/\*\*\/\*\*/g, '**')
  }
  return normalized
}

function compileGlobSegment(segment, allowBraces) {
  const normalized = normalizeGlobStars(segment)
  let regex = ''
  let wildcards = 0
  let doubleStars = 0
  let currentSegmentStars = 0
  let maxSegmentStars = 0
  let hasSeparator = false
  let leadingSegmentStars = 0
  let index = 0

  while (index < normalized.length) {
    const ch = normalized[index]
    if (ch === '{') {
      if (!allowBraces) {
        throw createCodedError('INVALID_GLOB', 'Nested brace expressions are not allowed in glob patterns')
      }
      let closeIndex = -1
      for (let cursor = index + 1; cursor < normalized.length; cursor += 1) {
        if (normalized[cursor] === '{') {
          throw createCodedError('INVALID_GLOB', 'Nested brace expressions are not allowed in glob patterns')
        }
        if (normalized[cursor] === '}') {
          closeIndex = cursor
          break
        }
      }
      if (closeIndex === -1) {
        throw createCodedError('INVALID_GLOB', 'Unclosed brace expression "{" in glob pattern')
      }
      const inner = normalized.slice(index + 1, closeIndex)
      const alternatives = inner.split(',')
      if (alternatives.length > MAX_GLOB_BRACE_ALTERNATIVES) {
        throw createCodedError(
          'INVALID_GLOB',
          `Glob brace expression exceeds maximum alternatives (${MAX_GLOB_BRACE_ALTERNATIVES})`,
        )
      }
      if (alternatives.some((alt) => alt.length === 0)) {
        throw createCodedError('INVALID_GLOB', 'Glob brace expression cannot contain empty alternatives')
      }
      let maxAltWildcards = 0
      let maxAltDoubleStars = 0
      let nextSegmentStars = 0
      const compiledAlts = alternatives.map((alt) => {
        const compiled = compileGlobSegment(alt, false)
        if (compiled.wildcards > maxAltWildcards) {
          maxAltWildcards = compiled.wildcards
        }
        if (compiled.doubleStars > maxAltDoubleStars) {
          maxAltDoubleStars = compiled.doubleStars
        }
        if (compiled.hasSeparator) {
          maxSegmentStars = Math.max(
            maxSegmentStars,
            currentSegmentStars + compiled.leadingSegmentStars,
            compiled.maxSegmentStars,
          )
          if (compiled.trailingSegmentStars > nextSegmentStars) {
            nextSegmentStars = compiled.trailingSegmentStars
          }
        } else {
          const joinedStars = currentSegmentStars + compiled.trailingSegmentStars
          maxSegmentStars = Math.max(maxSegmentStars, joinedStars, compiled.maxSegmentStars)
          if (joinedStars > nextSegmentStars) {
            nextSegmentStars = joinedStars
          }
        }
        return compiled.regex
      })
      wildcards += maxAltWildcards
      doubleStars += maxAltDoubleStars
      currentSegmentStars = nextSegmentStars
      maxSegmentStars = Math.max(maxSegmentStars, currentSegmentStars)
      regex += `(?:${compiledAlts.join('|')})`
      index = closeIndex + 1
      continue
    }
    if (ch === '}') {
      throw createCodedError('INVALID_GLOB', 'Unmatched closing brace "}" in glob pattern')
    }
    if (ch === '/') {
      if (!hasSeparator) {
        leadingSegmentStars = currentSegmentStars
        hasSeparator = true
      }
      maxSegmentStars = Math.max(maxSegmentStars, currentSegmentStars)
      currentSegmentStars = 0
      regex += '/'
      index += 1
      continue
    }
    if (ch === '*') {
      wildcards += 1
      if (normalized[index + 1] === '*') {
        doubleStars += 1
        while (normalized[index] === '*') {
          index += 1
        }
        if (normalized[index] === '/') {
          if (!hasSeparator) {
            leadingSegmentStars = currentSegmentStars
            hasSeparator = true
          }
          maxSegmentStars = Math.max(maxSegmentStars, currentSegmentStars)
          currentSegmentStars = 0
          regex += '(?:.*/)?'
          index += 1
        } else {
          currentSegmentStars += 1
          maxSegmentStars = Math.max(maxSegmentStars, currentSegmentStars)
          regex += '.*'
        }
        continue
      }
      currentSegmentStars += 1
      maxSegmentStars = Math.max(maxSegmentStars, currentSegmentStars)
      regex += '[^/]*'
      index += 1
      continue
    }
    if (ch === '?') {
      regex += '[^/]'
      index += 1
      continue
    }
    if ('\\^$.|+()[]'.includes(ch)) {
      regex += `\\${ch}`
    } else {
      regex += ch
    }
    index += 1
  }

  if (!hasSeparator) {
    leadingSegmentStars = currentSegmentStars
  }
  maxSegmentStars = Math.max(maxSegmentStars, currentSegmentStars)

  return {
    regex,
    wildcards,
    doubleStars,
    hasSeparator,
    leadingSegmentStars,
    trailingSegmentStars: currentSegmentStars,
    maxSegmentStars,
  }
}

export function compileGlob(pattern) {
  if (typeof pattern !== 'string' || !pattern.trim()) {
    throw createCodedError('INVALID_GLOB', 'Glob pattern must be a non-empty string')
  }
  if (pattern.length > MAX_GLOB_LENGTH) {
    throw createCodedError(
      'INVALID_GLOB',
      `Glob pattern length (${pattern.length}) exceeds maximum (${MAX_GLOB_LENGTH})`,
    )
  }
  const normalized = pattern.trim().replace(/\\/g, '/').replace(/^\.\//, '')
  if (!normalized) {
    throw createCodedError('INVALID_GLOB', 'Glob pattern must not be empty')
  }

  const { regex, wildcards, doubleStars, maxSegmentStars } = compileGlobSegment(normalized, true)
  if (doubleStars > MAX_GLOB_DOUBLE_STARS) {
    throw createCodedError(
      'INVALID_GLOB',
      `Glob pattern contains too many "**" wildcards (${doubleStars}; max ${MAX_GLOB_DOUBLE_STARS})`,
    )
  }
  if (maxSegmentStars > MAX_GLOB_SINGLE_STARS_PER_SEGMENT) {
    throw createCodedError(
      'INVALID_GLOB',
      `Glob pattern contains too many "*" wildcards in a single path segment (${maxSegmentStars}; max ${MAX_GLOB_SINGLE_STARS_PER_SEGMENT})`,
    )
  }
  if (wildcards > MAX_GLOB_WILDCARDS_PER_PATH) {
    throw createCodedError(
      'INVALID_GLOB',
      `Glob pattern contains too many wildcards (${wildcards}; max ${MAX_GLOB_WILDCARDS_PER_PATH})`,
    )
  }

  return new RegExp(`^${regex}$`)
}

export function createIgnorePathMatchers(ignorePaths = []) {
  return ignorePaths.map((raw) => {
    const normalized = String(raw).replace(/\\/g, '/').replace(/^\.\//, '')
    if (normalized.endsWith('/')) {
      return {
        raw,
        regex: compileGlob(`${normalized}**`),
        dirPrefix: null,
      }
    }
    const hasWildcard =
      normalized.includes('*') || normalized.includes('?') || normalized.includes('{') || normalized.includes('}')
    return {
      raw,
      regex: compileGlob(normalized),
      dirPrefix: hasWildcard ? null : normalized,
    }
  })
}

export function isPathIgnored(relPosixPath, matchers) {
  if (!matchers?.length) {
    return false
  }
  const normalized = relPosixPath.replace(/\\/g, '/').replace(/^\.\//, '')
  for (const matcher of matchers) {
    if (matcher.regex.test(normalized)) {
      return true
    }
    if (matcher.dirPrefix && (normalized === matcher.dirPrefix || normalized.startsWith(`${matcher.dirPrefix}/`))) {
      return true
    }
  }
  return false
}

function parseQuantifierAt(pattern, index) {
  if (index >= pattern.length) {
    return null
  }
  const ch = pattern[index]
  if (ch === '*') {
    return { nextIndex: index + 1, min: 0, max: Infinity, isVariable: true, isUnbounded: true, isRepeating: true }
  }
  if (ch === '+') {
    return { nextIndex: index + 1, min: 1, max: Infinity, isVariable: true, isUnbounded: true, isRepeating: true }
  }
  if (ch === '?') {
    return { nextIndex: index + 1, min: 0, max: 1, isVariable: true, isUnbounded: false, isRepeating: false }
  }
  if (ch === '{') {
    const match = /^\{(\d+)(?:,(\d*))?\}/.exec(pattern.slice(index))
    if (!match) {
      return null
    }
    const min = Number(match[1])
    const hasComma = match[0].includes(',')
    const max = !hasComma ? min : match[2] === '' ? Infinity : Number(match[2])
    if (min > MAX_QUANTIFIER_BOUND || (Number.isFinite(max) && max > MAX_QUANTIFIER_BOUND)) {
      throw createCodedError(
        'INVALID_CUSTOM_RULE',
        `Custom rule pattern quantifier exceeds maximum bound (${MAX_QUANTIFIER_BOUND})`,
      )
    }
    if (Number.isFinite(max) && max < min) {
      throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern has inverted quantifier range')
    }
    return {
      nextIndex: index + match[0].length,
      min,
      max,
      isVariable: min !== max,
      isUnbounded: max === Infinity,
      isRepeating: max > 1,
    }
  }
  return null
}

function consumeQuantifierAndCheckAdjacent(pattern, startIndex) {
  const q = parseQuantifierAt(pattern, startIndex)
  if (!q) {
    return null
  }
  let endIndex = q.nextIndex
  // Allow a single lazy modifier '?' (e.g. *?, +?, {1,4}?)
  if (pattern[endIndex] === '?') {
    endIndex += 1
  }
  // Reject any adjacent quantifier immediately following (e.g. ++, *+, +*, **, ?+, +?+)
  if (parseQuantifierAt(pattern, endIndex) !== null) {
    throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern contains disallowed adjacent quantifiers')
  }
  return { ...q, endIndex }
}

function hasBalancedOuterGroup(pattern, startOffset) {
  let depth = 0
  for (let i = startOffset; i < pattern.length; i += 1) {
    const ch = pattern[i]
    if (ch === '\\') {
      i += 1
      continue
    }
    if (ch === '[') {
      i += 1
      while (i < pattern.length && pattern[i] !== ']') {
        if (pattern[i] === '\\') i += 1
        i += 1
      }
      continue
    }
    if (ch === '(') depth += 1
    else if (ch === ')') {
      depth -= 1
      if (depth === 0) {
        return i === pattern.length - 1
      }
    }
  }
  return false
}

function stripOuterAnchorsAndGroups(pattern) {
  let current = pattern.trim()
  let changed = true
  while (changed) {
    changed = false
    if (current.startsWith('^')) {
      current = current.slice(1)
      changed = true
    }
    if (current.endsWith('$') && !current.endsWith('\\$')) {
      current = current.slice(0, -1)
      changed = true
    }
    if (current.startsWith('(?:') && current.endsWith(')') && hasBalancedOuterGroup(current, 0)) {
      current = current.slice(3, -1)
      changed = true
    } else if (
      current.startsWith('(') &&
      current.endsWith(')') &&
      !current.startsWith('(?') &&
      hasBalancedOuterGroup(current, 0)
    ) {
      current = current.slice(1, -1)
      changed = true
    }
  }
  return current
}

const SINGLE_CHAR_PROBES = ['a', '0', ' ', '!']
const MULTI_CHAR_PROBES = ['hello world', 'status ok', '123456', '        ']

function createEmptyCharSet() {
  return { bits: new Uint32Array(4), nonAscii: false }
}

function createAnyCharSet() {
  const cs = createEmptyCharSet()
  cs.bits.fill(0xffffffff)
  cs.nonAscii = true
  return cs
}

function createDotCharSet() {
  const cs = createAnyCharSet()
  cs.bits[0] &= ~(1 << 10)
  cs.bits[0] &= ~(1 << 13)
  return cs
}

function addCodeToCharSet(cs, code, ignoreCase = false) {
  if (code < 0) return
  if (code >= 128) {
    cs.nonAscii = true
    return
  }
  cs.bits[code >>> 5] |= 1 << (code & 31)
  if (ignoreCase) {
    if (code >= 65 && code <= 90) {
      const lower = code + 32
      cs.bits[lower >>> 5] |= 1 << (lower & 31)
    } else if (code >= 97 && code <= 122) {
      const upper = code - 32
      cs.bits[upper >>> 5] |= 1 << (upper & 31)
    }
  }
}

function addRangeToCharSet(cs, start, end, ignoreCase = false) {
  const hi = Math.min(end, 127)
  for (let c = Math.max(start, 0); c <= hi; c += 1) {
    addCodeToCharSet(cs, c, ignoreCase)
  }
  if (end >= 128) {
    cs.nonAscii = true
  }
}

function mergeCharSets(target, source) {
  for (let i = 0; i < 4; i += 1) {
    target.bits[i] |= source.bits[i]
  }
  if (source.nonAscii) {
    target.nonAscii = true
  }
}

function invertCharSet(cs) {
  const out = createEmptyCharSet()
  for (let i = 0; i < 4; i += 1) {
    out.bits[i] = ~cs.bits[i] >>> 0
  }
  out.nonAscii = true
  return out
}

function charSetsOverlap(left, right) {
  if (!left || !right) return false
  if (left.nonAscii && right.nonAscii) return true
  for (let i = 0; i < 4; i += 1) {
    if ((left.bits[i] & right.bits[i]) !== 0) {
      return true
    }
  }
  return false
}

function isWildcardCharSet(cs) {
  for (let c = 0x20; c <= 0x7e; c += 1) {
    if ((cs.bits[c >>> 5] & (1 << (c & 31))) === 0) {
      return false
    }
  }
  return true
}

function buildShorthandCharSet(ch) {
  const cs = createEmptyCharSet()
  if (ch === 'd' || ch === 'D') {
    addRangeToCharSet(cs, 48, 57)
    return ch === 'D' ? invertCharSet(cs) : cs
  }
  if (ch === 'w' || ch === 'W') {
    addRangeToCharSet(cs, 48, 57)
    addRangeToCharSet(cs, 65, 90)
    addRangeToCharSet(cs, 97, 122)
    addCodeToCharSet(cs, 95)
    return ch === 'W' ? invertCharSet(cs) : cs
  }
  if (ch === 's' || ch === 'S') {
    for (const code of [9, 10, 11, 12, 13, 32]) {
      addCodeToCharSet(cs, code)
    }
    return ch === 'S' ? invertCharSet(cs) : cs
  }
  return null
}

function parseEscapeInPattern(pattern, index, ignoreCase, inCharClass = false) {
  const next = pattern[index + 1]
  let nextIndex = index + 2

  if (!inCharClass && (next === 'b' || next === 'B')) {
    return { nextIndex, charSet: createEmptyCharSet(), singleCode: null, isZeroWidth: true }
  }

  const shorthand = buildShorthandCharSet(next)
  if (shorthand) {
    return { nextIndex, charSet: shorthand, singleCode: null, isZeroWidth: false }
  }

  let code = null
  if (next === 'n') code = 10
  else if (next === 'r') code = 13
  else if (next === 't') code = 9
  else if (next === 'f') code = 12
  else if (next === 'v') code = 11
  else if (next === '0') code = 0
  else if (next === 'b' && inCharClass) code = 8
  else if (next === 'x' && index + 4 <= pattern.length) {
    const hex = pattern.slice(index + 2, index + 4)
    if (/^[0-9a-fA-F]{2}$/.test(hex)) {
      code = Number.parseInt(hex, 16)
      nextIndex = index + 4
    }
  } else if (next === 'u') {
    if (pattern[index + 2] === '{') {
      const closeBrace = pattern.indexOf('}', index + 3)
      if (closeBrace !== -1) {
        const hex = pattern.slice(index + 3, closeBrace)
        if (/^[0-9a-fA-F]+$/.test(hex)) {
          code = Number.parseInt(hex, 16)
        }
        nextIndex = closeBrace + 1
      }
    } else if (index + 6 <= pattern.length) {
      const hex = pattern.slice(index + 2, index + 6)
      if (/^[0-9a-fA-F]{4}$/.test(hex)) {
        code = Number.parseInt(hex, 16)
        nextIndex = index + 6
      }
    }
  } else if ((next === 'p' || next === 'P') && pattern[index + 2] === '{') {
    const closeBrace = pattern.indexOf('}', index + 3)
    nextIndex = closeBrace === -1 ? index + 2 : closeBrace + 1
    return { nextIndex, charSet: createAnyCharSet(), singleCode: null, isZeroWidth: false }
  } else if (next === 'c' && index + 2 < pattern.length) {
    code = pattern.charCodeAt(index + 2) % 32
    nextIndex = index + 3
  } else {
    code = next.charCodeAt(0)
  }

  const cs = createEmptyCharSet()
  if (code !== null) {
    addCodeToCharSet(cs, code, ignoreCase)
  } else {
    addCodeToCharSet(cs, next.charCodeAt(0), ignoreCase)
  }
  return { nextIndex, charSet: cs, singleCode: code, isZeroWidth: false }
}

function parseCharClassSet(rawClass, ignoreCase) {
  const inner = rawClass.slice(1, -1)
  let pos = 0
  let negated = false
  if (inner[0] === '^') {
    negated = true
    pos = 1
  }

  const cs = createEmptyCharSet()
  const elements = []
  while (pos < inner.length) {
    if (inner[pos] === '\\' && pos + 1 < inner.length) {
      const esc = parseEscapeInPattern(inner, pos, ignoreCase, true)
      elements.push({ charSet: esc.charSet, singleCode: esc.singleCode })
      pos = esc.nextIndex
      continue
    }
    const code = inner.charCodeAt(pos)
    const single = createEmptyCharSet()
    addCodeToCharSet(single, code, ignoreCase)
    elements.push({ charSet: single, singleCode: code })
    pos += 1
  }

  for (let i = 0; i < elements.length; i += 1) {
    const current = elements[i]
    const dash = elements[i + 1]
    const next = elements[i + 2]
    if (
      current.singleCode !== null &&
      dash &&
      dash.singleCode === 45 &&
      next &&
      next.singleCode !== null &&
      current.singleCode <= next.singleCode
    ) {
      addRangeToCharSet(cs, current.singleCode, next.singleCode, ignoreCase)
      i += 2
      continue
    }
    mergeCharSets(cs, current.charSet)
  }

  return negated ? invertCharSet(cs) : cs
}

function isWildcardClassContent(rawClass) {
  return (
    rawClass === '[\\s\\S]' ||
    rawClass === '[\\S\\s]' ||
    rawClass === '[\\w\\W]' ||
    rawClass === '[\\W\\w]' ||
    rawClass === '[\\d\\D]' ||
    rawClass === '[\\D\\d]' ||
    rawClass === '[^]' ||
    rawClass === '[^\\n]' ||
    rawClass === '[^\\r]' ||
    rawClass === '[^\\r\\n]' ||
    rawClass === '[^\\n\\r]'
  )
}

function assertNoPolynomialBacktracking(tokens) {
  // Reject non-trailing unbounded quantifiers followed by non-empty tokens or lookarounds,
  // which can trigger O(N^2) rescans across long single-line inputs when the suffix is absent.
  for (let i = 0; i < tokens.length; i += 1) {
    if (!tokens[i].isUnbounded) continue
    for (let j = i + 1; j < tokens.length; j += 1) {
      const after = tokens[j]
      if (!after.canBeEmpty || after.isLookaround) {
        throw createCodedError(
          'INVALID_CUSTOM_RULE',
          'Custom rule pattern cannot place non-empty tokens or lookarounds after an unbounded quantifier; use a bounded quantifier like {min,max}',
        )
      }
    }
  }

  const varRepeatIndices = []
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i].isVarRepeating) {
      varRepeatIndices.push(i)
    }
  }
  if (varRepeatIndices.length < 2) {
    return
  }

  for (let a = 0; a < varRepeatIndices.length; a += 1) {
    const leftIdx = varRepeatIndices[a]
    const left = tokens[leftIdx]
    let chainCount = 1

    for (let b = a + 1; b < varRepeatIndices.length; b += 1) {
      const rightIdx = varRepeatIndices[b]
      const right = tokens[rightIdx]

      let allNullableBetween = true
      let leftCanBridge = true
      let rightCanBridge = true

      for (let m = leftIdx + 1; m < rightIdx; m += 1) {
        const mid = tokens[m]
        if (!mid.canBeEmpty) {
          allNullableBetween = false
          if (!charSetsOverlap(left.charSet, mid.charSet)) {
            leftCanBridge = false
          }
          if (!charSetsOverlap(right.charSet, mid.charSet)) {
            rightCanBridge = false
          }
        }
      }

      if (!allNullableBetween && !leftCanBridge && !rightCanBridge) {
        continue
      }

      if (charSetsOverlap(left.charSet, right.charSet)) {
        if (left.isUnbounded || right.isUnbounded) {
          throw createCodedError(
            'INVALID_CUSTOM_RULE',
            'Custom rule pattern contains overlapping sequential quantifiers with polynomial backtracking risk',
          )
        }
        chainCount += 1
        if (chainCount >= 3 || left.span * right.span > 256) {
          throw createCodedError(
            'INVALID_CUSTOM_RULE',
            'Custom rule pattern contains overlapping sequential quantifiers with polynomial backtracking risk',
          )
        }
      }
    }
  }
}

export function validateCustomRulePattern(pattern, flags = '') {
  if (typeof pattern !== 'string' || !pattern.length) {
    throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern must be a non-empty string')
  }
  if (pattern.length > MAX_CUSTOM_RULE_PATTERN_LENGTH) {
    throw createCodedError(
      'INVALID_CUSTOM_RULE',
      `Custom rule pattern length (${pattern.length}) exceeds maximum (${MAX_CUSTOM_RULE_PATTERN_LENGTH})`,
    )
  }
  if (typeof flags !== 'string') {
    throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule flags must be a string')
  }

  const seenFlags = new Set()
  for (const flag of flags) {
    if (!ALLOWED_FLAGS.has(flag)) {
      throw createCodedError(
        'INVALID_CUSTOM_RULE',
        `Unsupported custom rule flag "${flag}": only i, m, u are allowed`,
      )
    }
    if (seenFlags.has(flag)) {
      throw createCodedError('INVALID_CUSTOM_RULE', `Duplicate custom rule flag "${flag}"`)
    }
    seenFlags.add(flag)
  }
  const ignoreCase = seenFlags.has('i')

  const normalizedCore = stripOuterAnchorsAndGroups(pattern)
  if (BLANKET_MATCH_ALL_PATTERNS.has(normalizedCore)) {
    throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern cannot be a blanket match-all wildcard')
  }

  const stack = [
    {
      hasVariableQuantifier: false,
      hasAnyQuantifier: false,
      hasAlternation: false,
      isLookaround: false,
      branches: [[]],
    },
  ]

  const pushAtomToken = (top, { charSet, isZeroWidth = false, isWildcardAtom = false }, q) => {
    const branch = top.branches[top.branches.length - 1]
    if (q) {
      if ((q.isUnbounded || q.isVariable) && stack.some((frame) => frame.isLookaround)) {
        throw createCodedError(
          'INVALID_CUSTOM_RULE',
          'Custom rule pattern cannot use variable or unbounded quantifiers inside lookarounds',
        )
      }
      if (isWildcardAtom && q.isUnbounded) {
        throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern cannot use unbounded wildcard quantifiers')
      }
      top.hasAnyQuantifier = true
      if (q.isVariable) {
        top.hasVariableQuantifier = true
      }
      branch.push({
        charSet,
        canBeEmpty: isZeroWidth || q.min === 0,
        isZeroWidth,
        isVarRepeating: q.isVariable && q.isRepeating,
        isUnbounded: q.isUnbounded,
        isWildcard: isWildcardAtom && !q.isUnbounded,
        span: Number.isFinite(q.max) ? q.max - q.min : Infinity,
      })
    } else {
      branch.push({
        charSet,
        canBeEmpty: isZeroWidth,
        isZeroWidth,
        isVarRepeating: false,
        isUnbounded: false,
        isWildcard: isWildcardAtom,
        span: 0,
      })
    }
  }

  let index = 0
  while (index < pattern.length) {
    const ch = pattern[index]
    const top = stack[stack.length - 1]

    if (ch === '\\') {
      if (index + 1 >= pattern.length) {
        throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern has trailing backslash')
      }
      const next = pattern[index + 1]
      if (next >= '1' && next <= '9') {
        throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern cannot use backreferences')
      }
      if (next === 'k') {
        throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern cannot use named backreferences')
      }
      const esc = parseEscapeInPattern(pattern, index, ignoreCase, false)
      const q = consumeQuantifierAndCheckAdjacent(pattern, esc.nextIndex)
      pushAtomToken(top, { charSet: esc.charSet, isZeroWidth: esc.isZeroWidth, isWildcardAtom: false }, q)
      index = q ? q.endIndex : esc.nextIndex
      continue
    }

    if (ch === '[') {
      const start = index
      index += 1
      let closed = false
      while (index < pattern.length) {
        if (pattern[index] === '\\') {
          index += 2
          continue
        }
        if (pattern[index] === ']') {
          index += 1
          closed = true
          break
        }
        index += 1
      }
      if (!closed) {
        throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern has unclosed character class')
      }
      const rawClass = pattern.slice(start, index)
      const charSet = parseCharClassSet(rawClass, ignoreCase)
      const isWildcardAtom = isWildcardClassContent(rawClass) || isWildcardCharSet(charSet)
      const q = consumeQuantifierAndCheckAdjacent(pattern, index)
      pushAtomToken(top, { charSet, isZeroWidth: false, isWildcardAtom }, q)
      index = q ? q.endIndex : index
      continue
    }

    if (ch === '(') {
      let isLookaround = false
      if (pattern.startsWith('(?<=', index) || pattern.startsWith('(?<!', index)) {
        isLookaround = true
        index += 4
      } else if (pattern.startsWith('(?=', index) || pattern.startsWith('(?!', index)) {
        isLookaround = true
        index += 3
      } else if (pattern.startsWith('(?:', index)) {
        index += 3
      } else if (pattern.startsWith('(?<', index)) {
        const closeAngle = pattern.indexOf('>', index + 3)
        if (closeAngle === -1) {
          throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern has invalid named group')
        }
        index = closeAngle + 1
      } else {
        index += 1
      }
      stack.push({
        hasVariableQuantifier: false,
        hasAnyQuantifier: false,
        hasAlternation: false,
        isLookaround,
        branches: [[]],
      })
      continue
    }

    if (ch === ')') {
      if (stack.length <= 1) {
        throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern has unbalanced closing parenthesis')
      }
      const group = stack.pop()
      const parent = stack[stack.length - 1]
      index += 1

      for (const branch of group.branches) {
        assertNoPolynomialBacktracking(branch)
      }

      const groupCharSet = createEmptyCharSet()
      let groupHasUnbounded = false
      let groupHasVarRepeating = false
      let groupMaxSpan = 0
      for (const branch of group.branches) {
        for (const tok of branch) {
          mergeCharSets(groupCharSet, tok.charSet)
          if (tok.isUnbounded) groupHasUnbounded = true
          if (tok.isVarRepeating) groupHasVarRepeating = true
          if (tok.span > groupMaxSpan) groupMaxSpan = tok.span
        }
      }
      const groupCanBeEmpty = group.branches.some((branch) => branch.every((tok) => tok.canBeEmpty))
      const groupIsZeroWidth = group.branches.every((branch) => branch.every((tok) => tok.isZeroWidth))
      const singleBranchNonZero =
        group.branches.length === 1 ? group.branches[0].filter((tok) => !tok.isZeroWidth) : null
      const groupIsSingleWildcard = Boolean(
        singleBranchNonZero && singleBranchNonZero.length === 1 && singleBranchNonZero[0].isWildcard,
      )

      const q = consumeQuantifierAndCheckAdjacent(pattern, index)
      if (q) {
        if ((q.isUnbounded || q.isVariable) && stack.some((frame) => frame.isLookaround)) {
          throw createCodedError(
            'INVALID_CUSTOM_RULE',
            'Custom rule pattern cannot use variable or unbounded quantifiers inside lookarounds',
          )
        }
        if (groupIsSingleWildcard && q.isUnbounded) {
          throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern cannot use unbounded wildcard quantifiers')
        }
        if (q.isRepeating) {
          if (group.hasVariableQuantifier || (q.isUnbounded && group.hasAnyQuantifier)) {
            throw createCodedError(
              'INVALID_CUSTOM_RULE',
              'Custom rule pattern contains disallowed nested quantifiers',
            )
          }
          if (group.hasAlternation) {
            throw createCodedError(
              'INVALID_CUSTOM_RULE',
              'Custom rule pattern contains disallowed repeated alternation group',
            )
          }
        }
        parent.hasAnyQuantifier = true
        if (q.isVariable) {
          parent.hasVariableQuantifier = true
        }
        index = q.endIndex
      }

      if (group.hasAnyQuantifier) {
        parent.hasAnyQuantifier = true
      }
      if (group.hasVariableQuantifier) {
        parent.hasVariableQuantifier = true
      }
      if (group.hasAlternation) {
        parent.hasAlternation = true
      }

      const parentBranch = parent.branches[parent.branches.length - 1]
      if (group.isLookaround) {
        parentBranch.push({
          charSet: createEmptyCharSet(),
          canBeEmpty: true,
          isZeroWidth: true,
          isLookaround: true,
          isVarRepeating: false,
          isUnbounded: false,
          isWildcard: false,
          span: 0,
        })
      } else {
        const qSpan = q ? (Number.isFinite(q.max) ? q.max - q.min : Infinity) : 0
        const isUnbounded = Boolean(q?.isUnbounded) || groupHasUnbounded
        const isVarRepeating = Boolean(q && q.isVariable && q.isRepeating) || groupHasVarRepeating
        parentBranch.push({
          charSet: groupCharSet,
          canBeEmpty: groupCanBeEmpty || (q ? q.min === 0 : false),
          isZeroWidth: groupIsZeroWidth,
          isVarRepeating,
          isUnbounded,
          isWildcard: groupIsSingleWildcard && !q,
          span: Math.max(qSpan, groupMaxSpan),
        })
      }
      continue
    }

    if (ch === '|') {
      top.hasAlternation = true
      top.branches.push([])
      index += 1
      continue
    }

    if (ch === '*' || ch === '+' || ch === '?') {
      throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern has misplaced or adjacent quantifier')
    }

    if (ch === '^' || ch === '$') {
      index += 1
      const q = consumeQuantifierAndCheckAdjacent(pattern, index)
      if (q) {
        throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern cannot quantify anchors')
      }
      pushAtomToken(top, { charSet: createEmptyCharSet(), isZeroWidth: true, isWildcardAtom: false }, null)
      continue
    }

    const isDot = ch === '.'
    const charSet = isDot ? createDotCharSet() : createEmptyCharSet()
    if (!isDot) {
      addCodeToCharSet(charSet, ch.charCodeAt(0), ignoreCase)
    }
    index += 1
    const q = consumeQuantifierAndCheckAdjacent(pattern, index)
    pushAtomToken(top, { charSet, isZeroWidth: false, isWildcardAtom: isDot }, q)
    index = q ? q.endIndex : index
  }

  if (stack.length !== 1) {
    throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern has unclosed group')
  }

  for (const branch of stack[0].branches) {
    assertNoPolynomialBacktracking(branch)
  }

  let testRegex
  let globalRegex
  try {
    testRegex = new RegExp(pattern, flags)
    globalRegex = new RegExp(pattern, `${flags}g`)
  } catch (error) {
    throw createCodedError(
      'INVALID_CUSTOM_RULE',
      `Invalid custom rule regular expression: ${error instanceof Error ? error.message : String(error)}`,
    )
  }

  if (testRegex.test('')) {
    throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern cannot match empty strings')
  }

  // Reject overly broad patterns matching arbitrary characters or ordinary prose
  if (
    SINGLE_CHAR_PROBES.every((probe) => testRegex.test(probe)) ||
    MULTI_CHAR_PROBES.every((probe) => testRegex.test(probe)) ||
    (testRegex.test('hello world') && testRegex.test('status ok'))
  ) {
    throw createCodedError('INVALID_CUSTOM_RULE', 'Custom rule pattern is overly broad (matches ordinary prose)')
  }

  return {
    regex: globalRegex,
    flags,
  }
}

function validateStringArray(value, fieldName, { uppercase = false } = {}) {
  if (!Array.isArray(value)) {
    throw createCodedError('INVALID_CONFIG_SCHEMA', `Config field "${fieldName}" must be an array of strings`)
  }
  const result = []
  const seen = new Set()
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim()) {
      throw createCodedError('INVALID_CONFIG_SCHEMA', `Config field "${fieldName}" entries must be non-empty strings`)
    }
    const normalized = uppercase ? item.trim().toUpperCase() : item.trim()
    if (!seen.has(normalized)) {
      seen.add(normalized)
      result.push(normalized)
    }
  }
  return result
}

export function createEmptyMaskRailConfig() {
  return {
    configPath: null,
    locale: undefined,
    regions: undefined,
    rulePackIds: undefined,
    disabledPackIds: [],
    disabledRuleIds: [],
    allowlist: {
      hashes: [],
      literals: [],
      ignorePaths: [],
      hashSet: new Set(),
      literalSet: new Set(),
      ignoreMatchers: [],
    },
    customRules: [],
  }
}

export function validateMaskRailConfigObject(raw, configPath = null, options = {}) {
  if (!isPlainObject(raw)) {
    throw createCodedError('INVALID_CONFIG_SCHEMA', 'MaskRail config root must be a JSON object')
  }

  for (const key of Object.keys(raw)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      throw createCodedError('INVALID_CONFIG_SCHEMA', `Unknown top-level config key: "${key}"`)
    }
  }

  const knownPackIds =
    options?.builtinPackIds !== undefined
      ? new Set(options.builtinPackIds)
      : cachedBuiltinIds?.builtinPackIds
  const knownRuleIds =
    options?.builtinRuleIds !== undefined
      ? new Set(options.builtinRuleIds)
      : cachedBuiltinIds?.builtinRuleIds

  const normalized = createEmptyMaskRailConfig()
  normalized.configPath = configPath

  if (raw.locale !== undefined) {
    if (typeof raw.locale !== 'string' || !raw.locale.trim()) {
      throw createCodedError('INVALID_CONFIG_SCHEMA', 'Config field "locale" must be a non-empty string')
    }
    normalized.locale = raw.locale.trim()
  }

  if (raw.regions !== undefined) {
    normalized.regions = validateStringArray(raw.regions, 'regions', { uppercase: true })
  }

  if (raw.rulePackIds !== undefined) {
    normalized.rulePackIds = validateStringArray(raw.rulePackIds, 'rulePackIds')
    if (knownPackIds) {
      for (const packId of normalized.rulePackIds) {
        if (!knownPackIds.has(packId)) {
          throw createCodedError('UNKNOWN_RULE_PACK', `Unknown rule pack id in rulePackIds: "${packId}"`)
        }
      }
    }
  }

  if (raw.disabledPackIds !== undefined) {
    normalized.disabledPackIds = validateStringArray(raw.disabledPackIds, 'disabledPackIds')
    if (knownPackIds) {
      for (const packId of normalized.disabledPackIds) {
        if (!knownPackIds.has(packId)) {
          throw createCodedError('UNKNOWN_RULE_PACK', `Unknown rule pack id in disabledPackIds: "${packId}"`)
        }
      }
    }
  }
  if (raw.disabledRuleIds !== undefined) {
    normalized.disabledRuleIds = validateStringArray(raw.disabledRuleIds, 'disabledRuleIds')
  }

  if (raw.allowlist !== undefined) {
    if (!isPlainObject(raw.allowlist)) {
      throw createCodedError('INVALID_CONFIG_SCHEMA', 'Config field "allowlist" must be an object')
    }
    for (const key of Object.keys(raw.allowlist)) {
      if (!ALLOWED_ALLOWLIST_KEYS.has(key)) {
        throw createCodedError('INVALID_CONFIG_SCHEMA', `Unknown allowlist config key: "${key}"`)
      }
    }

    if (raw.allowlist.hashes !== undefined) {
      if (!Array.isArray(raw.allowlist.hashes)) {
        throw createCodedError('INVALID_CONFIG_SCHEMA', 'Config field "allowlist.hashes" must be an array')
      }
      for (const entry of raw.allowlist.hashes) {
        if (typeof entry !== 'string' || !SHA256_ALLOWLIST_RE.test(entry.trim())) {
          throw createCodedError(
            'INVALID_CONFIG_SCHEMA',
            'Config field "allowlist.hashes" entries must match sha256:<64-hex>',
          )
        }
        const canonical = entry.trim().toLowerCase()
        if (!normalized.allowlist.hashSet.has(canonical)) {
          normalized.allowlist.hashSet.add(canonical)
          normalized.allowlist.hashes.push(canonical)
        }
      }
    }

    if (raw.allowlist.literals !== undefined) {
      if (!Array.isArray(raw.allowlist.literals)) {
        throw createCodedError('INVALID_CONFIG_SCHEMA', 'Config field "allowlist.literals" must be an array')
      }
      for (const entry of raw.allowlist.literals) {
        if (typeof entry !== 'string' || entry.trim().length < 4 || entry.replace(/\s+/g, '').length < 4) {
          throw createCodedError(
            'INVALID_CONFIG_SCHEMA',
            'Config field "allowlist.literals" entries must be strings with at least 4 non-whitespace characters',
          )
        }
        if (!normalized.allowlist.literalSet.has(entry)) {
          normalized.allowlist.literalSet.add(entry)
          normalized.allowlist.literals.push(entry)
        }
      }
    }

    if (raw.allowlist.ignorePaths !== undefined) {
      const ignorePaths = validateStringArray(raw.allowlist.ignorePaths, 'allowlist.ignorePaths')
      normalized.allowlist.ignorePaths = ignorePaths
      normalized.allowlist.ignoreMatchers = createIgnorePathMatchers(ignorePaths)
    }
  }

  if (raw.customRules !== undefined) {
    if (!Array.isArray(raw.customRules)) {
      throw createCodedError('INVALID_CONFIG_SCHEMA', 'Config field "customRules" must be an array')
    }
    if (raw.customRules.length > MAX_CUSTOM_RULES) {
      throw createCodedError(
        'INVALID_CONFIG_SCHEMA',
        `Config field "customRules" exceeds maximum count (${MAX_CUSTOM_RULES})`,
      )
    }

    const seenIds = new Set()
    for (const item of raw.customRules) {
      if (!isPlainObject(item)) {
        throw createCodedError('INVALID_CONFIG_SCHEMA', 'Each entry in "customRules" must be an object')
      }
      for (const key of Object.keys(item)) {
        if (!ALLOWED_CUSTOM_RULE_KEYS.has(key)) {
          throw createCodedError('INVALID_CONFIG_SCHEMA', `Unknown customRules entry key: "${key}"`)
        }
      }

      if (typeof item.id !== 'string' || !RULE_ID_RE.test(item.id.trim())) {
        throw createCodedError(
          'INVALID_CONFIG_SCHEMA',
          'Each custom rule requires a valid "id" matching [A-Za-z0-9._-]+',
        )
      }
      const id = item.id.trim()
      if (knownRuleIds && knownRuleIds.has(id)) {
        throw createCodedError(
          'INVALID_CUSTOM_RULE',
          `Custom rule id "${id}" collides with a built-in rule id`,
        )
      }
      if (seenIds.has(id)) {
        throw createCodedError('INVALID_CONFIG_SCHEMA', `Duplicate custom rule id: "${id}"`)
      }
      seenIds.add(id)
      if (typeof item.name !== 'string' || !item.name.trim()) {
        throw createCodedError('INVALID_CONFIG_SCHEMA', `Custom rule "${id}" requires a non-empty "name"`)
      }
      const name = item.name.trim()

      const flags = item.flags === undefined ? '' : item.flags
      const { regex } = validateCustomRulePattern(item.pattern, flags)

      let risk = 'medium'
      if (item.risk !== undefined) {
        if (typeof item.risk !== 'string' || !ALLOWED_RISKS.has(item.risk)) {
          throw createCodedError(
            'INVALID_CONFIG_SCHEMA',
            `Custom rule "${id}" has invalid risk "${String(item.risk)}": expected high, medium, or low`,
          )
        }
        risk = item.risk
      }

      let category = 'custom'
      if (item.category !== undefined) {
        if (typeof item.category !== 'string' || !item.category.trim()) {
          throw createCodedError('INVALID_CONFIG_SCHEMA', `Custom rule "${id}" category must be a non-empty string`)
        }
        category = item.category.trim()
      }

      let placeholder = id.toUpperCase().replace(/[^A-Z0-9]+/g, '_') || 'CUSTOM_SECRET'
      if (item.placeholder !== undefined) {
        if (typeof item.placeholder !== 'string' || !PLACEHOLDER_RE.test(item.placeholder.trim())) {
          throw createCodedError(
            'INVALID_CONFIG_SCHEMA',
            `Custom rule "${id}" placeholder must match [A-Za-z0-9_-]+`,
          )
        }
        placeholder = item.placeholder.trim().toUpperCase()
      }

      let priority = 50
      if (item.priority !== undefined) {
        if (typeof item.priority !== 'number' || !Number.isFinite(item.priority)) {
          throw createCodedError('INVALID_CONFIG_SCHEMA', `Custom rule "${id}" priority must be a finite number`)
        }
        priority = item.priority
      }

      let description = name
      if (item.description !== undefined) {
        if (typeof item.description !== 'string') {
          throw createCodedError('INVALID_CONFIG_SCHEMA', `Custom rule "${id}" description must be a string`)
        }
        description = item.description.trim() || name
      }

      normalized.customRules.push({
        id,
        name,
        description,
        risk,
        category,
        pattern: regex,
        placeholder,
        priority,
      })
    }
  }

  return normalized
}

export function isFindingAllowlisted(value, allowlist) {
  if (!allowlist) {
    return false
  }
  if (allowlist.literalSet?.size > 0 && allowlist.literalSet.has(value)) {
    return true
  }
  if (allowlist.hashSet?.size > 0 && allowlist.hashSet.has(sha256FindingValue(value))) {
    return true
  }
  return false
}

async function readBoundedConfigFile(filePath) {
  const preInfo = await lstat(filePath)
  if (preInfo.isSymbolicLink()) {
    throw createCodedError('SYMLINK_NOT_ALLOWED', `Refusing to read symbolic link config: ${filePath}`)
  }
  if (!preInfo.isFile()) {
    throw createCodedError('INVALID_CONFIG_FILE', `Config path is not a regular file: ${filePath}`)
  }

  const openFlags =
    constants.O_RDONLY |
    (typeof constants.O_NOFOLLOW === 'number' ? constants.O_NOFOLLOW : 0) |
    (typeof constants.O_NONBLOCK === 'number' ? constants.O_NONBLOCK : 0)

  let handle
  try {
    handle = await open(filePath, openFlags)
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    if (code === 'ELOOP') {
      throw createCodedError('SYMLINK_NOT_ALLOWED', `Refusing to read symbolic link config: ${filePath}`)
    }
    if (code === 'ENXIO') {
      throw createCodedError('INVALID_CONFIG_FILE', `Config path is not a regular file: ${filePath}`)
    }
    throw error
  }

  try {
    const info = await handle.stat()
    if (!info.isFile()) {
      throw createCodedError('INVALID_CONFIG_FILE', `Config path is not a regular file: ${filePath}`)
    }
    if (info.size > MAX_CONFIG_BYTES) {
      throw createCodedError(
        'CONFIG_TOO_LARGE',
        `Config file size (${info.size} bytes) exceeds maximum (${MAX_CONFIG_BYTES} bytes)`,
      )
    }

    const chunks = []
    let totalBytes = 0
    const chunkSize = Math.min(Math.max(info.size, 4096), 65536)
    while (true) {
      const buf = Buffer.allocUnsafe(chunkSize)
      const { bytesRead } = await handle.read(buf, 0, buf.length, null)
      if (bytesRead === 0) {
        break
      }
      totalBytes += bytesRead
      if (totalBytes > MAX_CONFIG_BYTES) {
        throw createCodedError(
          'CONFIG_TOO_LARGE',
          `Config file size exceeds maximum (${MAX_CONFIG_BYTES} bytes)`,
        )
      }
      chunks.push(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead))
    }

    const combined = Buffer.concat(chunks, totalBytes)
    if (combined.subarray(0, Math.min(combined.byteLength, 8192)).includes(0x00)) {
      throw createCodedError('INVALID_CONFIG_FILE', 'Config file appears to be binary')
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(combined)
    } catch {
      throw createCodedError('INVALID_CONFIG_FILE', 'Config file is not valid UTF-8 text')
    }
  } finally {
    await handle.close()
  }
}

async function parseAndValidateConfigFile(realConfigPath) {
  const rawText = await readBoundedConfigFile(realConfigPath)
  let parsed
  try {
    parsed = JSON.parse(rawText)
  } catch (error) {
    throw createCodedError(
      'INVALID_CONFIG_JSON',
      `Failed to parse JSON config ${realConfigPath}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
  const modules = await loadMaskRailModules()
  const builtinIds = getBuiltinIdSets(modules)
  return validateMaskRailConfigObject(parsed, realConfigPath, builtinIds)
}

export async function loadMaskRailConfig({
  configPath,
  cwd = process.cwd(),
  allowedRoots,
  allowAutoDiscovery = false,
} = {}) {
  const realAllowedRoots = await resolveAllowedRootsLocal(allowedRoots)

  if (configPath !== undefined && configPath !== null) {
    if (typeof configPath !== 'string' || !configPath.trim()) {
      throw createCodedError('INVALID_CONFIG_PATH', 'configPath must be a non-empty string')
    }
    const resolvedPath = resolve(String(cwd), configPath.trim())
    const ext = extname(resolvedPath).toLowerCase()
    if (ext !== '.json') {
      throw createCodedError(
        'INVALID_CONFIG_FORMAT',
        `Unsupported config format "${ext || '(none)'}": MaskRail strictly accepts declarative .json config files`,
      )
    }

    let realConfigPath
    try {
      realConfigPath = await realpath(resolvedPath)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        throw createCodedError('CONFIG_NOT_FOUND', `Config file not found: ${resolvedPath}`)
      }
      throw error
    }

    assertAllowedPathLocal(realConfigPath, realAllowedRoots, 'configPath')
    return parseAndValidateConfigFile(realConfigPath)
  }

  if (!allowAutoDiscovery) {
    return createEmptyMaskRailConfig()
  }

  let realCwd
  try {
    realCwd = await realpath(resolve(String(cwd)))
  } catch {
    return createEmptyMaskRailConfig()
  }

  if (realAllowedRoots?.length && !realAllowedRoots.some((root) => isWithinRoot(realCwd, root))) {
    return createEmptyMaskRailConfig()
  }

  for (const filename of AUTO_DISCOVERY_CONFIG_FILENAMES) {
    const candidate = join(realCwd, filename)
    try {
      await lstat(candidate)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        continue
      }
      throw error
    }

    let realCandidate
    try {
      realCandidate = await realpath(candidate)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        throw createCodedError('CONFIG_NOT_FOUND', `Config symlink target not found: ${candidate}`)
      }
      throw error
    }

    assertAllowedPathLocal(realCandidate, realAllowedRoots, 'configPath')
    return parseAndValidateConfigFile(realCandidate)
  }

  return createEmptyMaskRailConfig()
}
