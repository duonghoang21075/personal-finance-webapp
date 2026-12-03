import type { AxiosResponse } from 'axios';
import type {
  AnalyticsSummary,
  AuthResponse,
  BudgetPeriod,
  BudgetProgress,
  CashflowResponse,
  CategoryBreakdownResponse,
  CategoryTreeNode,
  PaginatedResponse,
  RecurringFrequency,
  RecurringTransaction,
  Transaction,
  TransactionType,
  Transfer,
  User,
  Wallet,
  WalletType,
} from '../types';
import axiosClient from './axiosClient';

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    axiosClient.post<unknown, AuthResponse>('/auth/login', payload),
  register: (payload: { email: string; password: string; fullName: string }) =>
    axiosClient.post<unknown, User>('/auth/register', payload),
  logout: (refreshToken?: string) =>
    axiosClient.post<unknown, { loggedOut: boolean }>('/auth/logout', {
      refreshToken,
    }),
  getMe: () => axiosClient.get<unknown, User>('/users/me'),
};

export const walletsApi = {
  list: () => axiosClient.get<unknown, Wallet[]>('/wallets'),
  create: (payload: { name: string; type: WalletType; initialBalance: number }) =>
    axiosClient.post<unknown, Wallet>('/wallets', payload),
  update: (
    id: number,
    payload: { name?: string; type?: WalletType; isArchived?: boolean },
  ) => axiosClient.put<unknown, Wallet>(`/wallets/${id}`, payload),
  remove: (id: number) => axiosClient.delete<unknown, { id: number }>(`/wallets/${id}`),
};

export const categoriesApi = {
  list: (type?: TransactionType) =>
    axiosClient.get<unknown, CategoryTreeNode[]>('/categories', {
      params: type ? { type } : undefined,
    }),
};

export const transactionsApi = {
  list: (params: Record<string, string | number | undefined>) =>
    axiosClient.get<unknown, PaginatedResponse<Transaction>>('/transactions', {
      params,
    }),
  create: (payload: {
    walletId: number;
    categoryId: number;
    type: TransactionType;
    amount: number;
    note?: string;
    transactionDate?: string;
  }) => axiosClient.post<unknown, Transaction>('/transactions', payload),
  update: (
    id: number,
    payload: {
      walletId?: number;
      categoryId?: number;
      type?: TransactionType;
      amount?: number;
      note?: string;
      transactionDate?: string;
    },
  ) => axiosClient.put<unknown, Transaction>(`/transactions/${id}`, payload),
  remove: (id: number) =>
    axiosClient.delete<unknown, { id: number }>(`/transactions/${id}`),
  exportFile: (params: Record<string, string | number | undefined>) =>
    axiosClient.get<Blob, AxiosResponse<Blob>>('/transactions/export', {
      params,
      responseType: 'blob',
    }),
  importCsv: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return axiosClient.post<unknown, { importedCount: number }>(
      '/transactions/import',
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      },
    );
  },
};

export const transfersApi = {
  list: (params?: Record<string, string | number | undefined>) =>
    axiosClient.get<unknown, PaginatedResponse<Transfer>>('/transfers', {
      params,
    }),
  create: (
    payload: {
      fromWalletId: number;
      toWalletId: number;
      amount: number;
      fee?: number;
      note?: string;
    },
    idempotencyKey: string,
  ) =>
    axiosClient.post<unknown, Transfer>('/transfers', payload, {
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
    }),
};

export const budgetsApi = {
  list: () => axiosClient.get<unknown, BudgetProgress[]>('/budgets'),
  create: (payload: {
    categoryId: number;
    amount: number;
    period: BudgetPeriod;
    startDate: string;
    endDate: string;
  }) => axiosClient.post<unknown, BudgetProgress>('/budgets', payload),
  update: (
    id: number,
    payload: {
      amount?: number;
      period?: BudgetPeriod;
      startDate?: string;
      endDate?: string;
    },
  ) => axiosClient.put<unknown, BudgetProgress>(`/budgets/${id}`, payload),
  remove: (id: number) =>
    axiosClient.delete<unknown, { id: number }>(`/budgets/${id}`),
};

export const analyticsApi = {
  summary: (params?: { fromDate?: string; toDate?: string }) =>
    axiosClient.get<unknown, AnalyticsSummary>('/analytics/summary', { params }),
  byCategory: (params?: {
    type?: TransactionType;
    fromDate?: string;
    toDate?: string;
  }) =>
    axiosClient.get<unknown, CategoryBreakdownResponse>(
      '/analytics/by-category',
      { params },
    ),
  cashflow: (params?: {
    groupBy?: 'day' | 'month';
    fromDate?: string;
    toDate?: string;
  }) =>
    axiosClient.get<unknown, CashflowResponse>('/analytics/cashflow', {
      params,
    }),
};

export const recurringApi = {
  list: () =>
    axiosClient.get<unknown, RecurringTransaction[]>('/recurring-transactions'),
  create: (payload: {
    walletId: number;
    categoryId: number;
    type: TransactionType;
    amount: number;
    note?: string;
    frequency: RecurringFrequency;
    startDate: string;
    endDate?: string;
  }) =>
    axiosClient.post<unknown, RecurringTransaction>(
      '/recurring-transactions',
      payload,
    ),
  toggle: (id: number) =>
    axiosClient.patch<unknown, RecurringTransaction>(
      `/recurring-transactions/${id}/toggle`,
    ),
  remove: (id: number) =>
    axiosClient.delete<unknown, { id: number }>(`/recurring-transactions/${id}`),
  runNow: () =>
    axiosClient.post<
      unknown,
      { processed: number; succeeded: number; failed: number }
    >('/recurring-transactions/run-now'),
};
