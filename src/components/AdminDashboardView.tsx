import { Download, ShieldCheck } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { formatLocalizedDateTime, formatLocalizedNumber } from '../i18n/index.ts';

type AdminTab = 'overview' | 'wallets' | 'rules' | 'users' | 'games' | 'support' | 'settings';

export const AdminDashboardView: React.FC = () => {
  const { me, bootstrap, t, language, authedFetch, openGame, refreshBootstrap, refreshMe } =
    useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [walletOverview, setWalletOverview] = useState<any>(null);
  const [rulesData, setRulesData] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [reportsList, setReportsList] = useState<any[]>([]);
  const [gamesList, setGamesList] = useState<any[]>([]);
  const [ticketsList, setTicketsList] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Manual wallet adjustment state
  const [adjUserId, setAdjUserId] = useState<number>(0);
  const [adjAction, setAdjAction] = useState<'ADMIN_CREDIT' | 'ADMIN_DEBIT'>('ADMIN_CREDIT');
  const [adjAmount, setAdjAmount] = useState('100');
  const [adjReason, setAdjReason] = useState('');
  const [rejectReasons, setRejectReasons] = useState<Record<number, string>>({});
  const [txFilterType, setTxFilterType] = useState('ALL');
  const [txFilterPlayer, setTxFilterPlayer] = useState('');

  // Draft ruleset state
  const [draftVariant, setDraftVariant] = useState<'RUSSIAN' | 'ETHIOPIAN'>('RUSSIAN');
  const [draftVersion, setDraftVersion] = useState('RUSSIAN_V2');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftEntryFee, setDraftEntryFee] = useState(10);
  const [draftFlyingKings, setDraftFlyingKings] = useState(true);
  const [draftBackwardCap, setDraftBackwardCap] = useState(true);

  // Settings state
  const [creditNameEn, setCreditNameEn] = useState(
    bootstrap?.settings?.credit_display?.nameEn || 'Arena Credits'
  );
  const [creditNameAm, setCreditNameAm] = useState(
    bootstrap?.settings?.credit_display?.nameAm || 'አሬና ክሬዲት'
  );
  const [defaultEntryFee, setDefaultEntryFee] = useState(
    String(bootstrap?.settings?.matchmaking?.defaultEntryFeeCredits ?? 10)
  );
  const [announcementEn, setAnnouncementEn] = useState(
    bootstrap?.settings?.announcement?.en || ''
  );
  const [announcementAm, setAnnouncementAm] = useState(
    bootstrap?.settings?.announcement?.am || ''
  );

  // Support reply draft
  const [ticketReplies, setTicketReplies] = useState<Record<number, string>>({});

  const loadTab = useCallback(async () => {
    setError(null);
    try {
      if (tab === 'overview') {
        const res = await authedFetch<any>('/api/v1/admin/overview');
        setOverview(res);
      } else if (tab === 'wallets') {
        const [wRes, uRes] = await Promise.all([
          authedFetch<any>('/api/v1/admin/wallets/overview'),
          authedFetch<{ users: any[] }>('/api/v1/admin/users'),
        ]);
        setWalletOverview(wRes);
        setUsersList(uRes.users || []);
        if (!adjUserId && uRes.users?.length) {
          setAdjUserId(uRes.users[0].id);
        }
      } else if (tab === 'rules') {
        const rRes = await authedFetch<any>('/api/v1/admin/rules');
        setRulesData(rRes);
      } else if (tab === 'users') {
        const [uRes, repRes] = await Promise.all([
          authedFetch<{ users: any[] }>('/api/v1/admin/users'),
          authedFetch<{ reports: any[] }>('/api/v1/admin/reports'),
        ]);
        setUsersList(uRes.users || []);
        setReportsList(repRes.reports || []);
      } else if (tab === 'games') {
        const gRes = await authedFetch<{ games: any[] }>('/api/v1/admin/games');
        setGamesList(gRes.games || []);
      } else if (tab === 'support') {
        const sRes = await authedFetch<{ tickets: any[] }>('/api/v1/admin/support');
        setTicketsList(sRes.tickets || []);
      }
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  }, [tab, authedFetch, adjUserId, t.common.errorGeneric]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const handleReviewRequest = async (requestId: number, decision: 'APPROVED' | 'REJECTED') => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/wallets/requests/${requestId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reason: rejectReasons[requestId] || (decision === 'APPROVED' ? 'Approved' : ''),
        }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
      await refreshMe();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleManualAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch('/api/v1/admin/wallets/adjust', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: Number(adjUserId),
          action: adjAction,
          amount: Number(adjAmount),
          reason: adjReason,
        }),
      });
      setAdjReason('');
      setStatusMsg(t.common.successSaved);
      await loadTab();
      await refreshMe();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleExportCsv = async () => {
    const csv = await authedFetch<string>('/api/v1/admin/wallets/transactions/export');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'checkers-arena-wallet-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleToggleVariant = async (code: string, currentEnabled: boolean) => {
    await authedFetch(`/api/v1/admin/variants/${code}`, {
      method: 'PATCH',
      body: JSON.stringify({ isEnabled: !currentEnabled }),
    });
    await loadTab();
    await refreshBootstrap();
  };

  const handleApproveEthiopian = async () => {
    await authedFetch('/api/v1/admin/variants/ETHIOPIAN', {
      method: 'PATCH',
      body: JSON.stringify({ approveEthiopian: true }),
    });
    await loadTab();
    await refreshBootstrap();
  };

  const handleCreateRulesetDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    await authedFetch('/api/v1/admin/rulesets', {
      method: 'POST',
      body: JSON.stringify({
        variantCode: draftVariant,
        versionCode: draftVersion,
        changeNotes: draftNotes,
        configJson: {
          versionCode: draftVersion,
          boardSize: 8,
          mandatoryCapture: true,
          backwardManCapture: draftBackwardCap,
          flyingKings: draftFlyingKings,
          midCapturePromotion: draftVariant === 'RUSSIAN',
          maxHalfMovesWithoutProgress: 30,
          defaultTimeControlSeconds: 300,
          defaultIncrementSeconds: 3,
          entryFeeCredits: Number(draftEntryFee),
        },
      }),
    });
    setDraftNotes('');
    await loadTab();
  };

  const handlePublishRuleset = async (id: number) => {
    await authedFetch(`/api/v1/admin/rulesets/${id}/publish`, { method: 'POST' });
    await loadTab();
    await refreshBootstrap();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await authedFetch('/api/v1/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        creditDisplay: { nameEn: creditNameEn, nameAm: creditNameAm, symbol: 'CR' },
        matchmaking: {
          defaultEntryFeeCredits: Number(defaultEntryFee),
          allowedTimeControls: [180, 300, 600, 900],
          maxRatingGap: 400,
        },
        announcement: { en: announcementEn, am: announcementAm },
      }),
    });
    setStatusMsg(t.common.successSaved);
    await refreshBootstrap();
  };

  const role = me?.user?.role || 'PLAYER';
  const isFullAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const filteredTx = (walletOverview?.transactions || []).filter((tx: any) => {
    if (txFilterType !== 'ALL' && tx.type !== txFilterType) return false;
    if (txFilterPlayer.trim() && !String(tx.userId).includes(txFilterPlayer.trim())) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {t.admin.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.admin.subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="w-4 h-4" />
          {role}
        </span>
      </div>

      {/* Tab Strip */}
      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        {(
          [
            ['overview', t.admin.tabs.overview],
            ...(isFullAdmin ? [['wallets', t.admin.tabs.wallets]] : []),
            ...(isFullAdmin ? [['rules', t.admin.tabs.rules]] : []),
            ['users', t.admin.tabs.users],
            ['games', t.admin.tabs.games],
            ['support', t.admin.tabs.support],
            ...(isFullAdmin ? [['settings', t.admin.tabs.settings]] : []),
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* OVERVIEW */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              [t.admin.metrics.registeredUsers, overview.metrics.registeredUsers],
              [t.admin.metrics.onlinePlayers, overview.metrics.onlinePlayers],
              [t.admin.metrics.activeGames, overview.metrics.activeGames],
              [t.admin.metrics.completedGames, overview.metrics.completedGames],
              [t.admin.metrics.pendingCreditReqs, overview.metrics.pendingCreditRequests],
              [t.admin.metrics.openTickets, overview.metrics.openSupportTickets],
            ].map(([label, val], idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatLocalizedNumber(Number(val), language)}
                </p>
              </div>
            ))}
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Admin Audit Logs
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {(overview.recentAuditLogs || []).map((log: any) => (
                <div key={log.id} className="py-2.5 flex items-center justify-between text-xs font-mono">
                  <span>
                    Actor #{log.actorUserId} · {log.action} · {log.targetType}:{log.targetId}
                  </span>
                  <span className="text-slate-500">
                    {formatLocalizedDateTime(log.createdAt, language)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* WALLET MANAGEMENT */}
      {tab === 'wallets' && walletOverview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Pending Credit Requests */}
            <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.admin.walletMgmt.pendingRequests}
              </h2>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {(walletOverview.requests || []).map((r: any) => (
                  <div key={r.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {r.profile?.displayName || `User #${r.userId}`} (@{r.profile?.username}) —{' '}
                          <span className="font-mono text-emerald-500">+{r.requestedAmount}</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {r.status} · Balance: {r.currentBalance} · {r.note}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-slate-500">
                        {formatLocalizedDateTime(r.createdAt, language)}
                      </span>
                    </div>

                    {r.status === 'PENDING' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder={t.admin.walletMgmt.reasonLabel}
                          value={rejectReasons[r.id] || ''}
                          onChange={(e) =>
                            setRejectReasons((prev) => ({ ...prev, [r.id]: e.target.value }))
                          }
                          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewRequest(r.id, 'APPROVED')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                        >
                          {t.admin.walletMgmt.approveBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewRequest(r.id, 'REJECTED')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                        >
                          {t.admin.walletMgmt.rejectBtn}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Manual Adjustment */}
            <form
              onSubmit={handleManualAdjust}
              className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.admin.walletMgmt.manualAdjustTitle}
              </h2>

              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {t.admin.walletMgmt.selectPlayer}
                </label>
                <select
                  value={adjUserId}
                  onChange={(e) => setAdjUserId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-sm"
                >
                  {usersList.map((u) => (
                    <option key={u.id} value={u.id}>
                      #{u.id} {u.profile?.displayName || u.email} (Bal: {u.wallet?.balance ?? 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjAction('ADMIN_CREDIT')}
                  className={`py-2 rounded-lg text-xs font-semibold border ${
                    adjAction === 'ADMIN_CREDIT'
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {t.admin.walletMgmt.creditAction}
                </button>
                <button
                  type="button"
                  onClick={() => setAdjAction('ADMIN_DEBIT')}
                  className={`py-2 rounded-lg text-xs font-semibold border ${
                    adjAction === 'ADMIN_DEBIT'
                      ? 'border-rose-500 bg-rose-500/10 text-rose-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {t.admin.walletMgmt.debitAction}
                </button>
              </div>

              <input
                type="number"
                required
                min={1}
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                placeholder={t.admin.walletMgmt.amountLabel}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
              />

              <input
                type="text"
                required
                minLength={3}
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder={t.admin.walletMgmt.reasonLabel}
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
              >
                {t.admin.walletMgmt.applyAdjustBtn}
              </button>
            </form>
          </div>

          {/* Transactions & Export */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.admin.walletMgmt.ledgerTitle}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={txFilterPlayer}
                  onChange={(e) => setTxFilterPlayer(e.target.value)}
                  placeholder={t.admin.walletMgmt.filterPlayer}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                />
                <select
                  value={txFilterType}
                  onChange={(e) => setTxFilterType(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-xs"
                >
                  <option value="ALL">{t.admin.walletMgmt.filterType}</option>
                  <option value="ADMIN_CREDIT">ADMIN_CREDIT</option>
                  <option value="ADMIN_DEBIT">ADMIN_DEBIT</option>
                  <option value="GAME_ENTRY">GAME_ENTRY</option>
                  <option value="REQUEST_APPROVAL">REQUEST_APPROVAL</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.admin.walletMgmt.exportCsvBtn}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 px-3 text-left">User</th>
                    <th className="py-2 px-3 text-left">{t.wallet.colType}</th>
                    <th className="py-2 px-3 text-right">{t.wallet.colAmount}</th>
                    <th className="py-2 px-3 text-right">{t.wallet.colPrevBalance}</th>
                    <th className="py-2 px-3 text-right">{t.wallet.colNewBalance}</th>
                    <th className="py-2 px-3 text-left">{t.wallet.colDescription}</th>
                    <th className="py-2 px-3 text-right">{t.wallet.colDate}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredTx.slice(0, 40).map((tx: any) => (
                    <tr key={tx.id}>
                      <td className="py-2 px-3 font-mono">#{tx.userId}</td>
                      <td className="py-2 px-3">{tx.type}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {tx.previousBalance}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                        {tx.newBalance}
                      </td>
                      <td className="py-2 px-3 max-w-xs truncate">{tx.description}</td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatLocalizedDateTime(tx.createdAt, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Immutable Audit Log */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.walletMgmt.auditLogTitle}
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {(walletOverview.auditLogs || []).map((a: any) => (
                <div key={a.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span>
                    Admin #{a.adminUserId} → User #{a.targetUserId} · {a.action} ({a.previousBalance}{' '}
                    → {a.newBalance}) · {a.reason}
                  </span>
                  <span className="text-slate-500">
                    {formatLocalizedDateTime(a.createdAt, language)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* RULES MANAGEMENT */}
      {tab === 'rules' && rulesData && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
            {t.admin.rulesMgmt.activeGameIsolationNote}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(rulesData.variants || []).map((v: any) => (
              <div
                key={v.code}
                className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {language === 'am' ? v.nameAm : v.nameEn}
                  </h3>
                  <span className="text-xs font-mono text-slate-500">
                    {v.isEnabled ? t.admin.rulesMgmt.enabledLabel : t.admin.rulesMgmt.disabledLabel} ·{' '}
                    {v.activeRulesetVersion}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {v.implementationStatus}
                </p>
                {v.code === 'ETHIOPIAN' && v.implementationStatus !== 'VERIFIED' && (
                  <p className="text-xs text-amber-500">
                    {t.admin.rulesMgmt.ethiopianApprovalWarning}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleToggleVariant(v.code, v.isEnabled)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                  >
                    {t.admin.rulesMgmt.toggleBtn}
                  </button>
                  {v.code === 'ETHIOPIAN' && v.implementationStatus !== 'VERIFIED' && (
                    <button
                      type="button"
                      onClick={handleApproveEthiopian}
                      className="px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                    >
                      {t.admin.rulesMgmt.approveEthiopianBtn}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreateRulesetDraft}
            className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.rulesMgmt.createDraftTitle}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <select
                value={draftVariant}
                onChange={(e) => setDraftVariant(e.target.value as any)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-sm"
              >
                <option value="RUSSIAN">RUSSIAN</option>
                <option value="ETHIOPIAN">ETHIOPIAN</option>
              </select>
              <input
                type="text"
                required
                value={draftVersion}
                onChange={(e) => setDraftVersion(e.target.value)}
                placeholder="Version code (e.g. RUSSIAN_V2)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
              />
              <input
                type="number"
                min={0}
                value={draftEntryFee}
                onChange={(e) => setDraftEntryFee(Number(e.target.value))}
                placeholder="Entry Fee Credits"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
              />
            </div>

            <div className="flex flex-wrap gap-6 text-xs">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftFlyingKings}
                  onChange={(e) => setDraftFlyingKings(e.target.checked)}
                />
                Flying Kings
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftBackwardCap}
                  onChange={(e) => setDraftBackwardCap(e.target.checked)}
                />
                Backward Man Capture
              </label>
            </div>

            <input
              type="text"
              required
              minLength={3}
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              placeholder="Change summary notes..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              {t.common.save}
            </button>
          </form>

          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.rulesMgmt.versionHistory}
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {(rulesData.rulesets || []).map((rs: any) => (
                <div key={rs.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-mono font-semibold text-slate-900 dark:text-white">
                      {rs.versionCode} · {rs.variantCode} · {rs.status}
                    </p>
                    <p className="text-xs text-slate-500">{rs.changeNotes}</p>
                  </div>
                  {rs.status !== 'PUBLISHED' && (
                    <button
                      type="button"
                      onClick={() => handlePublishRuleset(rs.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      {t.admin.rulesMgmt.publishBtn}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* USERS & REPORTS */}
      {tab === 'users' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2 px-3 text-left">ID / Email</th>
                  <th className="py-2 px-3 text-left">Role</th>
                  <th className="py-2 px-3 text-left">Status</th>
                  <th className="py-2 px-3 text-right">Wallet</th>
                  <th className="py-2 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        #{u.id} {u.profile?.displayName}
                      </p>
                      <p className="font-mono text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {role === 'SUPER_ADMIN' && u.id !== me?.user?.id ? (
                        <select
                          value={u.role}
                          onChange={async (e) => {
                            await authedFetch(`/api/v1/admin/users/${u.id}/role`, {
                              method: 'PATCH',
                              body: JSON.stringify({ role: e.target.value }),
                            });
                            loadTab();
                          }}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924]"
                        >
                          {['PLAYER', 'MODERATOR', 'SUPPORT', 'TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'].map(
                            (r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            )
                          )}
                        </select>
                      ) : (
                        u.role
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono">{u.accountStatus}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {u.wallet?.balance ?? 0}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {u.id !== me?.user?.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await authedFetch(`/api/v1/admin/users/${u.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                accountStatus: u.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED',
                                reason: 'Moderated from Admin Console',
                              }),
                            });
                            loadTab();
                          }}
                          className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700"
                        >
                          {u.accountStatus === 'SUSPENDED' ? 'Restore' : 'Suspend'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-base font-semibold">Player Reports</h3>
            {reportsList.map((rep) => (
              <div key={rep.id} className="py-2 flex items-center justify-between text-xs border-b border-slate-200 dark:border-slate-800">
                <span>
                  #{rep.id} Reported User #{rep.reportedUserId}: {rep.reason} ({rep.status})
                </span>
                {rep.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await authedFetch(`/api/v1/admin/reports/${rep.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'REVIEWED', resolutionNotes: 'Reviewed' }),
                      });
                      loadTab();
                    }}
                    className="px-3 py-1 rounded bg-emerald-600 text-white"
                  >
                    Mark Reviewed
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GAMES */}
      {tab === 'games' && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
          {gamesList.map((g) => (
            <div key={g.id} className="py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-mono font-semibold text-slate-900 dark:text-white">
                  {g.variantCode} ({g.rulesetVersion}) · {g.status} · {g.moveCount} moves
                </p>
                <p className="text-slate-500">
                  P1 #{g.playerOneId} vs {g.isVsPracticeBot ? 'Bot' : `P2 #${g.playerTwoId}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openGame(g.id)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Inspect Board
              </button>
            </div>
          ))}
        </div>
      )}

      {/* SUPPORT */}
      {tab === 'support' && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          {ticketsList.map((tk) => (
            <div key={tk.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-semibold text-slate-900 dark:text-white">
                  #{tk.id} {tk.subject} (User #{tk.userId})
                </span>
                <span>{tk.status}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{tk.message}</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={ticketReplies[tk.id] ?? tk.adminResponse ?? ''}
                  onChange={(e) =>
                    setTicketReplies((prev) => ({ ...prev, [tk.id]: e.target.value }))
                  }
                  placeholder="Response..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await authedFetch(`/api/v1/admin/support/${tk.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({
                        status: 'RESOLVED',
                        adminResponse: ticketReplies[tk.id] || 'Resolved',
                      }),
                    });
                    loadTab();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  Resolve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4 max-w-2xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                {t.admin.settingsMgmt.creditNameEn}
              </label>
              <input
                type="text"
                value={creditNameEn}
                onChange={(e) => setCreditNameEn(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                {t.admin.settingsMgmt.creditNameAm}
              </label>
              <input
                type="text"
                value={creditNameAm}
                onChange={(e) => setCreditNameAm(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">
              {t.admin.settingsMgmt.defaultEntryFee}
            </label>
            <input
              type="number"
              min={0}
              value={defaultEntryFee}
              onChange={(e) => setDefaultEntryFee(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">
              {t.admin.settingsMgmt.announcementEn}
            </label>
            <input
              type="text"
              value={announcementEn}
              onChange={(e) => setAnnouncementEn(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">
              {t.admin.settingsMgmt.announcementAm}
            </label>
            <input
              type="text"
              value={announcementAm}
              onChange={(e) => setAnnouncementAm(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
          >
            {t.admin.settingsMgmt.saveBtn}
          </button>
        </form>
      )}
    </div>
  );
};
