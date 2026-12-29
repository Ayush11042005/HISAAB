import type { AppState, Expense, Group, Member } from '../types';

export const STORAGE_KEY = 'hisaab_ledger';
export const CURRENT_SCHEMA_VERSION = 1;

export interface PersistedPayloadV1 {
  schemaVersion: 1;
  savedAt: number;
  data: AppState;
}

export interface StorageLoadResult {
  state: AppState;
  status: 'empty' | 'ok' | 'recovered' | 'unavailable';
  warning?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const EMPTY_APP_STATE: AppState = {
  groups: [],
  activeGroupId: null,
};

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    // Probe access in case browser blocks storage (e.g., strict private mode).
    const probeKey = '__hisaab_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeMember(raw: unknown, seenIds: Set<string>): Member | null {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name || seenIds.has(id)) return null;
  seenIds.add(id);
  return { id, name };
}

function sanitizeExpense(
  raw: unknown,
  validMemberIds: Set<string>,
  seenExpenseIds: Set<string>,
): Expense | null {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  const amountPaise = raw.amountPaise;
  const paidById = typeof raw.paidById === 'string' ? raw.paidById : '';
  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ? raw.date
    : '';

  if (!id || seenExpenseIds.has(id)) return null;
  if (!description) return null;
  if (typeof amountPaise !== 'number' || !Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    return null;
  }
  if (!validMemberIds.has(paidById)) return null;
  if (!date) return null;
  if (!Array.isArray(raw.participantIds)) return null;

  const uniqueParticipants: string[] = [];
  const pSet = new Set<string>();
  for (const pid of raw.participantIds) {
    if (typeof pid === 'string' && validMemberIds.has(pid) && !pSet.has(pid)) {
      pSet.add(pid);
      uniqueParticipants.push(pid);
    }
  }
  if (uniqueParticipants.length === 0) return null;

  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  seenExpenseIds.add(id);
  return {
    id,
    description,
    amountPaise,
    paidById,
    date,
    participantIds: uniqueParticipants,
    createdAt,
    updatedAt,
  };
}

function sanitizeGroup(raw: unknown, seenGroupIds: Set<string>): { group: Group | null; droppedItems: number } {
  if (!isPlainObject(raw)) return { group: null, droppedItems: 1 };
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !name || seenGroupIds.has(id)) return { group: null, droppedItems: 1 };
  if (!Array.isArray(raw.members) || !Array.isArray(raw.expenses)) {
    return { group: null, droppedItems: 1 };
  }

  let droppedItems = 0;
  const seenMemberIds = new Set<string>();
  const members: Member[] = [];
  for (const rawMember of raw.members) {
    const member = sanitizeMember(rawMember, seenMemberIds);
    if (member) {
      members.push(member);
    } else {
      droppedItems++;
    }
  }

  const seenExpenseIds = new Set<string>();
  const expenses: Expense[] = [];
  for (const rawExpense of raw.expenses) {
    const expense = sanitizeExpense(rawExpense, seenMemberIds, seenExpenseIds);
    if (expense) {
      expenses.push(expense);
    } else {
      droppedItems++;
    }
  }

  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;

  seenGroupIds.add(id);
  return {
    group: {
      id,
      name,
      members,
      expenses,
      createdAt,
      updatedAt,
    },
    droppedItems,
  };
}

function sanitizeAppState(rawData: unknown): { state: AppState; droppedItems: number } | null {
  if (!isPlainObject(rawData) || !Array.isArray(rawData.groups)) return null;

  let droppedItems = 0;
  const seenGroupIds = new Set<string>();
  const groups: Group[] = [];

  for (const rawGroup of rawData.groups) {
    const result = sanitizeGroup(rawGroup, seenGroupIds);
    droppedItems += result.droppedItems;
    if (result.group) {
      groups.push(result.group);
    }
  }

  let activeGroupId: string | null = null;
  if (
    typeof rawData.activeGroupId === 'string' &&
    groups.some((g) => g.id === rawData.activeGroupId)
  ) {
    activeGroupId = rawData.activeGroupId;
  } else if (groups.length > 0) {
    activeGroupId = groups[0]!.id;
  }

  return {
    state: { groups, activeGroupId },
    droppedItems,
  };
}

/**
 * Migration entrypoint for future schema versions.
 * When bumping CURRENT_SCHEMA_VERSION, migrate older payloads step-by-step here.
 */
function migratePayload(parsed: Record<string, unknown>): { data: unknown; migrated: boolean } | null {
  const version = parsed.schemaVersion;
  if (version === CURRENT_SCHEMA_VERSION && 'data' in parsed) {
    return { data: parsed.data, migrated: false };
  }
  // Future migrations go here: e.g. if (version === 0) ...
  return null;
}

export function loadAppState(storageOverride?: StorageLike | null): StorageLoadResult {
  const storage = storageOverride === undefined ? getDefaultStorage() : storageOverride;
  if (!storage) {
    return {
      state: EMPTY_APP_STATE,
      status: 'unavailable',
      warning: 'Browser storage is unavailable. Your ledger works in this tab, but changes will not persist after refresh.',
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return {
      state: EMPTY_APP_STATE,
      status: 'unavailable',
      warning: 'Could not read browser storage. Changes will stay in memory for this session.',
    };
  }

  if (raw === null || raw.trim() === '') {
    return {
      state: EMPTY_APP_STATE,
      status: 'empty',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      state: EMPTY_APP_STATE,
      status: 'recovered',
      warning: 'Saved ledger data was unreadable and has been reset safely so the app can run.',
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      state: EMPTY_APP_STATE,
      status: 'recovered',
      warning: 'Saved ledger data had an unexpected format and was reset safely.',
    };
  }

  const migrated = migratePayload(parsed);
  if (!migrated) {
    return {
      state: EMPTY_APP_STATE,
      status: 'recovered',
      warning: 'Saved ledger data used an unsupported version and was reset safely.',
    };
  }

  const sanitized = sanitizeAppState(migrated.data);
  if (!sanitized) {
    return {
      state: EMPTY_APP_STATE,
      status: 'recovered',
      warning: 'Saved ledger data was corrupted and was reset safely.',
    };
  }

  if (sanitized.droppedItems > 0) {
    return {
      state: sanitized.state,
      status: 'recovered',
      warning: `Recovered your ledger after skipping ${sanitized.droppedItems} invalid ${sanitized.droppedItems === 1 ? 'entry' : 'entries'}.`,
    };
  }

  return {
    state: sanitized.state,
    status: 'ok',
  };
}

export interface StorageSaveResult {
  ok: boolean;
  error?: string;
}

export function saveAppState(
  state: AppState,
  storageOverride?: StorageLike | null,
): StorageSaveResult {
  const storage = storageOverride === undefined ? getDefaultStorage() : storageOverride;
  if (!storage) {
    return { ok: false, error: 'Browser storage is unavailable.' };
  }

  const payload: PersistedPayloadV1 = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAt: Date.now(),
    data: state,
  };

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not save changes to browser storage. Storage may be full or blocked.',
    };
  }
}
