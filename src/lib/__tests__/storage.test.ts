import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  loadAppState,
  saveAppState,
  STORAGE_KEY,
  type StorageLike,
} from '../storage';

function makeMemoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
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

describe('versioned localStorage persistence', () => {
  it('handles empty storage gracefully', () => {
    const result = loadAppState(makeMemoryStorage());
    expect(result.status).toBe('empty');
    expect(result.state).toEqual({ groups: [], activeGroupId: null });
  });

  it('handles unavailable storage without crashing', () => {
    const loadResult = loadAppState(null);
    expect(loadResult.status).toBe('unavailable');
    expect(loadResult.warning).toBeTruthy();

    const saveResult = saveAppState({ groups: [], activeGroupId: null }, null);
    expect(saveResult.ok).toBe(false);
  });

  it('handles throwing storage (quota / security error) safely', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(loadAppState(broken).status).toBe('unavailable');
    expect(saveAppState({ groups: [], activeGroupId: null }, broken).ok).toBe(false);
  });

  it('recovers from invalid JSON and unsupported versions', () => {
    const badJson = makeMemoryStorage({ [STORAGE_KEY]: '{not valid json' });
    const res1 = loadAppState(badJson);
    expect(res1.status).toBe('recovered');
    expect(res1.state.groups).toEqual([]);

    const badVersion = makeMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ schemaVersion: 99, data: { groups: [] } }),
    });
    const res2 = loadAppState(badVersion);
    expect(res2.status).toBe('recovered');
    expect(res2.state.groups).toEqual([]);
  });

  it('drops corrupted entries while keeping valid data intact', () => {
    const payload = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      savedAt: Date.now(),
      data: {
        activeGroupId: 'missing',
        groups: [
          {
            id: 'g1',
            name: 'Goa',
            createdAt: 1,
            updatedAt: 1,
            members: [
              { id: 'm1', name: 'A' },
              { id: 'm2', name: 'B' },
              { id: 'm2', name: 'Duplicate ID' },
            ],
            expenses: [
              {
                id: 'e1',
                description: 'Valid',
                amountPaise: 50000,
                paidById: 'm1',
                date: '2026-12-29',
                participantIds: ['m1', 'm2'],
                createdAt: 1,
                updatedAt: 1,
              },
              {
                id: 'e2',
                description: 'Float amount should be dropped',
                amountPaise: 12.5,
                paidById: 'm1',
                date: '2026-12-29',
                participantIds: ['m1'],
                createdAt: 1,
                updatedAt: 1,
              },
              {
                id: 'e3',
                description: 'Unknown payer',
                amountPaise: 1000,
                paidById: 'ghost',
                date: '2026-12-29',
                participantIds: ['m1'],
                createdAt: 1,
                updatedAt: 1,
              },
            ],
          },
        ],
      },
    };

    const storage = makeMemoryStorage({ [STORAGE_KEY]: JSON.stringify(payload) });
    const loaded = loadAppState(storage);
    expect(loaded.status).toBe('recovered');
    expect(loaded.state.activeGroupId).toBe('g1');
    expect(loaded.state.groups[0]!.members).toHaveLength(2);
    expect(loaded.state.groups[0]!.expenses).toHaveLength(1);
    expect(loaded.state.groups[0]!.expenses[0]!.id).toBe('e1');
  });
});
