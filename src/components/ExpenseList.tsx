import { useMemo } from 'react';
import { sortExpensesByDate } from '../lib/groups';
import { formatExpenseDate, formatINR, splitEqualPaise } from '../lib/money';
import type { Expense, Group } from '../types';
import { IconEdit, IconPlus, IconReceipt, IconTrash } from './Icons';

interface ExpenseListProps {
  group: Group;
  editingExpenseId: string | null;
  onStartAdd: () => void;
  onStartEdit: (expense: Expense) => void;
  onDelete: (expenseId: string) => void;
  onOpenPeople: () => void;
}

export function ExpenseList({
  group,
  editingExpenseId,
  onStartAdd,
  onStartEdit,
  onDelete,
  onOpenPeople,
}: ExpenseListProps) {
  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of group.members) {
      map.set(m.id, m.name);
    }
    return map;
  }, [group.members]);

  const sortedExpenses = useMemo(() => sortExpensesByDate(group.expenses), [group.expenses]);
  const hasMembers = group.members.length > 0;

  if (sortedExpenses.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon-box">
          <IconReceipt size={22} />
        </div>
        <h3>{hasMembers ? 'No expenses recorded yet' : 'Add your squad first'}</h3>
        <p>
          {hasMembers
            ? 'Log rent, groceries, cabs, or chai runs. HISAAB keeps every paisa balanced automatically.'
            : 'Add the people sharing this ledger, then start recording who paid for what.'}
        </p>
        {hasMembers ? (
          <button type="button" className="btn btn-primary" onClick={onStartAdd}>
            <IconPlus size={15} />
            Add first expense
          </button>
        ) : (
          <button type="button" className="btn btn-ink" onClick={onOpenPeople}>
            Add people
          </button>
        )}
      </div>
    );
  }

  return (
    <ul className="expense-list" aria-label="Recorded expenses">
      {sortedExpenses.map((expense) => {
        const payerName = memberNameById.get(expense.paidById) ?? 'Unknown';
        const isEditing = editingExpenseId === expense.id;
        const everyone = expense.participantIds.length === group.members.length;
        const allocations =
          expense.participantIds.length > 0
            ? splitEqualPaise(expense.amountPaise, expense.participantIds)
            : [];
        const shareMin = allocations.length > 0 ? allocations[allocations.length - 1]!.sharePaise : 0;
        const shareMax = allocations.length > 0 ? allocations[0]!.sharePaise : 0;

        const participantLabel = everyone
          ? `Everyone (${expense.participantIds.length})`
          : expense.participantIds
              .map((id) => memberNameById.get(id) ?? '?')
              .join(', ');

        const perPersonLabel =
          shareMin === shareMax
            ? `${formatINR(shareMin)} each`
            : `${formatINR(shareMin)}–${formatINR(shareMax)} each`;

        return (
          <li
            key={expense.id}
            className={`expense-item ${isEditing ? 'expense-item-editing' : ''}`}
          >
            <div className="expense-top">
              <div className="expense-main">
                <div className="expense-desc">{expense.description}</div>
                <div className="expense-meta tabular">
                  <span>
                    Paid by <strong>{payerName}</strong>
                  </span>
                  <span className="meta-dot" aria-hidden="true">
                    ·
                  </span>
                  <time dateTime={expense.date}>{formatExpenseDate(expense.date)}</time>
                </div>
              </div>
              <div className="expense-amount tabular">{formatINR(expense.amountPaise)}</div>
            </div>

            <div className="expense-bottom">
              <div className="expense-split-info tabular">
                Split: {participantLabel} · {perPersonLabel}
              </div>
              <div className="expense-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-compact"
                  aria-label={`Edit ${expense.description}`}
                  onClick={() => onStartEdit(expense)}
                >
                  <IconEdit size={14} />
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-compact"
                  aria-label={`Delete ${expense.description}`}
                  onClick={() => onDelete(expense.id)}
                >
                  <IconTrash size={14} />
                  Delete
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
