import { Coins, Send } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  formatLocalizedCredits,
  formatLocalizedDateTime,
  formatLocalizedNumber,
} from '../i18n/index.ts';

export const WalletView: React.FC = () => {
  const { bootstrap, t, language, authedFetch, refreshMe } = useApp();
  const [walletData, setWalletData] = useState<{
    wallet: any;
    transactions: any[];
    requests: any[];
  } | null>(null);
  const [amount, setAmount] = useState('250');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const creditDisplay = bootstrap?.settings?.credit_display;

  const loadWallet = useCallback(async () => {
    try {
      const data = await authedFetch<{ wallet: any; transactions: any[]; requests: any[] }>(
        '/api/v1/wallet'
      );
      setWalletData(data);
    } catch (err: any) {
      setErrorMsg(err?.message || t.common.errorGeneric);
    }
  }, [authedFetch, t.common.errorGeneric]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const parsedAmount = Number(amount);
      await authedFetch('/api/v1/wallet/requests', {
        method: 'POST',
        body: JSON.stringify({ requestedAmount: parsedAmount, note }),
      });
      setNote('');
      setSuccessMsg(t.wallet.requestSubmittedMsg);
      await loadWallet();
    } catch (err: any) {
      setErrorMsg(err?.message || t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (id: number) => {
    await authedFetch(`/api/v1/wallet/requests/${id}/cancel`, { method: 'POST' });
    await loadWallet();
    await refreshMe();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          {t.wallet.title}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.wallet.subtitle}</p>
      </div>

      {/* Balance & Request Form */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.wallet.currentBalance}
            </span>
            <Coins className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-4xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {formatLocalizedCredits(walletData?.wallet?.balance ?? 0, language, creditDisplay)}
          </p>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
            {t.wallet.virtualOnlyBanner}
          </p>
        </div>

        <form
          onSubmit={handleSubmitRequest}
          className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.wallet.requestTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.wallet.requestSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.wallet.amountLabel}
              </label>
              <input
                type="number"
                required
                min={1}
                max={100000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.wallet.noteLabel}
              </label>
              <input
                type="text"
                maxLength={250}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
          </div>

          {successMsg && (
            <div className="p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
              {successMsg}
            </div>
          )}
          {errorMsg && (
            <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            <Send className="w-4 h-4" />
            {t.wallet.submitRequestBtn}
          </button>
        </form>
      </section>

      {/* Credit Requests Tracker */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {t.wallet.myRequestsTitle}
        </h2>
        {!walletData?.requests?.length ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.wallet.noRequests}</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {walletData.requests.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                    +{formatLocalizedCredits(r.requestedAmount, language, creditDisplay)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {(t.wallet.statuses as any)[r.status] || r.status} ·{' '}
                    {formatLocalizedDateTime(r.createdAt, language)}
                    {r.reviewReason ? ` · ${t.wallet.adminReasonLabel}: ${r.reviewReason}` : ''}
                  </p>
                </div>
                {r.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => handleCancelRequest(r.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {t.wallet.cancelRequestBtn}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Immutable Wallet Ledger */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {t.wallet.ledgerTitle}
        </h2>
        {!walletData?.transactions?.length ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.wallet.noTransactions}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
                <tr>
                  <th className="py-2.5 px-3 text-left font-medium">{t.wallet.colType}</th>
                  <th className="py-2.5 px-3 text-right font-medium">{t.wallet.colAmount}</th>
                  <th className="py-2.5 px-3 text-right font-medium">{t.wallet.colPrevBalance}</th>
                  <th className="py-2.5 px-3 text-right font-medium">{t.wallet.colNewBalance}</th>
                  <th className="py-2.5 px-3 text-left font-medium">{t.wallet.colStatus}</th>
                  <th className="py-2.5 px-3 text-left font-medium">{t.wallet.colDescription}</th>
                  <th className="py-2.5 px-3 text-right font-medium">{t.wallet.colDate}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {walletData.transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                      {(t.wallet.txTypes as any)[tx.type] || tx.type}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        tx.amount >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.amount >= 0 ? '+' : ''}
                      {formatLocalizedNumber(tx.amount, language)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                      {formatLocalizedNumber(tx.previousBalance, language)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white font-medium">
                      {formatLocalizedNumber(tx.newBalance, language)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">
                      {(t.wallet.statuses as any)[tx.status] || tx.status}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                      {tx.description}
                    </td>
                    <td className="py-2.5 px-3 text-right text-xs font-mono text-slate-500 whitespace-nowrap">
                      {formatLocalizedDateTime(tx.createdAt, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
