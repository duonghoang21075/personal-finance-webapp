import {
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { transfersApi, walletsApi } from '../api/services';
import { useToast } from '../context/ToastContext';
import type { Transfer, Wallet, WalletType } from '../types';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateVN,
  WALLET_TYPE_LABELS,
} from '../utils/format';

const WALLET_ICONS: Record<WalletType, typeof Banknote> = {
  CASH: Banknote,
  BANK: Landmark,
  E_WALLET: Smartphone,
  CREDIT_CARD: CreditCard,
};

export default function WalletsPage() {
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [walletName, setWalletName] = useState('');
  const [walletType, setWalletType] = useState<WalletType>('CASH');
  const [initialBalance, setInitialBalance] = useState('0');

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferFee, setTransferFee] = useState('0');
  const [transferNote, setTransferNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wList, trRes] = await Promise.all([
        walletsApi.list(),
        transfersApi.list({ page: 1, limit: 10 }),
      ]);
      setWallets(wList);
      setTransfers(trRes.items);
    } catch (err) {
      showToast('error', 'Không thể tải danh sách ví', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateWallet = () => {
    setEditingWallet(null);
    setWalletName('');
    setWalletType('CASH');
    setInitialBalance('0');
    setWalletModalOpen(true);
  };

  const openEditWallet = (wallet: Wallet) => {
    setEditingWallet(wallet);
    setWalletName(wallet.name);
    setWalletType(wallet.type);
    setInitialBalance(wallet.initialBalance);
    setWalletModalOpen(true);
  };

  const handleSaveWallet = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingWallet) {
        await walletsApi.update(editingWallet.id, {
          name: walletName,
          type: walletType,
        });
        showToast('success', 'Đã cập nhật ví');
      } else {
        await walletsApi.create({
          name: walletName,
          type: walletType,
          initialBalance: Number(initialBalance || 0),
        });
        showToast('success', 'Đã tạo ví mới');
      }
      setWalletModalOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', 'Lưu ví thất bại', extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteWallet = async (wallet: Wallet) => {
    if (!window.confirm(`Bạn có chắc muốn xóa ví "${wallet.name}"?`)) return;
    try {
      await walletsApi.remove(wallet.id);
      showToast('success', 'Đã xóa ví');
      await loadData();
    } catch (err) {
      showToast('error', 'Xóa ví thất bại', extractErrorMessage(err));
    }
  };

  const openTransferModal = () => {
    setFromWalletId(wallets[0]?.id ? String(wallets[0].id) : '');
    setToWalletId(wallets[1]?.id ? String(wallets[1].id) : '');
    setTransferAmount('');
    setTransferFee('0');
    setTransferNote('');
    setTransferModalOpen(true);
  };

  const handleTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      await transfersApi.create(
        {
          fromWalletId: Number(fromWalletId),
          toWalletId: Number(toWalletId),
          amount: Number(transferAmount),
          fee: Number(transferFee || 0),
          note: transferNote || undefined,
        },
        idempotencyKey,
      );
      showToast('success', 'Chuyển tiền nội bộ thành công');
      setTransferModalOpen(false);
      await loadData();
    } catch (err) {
      showToast('error', 'Chuyển tiền thất bại', extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ví & Chuyển tiền nội bộ</h1>
          <p className="text-sm text-slate-500">
            Quản lý các nguồn tiền và chuyển khoản an toàn với Idempotency-Key
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={wallets.length < 2}
            onClick={openTransferModal}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowLeftRight className="h-4 w-4 text-emerald-600" />
            <span>Chuyển tiền</span>
          </button>
          <button
            type="button"
            onClick={openCreateWallet}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm ví mới</span>
          </button>
        </div>
      </div>

      {/* Wallet cards */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
          Đang tải danh sách ví...
        </div>
      ) : wallets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Bạn chưa có ví nào. Hãy nhấn &ldquo;Thêm ví mới&rdquo; để bắt đầu.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {wallets.map((wallet) => {
            const Icon = WALLET_ICONS[wallet.type];
            return (
              <div
                key={wallet.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900">{wallet.name}</h3>
                      <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {WALLET_TYPE_LABELS[wallet.type]}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditWallet(wallet)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteWallet(wallet)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-3">
                  <p className="text-xs text-slate-400">Số dư hiện tại</p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900">
                    {formatCurrency(wallet.balance)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Transfers */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <h2 className="mb-4 text-base font-bold text-slate-900">
          Lịch sử chuyển tiền gần đây
        </h2>
        {transfers.length === 0 ? (
          <p className="text-sm text-slate-400">Chưa có giao dịch chuyển tiền nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Ngày</th>
                  <th className="py-2.5 pr-4">Từ ví</th>
                  <th className="py-2.5 pr-4">Đến ví</th>
                  <th className="py-2.5 pr-4 text-right">Số tiền</th>
                  <th className="py-2.5 pr-4 text-right">Phí</th>
                  <th className="py-2.5">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map((tr) => (
                  <tr key={tr.id}>
                    <td className="py-3 pr-4 text-slate-500">
                      {formatDateVN(tr.transferDate)}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-800">
                      {tr.fromWallet.name}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-800">
                      {tr.toWallet.name}
                    </td>
                    <td className="py-3 pr-4 text-right font-semibold tabular-nums text-emerald-600">
                      {formatCurrency(tr.amount)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-slate-500">
                      {formatCurrency(tr.fee)}
                    </td>
                    <td className="py-3 text-slate-500">{tr.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit Wallet Modal */}
      {walletModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingWallet ? 'Chỉnh sửa ví' : 'Tạo ví mới'}
              </h3>
              <button
                type="button"
                onClick={() => setWalletModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveWallet} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Tên ví
                </label>
                <input
                  type="text"
                  required
                  value={walletName}
                  onChange={(e) => setWalletName(e.target.value)}
                  placeholder="Ví dụ: Tài khoản Techcombank"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Loại ví
                </label>
                <select
                  value={walletType}
                  onChange={(e) => setWalletType(e.target.value as WalletType)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="CASH">Tiền mặt (CASH)</option>
                  <option value="BANK">Ngân hàng (BANK)</option>
                  <option value="E_WALLET">Ví điện tử (E_WALLET)</option>
                  <option value="CREDIT_CARD">Thẻ tín dụng (CREDIT_CARD)</option>
                </select>
              </div>
              {!editingWallet && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Số dư ban đầu (VND)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWalletModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu ví'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Chuyển tiền giữa 2 ví
              </h3>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleTransfer} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ví nguồn
                </label>
                <select
                  required
                  value={fromWalletId}
                  onChange={(e) => setFromWalletId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatCurrency(w.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ví đích
                </label>
                <select
                  required
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatCurrency(w.balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Số tiền chuyển
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Phí giao dịch
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={transferFee}
                    onChange={(e) => setTransferFee(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Ví dụ: Nạp tiền MoMo"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Đang chuyển...' : 'Xác nhận chuyển'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
