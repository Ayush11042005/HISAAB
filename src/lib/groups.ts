import type { Expense, Group, Member, Paise } from '../types';
import { assertIntegerPaise, getTodayISODate } from './money';

export interface ValidationResult<T = undefined> {
  ok: boolean;
  error?: string;
  value?: T;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function namesEqual(a: string, b: string): boolean {
  return normalizeName(a).toLocaleLowerCase() === normalizeName(b).toLocaleLowerCase();
}

export function validateGroupName(
  rawName: string,
  existingGroups: readonly Group[],
  excludeGroupId?: string,
): ValidationResult<string> {
  const name = normalizeName(rawName);
  if (!name) {
    return { ok: false, error: 'Enter a group name.' };
  }
  if (name.length > 48) {
    return { ok: false, error: 'Keep the group name under 48 characters.' };
  }
  const duplicate = existingGroups.some(
    (g) => g.id !== excludeGroupId && namesEqual(g.name, name),
  );
  if (duplicate) {
    return { ok: false, error: `A group named "${name}" already exists.` };
  }
  return { ok: true, value: name };
}

export function validateMemberName(
  rawName: string,
  existingMembers: readonly Member[],
  excludeMemberId?: string,
): ValidationResult<string> {
  const name = normalizeName(rawName);
  if (!name) {
    return { ok: false, error: 'Enter a name.' };
  }
  if (name.length > 36) {
    return { ok: false, error: 'Keep the name under 36 characters.' };
  }
  const duplicate = existingMembers.some(
    (m) => m.id !== excludeMemberId && namesEqual(m.name, name),
  );
  if (duplicate) {
    return { ok: false, error: `"${name}" is already in this group.` };
  }
  return { ok: true, value: name };
}

export function createGroup(rawName: string, existingGroups: readonly Group[], now = Date.now()): ValidationResult<Group> {
  const check = validateGroupName(rawName, existingGroups);
  if (!check.ok || !check.value) return { ok: false, error: check.error };
  return {
    ok: true,
    value: {
      id: createId('grp'),
      name: check.value,
      members: [],
      expenses: [],
      createdAt: now,
      updatedAt: now,
    },
  };
}

export function addMemberToGroup(
  group: Group,
  rawName: string,
  now = Date.now(),
): ValidationResult<{ group: Group; member: Member }> {
  const check = validateMemberName(rawName, group.members);
  if (!check.ok || !check.value) return { ok: false, error: check.error };
  const member: Member = {
    id: createId('mem'),
    name: check.value,
  };
  return {
    ok: true,
    value: {
      member,
      group: {
        ...group,
        members: [...group.members, member],
        updatedAt: now,
      },
    },
  };
}

export function renameMemberInGroup(
  group: Group,
  memberId: string,
  rawName: string,
  now = Date.now(),
): ValidationResult<Group> {
  const exists = group.members.some((m) => m.id === memberId);
  if (!exists) return { ok: false, error: 'Person not found in this group.' };

  const check = validateMemberName(rawName, group.members, memberId);
  if (!check.ok || !check.value) return { ok: false, error: check.error };

  return {
    ok: true,
    value: {
      ...group,
      members: group.members.map((m) => (m.id === memberId ? { ...m, name: check.value! } : m)),
      updatedAt: now,
    },
  };
}

/**
 * Counts how many expenses mention a member (as payer or participant).
 */
export function getMemberExpenseCount(group: Group, memberId: string): number {
  let count = 0;
  for (const expense of group.expenses) {
    if (expense.paidById === memberId || expense.participantIds.includes(memberId)) {
      count++;
    }
  }
  return count;
}

export function removeMemberFromGroup(
  group: Group,
  memberId: string,
  now = Date.now(),
): ValidationResult<Group> {
  const member = group.members.find((m) => m.id === memberId);
  if (!member) return { ok: false, error: 'Person not found in this group.' };

  const expenseCount = getMemberExpenseCount(group, memberId);
  if (expenseCount > 0) {
    const noun = expenseCount === 1 ? 'expense' : 'expenses';
    return {
      ok: false,
      error: `${member.name} can't be removed because they appear in ${expenseCount} ${noun}. Edit or delete those expenses first.`,
    };
  }

  return {
    ok: true,
    value: {
      ...group,
      members: group.members.filter((m) => m.id !== memberId),
      updatedAt: now,
    },
  };
}

export interface ExpenseDraft {
  description: string;
  amountPaise: Paise;
  paidById: string;
  date: string;
  participantIds: string[];
}

export function validateExpenseDraft(group: Group, draft: ExpenseDraft): ValidationResult<ExpenseDraft> {
  const description = draft.description.trim().replace(/\s+/g, ' ');
  if (!description) {
    return { ok: false, error: 'Add a short description for this expense.' };
  }
  if (description.length > 80) {
    return { ok: false, error: 'Keep the description under 80 characters.' };
  }
  if (!Number.isSafeInteger(draft.amountPaise) || draft.amountPaise <= 0) {
    return { ok: false, error: 'Enter a valid amount greater than ₹0.' };
  }

  const memberIds = new Set(group.members.map((m) => m.id));
  if (!memberIds.has(draft.paidById)) {
    return { ok: false, error: 'Choose who paid.' };
  }

  // Keep participant order consistent with group member order and deduplicate.
  const selectedSet = new Set(draft.participantIds.filter((id) => memberIds.has(id)));
  const participantIds = group.members.map((m) => m.id).filter((id) => selectedSet.has(id));
  if (participantIds.length === 0) {
    return { ok: false, error: 'Select at least one person sharing this expense.' };
  }

  const date = /^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? draft.date : getTodayISODate();

  assertIntegerPaise(draft.amountPaise, 'amountPaise');

  return {
    ok: true,
    value: {
      description,
      amountPaise: draft.amountPaise,
      paidById: draft.paidById,
      date,
      participantIds,
    },
  };
}

export function addExpenseToGroup(
  group: Group,
  draft: ExpenseDraft,
  now = Date.now(),
): ValidationResult<{ group: Group; expense: Expense }> {
  const check = validateExpenseDraft(group, draft);
  if (!check.ok || !check.value) return { ok: false, error: check.error };

  const expense: Expense = {
    id: createId('exp'),
    ...check.value,
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    value: {
      expense,
      group: {
        ...group,
        expenses: [expense, ...group.expenses],
        updatedAt: now,
      },
    },
  };
}

export function updateExpenseInGroup(
  group: Group,
  expenseId: string,
  draft: ExpenseDraft,
  now = Date.now(),
): ValidationResult<Group> {
  const existing = group.expenses.find((e) => e.id === expenseId);
  if (!existing) return { ok: false, error: 'Expense not found.' };

  const check = validateExpenseDraft(group, draft);
  if (!check.ok || !check.value) return { ok: false, error: check.error };

  const updated: Expense = {
    ...existing,
    ...check.value,
    updatedAt: now,
  };

  return {
    ok: true,
    value: {
      ...group,
      expenses: group.expenses.map((e) => (e.id === expenseId ? updated : e)),
      updatedAt: now,
    },
  };
}

export function deleteExpenseFromGroup(
  group: Group,
  expenseId: string,
  now = Date.now(),
): { group: Group; deleted: Expense | null; index: number } {
  const index = group.expenses.findIndex((e) => e.id === expenseId);
  if (index === -1) return { group, deleted: null, index: -1 };
  const deleted = group.expenses[index]!;
  return {
    group: {
      ...group,
      expenses: [...group.expenses.slice(0, index), ...group.expenses.slice(index + 1)],
      updatedAt: now,
    },
    deleted,
    index,
  };
}

export function restoreExpenseInGroup(
  group: Group,
  expense: Expense,
  index: number,
  now = Date.now(),
): Group {
  if (group.expenses.some((e) => e.id === expense.id)) {
    return group;
  }
  const memberIds = new Set(group.members.map((m) => m.id));
  if (!memberIds.has(expense.paidById)) {
    return group;
  }
  const validParticipants = expense.participantIds.filter((id) => memberIds.has(id));
  if (validParticipants.length === 0) {
    return group;
  }
  const insertAt = Math.max(0, Math.min(index, group.expenses.length));
  const restored: Expense = { ...expense, participantIds: validParticipants };
  const expenses = [...group.expenses];
  expenses.splice(insertAt, 0, restored);
  return {
    ...group,
    expenses,
    updatedAt: now,
  };
}

export function getTotalSpentPaise(expenses: readonly Expense[]): Paise {
  let total = 0;
  for (const expense of expenses) {
    total += expense.amountPaise;
  }
  return total;
}

export function sortExpensesByDate(expenses: readonly Expense[]): Expense[] {
  return [...expenses].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });
}
