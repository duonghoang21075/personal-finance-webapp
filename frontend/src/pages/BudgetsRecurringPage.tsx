import {
  Play,
  Plus,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  budgetsApi,
  categoriesApi,
  recurringApi,
  walletsApi,
} from '../api/services';
import { useToast } from '../context/ToastContext';
import type {
  BudgetPeriod,
  BudgetProgress,
  CategoryTreeNode,
  RecurringFrequency,
  RecurringTransaction,
  TransactionType,
  Wallet,
} from '../types';
import {
  extractErrorMessage,
  flattenCategories,
  formatCurrency,
  formatDateVN,
  FREQUENCY_LABELS,
  getCurrentMonthRangeVN,
  getTodayVN,
} from '../utils/format';

export default function BudgetsRecurringPage() {
  const [budgets, setBudgets] = useState<BudgetProgress[]>([]);
  const [recurringList, setRecurringList] = useState<RecurringTransaction[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categoryTree, setCategoryTree] = useState<CategoryTreeNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningCron, setRunningCron] = useState(false);

  // Budget Modal
  const defaultRange = getCurrentMonthRangeVN();
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [bCategoryId, setBCategoryId] = useState('');
  const [bAmount, setBAmount] = useState('');
  const [bPeriod, setBPeriod] = useState<BudgetPeriod>('MONTHLY');
  const [bStartDate, setBStartDate] = useState(defaultRange.fromDate);
  const [bEndDate, setBEndDate] = useState(defaultRange.toDate);

  // Recurring Modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [rType, setRType] = useState<TransactionType>('EXPENSE');
  const [rWalletId, setRWalletId] = useState('');
  const [rCategoryId, setRCategoryId] = useState('');
  const [rAmount, setRAmount] = useState('');
  const [rFrequency, setRFrequency] = useState<RecurringFrequency>('MONTHLY');
  const [rStartDate, setRStartDate] = useState(getTodayVN());
  const [rNote, setRNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();

  const flatCategories = useMemo(
    () => flattenCategories(categoryTree),
    [categoryTree],
  );
  const expenseCategories = useMemo(
    () => flatCategories.filter((c) => c.type === 'EXPENSE'),
    [flatCategories],
  );
  const recurringCategories = useMemo(
    () => flatCategories.filter((c) => c.type === rType),
    [flatCategories, rType],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bList, rList, wList, cTree] = await Promise.all([
        budgetsApi.list(),
        recurringApi.list(),
        walletsApi.list(),
        categoriesApi.list(),
      ]);
      setBudgets(bList);
      setRecurringList(rList);
      setWallets(wList);
      setCategoryTree(cTree);
    } catch (err) {
      showToast('error', 'Không thể tải dữ liệu', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openBudgetModal = () => {
    setBCategoryId(expenseCategories[0] ? String(expenseCategories[0].id) : '');
    setBAmount('');
    setBPeriod('MONTHLY');
    setBStartDate(defaultRange.fromDate);
    setBEndDate(defaultRange.toDate);
    setBudgetModalOpen(true);
  };

  const handleCreateBudget = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await budgetsApi.create({
        categoryId: Number(bCategoryId),
        amount: Number(bAmount),
        period: bPeriod,
        startDate: bStartDate,
        endDate: bEndDate,
      });
      showToast('success', 'Đã tạo ngân sách mới');
      setBudgetModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast('error', 'Tạo ngân sách thất bại', extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBudget = async (id: number) => {
    if (!window.confirm('Xóa ngân sách này?')) return;
    try {
      await budgetsApi.remove(id);
      showToast('success', 'Đã xóa ngân sách');
      await loadAll();
    } catch (err) {
      showToast('error', 'Xóa ngân sách thất bại', extractErrorMessage(err));
    }
  };

  const openRecModal = () => {
    setRType('EXPENSE');
    setRWalletId(wallets[0] ? String(wallets[0].id) : '');
    setRCategoryId(expenseCategories[0] ? String(expenseCategories[0].id) : '');
    setRAmount('');
    setRFrequency('MONTHLY');
    setRStartDate(getTodayVN());
    setRNote('');
    setRecModalOpen(true);
  };

  const handleCreateRecurring = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await recurringApi.create({
        walletId: Number(rWalletId),
        categoryId: Number(rCategoryId),
        type: rType,
        amount: Number(rAmount),
        frequency: rFrequency,
        startDate: rStartDate,
        note: rNote.trim() || undefined,
      });
      showToast('success', 'Đã tạo lịch giao dịch định kỳ');
      setRecModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast('error', 'Tạo lịch định kỳ thất bại', extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRecurring = async (id: number) => {
    try {
      await recurringApi.toggle(id);
      showToast('success', 'Đã cập nhật trạng thái lịch định kỳ');
      await loadAll();
    } catch (err) {
      showToast('error', 'Thao tác thất bại', extractErrorMessage(err));
    }
  };

  const handleDeleteRecurring = async (id: number) => {
    if (!window.confirm('Xóa lịch giao dịch định kỳ này?')) return;
    try {
      await recurringApi.remove(id);
      showToast('success', 'Đã xóa lịch định kỳ');
      await loadAll();
    } catch (err) {
      showToast('error', 'Xóa thất bại', extractErrorMessage(err));
    }
  };

  const handleRunNow = async () => {
    setRunningCron(true);
    try {
      const res = await recurringApi.runNow();
      showToast(
        'success',
        'Đã chạy tác vụ giao dịch định kỳ',
        `Xử lý: ${res.processed} | Thành công: ${res.succeeded} | Lỗi: ${res.failed}`,
      );
      await loadAll();
    } catch (err) {
      showToast('error', 'Chạy tác vụ thất bại', extractErrorMessage(err));
    } finally {
      setRunningCron(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* SECTION 1: BUDGETS */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Ngân sách chi tiêu
            </h1>
            <p className="text-sm text-slate-500">
              Theo dõi hạn mức theo danh mục với thanh tiến độ cảnh báo tự động
            </p>
          </div>
          <button
            type="button"
            onClick={openBudgetModal}
            className="flex items-center gap-2 self-start rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>Thiết lập ngân sách</span>
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
            Đang tải ngân sách...
          </div>
        ) : budgets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Chưa có ngân sách nào. Hãy thiết lập hạn mức cho các danh mục chi tiêu chính.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {budgets.map((b) => {
              const barColor = b.isExceeded
                ? 'bg-rose-500'
                : b.isWarning
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
              const badgeStyle = b.isExceeded
                ? 'bg-rose-100 text-rose-700'
                : b.isWarning
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-700';

              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        {b.category.name}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {formatDateVN(b.startDate)} – {formatDateVN(b.endDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${badgeStyle}`}
                      >
                        {b.percentage}%
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBudget(b.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(b.percentage, 100)}%` }}
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Đã chi:{' '}
                      <strong className="text-slate-800">
                        {formatCurrency(b.spentAmount)}
                      </strong>
                    </span>
                    <span className="text-slate-500">
                      Hạn mức:{' '}
                      <strong className="text-slate-800">
                        {formatCurrency(b.amount)}
                      </strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: RECURRING TRANSACTIONS */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Giao dịch định kỳ tự động
            </h2>
            <p className="text-sm text-slate-500">
              Tự động hạch toán vào 00:05 hằng ngày (Asia/Ho_Chi_Minh)
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={runningCron}
              onClick={() => void handleRunNow()}
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              <span>{runningCron ? 'Đang chạy...' : 'Chạy thử ngay'}</span>
            </button>

            <button
              type="button"
              onClick={openRecModal}
              className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm lịch định kỳ</span>
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Danh mục / Ghi chú</th>
                  <th className="px-4 py-3">Ví</th>
                  <th className="px-4 py-3">Tần suất</th>
                  <th className="px-4 py-3">Kỳ chạy tiếp</th>
                  <th className="px-4 py-3 text-right">Số tiền</th>
                  <th className="px-4 py-3 text-center">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recurringList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Chưa có lịch giao dịch định kỳ nào
                    </td>
                  </tr>
                ) : (
                  recurringList.map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">
                          {rec.category.name}
                        </p>
                        <p className="text-xs text-slate-400">
                          {rec.note || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {rec.wallet.name}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                          {FREQUENCY_LABELS[rec.frequency]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDateVN(rec.nextRunDate)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          rec.type === 'INCOME'
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {rec.type === 'INCOME' ? '+' : '-'}
                        {formatCurrency(rec.amount)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            rec.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {rec.isActive ? 'Đang bật' : 'Tạm dừng'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          title="Bật / Tắt"
                          onClick={() => void handleToggleRecurring(rec.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-600"
                        >
                          <Power className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Xóa"
                          onClick={() => void handleDeleteRecurring(rec.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Budget Modal */}
      {budgetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Thiết lập ngân sách mới
              </h3>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateBudget} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Danh mục chi tiêu
                </label>
                <select
                  required
                  value={bCategoryId}
                  onChange={(e) => setBCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Hạn mức (VND)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={bAmount}
                    onChange={(e) => setBAmount(e.target.value)}
                    placeholder="2000000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Chu kỳ
                  </label>
                  <select
                    value={bPeriod}
                    onChange={(e) => setBPeriod(e.target.value as BudgetPeriod)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  >
                    <option value="MONTHLY">Theo tháng</option>
                    <option value="WEEKLY">Theo tuần</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Từ ngày
                  </label>
                  <input
                    type="date"
                    required
                    value={bStartDate}
                    onChange={(e) => setBStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Đến ngày
                  </label>
                  <input
                    type="date"
                    required
                    value={bEndDate}
                    onChange={(e) => setBEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBudgetModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Đang lưu...' : 'Tạo ngân sách'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recurring Modal */}
      {recModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Thêm lịch giao dịch định kỳ
              </h3>
              <button
                type="button"
                onClick={() => setRecModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRecurring} className="space-y-4">
              <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setRType('EXPENSE');
                    const first = flatCategories.find((c) => c.type === 'EXPENSE');
                    setRCategoryId(first ? String(first.id) : '');
                  }}
                  className={`rounded-lg py-2 text-sm font-semibold ${
                    rType === 'EXPENSE'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600'
                  }`}
                >
                  Chi tiêu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRType('INCOME');
                    const first = flatCategories.find((c) => c.type === 'INCOME');
                    setRCategoryId(first ? String(first.id) : '');
                  }}
                  className={`rounded-lg py-2 text-sm font-semibold ${
                    rType === 'INCOME'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600'
                  }`}
                >
                  Thu nhập
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Ví
                  </label>
                  <select
                    required
                    value={rWalletId}
                    onChange={(e) => setRWalletId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Tần suất
                  </label>
                  <select
                    value={rFrequency}
                    onChange={(e) =>
                      setRFrequency(e.target.value as RecurringFrequency)
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  >
                    <option value="DAILY">Hằng ngày</option>
                    <option value="WEEKLY">Hằng tuần</option>
                    <option value="MONTHLY">Hằng tháng</option>
                    <option value="YEARLY">Hằng năm</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Danh mục
                </label>
                <select
                  required
                  value={rCategoryId}
                  onChange={(e) => setRCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                >
                  {recurringCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Số tiền (VND)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={rAmount}
                    onChange={(e) => setRAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Ngày bắt đầu
                  </label>
                  <input
                    type="date"
                    required
                    value={rStartDate}
                    onChange={(e) => setRStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={rNote}
                  onChange={(e) => setRNote(e.target.value)}
                  placeholder="Ví dụ: Tiền Internet FPT"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting ? 'Đang lưu...' : 'Tạo lịch định kỳ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
