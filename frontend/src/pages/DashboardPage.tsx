import {
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi } from '../api/services';
import { useToast } from '../context/ToastContext';
import type {
  AnalyticsSummary,
  CashflowItem,
  CategoryBreakdownItem,
} from '../types';
import {
  extractErrorMessage,
  formatCurrency,
  getCurrentMonthRangeVN,
} from '../utils/format';

const FALLBACK_COLORS = [
  '#10B981',
  '#3B82F6',
  '#F97316',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#EAB308',
  '#6366F1',
];

export default function DashboardPage() {
  const defaultRange = getCurrentMonthRangeVN();
  const [fromDate, setFromDate] = useState(defaultRange.fromDate);
  const [toDate, setToDate] = useState(defaultRange.toDate);
  const [loading, setLoading] = useState(true);

  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [categories, setCategories] = useState<CategoryBreakdownItem[]>([]);
  const [cashflow, setCashflow] = useState<CashflowItem[]>([]);

  const { showToast } = useToast();

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, catRes, cfRes] = await Promise.all([
        analyticsApi.summary({ fromDate, toDate }),
        analyticsApi.byCategory({ type: 'EXPENSE', fromDate, toDate }),
        analyticsApi.cashflow({ groupBy: 'day', fromDate, toDate }),
      ]);
      setSummary(sumRes);
      setCategories(catRes.items);
      setCashflow(cfRes.items);
    } catch (err) {
      showToast('error', 'Không thể tải dữ liệu tổng quan', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, showToast]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const kpiCards = [
    {
      label: 'Tổng tài sản',
      value: summary?.totalWalletBalance ?? '0',
      icon: WalletIcon,
      accent: 'bg-slate-900 text-white',
      valueColor: 'text-slate-900',
    },
    {
      label: 'Tổng thu kỳ này',
      value: summary?.totalIncome ?? '0',
      icon: ArrowDownLeft,
      accent: 'bg-emerald-100 text-emerald-700',
      valueColor: 'text-emerald-600',
    },
    {
      label: 'Tổng chi kỳ này',
      value: summary?.totalExpense ?? '0',
      icon: ArrowUpRight,
      accent: 'bg-rose-100 text-rose-700',
      valueColor: 'text-rose-600',
    },
    {
      label: 'Số dư ròng',
      value: summary?.netBalance ?? '0',
      icon: Scale,
      accent: 'bg-blue-100 text-blue-700',
      valueColor:
        Number(summary?.netBalance ?? 0) >= 0
          ? 'text-emerald-600'
          : 'text-rose-600',
    },
  ];

  const pieData = categories.map((item, idx) => ({
    name: item.categoryName,
    value: Number(item.amount),
    percentage: item.percentage,
    color: item.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
  }));

  const barData = cashflow.map((item) => ({
    period: item.period.slice(5), // MM-DD
    Thu: Number(item.income),
    Chi: Number(item.expense),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tổng quan tài chính</h1>
          <p className="text-sm text-slate-500">
            Theo dõi dòng tiền và tỷ trọng chi tiêu theo thời gian thực
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-2xs outline-none focus:border-emerald-500"
          />
          <span className="text-xs font-medium text-slate-400">đến</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-2xs outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map(({ label, value, icon: Icon, accent, valueColor }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </span>
              <div className={`rounded-xl p-2 ${accent}`}>
                <Icon className="h-4.5 w-4.5" />
              </div>
            </div>
            <p className={`mt-3 text-2xl font-bold tabular-nums ${valueColor}`}>
              {loading ? '...' : formatCurrency(value)}
            </p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Expense by Category Donut Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            Tỷ trọng chi tiêu theo danh mục
          </h2>
          {pieData.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-sm text-slate-400">
              Chưa có dữ liệu chi tiêu trong khoảng thời gian này
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={95}
                    paddingAngle={3}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0))}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Daily Cashflow Bar Chart */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">
            Dòng tiền Thu / Chi theo ngày
          </h2>
          {barData.length === 0 ? (
            <div className="flex h-72 items-center justify-center text-sm text-slate-400">
              Chưa có giao dịch trong khoảng thời gian này
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0))}
                  />
                  <Legend />
                  <Bar dataKey="Thu" fill="#10B981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Chi" fill="#F43F5E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
