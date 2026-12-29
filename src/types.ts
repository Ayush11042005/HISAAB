/** Integer paise (1 rupee = 100 paise). Never floating-point rupees. */
export type Paise = number;

export interface Member {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  description: string;
  /** Positive integer paise. */
  amountPaise: Paise;
  /** Member ID of the person who paid. */
  paidById: string;
  /** ISO local date string YYYY-MM-DD. */
  date: string;
  /** Member IDs sharing this expense equally (unique, non-empty). */
  participantIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Group {
  id: string;
  name: string;
  members: Member[];
  expenses: Expense[];
  createdAt: number;
  updatedAt: number;
}

export interface AppState {
  groups: Group[];
  activeGroupId: string | null;
}

export interface MemberBalance {
  memberId: string;
  name: string;
  paidPaise: Paise;
  sharePaise: Paise;
  /** paidPaise - sharePaise. Positive = gets back, negative = owes. */
  netPaise: Paise;
}

export interface SettlementTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountPaise: Paise;
}

export interface SettlementResult {
  transfers: SettlementTransfer[];
  /** 'exact' when bitmask DP was used; 'simplified' when greedy fallback ran. */
  method: 'exact' | 'simplified';
  /** Number of zero-sum subgroups discovered (exact method only). */
  subgroupCount: number;
}

export interface ExpenseShareAllocation {
  memberId: string;
  sharePaise: Paise;
}

export interface DeletedExpenseSnapshot {
  groupId: string;
  expense: Expense;
  index: number;
}
