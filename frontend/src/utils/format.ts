import type {
  CategoryTreeNode,
  RecurringFrequency,
  WalletType,
} from '../types';

export function formatCurrency(value: string | number): string {
  const num = typeof value === 'string' ? Number(value) : value;
  if (Number.isNaN(num)) return '0 ₫';
  return `${new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: 2,
  }).format(num)} ₫`;
}

export function formatDateVN(isoDate: string): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function getTodayVN(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date());
}

export function getCurrentMonthRangeVN(): { fromDate: string; toDate: string } {
  const today = getTodayVN(); // YYYY-MM-DD
  const [yearStr, monthStr] = today.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    fromDate: `${yearStr}-${monthStr}-01`,
    toDate: `${yearStr}-${monthStr}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function flattenCategories(
  nodes: CategoryTreeNode[],
  prefix = '',
): Array<{ id: number; label: string; type: CategoryTreeNode['type']; isRoot: boolean }> {
  const result: Array<{
    id: number;
    label: string;
    type: CategoryTreeNode['type'];
    isRoot: boolean;
  }> = [];

  for (const node of nodes) {
    result.push({
      id: node.id,
      label: prefix ? `${prefix} › ${node.name}` : node.name,
      type: node.type,
      isRoot: !prefix,
    });
    if (node.children && node.children.length > 0) {
      result.push(...flattenCategories(node.children, node.name));
    }
  }

  return result;
}

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  CASH: 'Tiền mặt',
  BANK: 'Ngân hàng',
  E_WALLET: 'Ví điện tử',
  CREDIT_CARD: 'Thẻ tín dụng',
};

export const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  DAILY: 'Hằng ngày',
  WEEKLY: 'Hằng tuần',
  MONTHLY: 'Hằng tháng',
  YEARLY: 'Hằng năm',
};

export function extractErrorMessage(err: unknown, fallback = 'Đã xảy ra lỗi'): string {
  if (typeof err === 'object' && err !== null) {
    const maybe = err as {
      response?: { data?: { message?: string } };
      message?: string;
    };
    if (maybe.response?.data?.message) {
      return maybe.response.data.message;
    }
    if (maybe.message) {
      return maybe.message;
    }
  }
  return fallback;
}
