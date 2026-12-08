import { describe, it, expect } from 'vitest'
import { formatCurrency, formatCurrencyWithDecimals, convertAmount } from './currency'

describe('currency utils', () => {
  describe('formatCurrency', () => {
    it('formats USD with thousands separators and no decimals', () => {
      expect(formatCurrency(1234567)).toBe('$1,234,567')
      expect(formatCurrency(1234.56)).toBe('$1,235')
    })

    it('converts and formats JPY', () => {
      expect(formatCurrency(100, 'JPY')).toBe('¥15,000')
    })

    it('handles zero', () => {
      expect(formatCurrency(0)).toBe('$0')
      expect(formatCurrency(0, 'JPY')).toBe('¥0')
    })
  })

  describe('formatCurrencyWithDecimals', () => {
    it('formats USD with the requested decimals', () => {
      expect(formatCurrencyWithDecimals(1234.5, 'USD', 2)).toBe('$1,234.50')
    })

    it('defaults to zero decimals', () => {
      expect(formatCurrencyWithDecimals(1234.56)).toBe('$1,235')
    })

    it('ignores decimals for JPY', () => {
      expect(formatCurrencyWithDecimals(10, 'JPY', 2)).toBe('¥1,500')
    })
  })

  describe('convertAmount', () => {
    it('returns USD amounts unchanged', () => {
      expect(convertAmount(42.5)).toBe(42.5)
    })

    it('converts to rounded JPY', () => {
      expect(convertAmount(10, 'JPY')).toBe(1500)
      expect(convertAmount(0.01, 'JPY')).toBe(2)
    })
  })
})
