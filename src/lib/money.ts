import type { ExpenseShareAllocation, Paise } from '../types';

export const PAISE_PER_RUPEE = 100;
export const MAX_AMOUNT_PAISE = 999_999_999_900; // ₹999,99,99,999 — safely inside Number.MAX_SAFE_INTEGER

/**
 * Parses a rupee input string into integer paise without floating-point arithmetic.
 * Accepts optional leading ₹, spaces, and Indian/Western commas (e.g. "1,250.50").
 * Returns null if the input is empty, non-numeric, negative, zero, or has > 2 decimals.
 */
export function parseRupeesToPaise(raw: string): Paise | null {
  const cleaned = raw.replace(/[₹,\s]/g, '');
  if (!cleaned) return null;

  // Allow digits with optional decimal point and 1-2 fractional digits.
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) {
    return null;
  }

  const parts = cleaned.split('.');
  const rupeeStr = parts[0] || '0';
  const paiseStr = (parts[1] || '').padEnd(2, '0');

  // Guard against absurdly large integer strings
  if (rupeeStr.length > 10) return null;

  const rupees = Number.parseInt(rupeeStr, 10);
  const paise = Number.parseInt(paiseStr, 10);

  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
    return null;
  }

  const total = rupees * PAISE_PER_RUPEE + paise;
  if (!Number.isSafeInteger(total) || total <= 0 || total > MAX_AMOUNT_PAISE) {
    return null;
  }

  return total;
}

/**
 * Formats integer paise as an editable plain rupee string (no ₹ symbol or commas).
 */
export function paiseToInputString(paise: Paise): string {
  assertIntegerPaise(paise, 'paise');
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / PAISE_PER_RUPEE);
  const rem = abs % PAISE_PER_RUPEE;
  const sign = paise < 0 ? '-' : '';
  if (rem === 0) return `${sign}${rupees}`;
  return `${sign}${rupees}.${String(rem).padStart(2, '0')}`;
}

export interface FormatINROptions {
  /** 'auto' hides .00 on whole rupees; 'always' shows 2 decimals. Default 'auto'. */
  decimals?: 'auto' | 'always';
  /** Include explicit + sign for positive values. Default false. */
  showPlus?: boolean;
  /** Use true Unicode minus sign (−) instead of ASCII hyphen (-). Default true. */
  unicodeMinus?: boolean;
}

const indianWholeFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

/**
 * Formats integer paise in ₹ using Indian digit grouping (e.g. ₹1,25,000.50).
 * Never converts paise through floating-point division.
 */
export function formatINR(paise: Paise, options: FormatINROptions = {}): string {
  assertIntegerPaise(paise, 'paise');
  const { decimals = 'auto', showPlus = false, unicodeMinus = true } = options;

  const isNegative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / PAISE_PER_RUPEE);
  const rem = abs % PAISE_PER_RUPEE;

  const groupedRupees = indianWholeFormatter.format(rupees);
  const needsFraction = decimals === 'always' || rem > 0;
  const fraction = needsFraction ? `.${String(rem).padStart(2, '0')}` : '';

  let sign = '';
  if (isNegative) {
    sign = unicodeMinus ? '−' : '-';
  } else if (showPlus && paise > 0) {
    sign = '+';
  }

  return `${sign}₹${groupedRupees}${fraction}`;
}

/**
 * Splits integer paise equally across participantIds.
 * Leftover paise are distributed one at a time starting from the first participant
 * so the returned shares always sum exactly to amountPaise.
 */
export function splitEqualPaise(
  amountPaise: Paise,
  participantIds: readonly string[],
): ExpenseShareAllocation[] {
  assertIntegerPaise(amountPaise, 'amountPaise');
  if (amountPaise < 0) {
    throw new Error('amountPaise must be non-negative');
  }

  const count = participantIds.length;
  if (count === 0) {
    throw new Error('At least one participant is required to split an expense');
  }

  const baseShare = Math.floor(amountPaise / count);
  const remainder = amountPaise % count;

  return participantIds.map((memberId, index) => ({
    memberId,
    sharePaise: baseShare + (index < remainder ? 1 : 0),
  }));
}

export function assertIntegerPaise(value: number, label = 'value'): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer count of paise (got ${value})`);
  }
}

/**
 * Returns today's local date as YYYY-MM-DD.
 */
export function getTodayISODate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats YYYY-MM-DD into a compact, readable label like "29 Dec" or "29 Dec 2025".
 */
export function formatExpenseDate(isoDate: string, now: Date = new Date()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return isoDate;

  const sameYear = year === now.getFullYear();
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}
