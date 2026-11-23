import type { Units } from '../api/types'

export class LengthParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LengthParseError'
  }
}

export const MAX_LENGTH_MM = 100_000
const MM_PER_INCH = 25.4
const MM_PER_FOOT = 304.8
const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`
const FEET_INCHES = new RegExp(String.raw`^${NUM}\s*(?:ft|'|′)\s*(?:${NUM}\s*(?:in|"|″)?)?$`)
const SINGLE = new RegExp(String.raw`^${NUM}\s*(mm|cm|m|in|ft|"|″|'|′)?$`)

const UNIT_MM: Record<string, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: MM_PER_INCH,
  '"': MM_PER_INCH,
  '″': MM_PER_INCH,
  ft: MM_PER_FOOT,
  "'": MM_PER_FOOT,
  '′': MM_PER_FOOT,
}

/** Parse user text into integer mm. An explicit unit in the text overrides `unit`. */
export function parseLength(text: string, unit: Units, opts: { allowZero?: boolean } = {}): number {
  const s = text.trim().toLowerCase().replace(',', '.')
  if (s === '') throw new LengthParseError('Enter a length')

  let mm: number
  const fi = FEET_INCHES.exec(s)
  if (fi) {
    mm = parseFloat(fi[1]) * MM_PER_FOOT + (fi[2] ? parseFloat(fi[2]) * MM_PER_INCH : 0)
  } else {
    const m = SINGLE.exec(s)
    if (!m) throw new LengthParseError(`Can't read "${text.trim()}" as a length`)
    mm = parseFloat(m[1]) * UNIT_MM[m[2] ?? (unit === 'cm' ? 'cm' : 'in')]
  }
  const out = Math.round(mm)
  if (out > MAX_LENGTH_MM) throw new LengthParseError('Length must be 100 m or less')
  if (!Number.isFinite(out) || out < 0 || (out === 0 && !opts.allowZero)) throw new LengthParseError(opts.allowZero ? 'Length cannot be negative' : 'Length must be greater than zero')
  return out
}

const FRACTIONS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞']

export function formatLength(mm: number, unit: Units): string {
  if (unit === 'cm') return `${(mm / 10).toFixed(1)} cm`
  const sign = mm < 0 ? '-' : ''
  const eighths = Math.round((Math.abs(mm) / MM_PER_INCH) * 8)
  const feet = Math.floor(eighths / 96)
  const rem = eighths % 96
  const inches = `${Math.floor(rem / 8)}${FRACTIONS[rem % 8]}″`
  return sign + (feet > 0 ? `${feet}′ ${inches}` : inches)
}
