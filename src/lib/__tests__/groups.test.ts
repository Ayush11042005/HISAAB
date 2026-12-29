import { describe, expect, it } from 'vitest';
import {
  addExpenseToGroup,
  addMemberToGroup,
  createGroup,
  deleteExpenseFromGroup,
  removeMemberFromGroup,
  renameMemberInGroup,
  restoreExpenseInGroup,
  updateExpenseInGroup,
} from '../groups';
import { computeMemberBalances, computeSettlements } from '../settlement';
import { loadAppState, saveAppState, type StorageLike } from '../storage';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('group and member rules', () => {
  it('blocks empty and duplicate group and member names (case-insensitive)', () => {
    const g1 = createGroup('Room 304', []);
    expect(g1.ok).toBe(true);
    const group = g1.value!;

    expect(createGroup('   ', [group]).ok).toBe(false);
    expect(createGroup('room   304', [group]).ok).toBe(false);

    const withA = addMemberToGroup(group, 'Rohan');
    expect(withA.ok).toBe(true);
    expect(addMemberToGroup(withA.value!.group, '  ').ok).toBe(false);
    expect(addMemberToGroup(withA.value!.group, 'rohan').ok).toBe(false);

    const withB = addMemberToGroup(withA.value!.group, 'Priya').value!.group;
    expect(renameMemberInGroup(withB, withB.members[1]!.id, 'ROHAN').ok).toBe(false);
    expect(renameMemberInGroup(withB, withB.members[1]!.id, '  ').ok).toBe(false);

    // Renaming to same name with different casing is allowed
    const renamed = renameMemberInGroup(withB, withB.members[0]!.id, 'Rohan K');
    expect(renamed.ok).toBe(true);
    expect(renamed.value!.members[0]!.name).toBe('Rohan K');
  });

  it('prevents removing a person who appears in any expense and explains why', () => {
    let group = createGroup('Trip', []).value!;
    const a = addMemberToGroup(group, 'A').value!;
    group = a.group;
    const b = addMemberToGroup(group, 'B').value!;
    group = b.group;
    const c = addMemberToGroup(group, 'C').value!;
    group = c.group;

    // Expense paid by A, shared only by A & B (C is not in it)
    const exp = addExpenseToGroup(group, {
      description: 'Auto',
      amountPaise: 20000,
      paidById: a.member.id,
      date: '2026-12-29',
      participantIds: [a.member.id, b.member.id],
    });
    expect(exp.ok).toBe(true);
    group = exp.value!.group;

    const removeA = removeMemberFromGroup(group, a.member.id);
    expect(removeA.ok).toBe(false);
    expect(removeA.error).toContain("can't be removed");
    expect(removeA.error).toContain('1 expense');

    const removeB = removeMemberFromGroup(group, b.member.id);
    expect(removeB.ok).toBe(false);
    expect(removeB.error).toContain('1 expense');

    const removeC = removeMemberFromGroup(group, c.member.id);
    expect(removeC.ok).toBe(true);
    expect(removeC.value!.members).toHaveLength(2);
  });
});

describe('edit, delete, undo, and refresh keep balances correct', () => {
  it('maintains exact balances across edit, delete, undo, and storage round-trip', () => {
    const storage = makeMemoryStorage();

    let group = createGroup('Hostel', []).value!;
    const a = addMemberToGroup(group, 'Aarav').value!;
    group = a.group;
    const b = addMemberToGroup(group, 'Bhavna').value!;
    group = b.group;
    const c = addMemberToGroup(group, 'Chirag').value!;
    group = c.group;

    // Add ₹900 paid by A, shared by all
    const added = addExpenseToGroup(group, {
      description: 'Groceries',
      amountPaise: 90000,
      paidById: a.member.id,
      date: '2026-12-29',
      participantIds: [a.member.id, b.member.id, c.member.id],
    }).value!;
    group = added.group;

    // Edit to ₹1200 paid by B, shared by all
    const edited = updateExpenseInGroup(group, added.expense.id, {
      description: 'Groceries + Snacks',
      amountPaise: 120000,
      paidById: b.member.id,
      date: '2026-12-29',
      participantIds: [a.member.id, b.member.id, c.member.id],
    });
    expect(edited.ok).toBe(true);
    group = edited.value!;

    // Persist and reload ("refresh")
    saveAppState({ groups: [group], activeGroupId: group.id }, storage);
    const reloaded = loadAppState(storage);
    expect(reloaded.status).toBe('ok');
    group = reloaded.state.groups[0]!;

    let balances = computeMemberBalances(group.members, group.expenses);
    expect(balances.find((m) => m.memberId === b.member.id)?.netPaise).toBe(80000);
    expect(balances.find((m) => m.memberId === a.member.id)?.netPaise).toBe(-40000);
    expect(balances.find((m) => m.memberId === c.member.id)?.netPaise).toBe(-40000);

    // Delete expense
    const del = deleteExpenseFromGroup(group, added.expense.id);
    expect(del.deleted).not.toBeNull();
    group = del.group;

    saveAppState({ groups: [group], activeGroupId: group.id }, storage);
    group = loadAppState(storage).state.groups[0]!;

    balances = computeMemberBalances(group.members, group.expenses);
    expect(balances.every((m) => m.netPaise === 0)).toBe(true);
    expect(computeSettlements(balances).transfers).toEqual([]);

    // Undo delete and refresh again
    group = restoreExpenseInGroup(group, del.deleted!, del.index);
    saveAppState({ groups: [group], activeGroupId: group.id }, storage);
    group = loadAppState(storage).state.groups[0]!;

    balances = computeMemberBalances(group.members, group.expenses);
    expect(balances.find((m) => m.memberId === b.member.id)?.netPaise).toBe(80000);
    expect(computeSettlements(balances).transfers).toHaveLength(2);
  });
});
