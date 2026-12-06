import { ArrowDownLeft, ArrowUpRight, Coins, ExternalLink, Lock, Send, Upload, X } from 'lucide-react';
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
    withdrawals: any[];
  } | null>(null);

  const [actionTab, setActionTab] = useState<'deposit' | 'withdraw'>('deposit');

  const paymentSettings = bootstrap?.settings?.payment_settings || {};
  const platformControls = bootstrap?.settings?.platform_controls || {};
  const allowDeposits = platformControls.allowDeposits !== false;
  const allowWithdrawals = platformControls.allowWithdrawals !== false;
  const cbeEnabled = paymentSettings.cbeEnabled !== false;
  const telebirrEnabled = paymentSettings.telebirrEnabled !== false;
  const minDepositBirr = Number(paymentSettings.minDepositBirr ?? 10);
  const minWithdrawalBirr = Number(paymentSettings.minWithdrawalBirr ?? 10);
  const telegramSupportUrl = String(paymentSettings.telegramSupportUrl || '').trim();

  const defaultMethod: 'CBE' | 'TELEBIRR' | null = telebirrEnabled
    ? 'TELEBIRR'
    : cbeEnabled
      ? 'CBE'
      : null;

  const [method, setMethod] = useState<'CBE' | 'TELEBIRR'>(defaultMethod || 'TELEBIRR');
  const [depositAmount, setDepositAmount] = useState(String(minDepositBirr));
  const [transactionId, setTransactionId] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [depositNote, setDepositNote] = useState('');

  const [withdrawAmount, setWithdrawAmount] = useState(String(minWithdrawalBirr));
  const [withdrawAccount, setWithdrawAccount] = useState('');
  const [withdrawHolder, setWithdrawHolder] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const creditDisplay = bootstrap?.settings?.credit_display;

  useEffect(() => {
    if (method === 'CBE' && !cbeEnabled && telebirrEnabled) setMethod('TELEBIRR');
    if (method === 'TELEBIRR' && !telebirrEnabled && cbeEnabled) setMethod('CBE');
  }, [cbeEnabled, telebirrEnabled, method]);

  const loadWallet = useCallback(async () => {
    try {
      const data = await authedFetch<{
        wallet: any;
        transactions: any[];
        requests: any[];
        withdrawals: any[];
      }>('/api/v1/wallet');
      setWalletData(data);
    } catch (err: any) {
      setErrorMsg(err?.message || t.common.errorGeneric);
    }
  }, [authedFetch, t.common.errorGeneric]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_400_000) {
      setErrorMsg('Screenshot must be under 1.4MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotDataUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defaultMethod) return;
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const parsedAmount = Number(depositAmount);
      if (!transactionId.trim() && !screenshotDataUrl.trim()) {
        setErrorMsg(t.wallet.proofRequirementNote);
        setSubmitting(false);
        return;
      }
      await authedFetch('/api/v1/wallet/requests', {
        method: 'POST',
        body: JSON.stringify({
          requestedAmount: parsedAmount,
          paymentMethod: method,
          transactionId: transactionId.trim(),
          screenshotDataUrl,
          note: depositNote.trim(),
        }),
      });
      setTransactionId('');
      setScreenshotDataUrl('');
      setDepositNote('');
      setSuccessMsg(t.wallet.depositSubmittedMsg);
      await loadWallet();
    } catch (err: any) {
      setErrorMsg(err?.message || t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defaultMethod) return;
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const parsedAmount = Number(withdrawAmount);
      await authedFetch('/api/v1/wallet/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          amount: parsedAmount,
          paymentMethod: method,
          accountNumber: withdrawAccount.trim(),
          accountHolderName: withdrawHolder.trim(),
        }),
      });
      setWithdrawAccount('');
      setWithdrawHolder('');
      setSuccessMsg(t.wallet.withdrawSubmittedMsg);
      await loadWallet();
      await refreshMe();
    } catch (err: any) {
      setErrorMsg(err?.message || t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelDeposit = async (id: number) => {
    setErrorMsg(null);
    try {
      await authedFetch(`/api/v1/wallet/requests/${id}/cancel`, { method: 'POST' });
      await loadWallet();
      await refreshMe();
    } catch (err: any) {
      setErrorMsg(err?.message || t.common.errorGeneric);
    }
  };

  const handleCancelWithdrawal = async (id: number) => {
    setErrorMsg(null);
    try {
      await authedFetch(`/api/v1/wallet/withdrawals/${id}/cancel`, { method: 'POST' });
      await loadWallet();
      await refreshMe();
    } catch (err: any) {
      setErrorMsg(err?.message || t.common.errorGeneric);
    }
  };

  const availableBalance = walletData?.wallet?.balance ?? 0;
  const lockedBalance = walletData?.wallet?.lockedBalance ?? 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          {t.wallet.title}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.wallet.subtitle}</p>
      </div>

      {/* Balance + Deposit / Withdraw Forms */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.wallet.currentBalance}
              </span>
              <Coins className="w-5 h-5 text-amber-500" />
            </div>
            <p className="text-4xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
              {formatLocalizedCredits(availableBalance, language, creditDisplay)}
            </p>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <Lock className="w-3.5 h-3.5 text-amber-500" />
                {t.wallet.lockedBalance}
              </span>
              <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {formatLocalizedCredits(lockedBalance, language, creditDisplay)}
              </span>
            </div>
          </div>

          {/* Telegram Support Card */}
          {telegramSupportUrl && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.wallet.telegramSupportPrompt}
              </p>
              <a
                href={telegramSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {t.wallet.telegramSupportBtn}
              </a>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-5">
          {/* Deposit / Withdraw Switch */}
          <div className="flex gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => {
                setActionTab('deposit');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                actionTab === 'deposit'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              {t.wallet.depositTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setActionTab('withdraw');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                actionTab === 'withdraw'
                  ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              {t.wallet.withdrawTab}
            </button>
          </div>

          {!defaultMethod ? (
            <p className="text-sm text-rose-500">{t.wallet.noMethodsEnabled}</p>
          ) : (
            <>
              {/* Payment Method Selector (Only Enabled Methods Shown) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {telebirrEnabled && (
                  <button
                    type="button"
                    onClick={() => setMethod('TELEBIRR')}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      method === 'TELEBIRR'
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <p className="text-sm font-semibold">{t.wallet.telebirrMethod}</p>
                    {actionTab === 'deposit' && (
                      <p className="text-xs font-mono text-slate-500 mt-0.5">
                        {paymentSettings.telebirrPhone}
                      </p>
                    )}
                  </button>
                )}
                {cbeEnabled && (
                  <button
                    type="button"
                    onClick={() => setMethod('CBE')}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      method === 'CBE'
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <p className="text-sm font-semibold">{t.wallet.cbeMethod}</p>
                    {actionTab === 'deposit' && (
                      <p className="text-xs font-mono text-slate-500 mt-0.5">
                        {paymentSettings.cbeAccountNumber}
                      </p>
                    )}
                  </button>
                )}
              </div>

              {actionTab === 'deposit' ? (
                !allowDeposits ? (
                  <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
                    {t.wallet.depositsPausedNotice}
                  </div>
                ) : (
                <form onSubmit={handleSubmitDeposit} className="space-y-4">
                  {/* Admin Receiving Account Info */}
                  <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/30 space-y-2">
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {t.wallet.sendMoneyInstructions}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                      <div>
                        <span className="text-slate-500">
                          {method === 'CBE' ? t.wallet.accountNumberLabel : t.wallet.phoneNumberLabel}
                        </span>
                        <p className="font-mono font-bold text-sm text-slate-900 dark:text-white select-all">
                          {method === 'CBE'
                            ? paymentSettings.cbeAccountNumber
                            : paymentSettings.telebirrPhone}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">{t.wallet.accountHolderLabel}</span>
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">
                          {method === 'CBE'
                            ? paymentSettings.cbeAccountName
                            : paymentSettings.telebirrName}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {t.wallet.amountLabel} ({t.wallet.minDepositHint} {minDepositBirr})
                      </label>
                      <input
                        type="number"
                        required
                        min={minDepositBirr}
                        max={1000000}
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {t.wallet.transactionIdLabel}
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={transactionId}
                        onChange={(e) => setTransactionId(e.target.value)}
                        placeholder={t.wallet.transactionIdPlaceholder}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                      />
                    </div>
                  </div>

                  {/* Screenshot Upload */}
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.wallet.screenshotLabel}
                    </label>
                    <p className="text-[11px] text-slate-500">{t.wallet.screenshotHint}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                        <Upload className="w-3.5 h-3.5" />
                        <span>PNG / JPG</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleScreenshotChange}
                          className="hidden"
                        />
                      </label>
                      {screenshotDataUrl && (
                        <div className="flex items-center gap-2">
                          <img
                            src={screenshotDataUrl}
                            alt="Receipt preview"
                            className="w-12 h-12 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                          />
                          <button
                            type="button"
                            onClick={() => setScreenshotDataUrl('')}
                            className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.wallet.noteLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={250}
                      value={depositNote}
                      onChange={(e) => setDepositNote(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                    />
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
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    {t.wallet.submitDepositBtn}
                  </button>
                </form>
                )
              ) : !allowWithdrawals ? (
                <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
                  {t.wallet.withdrawalsPausedNotice}
                </div>
              ) : (
                <form onSubmit={handleSubmitWithdrawal} className="space-y-4">
                  <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
                    {t.wallet.withdrawLockNotice}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {t.wallet.amountLabel} ({t.wallet.minWithdrawalHint} {minWithdrawalBirr})
                      </label>
                      <input
                        type="number"
                        required
                        min={minWithdrawalBirr}
                        max={Math.max(minWithdrawalBirr, availableBalance)}
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {t.wallet.withdrawAccountLabel}
                      </label>
                      <input
                        type="text"
                        required
                        minLength={5}
                        maxLength={80}
                        value={withdrawAccount}
                        onChange={(e) => setWithdrawAccount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.wallet.withdrawHolderLabel}
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={withdrawHolder}
                      onChange={(e) => setWithdrawHolder(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                    />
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
                    disabled={submitting || availableBalance < minWithdrawalBirr}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                    {t.wallet.submitWithdrawBtn}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </section>

      {/* Deposit & Withdrawal Trackers */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.wallet.myDepositsTitle}
          </h2>
          {!walletData?.requests?.length ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.wallet.noRequests}</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {walletData.requests.map((r) => (
                <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                      +{formatLocalizedCredits(r.requestedAmount, language, creditDisplay)} ·{' '}
                      <span className="text-xs text-emerald-600 dark:text-emerald-400">
                        {r.paymentMethod}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {(t.wallet.statuses as any)[r.status] || r.status}
                      {r.transactionId ? ` · Tx: ${r.transactionId}` : ''} ·{' '}
                      {formatLocalizedDateTime(r.createdAt, language)}
                    </p>
                    {r.reviewReason && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                        {t.wallet.adminReasonLabel}: {r.reviewReason}
                      </p>
                    )}
                  </div>
                  {r.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleCancelDeposit(r.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {t.wallet.cancelRequestBtn}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.wallet.myWithdrawalsTitle}
          </h2>
          {!walletData?.withdrawals?.length ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.wallet.noWithdrawals}</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {walletData.withdrawals.map((w) => (
                <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatLocalizedCredits(w.amount, language, creditDisplay)} ·{' '}
                      <span className="text-xs text-amber-600 dark:text-amber-400">
                        {w.paymentMethod}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {(t.wallet.statuses as any)[w.status] || w.status} · {w.accountNumber} (
                      {w.accountHolderName}) · {formatLocalizedDateTime(w.createdAt, language)}
                    </p>
                    {w.reviewReason && (
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {t.wallet.adminReasonLabel}: {w.reviewReason}
                        {w.payoutReference ? ` (Ref: ${w.payoutReference})` : ''}
                      </p>
                    )}
                  </div>
                  {w.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handleCancelWithdrawal(w.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {t.wallet.cancelRequestBtn}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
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
