export function luhnCheck(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) {
    return false
  }

  let sum = 0
  let shouldDouble = false

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index])
    if (Number.isNaN(digit)) {
      return false
    }
    if (shouldDouble) {
      digit *= 2
      if (digit > 9) {
        digit -= 9
      }
    }
    sum += digit
    shouldDouble = !shouldDouble
  }

  return sum % 10 === 0
}

const CN_PROVINCE_CODES = new Set([
  '11', '12', '13', '14', '15',
  '21', '22', '23',
  '31', '32', '33', '34', '35', '36', '37',
  '41', '42', '43', '44', '45', '46',
  '50', '51', '52', '53', '54',
  '61', '62', '63', '64', '65',
  '71', '81', '82', '83', '91',
])

const CN_ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
const CN_ID_CHECK_DIGITS = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2']

export function cnIdCardCheck(value: string): boolean {
  const normalized = value.trim().toUpperCase()
  if (!/^[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dX]$/.test(normalized)) {
    return false
  }

  if (!CN_PROVINCE_CODES.has(normalized.slice(0, 2))) {
    return false
  }

  const year = Number(normalized.slice(6, 10))
  const month = Number(normalized.slice(10, 12))
  const day = Number(normalized.slice(12, 14))
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false
  }

  let sum = 0
  for (let i = 0; i < 17; i += 1) {
    sum += Number(normalized[i]) * CN_ID_WEIGHTS[i]
  }
  return CN_ID_CHECK_DIGITS[sum % 11] === normalized[17]
}

const USCC_ALPHABET = '0123456789ABCDEFGHJKLMNPQRTUWXY'
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28]

export function cnUsccCheck(value: string): boolean {
  const normalized = value.trim().toUpperCase()
  if (!/^[1-9ANYG][1-59][1-9]\d{5}[0-9A-HJ-NPQRTUWXY]{10}$/.test(normalized)) {
    return false
  }
  if (!CN_PROVINCE_CODES.has(normalized.slice(2, 4))) {
    return false
  }

  let sum = 0
  for (let i = 0; i < 17; i += 1) {
    const code = USCC_ALPHABET.indexOf(normalized[i])
    if (code < 0) return false
    sum += code * USCC_WEIGHTS[i]
  }
  const checkIndex = (31 - (sum % 31)) % 31
  return USCC_ALPHABET[checkIndex] === normalized[17]
}

export const IBAN_LENGTHS: Record<string, number> = {
  AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18,
  EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GR: 27, HR: 21, HU: 28,
  IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27,
  MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19,
  SK: 24, SM: 27,
}

export function ibanCheck(value: string): boolean {
  const compact = value.replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) {
    return false
  }
  const country = compact.slice(0, 2)
  const expectedLength = IBAN_LENGTHS[country]
  if (!expectedLength || compact.length !== expectedLength) {
    return false
  }

  const rearranged = compact.slice(4) + compact.slice(0, 4)
  let remainder = 0
  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i)
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97
    } else if (code >= 65 && code <= 90) {
      const num = code - 55
      remainder = (remainder * 10 + Math.floor(num / 10)) % 97
      remainder = (remainder * 10 + (num % 10)) % 97
    } else {
      return false
    }
  }
  return remainder === 1
}

export function usSsnCheck(value: string): boolean {
  const match = value.trim().match(/^(\d{3})-(\d{2})-(\d{4})$/)
  if (!match) return false
  const area = Number(match[1])
  const group = Number(match[2])
  const serial = Number(match[3])
  if (area === 0 || area === 666 || area >= 900) return false
  if (group === 0 || serial === 0) return false
  // Exclude known synthetic/placeholder sequential patterns like 123-45-6789? No, keep real SSA rules so test/redaction catches them too.
  return true
}

const UK_NINO_DISALLOWED_PREFIXES = new Set(['BG', 'GB', 'KN', 'NK', 'NT', 'TN', 'ZZ'])

export function ukNinoCheck(value: string): boolean {
  const compact = value.replace(/\s+/g, '').toUpperCase()
  if (!/^[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z]\d{6}[A-D]$/.test(compact)) {
    return false
  }
  return !UK_NINO_DISALLOWED_PREFIXES.has(compact.slice(0, 2))
}

const JP_MY_NUMBER_WEIGHTS = [6, 5, 4, 3, 2, 7, 6, 5, 4, 3, 2]

export function jpMyNumberCheck(raw: string): boolean {
  const trimmed = raw.trim()
  if (!/^[\d\s-]+$/.test(trimmed)) {
    return false
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length !== 12 || /^(\d)\1{11}$/.test(digits)) {
    return false
  }

  let sum = 0
  for (let i = 0; i < 11; i += 1) {
    sum += Number(digits[i]) * JP_MY_NUMBER_WEIGHTS[i]
  }
  const rem = sum % 11
  const check = rem <= 1 ? 0 : 11 - rem
  return Number(digits[11]) === check
}

