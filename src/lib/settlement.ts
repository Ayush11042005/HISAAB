import type {
  Expense,
  Member,
  MemberBalance,
  Paise,
  SettlementResult,
  SettlementTransfer,
} from '../types';
import { assertIntegerPaise, splitEqualPaise } from './money';

/** Maximum count of non-zero balances settled with exact bitmask DP. */
export const MAX_EXACT_SETTLEMENT_PEOPLE = 15;

export interface BalanceEntry {
  memberId: string;
  netPaise: Paise;
}

/**
 * Computes each member's paid, share, and net balance (paid - share) in integer paise.
 * Order matches the input `members` array.
 */
export function computeMemberBalances(
  members: readonly Member[],
  expenses: readonly Expense[],
): MemberBalance[] {
  const paidMap = new Map<string, Paise>();
  const shareMap = new Map<string, Paise>();

  for (const member of members) {
    paidMap.set(member.id, 0);
    shareMap.set(member.id, 0);
  }

  for (const expense of expenses) {
    assertIntegerPaise(expense.amountPaise, 'expense.amountPaise');

    if (paidMap.has(expense.paidById)) {
      paidMap.set(expense.paidById, (paidMap.get(expense.paidById) ?? 0) + expense.amountPaise);
    }

    const validParticipants = expense.participantIds.filter((id) => shareMap.has(id));
    if (validParticipants.length === 0) continue;

    const allocations = splitEqualPaise(expense.amountPaise, validParticipants);
    for (const allocation of allocations) {
      shareMap.set(
        allocation.memberId,
        (shareMap.get(allocation.memberId) ?? 0) + allocation.sharePaise,
      );
    }
  }

  return members.map((member) => {
    const paidPaise = paidMap.get(member.id) ?? 0;
    const sharePaise = shareMap.get(member.id) ?? 0;
    return {
      memberId: member.id,
      name: member.name,
      paidPaise,
      sharePaise,
      netPaise: paidPaise - sharePaise,
    };
  });
}

/**
 * Settles a group of net balances greedily by repeatedly matching the largest
 * creditor with the largest debtor.
 */
function settleSubgroupGreedy(entries: readonly BalanceEntry[]): SettlementTransfer[] {
  const creditors: BalanceEntry[] = [];
  const debtors: BalanceEntry[] = [];

  for (const entry of entries) {
    if (entry.netPaise > 0) {
      creditors.push({ memberId: entry.memberId, netPaise: entry.netPaise });
    } else if (entry.netPaise < 0) {
      debtors.push({ memberId: entry.memberId, netPaise: entry.netPaise });
    }
  }

  const transfers: SettlementTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    // Sort largest magnitudes first (deterministic tie-break by memberId).
    creditors.sort((a, b) => b.netPaise - a.netPaise || a.memberId.localeCompare(b.memberId));
    debtors.sort((a, b) => a.netPaise - b.netPaise || a.memberId.localeCompare(b.memberId));

    const creditor = creditors[0]!;
    const debtor = debtors[0]!;
    const payment = Math.min(creditor.netPaise, -debtor.netPaise);

    if (payment <= 0) break;

    transfers.push({
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountPaise: payment,
    });

    creditor.netPaise -= payment;
    debtor.netPaise += payment;

    if (creditor.netPaise === 0) creditors.shift();
    if (debtor.netPaise === 0) debtors.shift();
  }

  return transfers;
}

/**
 * Splits zero-sum non-zero balances into the maximum number of disjoint
 * zero-sum subgroups using O(n * 2^n) bitmask DP, then settles each subgroup
 * greedily.
 *
 * Proof sketch:
 * Let dp[mask] be the maximum count of prefix masks (along any ordering of
 * elements in `mask`) whose cumulative sum equals 0.
 * Whenever sum[mask] === 0, transitioning from mask ^ (1 << i) adds 1 because
 * `mask` finishes a new zero-sum block. The differences between consecutive
 * zero-sum masks on an optimal path form the maximum partition into disjoint
 * non-empty zero-sum subgroups. Settling each subgroup takes at most |S| - 1
 * transfers, achieving the global minimum (n - maxSubgroups).
 */
