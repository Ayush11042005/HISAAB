import { describe, expect, it } from 'vitest';
import type { Expense, Member } from '../../types';
import {
  computeMemberBalances,
  computeSettlements,
  MAX_EXACT_SETTLEMENT_PEOPLE,
} from '../settlement';

function applyTransfers(
  balances: ReadonlyArray<{ memberId: string; netPaise: number }>,
  transfers: ReadonlyArray<{ fromMemberId: string; toMemberId: string; amountPaise: number }>,
): Map<string, number> {
  const remaining = new Map<string, number>();
  for (const b of balances) {
    remaining.set(b.memberId, b.netPaise);
  }
  for (const t of transfers) {
    remaining.set(t.fromMemberId, (remaining.get(t.fromMemberId) ?? 0) + t.amountPaise);
    remaining.set(t.toMemberId, (remaining.get(t.toMemberId) ?? 0) - t.amountPaise);
  }
  return remaining;
}

describe('computeMemberBalances & computeSettlements', () => {
  it('₹900 paid by A, shared by A, B, C: B pays A ₹300, C pays A ₹300', () => {
    const members: Member[] = [
      { id: 'A', name: 'A' },
      { id: 'B', name: 'B' },
      { id: 'C', name: 'C' },
    ];
    const expenses: Expense[] = [
      {
        id: 'e1',
        description: 'Dinner',
        amountPaise: 90000,
        paidById: 'A',
        date: '2026-12-29',
        participantIds: ['A', 'B', 'C'],
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const balances = computeMemberBalances(members, expenses);
    expect(balances).toEqual([
      { memberId: 'A', name: 'A', paidPaise: 90000, sharePaise: 30000, netPaise: 60000 },
      { memberId: 'B', name: 'B', paidPaise: 0, sharePaise: 30000, netPaise: -30000 },
      { memberId: 'C', name: 'C', paidPaise: 0, sharePaise: 30000, netPaise: -30000 },
    ]);

    const result = computeSettlements(balances);
    expect(result.method).toBe('exact');
    expect(result.transfers).toEqual([
      { fromMemberId: 'B', toMemberId: 'A', amountPaise: 30000 },
      { fromMemberId: 'C', toMemberId: 'A', amountPaise: 30000 },
    ]);
  });

  it('settles balances +500, +400, -400, -300, -200 in exactly 3 transactions', () => {
    const balances = [
      { memberId: 'p1', netPaise: 50000 },
      { memberId: 'p2', netPaise: 40000 },
      { memberId: 'p3', netPaise: -40000 },
      { memberId: 'p4', netPaise: -30000 },
      { memberId: 'p5', netPaise: -20000 },
    ];

    const result = computeSettlements(balances);
    expect(result.method).toBe('exact');
    expect(result.subgroupCount).toBe(2);
    expect(result.transfers).toHaveLength(3);

    const remaining = applyTransfers(balances, result.transfers);
    for (const value of remaining.values()) {
      expect(value).toBe(0);
    }
  });

  it('keeps balances exact for ₹100 split 3 ways (no lost paise)', () => {
    const members: Member[] = [
      { id: 'A', name: 'A' },
      { id: 'B', name: 'B' },
      { id: 'C', name: 'C' },
    ];
    const expenses: Expense[] = [
      {
        id: 'e1',
        description: 'Chai',
        amountPaise: 10000,
        paidById: 'A',
        date: '2026-12-29',
        participantIds: ['A', 'B', 'C'],
        createdAt: 1,
        updatedAt: 1,
      },
    ];

    const balances = computeMemberBalances(members, expenses);
    expect(balances.map((b) => b.sharePaise)).toEqual([3334, 3333, 3333]);
    expect(balances.reduce((acc, b) => acc + b.netPaise, 0)).toBe(0);

    const result = computeSettlements(balances);
    const remaining = applyTransfers(balances, result.transfers);
    for (const value of remaining.values()) {
      expect(value).toBe(0);
    }
  });

  it('handles 0 non-zero balances cleanly', () => {
    const result = computeSettlements([
      { memberId: 'a', netPaise: 0 },
      { memberId: 'b', netPaise: 0 },
    ]);
    expect(result).toEqual({
      transfers: [],
      method: 'exact',
      subgroupCount: 0,
    });
  });

  it('runs exact bitmask DP for 15 non-zero people', () => {
    // Three disjoint zero-sum groups of 5: should find >= 3 subgroups and <= 12 transfers.
    const balances = [
      // group 1
      { memberId: 'm01', netPaise: 500 },
      { memberId: 'm02', netPaise: 400 },
      { memberId: 'm03', netPaise: -400 },
      { memberId: 'm04', netPaise: -300 },
      { memberId: 'm05', netPaise: -200 },
      // group 2
      { memberId: 'm06', netPaise: 1100 },
      { memberId: 'm07', netPaise: 700 },
      { memberId: 'm08', netPaise: -700 },
      { memberId: 'm09', netPaise: -600 },
      { memberId: 'm10', netPaise: -500 },
      // group 3
      { memberId: 'm11', netPaise: 1300 },
      { memberId: 'm12', netPaise: 900 },
      { memberId: 'm13', netPaise: -900 },
      { memberId: 'm14', netPaise: -800 },
      { memberId: 'm15', netPaise: -500 },
    ];
    expect(balances).toHaveLength(MAX_EXACT_SETTLEMENT_PEOPLE);

    const result = computeSettlements(balances);
    expect(result.method).toBe('exact');
    expect(result.subgroupCount).toBeGreaterThanOrEqual(6);
    expect(result.transfers.length).toBeLessThanOrEqual(9);

    const remaining = applyTransfers(balances, result.transfers);
    for (const value of remaining.values()) {
      expect(value).toBe(0);
    }
  });

  it('falls back to greedy and marks method simplified for > 15 non-zero people', () => {
    const balances = Array.from({ length: 16 }, (_, idx) => ({
      memberId: `p${idx}`,
      netPaise: idx % 2 === 0 ? (idx + 1) * 100 : -idx * 100,
    }));
    // Adjust last entry so total sum is exactly 0.
    const sumSoFar = balances.slice(0, 15).reduce((s, b) => s + b.netPaise, 0);
    balances[15]!.netPaise = -sumSoFar;

    const result = computeSettlements(balances);
    expect(result.method).toBe('simplified');
    expect(result.transfers.length).toBeGreaterThan(0);

    const remaining = applyTransfers(balances, result.transfers);
    for (const value of remaining.values()) {
      expect(value).toBe(0);
    }
  });
});