const JP_CORPORATE_NUMBER_WEIGHTS = [2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1]

export function jpCorporateNumberCheck(raw: string): boolean {
  const strippedPrefix = raw.trim().replace(/^[Tt]/, '')
  if (!/^[\d\s-]+$/.test(strippedPrefix)) {
    return false
  }
  const digits = strippedPrefix.replace(/\D/g, '')
  if (digits.length !== 13 || digits.slice(1) === '000000000000') {
    return false
  }
  const first = Number(digits[0])
  if (first < 1 || first > 9) {
    return false
  }

  let sum = 0
  for (let i = 0; i < 12; i += 1) {
    sum += Number(digits[i + 1]) * JP_CORPORATE_NUMBER_WEIGHTS[i]
  }
  return first === 9 - (sum % 9)
}

const KR_RRN_WEIGHTS = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5]

export function krRrnCheck(raw: string, options?: { requireChecksum?: boolean }): boolean {
  const compact = raw.trim().replace(/[\s-]+/g, '')
  if (!/^\d{6}[1-8]\d{6}$/.test(compact)) {
    return false
  }

  const yy = Number(compact.slice(0, 2))
  const month = Number(compact.slice(2, 4))
  const day = Number(compact.slice(4, 6))
  const gender = Number(compact[6])
  const century = gender === 1 || gender === 2 || gender === 5 || gender === 6 ? 1900 : 2000
  const year = century + yy

  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return false
  }

  if (compact.slice(7) === '000000') {
    return false
  }

  if (options?.requireChecksum === false) {
    return true
  }

  let sum = 0
  for (let i = 0; i < 12; i += 1) {
    sum += Number(compact[i]) * KR_RRN_WEIGHTS[i]
  }
  const base = gender >= 5 ? 13 : 11
  const check = (base - (sum % 11)) % 10
  return Number(compact[12]) === check
}

const KR_BRN_WEIGHTS = [1, 3, 7, 1, 3, 7, 1, 3, 5]

export function krBrnCheck(raw: string): boolean {
  const compact = raw.trim().replace(/[\s-]+/g, '')
  if (!/^\d{10}$/.test(compact)) {
    return false
  }
  if (/^000/.test(compact) || /^(\d)\1{9}$/.test(compact)) {
    return false
  }

  let sum = 0
  for (let i = 0; i < 9; i += 1) {
    sum += Number(compact[i]) * KR_BRN_WEIGHTS[i]
  }
  sum += Math.floor((Number(compact[8]) * 5) / 10)
  return Number(compact[9]) === (10 - (sum % 10)) % 10
}

const TW_NATIONAL_ID_MAP: Record<string, number> = {
  A: 10, B: 11, C: 12, D: 13, E: 14, F: 15, G: 16, H: 17, I: 34,
  J: 18, K: 19, L: 20, M: 21, N: 22, O: 35, P: 23, Q: 24, R: 25,
  S: 26, T: 27, U: 28, V: 29, W: 32, X: 30, Y: 31, Z: 33,
}

export function twNationalIdCheck(raw: string): boolean {
  const normalized = raw.trim().toUpperCase()
  if (!/^[A-Z](?:[1289]|[A-D])\d{8}$/.test(normalized)) {
    return false
  }

  const n1 = TW_NATIONAL_ID_MAP[normalized[0]]
  if (n1 === undefined) {
    return false
  }
  const secondChar = normalized[1]
  const d1 = /[1289]/.test(secondChar)
    ? Number(secondChar)
    : (TW_NATIONAL_ID_MAP[secondChar] % 10)

  const sum =
    Math.floor(n1 / 10) * 1 +
    (n1 % 10) * 9 +
    d1 * 8 +
    Number(normalized[2]) * 7 +
    Number(normalized[3]) * 6 +
    Number(normalized[4]) * 5 +
    Number(normalized[5]) * 4 +
    Number(normalized[6]) * 3 +
    Number(normalized[7]) * 2 +
    Number(normalized[8]) * 1 +
    Number(normalized[9]) * 1

  return sum % 10 === 0
}

const TW_UBN_WEIGHTS = [1, 2, 1, 2, 1, 2, 4, 1]

export function twUbnCheck(raw: string): boolean {
  const compact = raw.trim().replace(/[\s-]+/g, '')
  if (!/^\d{8}$/.test(compact) || compact === '00000000') {
    return false
  }

  let sum = 0
  for (let i = 0; i < 8; i += 1) {
    const product = Number(compact[i]) * TW_UBN_WEIGHTS[i]
    sum += Math.floor(product / 10) + (product % 10)
  }
  return sum % 5 === 0 || (Number(compact[6]) === 7 && (sum + 1) % 5 === 0)
}

