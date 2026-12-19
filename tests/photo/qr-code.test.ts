import { describe, expect, it } from 'vitest'
import { encodeQrMatrix } from '../../src/photo/qrCode'

describe('offline QR encoder', () => {
  it('encodes typical URLs into square matrices with top-left, top-right, and bottom-left finder patterns', () => {
    const matrix = encodeQrMatrix('https://linkedin.com/in/johndoe')
    const size = matrix.length
    expect(size).toBeGreaterThanOrEqual(21)
    expect(matrix.every((row) => row.length === size)).toBe(true)

    // Verify 7x7 finder outer border corners are dark on all 3 finder patterns
    const hasFinderAt = (top: number, left: number) => {
      for (let i = 0; i < 7; i += 1) {
        expect(matrix[top]![left + i]).toBe(true)
        expect(matrix[top + 6]![left + i]).toBe(true)
        expect(matrix[top + i]![left]).toBe(true)
        expect(matrix[top + i]![left + 6]).toBe(true)
      }
      // Center 3x3 dark block
      for (let dr = 2; dr <= 4; dr += 1) {
        for (let dc = 2; dc <= 4; dc += 1) {
          expect(matrix[top + dr]![left + dc]).toBe(true)
        }
      }
    }

    hasFinderAt(0, 0)
    hasFinderAt(0, size - 7)
    hasFinderAt(size - 7, 0)
  })

  it('rejects empty and oversized inputs cleanly', () => {
    expect(() => encodeQrMatrix('   ')).toThrow()
    expect(() => encodeQrMatrix(`https://example.com/${'a'.repeat(120)}`)).toThrow()
  })
})
