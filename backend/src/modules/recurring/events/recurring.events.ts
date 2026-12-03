import { TransactionType } from '@prisma/client';

export const RECURRING_EVENTS = {
  EXECUTED: 'recurring.executed',
  FAILED: 'recurring.failed',
} as const;

export interface RecurringExecutedEvent {
  recurringId: number;
  transactionId: number;
  userId: number;
  walletId: number;
  type: TransactionType;
  amount: string;
  nextRunDate: string;
  isActive: boolean;
}

export interface RecurringFailedEvent {
  recurringId: number;
  userId: number;
  walletId: number;
  type: TransactionType;
  amount: string;
  reason: string;
}