export function deSteuerIdCheck(raw: string): boolean {
  const compact = raw.trim().replace(/[\s-]+/g, '')
  if (!/^\d{11}$/.test(compact) || compact[0] === '0') {
    return false
  }

  const first10 = compact.slice(0, 10)
  const freq = new Array<number>(10).fill(0)
  for (let i = 0; i < 10; i += 1) {
    freq[Number(first10[i])] += 1
  }
  const counts = freq.filter((count) => count > 0).sort((a, b) => b - a)
  const validDouble = counts.length === 9 && counts[0] === 2
  const validTriple =
    counts.length === 8 &&
    counts[0] === 3 &&
    counts[1] === 1 &&
    !/(.)\1\1/.test(first10)

  if (!validDouble && !validTriple) {
    return false
  }

  let product = 10
  for (let i = 0; i < 10; i += 1) {
    const sum = (Number(compact[i]) + product) % 10 || 10
    product = (2 * sum) % 11
  }
  const check = (11 - product) % 10
  return Number(compact[10]) === check
}

export function frNirCheck(raw: string): boolean {
  const compact = raw.trim().toUpperCase().replace(/[\s-]+/g, '')
  if (!/^[12]\d{2}(?:0[1-9]|1[0-2]|20|[3-9]\d)(?:\d{2}|2[AB])\d{6}\d{2}$/.test(compact)) {
    return false
  }

  const dept = compact.slice(5, 7)
  if (dept === '00' || compact.slice(10, 13) === '000') {
    return false
  }
  const normalizedDept = dept === '2A' ? '19' : dept === '2B' ? '18' : dept
  const normalized13 = `${compact.slice(0, 5)}${normalizedDept}${compact.slice(7, 13)}`
  const num13 = BigInt(normalized13)
  const key = Number(compact.slice(13, 15))
  return key >= 1 && key <= 97 && key === Number(97n - (num13 % 97n))
}

const ES_DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE'

export function esDniNieCheck(raw: string): boolean {
  const compact = raw.trim().replace(/[\s-]+/g, '')
  if (!/^[XYZ0-9]\d{7}[A-Z]$/.test(compact)) {
    return false
  }

  const lead = compact[0]
  const mappedLead = lead === 'X' ? '0' : lead === 'Y' ? '1' : lead === 'Z' ? '2' : lead
  const digits8 = `${mappedLead}${compact.slice(1, 8)}`
  if (digits8 === '00000000') {
    return false
  }
  return ES_DNI_LETTERS[Number(digits8) % 23] === compact[8]
}

export function brCpfCheck(raw: string): boolean {
  const compact = raw.trim().replace(/[.\s-]+/g, '')
  if (!/^\d{11}$/.test(compact) || /^(\d)\1{10}$/.test(compact)) {
    return false
  }

  let sum1 = 0
  for (let i = 0; i < 9; i += 1) {
    sum1 += Number(compact[i]) * (10 - i)
  }
  const rem1 = (sum1 * 10) % 11
  const digit1 = rem1 === 10 ? 0 : rem1
  if (Number(compact[9]) !== digit1) {
    return false
  }

  let sum2 = 0
  for (let i = 0; i < 10; i += 1) {
    sum2 += Number(compact[i]) * (11 - i)
  }
  const rem2 = (sum2 * 10) % 11
  const digit2 = rem2 === 10 ? 0 : rem2
  return Number(compact[10]) === digit2
}

const BR_CNPJ_WEIGHTS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
const BR_CNPJ_WEIGHTS_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]

export function brCnpjCheck(raw: string): boolean {
  const compact = raw.trim().toUpperCase().replace(/[./\s-]+/g, '')
  if (!/^[A-Z0-9]{12}\d{2}$/.test(compact) || /^([A-Z0-9])\1{11}$/.test(compact.slice(0, 12))) {
    return false
  }

  let sum1 = 0
  for (let i = 0; i < 12; i += 1) {
    sum1 += (compact.charCodeAt(i) - 48) * BR_CNPJ_WEIGHTS_1[i]
  }
  const rem1 = sum1 % 11
  const digit1 = rem1 < 2 ? 0 : 11 - rem1
  if (Number(compact[12]) !== digit1) {
    return false
  }

  let sum2 = 0
  for (let i = 0; i < 13; i += 1) {
    sum2 += (compact.charCodeAt(i) - 48) * BR_CNPJ_WEIGHTS_2[i]
  }
  const rem2 = sum2 % 11
  const digit2 = rem2 < 2 ? 0 : 11 - rem2
  return Number(compact[13]) === digit2
}
