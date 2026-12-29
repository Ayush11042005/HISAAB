import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BalancesPanel } from './components/BalancesPanel';
import { Dropdown, DropdownProvider, type DropdownOption } from './components/Dropdown';
import { ExpenseForm } from './components/ExpenseForm';
import { ExpenseList } from './components/ExpenseList';
import { DeleteGroupModal, GroupNameModal } from './components/GroupModal';
import {
  IconAlert,
  IconClose,
  IconLedger,
  IconMore,
  IconPlus,
  IconUsers,
} from './components/Icons';
import { MemberManager } from './components/MemberManager';
import { SettlementSlips } from './components/SettlementSlips';
import { UndoToast } from './components/UndoToast';
import {
  addExpenseToGroup,
  addMemberToGroup,
  createGroup,
  deleteExpenseFromGroup,
  getTotalSpentPaise,
  removeMemberFromGroup,
  renameMemberInGroup,
  restoreExpenseInGroup,
  updateExpenseInGroup,
  validateGroupName,
  type ExpenseDraft,
} from './lib/groups';
import { formatINR } from './lib/money';
import { computeMemberBalances, computeSettlements } from './lib/settlement';
import { loadAppState, saveAppState } from './lib/storage';
import type { AppState, DeletedExpenseSnapshot, Expense, Group } from './types';

const STARTER_GROUP_NAMES = ['Room 304', 'Goa Trip', 'Flat Groceries', 'Weekend Dinner'];

