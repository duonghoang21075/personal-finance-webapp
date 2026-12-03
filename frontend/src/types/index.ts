export type WalletType = 'CASH' | 'BANK' | 'E_WALLET' | 'CREDIT_CARD';
export type TransactionType = 'INCOME' | 'EXPENSE';
export type BudgetPeriod = 'WEEKLY' | 'MONTHLY';
export type RecurringFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface User {
  id: number;
  email: string;
  fullName: string;
  currency: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface Wallet {
  id: number;
  userId: number;
  name: string;
  type: WalletType;
  initialBalance: string;
  balance: string;
  isArchived: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryTreeNode {
  id: number;
  userId: number | null;
  parentId: number | null;
  name: string;
  type: TransactionType;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  children: CategoryTreeNode[];
}

export interface BudgetAlert {
  budgetId: number;
  categoryId: number;
  categoryName: string;
  budgetAmount: string;
  spentAmount: string;
  remainingAmount: string;
  percentage: number;
  isWarning: boolean;
  isExceeded: boolean;
  message: string;
}

export interface Transaction {
  id: number;
  userId: number;
  walletId: number;
  categoryId: number;
  type: TransactionType;
  amount: string;
  note: string | null;
  transactionDate: string;
  recurringId: number | null;
  createdAt: string;
  wallet: Wallet;
  category: {
    id: number;
    name: string;
    type: TransactionType;
    icon: string | null;
    color: string | null;
  };
  budgetAlert?: BudgetAlert;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface Transfer {
  id: number;
  userId: number;
  fromWalletId: number;
  toWalletId: number;
  amount: string;
  fee: string;
  note: string | null;
  transferDate: string;
  fromWallet: Wallet;
  toWallet: Wallet;
}

export interface BudgetProgress {
  id: number;
  userId: number;
  categoryId: number;
  amount: string;
  period: BudgetPeriod;
  startDate: string;
  endDate: string;
  category: {
    id: number;
    name: string;
    icon: string | null;
    color: string | null;
  };
  spentAmount: string;
  remainingAmount: string;
  percentage: number;
  isWarning: boolean;
  isExceeded: boolean;
}

export interface AnalyticsSummary {
  totalIncome: string;
  totalExpense: string;
  netBalance: string;
  totalWalletBalance: string;
}

export interface CategoryBreakdownItem {
  categoryId: number;
  categoryName: string;
  icon: string | null;
  color: string | null;
  amount: string;
  percentage: number;
  transactionCount: number;
}

export interface CategoryBreakdownResponse {
  type: TransactionType;
  totalAmount: string;
  items: CategoryBreakdownItem[];
}

export interface CashflowItem {
  period: string;
  income: string;
  expense: string;
  net: string;
}

export interface CashflowResponse {
  groupBy: 'day' | 'month';
  items: CashflowItem[];
}

export interface RecurringTransaction {
  id: number;
  userId: number;
  walletId: number;
  categoryId: number;
  type: TransactionType;
  amount: string;
  note: string | null;
  frequency: RecurringFrequency;
  startDate: string;
  endDate: string | null;
  nextRunDate: string;
  isActive: boolean;
  wallet: Wallet;
  category: {
    id: number;
    name: string;
    type: TransactionType;
    color: string | null;
  };
}
