import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ExpenseDraft } from '../lib/groups';
import {
  formatINR,
  getTodayISODate,
  paiseToInputString,
  parseRupeesToPaise,
  splitEqualPaise,
} from '../lib/money';
import type { Expense, Group } from '../types';
import { Dropdown } from './Dropdown';
import { IconAlert, IconClose } from './Icons';

interface ExpenseFormProps {
  group: Group;
  /** Provided when editing an existing expense. */
  editingExpense?: Expense | null;
  onSubmit: (draft: ExpenseDraft) => string | null;
  onCancel: () => void;
}

export function ExpenseForm({
  group,
  editingExpense = null,
  onSubmit,
  onCancel,
}: ExpenseFormProps) {
  const isEditing = Boolean(editingExpense);

  const [description, setDescription] = useState(editingExpense?.description ?? '');
  const [amountInput, setAmountInput] = useState(
    editingExpense ? paiseToInputString(editingExpense.amountPaise) : '',
  );
  const [paidById, setPaidById] = useState(
    editingExpense?.paidById ?? group.members[0]?.id ?? '',
  );
  const [date, setDate] = useState(editingExpense?.date ?? getTodayISODate());
  const [participantIds, setParticipantIds] = useState<string[]>(() => {
    if (editingExpense) return editingExpense.participantIds;
    return group.members.map((m) => m.id);
  });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    description?: string;
    amount?: string;
    paidBy?: string;
    participants?: string;
  }>({});

  const descRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    descRef.current?.focus();
  }, [editingExpense?.id]);

  // Keep selected payer & participants valid if members change while form is open.
  useEffect(() => {
    const validIds = new Set(group.members.map((m) => m.id));
    if (!validIds.has(paidById)) {
      setPaidById(group.members[0]?.id ?? '');
    }
    setParticipantIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [group.members, paidById]);

  const paidByOptions = useMemo(
    () => group.members.map((m) => ({ value: m.id, label: m.name })),
    [group.members],
  );

  const parsedPaise = useMemo(() => parseRupeesToPaise(amountInput), [amountInput]);

  const splitSummary = useMemo(() => {
    if (!parsedPaise || participantIds.length === 0) return null;
    const ordered = group.members.map((m) => m.id).filter((id) => participantIds.includes(id));
    const allocations = splitEqualPaise(parsedPaise, ordered);
    const min = allocations[allocations.length - 1]!.sharePaise;
    const max = allocations[0]!.sharePaise;
    const hasRemainder = min !== max;
    const extraCount = allocations.filter((a) => a.sharePaise === max).length;
    return { count: ordered.length, min, max, hasRemainder, extraCount };
  }, [group.members, parsedPaise, participantIds]);

  const toggleParticipant = (memberId: string) => {
    setParticipantIds((prev) => {
      if (prev.includes(memberId)) {
        return prev.filter((id) => id !== memberId);
      }
      return [...prev, memberId];
    });
    if (fieldErrors.participants) {
      setFieldErrors((prev) => ({ ...prev, participants: undefined }));
    }
    if (error) setError(null);
  };

  const selectAll = () => {
    setParticipantIds(group.members.map((m) => m.id));
    setFieldErrors((prev) => ({ ...prev, participants: undefined }));
  };

  const clearAll = () => {
    setParticipantIds([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextFieldErrors: typeof fieldErrors = {};

    const cleanDesc = description.trim();
    if (!cleanDesc) {
      nextFieldErrors.description = 'Add a short description.';
    }

    const paise = parseRupeesToPaise(amountInput);
    if (paise === null) {
      nextFieldErrors.amount = 'Enter a valid amount greater than ₹0 (up to 2 decimals).';
    }

    if (!paidById) {
      nextFieldErrors.paidBy = 'Choose who paid.';
    }

    if (participantIds.length === 0) {
      nextFieldErrors.participants = 'Select at least one person sharing this expense.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(null);
      return;
    }

    const submitErr = onSubmit({
      description: cleanDesc,
      amountPaise: paise!,
      paidById,
      date: date || getTodayISODate(),
      participantIds,
    });

    if (submitErr) {
      setError(submitErr);
    } else {
      setFieldErrors({});
      setError(null);
    }
  };

  const allSelected = participantIds.length === group.members.length && group.members.length > 0;

  return (
    <div className="expense-form-panel">
      <div className="expense-form-heading">
        <h3>{isEditing ? 'Edit expense' : 'Add expense'}</h3>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label="Close expense form"
          onClick={onCancel}
        >
          <IconClose size={16} />
        </button>
      </div>

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="exp-desc" className="field-label">
            What was it for?
          </label>
          <input
            ref={descRef}
            id="exp-desc"
            type="text"
            className="text-input"
            placeholder="e.g. Dinner at Sharma Ji, Wi-Fi bill"
            value={description}
            maxLength={80}
            enterKeyHint="next"
            aria-invalid={fieldErrors.description ? 'true' : undefined}
            onChange={(e) => {
              setDescription(e.target.value);
              if (fieldErrors.description) {
                setFieldErrors((prev) => ({ ...prev, description: undefined }));
              }
            }}
          />
          {fieldErrors.description && (
            <p className="field-error" role="alert">
              <IconAlert size={14} />
              <span>{fieldErrors.description}</span>
            </p>
          )}
        </div>

        <div className="form-row-2">
          <div className="field">
            <label htmlFor="exp-amount" className="field-label">
              Amount (₹)
            </label>
            <div className="amount-input-wrap">
              <span className="amount-prefix" aria-hidden="true">
                ₹
              </span>
              <input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint="next"
                className="text-input amount-input"
                placeholder="0.00"
                value={amountInput}
                aria-invalid={fieldErrors.amount ? 'true' : undefined}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (fieldErrors.amount) {
                    setFieldErrors((prev) => ({ ...prev, amount: undefined }));
                  }
                }}
              />
            </div>
            {fieldErrors.amount && (
              <p className="field-error" role="alert">
                <IconAlert size={14} />
                <span>{fieldErrors.amount}</span>
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="exp-date" className="field-label">
              Date
            </label>
            <input
              id="exp-date"
              type="date"
              className="text-input tabular"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="exp-paid-by" className="field-label">
            Paid by
          </label>
          <Dropdown
            id="exp-paid-by"
            ariaLabel="Paid by"
            options={paidByOptions}
            value={paidById}
            placeholder="Choose who paid"
            fullWidth
            invalid={Boolean(fieldErrors.paidBy)}
            onSelect={(val) => {
              setPaidById(val);
              if (fieldErrors.paidBy) {
                setFieldErrors((prev) => ({ ...prev, paidBy: undefined }));
              }
            }}
          />
          {fieldErrors.paidBy && (
            <p className="field-error" role="alert">
              <IconAlert size={14} />
              <span>{fieldErrors.paidBy}</span>
            </p>
          )}
        </div>

        <div className="field">
          <div className="field-label-row">
            <span className="field-label">
              Split equally between ({participantIds.length}/{group.members.length})
            </span>
            <button
              type="button"
              className="link-btn"
              onClick={allSelected ? clearAll : selectAll}
            >
              {allSelected ? 'Clear all' : 'Select everyone'}
            </button>
          </div>

          <div className="participant-grid" role="group" aria-label="People sharing this expense">
            {group.members.map((member) => {
              const checked = participantIds.includes(member.id);
              return (
                <label
                  key={member.id}
                  className="participant-check"
                  data-checked={checked}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleParticipant(member.id)}
                  />
                  <span className="participant-check-name">{member.name}</span>
                </label>
              );
            })}
          </div>

          {fieldErrors.participants && (
            <p className="field-error" role="alert">
              <IconAlert size={14} />
              <span>{fieldErrors.participants}</span>
            </p>
          )}

          {splitSummary && (
            <div className="split-preview tabular">
              <span>
                {splitSummary.hasRemainder ? (
                  <>
                    <strong>{formatINR(splitSummary.max)}</strong> ({splitSummary.extraCount}) &amp;{' '}
                    <strong>{formatINR(splitSummary.min)}</strong> ({splitSummary.count - splitSummary.extraCount})
                  </>
                ) : (
                  <>
                    <strong>{formatINR(splitSummary.min)}</strong> each
                  </>
                )}
              </span>
              <span>
                across {splitSummary.count} {splitSummary.count === 1 ? 'person' : 'people'}
              </span>
            </div>
          )}
        </div>

        {error && (
          <p className="field-error" role="alert">
            <IconAlert size={14} />
            <span>{error}</span>
          </p>
        )}

        <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            {isEditing ? 'Save changes' : 'Add expense'}
          </button>
        </div>
      </form>
    </div>
  );
}
