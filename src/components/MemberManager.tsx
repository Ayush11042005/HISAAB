import React, { useEffect, useRef, useState } from 'react';
import { getMemberExpenseCount } from '../lib/groups';
import type { Group } from '../types';
import { IconAlert, IconEdit, IconLock, IconPlus, IconTrash } from './Icons';

interface MemberManagerProps {
  group: Group;
  onAddMember: (name: string) => string | null;
  onRenameMember: (memberId: string, name: string) => string | null;
  onRemoveMember: (memberId: string) => string | null;
  autoFocusInput?: boolean;
}

export function MemberManager({
  group,
  onAddMember,
  onRenameMember,
  onRemoveMember,
  autoFocusInput = false,
}: MemberManagerProps) {
  const [newName, setNewName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [removeExplainId, setRemoveExplainId] = useState<string | null>(null);

  const addInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusInput) {
      addInputRef.current?.focus();
    }
  }, [autoFocusInput]);

  useEffect(() => {
    if (editingId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingId]);

  // Reset inline edit/explain state when switching groups.
  useEffect(() => {
    setEditingId(null);
    setEditError(null);
    setAddError(null);
    setRemoveExplainId(null);
  }, [group.id]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onAddMember(newName);
    if (err) {
      setAddError(err);
      addInputRef.current?.focus();
    } else {
      setNewName('');
      setAddError(null);
      addInputRef.current?.focus();
    }
  };

  const handleRenameSubmit = (e: React.FormEvent, memberId: string) => {
    e.preventDefault();
    const err = onRenameMember(memberId, editValue);
    if (err) {
      setEditError(err);
      renameInputRef.current?.focus();
    } else {
      setEditingId(null);
      setEditError(null);
    }
  };

  const handleRemoveClick = (memberId: string, expenseCount: number) => {
    if (expenseCount > 0) {
      setRemoveExplainId((prev) => (prev === memberId ? null : memberId));
      return;
    }
    const err = onRemoveMember(memberId);
    if (err) {
      setRemoveExplainId(memberId);
    }
  };

  return (
    <div className="member-manager">
      <form className="member-add-form" onSubmit={handleAdd} noValidate>
        <label htmlFor="add-member-input" className="sr-only">
          Add person name
        </label>
        <input
          ref={addInputRef}
          id="add-member-input"
          type="text"
          className="text-input"
          placeholder="Add a person (e.g. Aarav)"
          value={newName}
          maxLength={36}
          aria-invalid={addError ? 'true' : undefined}
          onChange={(e) => {
            setNewName(e.target.value);
            if (addError) setAddError(null);
          }}
        />
        <button type="submit" className="btn btn-ink">
          <IconPlus size={15} />
          Add person
        </button>
      </form>

      {addError && (
        <p className="field-error" role="alert">
          <IconAlert size={14} />
          <span>{addError}</span>
        </p>
      )}

      {group.members.length === 0 ? (
        <p className="field-hint">
          Add at least two people to start splitting expenses together.
        </p>
      ) : (
        <ul className="member-list" aria-label="People in this group">
          {group.members.map((member) => {
            const expenseCount = getMemberExpenseCount(group, member.id);
            const isLocked = expenseCount > 0;
            const isEditing = editingId === member.id;
            const showLockNote = isLocked && removeExplainId === member.id;

            return (
              <li key={member.id} className="member-row">
                {isEditing ? (
                  <form
                    className="member-rename-form"
                    onSubmit={(e) => handleRenameSubmit(e, member.id)}
                    noValidate
                  >
                    <label htmlFor={`rename-${member.id}`} className="sr-only">
                      Rename {member.name}
                    </label>
                    <input
                      ref={renameInputRef}
                      id={`rename-${member.id}`}
                      type="text"
                      className="text-input"
                      value={editValue}
                      maxLength={36}
                      aria-invalid={editError ? 'true' : undefined}
                      onChange={(e) => {
                        setEditValue(e.target.value);
                        if (editError) setEditError(null);
                      }}
                    />
                    <div className="btn-group">
                      <button type="submit" className="btn btn-primary btn-compact">
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-compact"
                        onClick={() => {
                          setEditingId(null);
                          setEditError(null);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                    {editError && (
                      <p className="field-error" role="alert" style={{ width: '100%' }}>
                        <IconAlert size={14} />
                        <span>{editError}</span>
                      </p>
                    )}
                  </form>
                ) : (
                  <div className="member-row-main">
                    <div className="member-row-info">
                      <span className="member-initial" aria-hidden="true">
                        {member.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="member-name">{member.name}</div>
                        <div className="member-meta tabular">
                          {expenseCount === 0
                            ? 'No expenses yet'
                            : `In ${expenseCount} ${expenseCount === 1 ? 'expense' : 'expenses'}`}
                        </div>
                      </div>
                    </div>

                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn-ghost btn-compact"
                        aria-label={`Rename ${member.name}`}
                        onClick={() => {
                          setEditingId(member.id);
                          setEditValue(member.name);
                          setEditError(null);
                          setRemoveExplainId(null);
                        }}
                      >
                        <IconEdit size={14} />
                        Rename
                      </button>
                      <button
                        type="button"
                        className={`btn btn-compact ${isLocked ? 'btn-ghost' : 'btn-danger-ghost'}`}
                        aria-label={
                          isLocked
                            ? `Why ${member.name} cannot be removed`
                            : `Remove ${member.name}`
                        }
                        aria-expanded={isLocked ? showLockNote : undefined}
                        title={
                          isLocked
                            ? `${member.name} appears in ${expenseCount} ${expenseCount === 1 ? 'expense' : 'expenses'}`
                            : undefined
                        }
                        onClick={() => handleRemoveClick(member.id, expenseCount)}
                      >
                        {isLocked ? <IconLock size={13} /> : <IconTrash size={14} />}
                        {isLocked ? 'In use' : 'Remove'}
                      </button>
                    </div>
                  </div>
                )}

                {showLockNote && !isEditing && (
                  <div className="member-lock-note" role="status">
                    {member.name} can't be removed because they appear in{' '}
                    <strong>
                      {expenseCount} {expenseCount === 1 ? 'expense' : 'expenses'}
                    </strong>{' '}
                    (as payer or in the split). Edit or delete those expenses first.
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
