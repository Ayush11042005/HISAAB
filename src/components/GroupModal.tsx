import React, { useEffect, useRef, useState } from 'react';
import { IconAlert, IconClose } from './Icons';

interface GroupNameModalProps {
  mode: 'create' | 'rename';
  initialName?: string;
  onSubmit: (name: string) => string | null;
  onClose: () => void;
}

const STARTER_NAMES = ['Room 304', 'Goa Trip', 'Flat Groceries', 'Weekend Chai'];

export function GroupNameModal({
  mode,
  initialName = '',
  onSubmit,
  onClose,
}: GroupNameModalProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    if (mode === 'rename') {
      inputRef.current?.select();
    }
  }, [mode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onSubmit(name);
    if (err) {
      setError(err);
      inputRef.current?.focus();
    } else {
      onClose();
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-modal-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="group-modal-title">
            {mode === 'create' ? 'New group ledger' : 'Rename group'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <IconClose />
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="group-modal-input" className="field-label">
              Group name
            </label>
            <input
              ref={inputRef}
              id="group-modal-input"
              type="text"
              className="text-input"
              placeholder="e.g. Room 304, Kasol Trip"
              value={name}
              maxLength={48}
              aria-invalid={error ? 'true' : undefined}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
            />
            {error && (
              <p className="field-error" role="alert">
                <IconAlert size={14} />
                <span>{error}</span>
              </p>
            )}
          </div>

          {mode === 'create' && (
            <div className="starter-row">
              <span className="starter-label">Ideas:</span>
              {STARTER_NAMES.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  className="starter-chip"
                  onClick={() => {
                    setName(idea);
                    setError(null);
                    inputRef.current?.focus();
                  }}
                >
                  {idea}
                </button>
              ))}
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {mode === 'create' ? 'Create group' : 'Save name'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteGroupModalProps {
  groupName: string;
  expenseCount: number;
  onConfirm: () => void;
  onClose: () => void;
}

export function DeleteGroupModal({
  groupName,
  expenseCount,
  onConfirm,
  onClose,
}: DeleteGroupModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-group-title"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-danger">
        <div className="modal-header">
          <h2 id="delete-group-title">Delete "{groupName}"?</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <IconClose />
          </button>
        </div>

        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-secondary)' }}>
          This permanently removes the group, its members, and{' '}
          {expenseCount === 0
            ? 'any saved notes'
            : `${expenseCount} recorded ${expenseCount === 1 ? 'expense' : 'expenses'}`}{' '}
          from this browser.
        </p>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Keep group
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            Delete group
          </button>
        </div>
      </div>
    </div>
  );
}
