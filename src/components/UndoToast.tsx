import { useEffect } from 'react';
import { formatINR } from '../lib/money';
import type { DeletedExpenseSnapshot } from '../types';
import { IconClose, IconUndo } from './Icons';

interface UndoToastProps {
  deleted: DeletedExpenseSnapshot;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoToast({ deleted, onUndo, onDismiss }: UndoToastProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, 9000);
    return () => window.clearTimeout(timer);
  }, [deleted.expense.id, onDismiss]);

  return (
    <div className="toast-layer" role="status" aria-live="polite">
      <div className="undo-toast">
        <span className="undo-toast-text">
          Deleted <strong>{deleted.expense.description}</strong>{' '}
          <span className="tabular">({formatINR(deleted.expense.amountPaise)})</span>
        </span>
        <div className="undo-toast-actions">
          <button type="button" className="btn btn-undo btn-compact" onClick={onUndo}>
            <IconUndo size={14} />
            Undo
          </button>
          <button
            type="button"
            className="btn btn-dismiss"
            aria-label="Dismiss notification"
            onClick={onDismiss}
          >
            <IconClose size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
