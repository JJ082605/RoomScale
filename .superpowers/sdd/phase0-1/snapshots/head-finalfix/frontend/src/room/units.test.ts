import { describe, expect, it } from 'vitest'
import { formatLength, LengthParseError, parseLength } from './units'

describe('parseLength', () => {
  it('uses the current unit when none is given', () => {
    expect(parseLength('350', 'cm')).toBe(3500)
    expect(parseLength('138', 'in')).toBe(3505)
  })
  it('accepts comma decimals and explicit units', () => {
    expect(parseLength('3,5 m', 'cm')).toBe(3500)
    expect(parseLength('35 cm', 'in')).toBe(350)
    expect(parseLength('1200mm', 'in')).toBe(1200)
  })
  it('lets an explicit unit override the current one', () => {
    expect(parseLength('3.5m', 'in')).toBe(3500)
    expect(parseLength('138in', 'cm')).toBe(3505)
  })
  it('parses feet and inches', () => {
    expect(parseLength('11\' 6"', 'cm')).toBe(3505)
    expect(parseLength('11′ 6″', 'cm')).toBe(3505)
    expect(parseLength('11ft 6in', 'cm')).toBe(3505)
    expect(parseLength("11'", 'cm')).toBe(3353)
    expect(parseLength('5.5ft', 'cm')).toBe(1676)
    expect(parseLength('6"', 'cm')).toBe(152)
  })
  it('rejects garbage, empty, zero and negatives', () => {
    for (const bad of ['abc', '', '  ', '-5', '0', '0 cm', '5 parsecs', '1.2.3', '12 cm 5']) {
      expect(() => parseLength(bad, 'cm'), bad).toThrow(LengthParseError)
    }
  })
})

describe('formatLength', () => {
  it('formats inches as feet and inches', () => {
    expect(formatLength(3505, 'in')).toBe('11′ 6″')
  })
  it('formats cm with one decimal', () => {
    expect(formatLength(3503, 'cm')).toBe('350.3 cm')
    expect(formatLength(3500, 'cm')).toBe('350.0 cm')
  })
  it('rounds to the nearest eighth and uses fraction glyphs', () => {
    expect(formatLength(3505 - 3, 'in')).toBe('11′ 5⅞″')
    expect(formatLength(3505 + 3, 'in')).toBe('11′ 6⅛″')
    expect(formatLength(3048, 'in')).toBe('10′ 0″')
    expect(formatLength(254, 'in')).toBe('10″')
  })
  it('carries 11 7/8+ into the next foot', () => {
    expect(formatLength(3657, 'in')).toBe('12′ 0″')
  })
})

describe('parseLength allowZero', () => {
  it('accepts 0 only when allowed; negatives always rejected', () => {
    expect(parseLength('0', 'cm', { allowZero: true })).toBe(0)
    expect(() => parseLength('0', 'cm')).toThrow()
    expect(() => parseLength('-5', 'cm', { allowZero: true })).toThrow()
  })

  it('rejects lengths over 100 m', () => {
    expect(parseLength('100 m', 'cm')).toBe(100000)
    expect(() => parseLength('100.1 m', 'cm')).toThrow(/100 m or less/)
    expect(() => parseLength('99999999', 'cm')).toThrow(LengthParseError)
  })
})
