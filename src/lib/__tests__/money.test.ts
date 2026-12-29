import { describe, expect, it } from 'vitest';
import {
  formatExpenseDate,
  formatINR,
  paiseToInputString,
  parseRupeesToPaise,
  splitEqualPaise,
} from '../money';

describe('parseRupeesToPaise', () => {
  it('parses integer and decimal rupee amounts accurately without floats', () => {
    expect(parseRupeesToPaise('900')).toBe(90000);
    expect(parseRupeesToPaise('100.5')).toBe(10050);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
    expect(parseRupeesToPaise('0.05')).toBe(5);
    expect(parseRupeesToPaise('.75')).toBe(75);
    expect(parseRupeesToPaise('1,25,000.50')).toBe(12500050);
    expect(parseRupeesToPaise('₹ 450.25')).toBe(45025);
    expect(parseRupeesToPaise('12.')).toBe(1200);
  });

  it('rejects zero, negative, empty, non-numeric, or >2 decimal inputs', () => {
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('   ')).toBeNull();
    expect(parseRupeesToPaise('0')).toBeNull();
    expect(parseRupeesToPaise('0.00')).toBeNull();
    expect(parseRupeesToPaise('-100')).toBeNull();
    expect(parseRupeesToPaise('12.345')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
    expect(parseRupeesToPaise('10.2.3')).toBeNull();
  });

  it('handles classic floating-point trap values exactly', () => {
    expect(parseRupeesToPaise('1.15')).toBe(115);
    expect(parseRupeesToPaise('2.30')).toBe(230);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
    expect(parseRupeesToPaise('35.85')).toBe(3585);
    expect(parseRupeesToPaise('999999.99')).toBe(99999999);
  });
});

describe('formatINR', () => {
  it('formats Indian digit grouping cleanly', () => {
    expect(formatINR(90000)).toBe('₹900');
    expect(formatINR(12500000)).toBe('₹1,25,000');
    expect(formatINR(12500050)).toBe('₹1,25,000.50');
    expect(formatINR(3334)).toBe('₹33.34');
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(5)).toBe('₹0.05');
  });

  it('supports explicit decimals and signs', () => {
    expect(formatINR(90000, { decimals: 'always' })).toBe('₹900.00');
    expect(formatINR(30000, { showPlus: true })).toBe('+₹300');
    expect(formatINR(-30000)).toBe('−₹300');
    expect(formatINR(-30000, { unicodeMinus: false })).toBe('-₹300');
    expect(formatINR(0, { showPlus: true })).toBe('₹0');
  });

  it('round-trips through paiseToInputString', () => {
    expect(paiseToInputString(90000)).toBe('900');
    expect(paiseToInputString(3334)).toBe('33.34');
    expect(paiseToInputString(505)).toBe('5.05');
  });
});

describe('splitEqualPaise', () => {
  it('splits ₹100 three ways as 33.34, 33.33, 33.33', () => {
    const shares = splitEqualPaise(10000, ['A', 'B', 'C']);
    expect(shares).toEqual([
      { memberId: 'A', sharePaise: 3334 },
      { memberId: 'B', sharePaise: 3333 },
      { memberId: 'C', sharePaise: 3333 },
    ]);
    const total = shares.reduce((acc, s) => acc + s.sharePaise, 0);
    expect(total).toBe(10000);
  });

  it('distributes leftover paise one at a time across arbitrary counts', () => {
    // 10001 paise split 4 ways => 2501, 2500, 2500, 2500
    expect(splitEqualPaise(10001, ['a', 'b', 'c', 'd']).map((s) => s.sharePaise)).toEqual([
      2501, 2500, 2500, 2500,
    ]);
    // 5 paise split 3 ways => 2, 2, 1
    expect(splitEqualPaise(5, ['a', 'b', 'c']).map((s) => s.sharePaise)).toEqual([2, 2, 1]);
    // ₹900 split 3 ways => exact ₹300 each
    expect(splitEqualPaise(90000, ['A', 'B', 'C']).map((s) => s.sharePaise)).toEqual([
      30000, 30000, 30000,
    ]);
    // Single participant gets entire amount
    expect(splitEqualPaise(4250, ['only'])).toEqual([{ memberId: 'only', sharePaise: 4250 }]);
  });

  it('throws on empty participants or non-integer paise', () => {
    expect(() => splitEqualPaise(100, [])).toThrow();
    expect(() => splitEqualPaise(10.5, ['a'])).toThrow();
    expect(() => splitEqualPaise(-100, ['a'])).toThrow();
  });
});

describe('formatExpenseDate', () => {
  it('omits current year and includes past years', () => {
    const now = new Date(2026, 11, 29);
    expect(formatExpenseDate('2026-12-29', now)).toContain('29');
    expect(formatExpenseDate('2026-12-29', now)).not.toContain('2026');
    expect(formatExpenseDate('2025-11-04', now)).toContain('2025');
  });
});
