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