function AppContent() {
  const initialLoad = useMemo(() => loadAppState(), []);
  const [state, setState] = useState<AppState>(initialLoad.state);
  const [storageNotice, setStorageNotice] = useState<string | null>(initialLoad.warning ?? null);

  // Active UI drawers/modals
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [expenseFormMode, setExpenseFormMode] = useState<'closed' | 'add' | 'edit'>('closed');
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [modal, setModal] = useState<null | 'create-group' | 'rename-group' | 'delete-group'>(null);
  const [lastDeleted, setLastDeleted] = useState<DeletedExpenseSnapshot | null>(null);

  // First-run inline group creator
  const [onboardingName, setOnboardingName] = useState('');
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const onboardingInputRef = useRef<HTMLInputElement>(null);

  const activeGroup = useMemo<Group | null>(() => {
    if (state.groups.length === 0) return null;
    return state.groups.find((g) => g.id === state.activeGroupId) ?? state.groups[0]!;
  }, [state]);

  // Persist every state change to versioned localStorage.
  useEffect(() => {
    const result = saveAppState(state);
    if (!result.ok && result.error) {
      setStorageNotice((prev) => prev ?? result.error!);
    }
  }, [state]);

  // Keep people manager open by default when a brand-new group has fewer than 2 members.
  useEffect(() => {
    if (!activeGroup) return;
    if (activeGroup.members.length < 2 && activeGroup.expenses.length === 0) {
      setPeopleOpen(true);
    }
  }, [activeGroup?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateActiveGroup = useCallback((updater: (group: Group) => Group) => {
    setState((prev) => {
      const targetId = prev.activeGroupId ?? prev.groups[0]?.id;
      if (!targetId) return prev;
      return {
        ...prev,
        groups: prev.groups.map((g) => (g.id === targetId ? updater(g) : g)),
      };
    });
  }, []);

  const balances = useMemo(() => {
    if (!activeGroup) return [];
    return computeMemberBalances(activeGroup.members, activeGroup.expenses);
  }, [activeGroup]);

  const settlement = useMemo(() => computeSettlements(balances), [balances]);

  const totalSpentPaise = useMemo(() => {
    if (!activeGroup) return 0;
    return getTotalSpentPaise(activeGroup.expenses);
  }, [activeGroup]);

  const editingExpense = useMemo<Expense | null>(() => {
    if (!activeGroup || expenseFormMode !== 'edit' || !editingExpenseId) return null;
    return activeGroup.expenses.find((e) => e.id === editingExpenseId) ?? null;
  }, [activeGroup, expenseFormMode, editingExpenseId]);

  const groupDropdownOptions = useMemo<DropdownOption[]>(
    () =>
      state.groups.map((g) => ({
        value: g.id,
        label: g.name,
        meta: `${g.members.length} ${g.members.length === 1 ? 'person' : 'people'} · ${g.expenses.length} ${g.expenses.length === 1 ? 'expense' : 'expenses'}`,
      })),
    [state.groups],
  );

  const groupMenuOptions = useMemo<DropdownOption[]>(
    () => [
      { value: 'new', label: 'New group' },
      { value: 'rename', label: 'Rename group' },
      { value: 'delete', label: 'Delete group', danger: true, dividerBefore: true },
    ],
    [],
  );

  // Handlers
  const handleCreateGroup = (rawName: string): string | null => {
    const res = createGroup(rawName, state.groups);
    if (!res.ok || !res.value) return res.error ?? 'Could not create group.';
    const newGroup = res.value;
    setState((prev) => ({
      groups: [...prev.groups, newGroup],
      activeGroupId: newGroup.id,
    }));
    setExpenseFormMode('closed');
    setEditingExpenseId(null);
    setPeopleOpen(true);
    return null;
  };

  const handleOnboardingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = handleCreateGroup(onboardingName);
    if (err) {
      setOnboardingError(err);
      onboardingInputRef.current?.focus();
    } else {
      setOnboardingName('');
      setOnboardingError(null);
    }
  };

  const handleRenameGroup = (rawName: string): string | null => {
    if (!activeGroup) return 'No active group.';
    const check = validateGroupName(rawName, state.groups, activeGroup.id);
    if (!check.ok || !check.value) return check.error ?? 'Invalid group name.';
    const nextName = check.value;
    updateActiveGroup((g) => ({ ...g, name: nextName, updatedAt: Date.now() }));
    return null;
  };

  const handleDeleteGroup = () => {
    if (!activeGroup) return;
    const deletedId = activeGroup.id;
    setState((prev) => {
      const remaining = prev.groups.filter((g) => g.id !== deletedId);
      return {
        groups: remaining,
        activeGroupId: remaining[0]?.id ?? null,
      };
    });
    if (lastDeleted?.groupId === deletedId) {
      setLastDeleted(null);
    }
    setExpenseFormMode('closed');
    setEditingExpenseId(null);
  };

  const handleSelectGroup = (groupId: string) => {
    setState((prev) => ({ ...prev, activeGroupId: groupId }));
    setExpenseFormMode('closed');
    setEditingExpenseId(null);
  };

  const handleAddMember = (rawName: string): string | null => {
    if (!activeGroup) return 'Create a group first.';
    const res = addMemberToGroup(activeGroup, rawName);
    if (!res.ok || !res.value) return res.error ?? 'Could not add person.';
    const nextGroup = res.value.group;
    updateActiveGroup(() => nextGroup);
    return null;
  };

  const handleRenameMember = (memberId: string, rawName: string): string | null => {
    if (!activeGroup) return 'No active group.';
    const res = renameMemberInGroup(activeGroup, memberId, rawName);
    if (!res.ok || !res.value) return res.error ?? 'Could not rename person.';
    const nextGroup = res.value;
    updateActiveGroup(() => nextGroup);
    return null;
  };

  const handleRemoveMember = (memberId: string): string | null => {
    if (!activeGroup) return 'No active group.';
    const res = removeMemberFromGroup(activeGroup, memberId);
    if (!res.ok || !res.value) return res.error ?? 'Could not remove person.';
    const nextGroup = res.value;
    updateActiveGroup(() => nextGroup);

    // Prevent Undo from restoring an expense referencing a removed member.
    if (
      lastDeleted &&
      lastDeleted.groupId === activeGroup.id &&
      (lastDeleted.expense.paidById === memberId ||
        lastDeleted.expense.participantIds.includes(memberId))
    ) {
      setLastDeleted(null);
    }
    return null;
  };

  const handleAddOrUpdateExpense = (draft: ExpenseDraft): string | null => {
    if (!activeGroup) return 'No active group.';
    if (expenseFormMode === 'edit' && editingExpenseId) {
      const res = updateExpenseInGroup(activeGroup, editingExpenseId, draft);
      if (!res.ok || !res.value) return res.error ?? 'Could not update expense.';
      updateActiveGroup(() => res.value!);
    } else {
      const res = addExpenseToGroup(activeGroup, draft);
      if (!res.ok || !res.value) return res.error ?? 'Could not add expense.';
      updateActiveGroup(() => res.value!.group);
    }
    setExpenseFormMode('closed');
    setEditingExpenseId(null);
    return null;
  };

  const handleDeleteExpense = (expenseId: string) => {
    if (!activeGroup) return;
    const res = deleteExpenseFromGroup(activeGroup, expenseId);
    if (!res.deleted) return;
    updateActiveGroup(() => res.group);
    setLastDeleted({
      groupId: activeGroup.id,
      expense: res.deleted,
      index: res.index,
    });
    if (editingExpenseId === expenseId) {
      setExpenseFormMode('closed');
      setEditingExpenseId(null);
    }
  };

  const handleUndoDelete = useCallback(() => {
    if (!lastDeleted) return;
    const snapshot = lastDeleted;
    setState((prev) => ({
      ...prev,
      activeGroupId: snapshot.groupId,
      groups: prev.groups.map((g) =>
        g.id === snapshot.groupId
          ? restoreExpenseInGroup(g, snapshot.expense, snapshot.index)
          : g,
      ),
    }));
    setLastDeleted(null);
  }, [lastDeleted]);

  const dismissUndo = useCallback(() => {
    setLastDeleted(null);
  }, []);

  const canAddExpense = Boolean(activeGroup && activeGroup.members.length > 0);

  return (
    <div className="app-shell">
      <div className="binding-ribbon" aria-hidden="true" />

      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand-row">
            <div className="brand">
              <div className="brand-mark" aria-hidden="true">
                <IconLedger size={18} />
              </div>
              <div className="brand-copy">
                <span className="brand-name">HISAAB</span>
                <span className="brand-tagline">Split expenses with your squad</span>
              </div>
            </div>
          </div>

          <div className="masthead-controls">
            {state.groups.length > 0 && activeGroup && (
              <>
                <Dropdown
                  id="group-switcher"
                  ariaLabel="Switch group"
                  options={groupDropdownOptions}
                  value={activeGroup.id}
                  onSelect={handleSelectGroup}
                  wrapperClassName="dropdown-group-picker"
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => setModal('create-group')}
                >
                  <IconPlus size={14} />
                  New group
                </button>
                <Dropdown
                  id="group-actions-menu"
                  mode="menu"
                  align="end"
                  ariaLabel="Group options"
                  options={groupMenuOptions}
                  triggerClassName="btn-icon"
                  triggerContent={<IconMore size={16} />}
                  onSelect={(action) => {
                    if (action === 'new') setModal('create-group');
                    else if (action === 'rename') setModal('rename-group');
                    else if (action === 'delete') setModal('delete-group');
                  }}
                />
              </>
            )}
          </div>
        </div>
      </header>

      <main className="main-container">
        {storageNotice && (
          <div className="notice" role="status">
            <div className="notice-body">
              <IconAlert size={16} className="notice-icon" />
              <span>{storageNotice}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Dismiss storage notice"
              onClick={() => setStorageNotice(null)}
            >
              <IconClose size={15} />
            </button>
          </div>
        )}

        {!activeGroup ? (
          <section className="onboarding-sheet" aria-labelledby="onboarding-title">
            <div className="onboarding-head">
              <span className="sheet-kicker">Bahi-khata ledger</span>
              <h1 id="onboarding-title">Open your first group ledger</h1>
              <p>
                Track shared expenses for a hostel room, weekend trip, or group order. Everything
                saves right in this browser in exact paise.
              </p>
            </div>

            <form className="form-stack" onSubmit={handleOnboardingSubmit} noValidate>
              <div className="field">
                <label htmlFor="first-group-name" className="field-label">
                  Group name
                </label>
                <input
                  ref={onboardingInputRef}
                  id="first-group-name"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Room 304, Kasol Trip"
                  value={onboardingName}
                  maxLength={48}
                  aria-invalid={onboardingError ? 'true' : undefined}
                  onChange={(e) => {
                    setOnboardingName(e.target.value);
                    if (onboardingError) setOnboardingError(null);
                  }}
                />
                {onboardingError && (
                  <p className="field-error" role="alert">
                    <IconAlert size={14} />
                    <span>{onboardingError}</span>
                  </p>
                )}
              </div>

              <div className="starter-row">
                <span className="starter-label">Try:</span>
                {STARTER_GROUP_NAMES.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    className="starter-chip"
                    onClick={() => {
                      setOnboardingName(idea);
                      setOnboardingError(null);
                      onboardingInputRef.current?.focus();
                    }}
                  >
                    {idea}
                  </button>
                ))}
              </div>

              <div>
                <button type="submit" className="btn btn-primary">
                  <IconPlus size={15} />
                  Create ledger
                </button>
              </div>
            </form>
          </section>
        ) : (
          <>
            {/* Group overview & squad bar */}
            <section className="group-overview" aria-label={`${activeGroup.name} summary`}>
              <div className="group-overview-top">
                <div className="group-title-block">
                  <span className="sheet-kicker">Active ledger</span>
                  <h1 className="group-heading">{activeGroup.name}</h1>
                </div>
                <div className="btn-group">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-expanded={peopleOpen}
                    onClick={() => setPeopleOpen((o) => !o)}
                  >
                    <IconUsers size={15} />
                    {peopleOpen ? 'Hide people' : 'Manage people'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!canAddExpense}
                    onClick={() => {
                      setEditingExpenseId(null);
                      setExpenseFormMode('add');
                    }}
                  >
                    <IconPlus size={15} />
                    Add expense
                  </button>
                </div>
              </div>

              <div className="group-stats tabular">
                <div className="stat-item">
                  <span className="stat-label">Total spent</span>
                  <span className="stat-value">{formatINR(totalSpentPaise)}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">Expenses</span>
                  <span className="stat-value">{activeGroup.expenses.length}</span>
                </div>
                <div className="stat-item">
                  <span className="stat-label">Transfers</span>
                  <span className="stat-value">{settlement.transfers.length}</span>
                </div>
              </div>

              {!peopleOpen && (
                <div className="squad-preview">
                  <div className="member-tags" aria-label="Squad members">
                    {activeGroup.members.length === 0 ? (
                      <span className="member-tag-empty">No people added yet</span>
                    ) : (
                      activeGroup.members.map((m) => (
                        <span key={m.id} className="member-tag">
                          {m.name}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}

              {peopleOpen && (
                <MemberManager
                  group={activeGroup}
                  onAddMember={handleAddMember}
                  onRenameMember={handleRenameMember}
                  onRemoveMember={handleRemoveMember}
                  autoFocusInput={activeGroup.members.length === 0}
                />
              )}
            </section>

            {/* Two-column desktop ledger: Expenses | Balances & Settlement */}
            <div className="ledger-grid">
              <div className="ledger-col-main">
                <section className="sheet sheet-accent" aria-labelledby="expenses-heading">
                  <div className="sheet-header">
                    <div className="sheet-title-wrap">
                      <span className="sheet-kicker">Ledger entries</span>
                      <h2 id="expenses-heading" className="sheet-title">
                        Expenses
                      </h2>
                    </div>
                    {activeGroup.expenses.length > 0 && (
                      <span className="method-badge tabular">
                        {activeGroup.expenses.length}{' '}
                        {activeGroup.expenses.length === 1 ? 'entry' : 'entries'}
                      </span>
                    )}
                  </div>

                  {expenseFormMode !== 'closed' && canAddExpense && (
                    <ExpenseForm
                      key={editingExpense ? editingExpense.id : 'new-expense'}
                      group={activeGroup}
                      editingExpense={editingExpense}
                      onSubmit={handleAddOrUpdateExpense}
                      onCancel={() => {
                        setExpenseFormMode('closed');
                        setEditingExpenseId(null);
                      }}
                    />
                  )}

                  <ExpenseList
                    group={activeGroup}
                    editingExpenseId={editingExpenseId}
                    onStartAdd={() => {
                      setEditingExpenseId(null);
                      setExpenseFormMode('add');
                    }}
                    onStartEdit={(expense) => {
                      setEditingExpenseId(expense.id);
                      setExpenseFormMode('edit');
                    }}
                    onDelete={handleDeleteExpense}
                    onOpenPeople={() => setPeopleOpen(true)}
                  />
                </section>
              </div>

              <aside className="ledger-col-side" aria-label="Balances and settlement">
                <BalancesPanel balances={balances} />
                <SettlementSlips
                  groupName={activeGroup.name}
                  members={activeGroup.members}
                  settlement={settlement}
                  hasExpenses={activeGroup.expenses.length > 0}
                />
              </aside>
            </div>
          </>
        )}
      </main>

      <footer className="app-footer">
        <span>HISAAB — Stored locally on this device in exact paise.</span>
        <span>No account, no backend.</span>
      </footer>

      {modal === 'create-group' && (
        <GroupNameModal
          mode="create"
          onSubmit={handleCreateGroup}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'rename-group' && activeGroup && (
        <GroupNameModal
          mode="rename"
          initialName={activeGroup.name}
          onSubmit={handleRenameGroup}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'delete-group' && activeGroup && (
        <DeleteGroupModal
          groupName={activeGroup.name}
          expenseCount={activeGroup.expenses.length}
          onConfirm={handleDeleteGroup}
          onClose={() => setModal(null)}
        />
      )}

      {lastDeleted && (
        <UndoToast
          deleted={lastDeleted}
          onUndo={handleUndoDelete}
          onDismiss={dismissUndo}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <DropdownProvider>
      <AppContent />
    </DropdownProvider>
  );
}