function partitionIntoMaxZeroSumSubgroups(entries: readonly BalanceEntry[]): BalanceEntry[][] {
  const n = entries.length;
  const fullMask = (1 << n) - 1;
  const totalStates = 1 << n;

  const amounts = entries.map((e) => e.netPaise);
  const sum = new Float64Array(totalStates);
  // Int8Array stores bit indices 0..14 (or -1 for empty).
  const parentBit = new Int8Array(totalStates);
  parentBit.fill(-1);
  // dp[mask] fits in Uint8Array since n <= 15.
  const dp = new Uint8Array(totalStates);

  for (let mask = 1; mask <= fullMask; mask++) {
    const lsb = mask & -mask;
    const lsbBit = 31 - Math.clz32(lsb);
    sum[mask] = sum[mask ^ lsb]! + amounts[lsbBit]!;

    let best = 0;
    let bestBit = lsbBit;
    const isZero = sum[mask] === 0;

    let remaining = mask;
    while (remaining !== 0) {
      const bitMask = remaining & -remaining;
      const bit = 31 - Math.clz32(bitMask);
      const prev = mask ^ bitMask;
      const candidate = dp[prev]! + (isZero ? 1 : 0);
      if (candidate > best || (candidate === best && bestBit === lsbBit && bit < bestBit)) {
        best = candidate;
        bestBit = bit;
      }
      remaining ^= bitMask;
    }

    dp[mask] = best;
    parentBit[mask] = bestBit;
  }

  // Reconstruct subgroups by collecting zero-sum prefix boundaries backwards.
  const subgroups: BalanceEntry[][] = [];
  let currentGroup: BalanceEntry[] = [];
  let mask = fullMask;

  while (mask > 0) {
    const bit = parentBit[mask]!;
    currentGroup.push(entries[bit]!);
    mask ^= 1 << bit;

    if (mask === 0 || sum[mask] === 0) {
      if (currentGroup.length > 0) {
        subgroups.push(currentGroup);
        currentGroup = [];
      }
    }
  }

  return subgroups;
}

/**
 * Computes the minimal (or simplified) set of transfers to settle all balances.
 *
 * Uses exact bitmask DP up to MAX_EXACT_SETTLEMENT_PEOPLE (15) non-zero
 * balances; falls back to greedy above that limit and marks method 'simplified'.
 */
export function computeSettlements(balances: readonly BalanceEntry[]): SettlementResult {
  const nonZero: BalanceEntry[] = [];
  let netTotal = 0;

  for (const entry of balances) {
    assertIntegerPaise(entry.netPaise, `netPaise for ${entry.memberId}`);
    if (entry.netPaise !== 0) {
      nonZero.push({ memberId: entry.memberId, netPaise: entry.netPaise });
      netTotal += entry.netPaise;
    }
  }

  if (nonZero.length === 0) {
    return {
      transfers: [],
      method: 'exact',
      subgroupCount: 0,
    };
  }

  // Guard: exact zero-sum partition requires total balance of 0.
  if (netTotal !== 0 || nonZero.length > MAX_EXACT_SETTLEMENT_PEOPLE) {
    const transfers = settleSubgroupGreedy(nonZero);
    transfers.sort(compareTransfers);
    return {
      transfers,
      method: 'simplified',
      subgroupCount: 1,
    };
  }

  const subgroups = partitionIntoMaxZeroSumSubgroups(nonZero);
  const transfers: SettlementTransfer[] = [];

  for (const group of subgroups) {
    transfers.push(...settleSubgroupGreedy(group));
  }

  transfers.sort(compareTransfers);

  return {
    transfers,
    method: 'exact',
    subgroupCount: subgroups.length,
  };
}

function compareTransfers(a: SettlementTransfer, b: SettlementTransfer): number {
  return (
    b.amountPaise - a.amountPaise ||
    a.fromMemberId.localeCompare(b.fromMemberId) ||
    a.toMemberId.localeCompare(b.toMemberId)
  );
}
