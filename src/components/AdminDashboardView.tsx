import {
  Ban,
  Bell,
  Coins,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sliders,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { formatLocalizedDateTime, formatLocalizedNumber } from '../i18n/index.ts';

type AdminTab =
  | 'overview'
  | 'wallets'
  | 'rules'
  | 'users'
  | 'games'
  | 'tournaments'
  | 'support'
  | 'settings';

const TIME_CONTROL_PRESETS = [180, 300, 600, 900, 1200, 1800];

export const AdminDashboardView: React.FC = () => {
  const { me, bootstrap, t, language, authedFetch, openGame, refreshBootstrap, refreshMe } =
    useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loadingTab, setLoadingTab] = useState(false);
  const [overview, setOverview] = useState<any>(null);
  const [walletOverview, setWalletOverview] = useState<any>(null);
  const [rulesData, setRulesData] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [reportsList, setReportsList] = useState<any[]>([]);
  const [gamesList, setGamesList] = useState<any[]>([]);
  const [tournamentsList, setTournamentsList] = useState<any[]>([]);
  const [selectedTournament, setSelectedTournament] = useState<any | null>(null);
  const [ticketsList, setTicketsList] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Screenshot preview modal
  const [previewScreenshot, setPreviewScreenshot] = useState<string | null>(null);

  // Broadcast / Direct Notification state
  const [broadcastTargetId, setBroadcastTargetId] = useState<string>('ALL');
  const [broadcastTitleEn, setBroadcastTitleEn] = useState('');
  const [broadcastTitleAm, setBroadcastTitleAm] = useState('');
  const [broadcastBodyEn, setBroadcastBodyEn] = useState('');
  const [broadcastBodyAm, setBroadcastBodyAm] = useState('');

  // Wallet filters & adjustment state
  const [depositStatusFilter, setDepositStatusFilter] = useState('PENDING');
  const [withdrawStatusFilter, setWithdrawStatusFilter] = useState('PENDING');
  const [adjUserId, setAdjUserId] = useState<number>(0);
  const [adjAction, setAdjAction] = useState<'ADMIN_CREDIT' | 'ADMIN_DEBIT'>('ADMIN_CREDIT');
  const [adjAmount, setAdjAmount] = useState('100');
  const [adjReason, setAdjReason] = useState('');
  const [rejectReasons, setRejectReasons] = useState<Record<number, string>>({});
  const [withdrawReasons, setWithdrawReasons] = useState<Record<number, string>>({});
  const [withdrawRefs, setWithdrawRefs] = useState<Record<number, string>>({});
  const [txFilterType, setTxFilterType] = useState('ALL');
  const [txFilterPlayer, setTxFilterPlayer] = useState('');

  // Users & Reports filters
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [userStatusFilter, setUserStatusFilter] = useState('ALL');

  // Games moderation
  const [gameStatusFilter, setGameStatusFilter] = useState('ALL');
  const [gameCancelReasons, setGameCancelReasons] = useState<Record<string, string>>({});

  // Tournaments admin creation & cancel
  const [tourneyName, setTourneyName] = useState('');
  const [tourneyDesc, setTourneyDesc] = useState('');
  const [tourneyFormat, setTourneyFormat] = useState<'SINGLE_ELIMINATION' | 'ROUND_ROBIN' | 'SWISS'>(
    'SINGLE_ELIMINATION'
  );
  const [tourneyMaxPlayers, setTourneyMaxPlayers] = useState(8);
  const [tourneyEntryFee, setTourneyEntryFee] = useState(25);
  const [tourneyCancelReasons, setTourneyCancelReasons] = useState<Record<number, string>>({});

  // Draft ruleset state (single Dama mode)
  const [draftVersion, setDraftVersion] = useState('RUSSIAN_V2');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftEntryFee, setDraftEntryFee] = useState(10);
  const [draftFlyingKings, setDraftFlyingKings] = useState(true);
  const [draftBackwardCap, setDraftBackwardCap] = useState(true);

  // Settings state
  const [stakeOptions, setStakeOptions] = useState<number[]>(
    bootstrap?.settings?.matchmaking?.stakeOptions || [10, 25, 50, 100]
  );
  const [newStakeInput, setNewStakeInput] = useState('');
  const [winnerPayoutPercent, setWinnerPayoutPercent] = useState(
    String(bootstrap?.settings?.matchmaking?.winnerPayoutPercent ?? 100)
  );
  const [allowedTimeControls, setAllowedTimeControls] = useState<number[]>(
    bootstrap?.settings?.matchmaking?.allowedTimeControls || [180, 300, 600, 900]
  );
  const [maxRatingGap, setMaxRatingGap] = useState(
    String(bootstrap?.settings?.matchmaking?.maxRatingGap ?? 400)
  );

  const [cbeEnabled, setCbeEnabled] = useState(
    bootstrap?.settings?.payment_settings?.cbeEnabled !== false
  );
  const [cbeAccountNumber, setCbeAccountNumber] = useState(
    bootstrap?.settings?.payment_settings?.cbeAccountNumber || ''
  );
  const [cbeAccountName, setCbeAccountName] = useState(
    bootstrap?.settings?.payment_settings?.cbeAccountName || ''
  );
  const [telebirrEnabled, setTelebirrEnabled] = useState(
    bootstrap?.settings?.payment_settings?.telebirrEnabled !== false
  );
  const [telebirrPhone, setTelebirrPhone] = useState(
    bootstrap?.settings?.payment_settings?.telebirrPhone || ''
  );
  const [telebirrName, setTelebirrName] = useState(
    bootstrap?.settings?.payment_settings?.telebirrName || ''
  );
  const [telegramSupportUrl, setTelegramSupportUrl] = useState(
    bootstrap?.settings?.payment_settings?.telegramSupportUrl || ''
  );
  const [minDepositBirr, setMinDepositBirr] = useState(
    String(bootstrap?.settings?.payment_settings?.minDepositBirr ?? 10)
  );
  const [minWithdrawalBirr, setMinWithdrawalBirr] = useState(
    String(bootstrap?.settings?.payment_settings?.minWithdrawalBirr ?? 10)
  );

  const [platformControls, setPlatformControls] = useState({
    maintenanceMode: Boolean(bootstrap?.settings?.platform_controls?.maintenanceMode),
    practiceBotEnabled: bootstrap?.settings?.platform_controls?.practiceBotEnabled !== false,
    allowMatchmaking: bootstrap?.settings?.platform_controls?.allowMatchmaking !== false,
    allowChallenges: bootstrap?.settings?.platform_controls?.allowChallenges !== false,
    allowDeposits: bootstrap?.settings?.platform_controls?.allowDeposits !== false,
    allowWithdrawals: bootstrap?.settings?.platform_controls?.allowWithdrawals !== false,
  });

  const [creditNameEn, setCreditNameEn] = useState(
    bootstrap?.settings?.credit_display?.nameEn || 'Birr'
  );
  const [creditNameAm, setCreditNameAm] = useState(
    bootstrap?.settings?.credit_display?.nameAm || 'ብር'
  );
  const [announcementEn, setAnnouncementEn] = useState(
    bootstrap?.settings?.announcement?.en || ''
  );
  const [announcementAm, setAnnouncementAm] = useState(
    bootstrap?.settings?.announcement?.am || ''
  );

  // Support reply & status drafts
  const [ticketReplies, setTicketReplies] = useState<Record<number, string>>({});
  const [ticketStatuses, setTicketStatuses] = useState<Record<number, string>>({});
  const [ratingDrafts, setRatingDrafts] = useState<Record<number, string>>({});

  const role = me?.user?.role || 'PLAYER';
  const isFullAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const canModerate = ['MODERATOR', 'ADMIN', 'SUPER_ADMIN'].includes(role);
  const canManageTournaments = ['TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'].includes(role);
  const canSupport = ['SUPPORT', 'ADMIN', 'SUPER_ADMIN'].includes(role);

  useEffect(() => {
    if (!bootstrap?.settings) return;
    const mm = bootstrap.settings.matchmaking || {};
    const ps = bootstrap.settings.payment_settings || {};
    const cd = bootstrap.settings.credit_display || {};
    const ann = bootstrap.settings.announcement || {};
    const pc = bootstrap.settings.platform_controls || {};

    if (Array.isArray(mm.stakeOptions)) setStakeOptions(mm.stakeOptions);
    if (mm.winnerPayoutPercent !== undefined) setWinnerPayoutPercent(String(mm.winnerPayoutPercent));
    if (Array.isArray(mm.allowedTimeControls)) setAllowedTimeControls(mm.allowedTimeControls);
    if (mm.maxRatingGap !== undefined) setMaxRatingGap(String(mm.maxRatingGap));

    setCbeEnabled(ps.cbeEnabled !== false);
    if (ps.cbeAccountNumber !== undefined) setCbeAccountNumber(ps.cbeAccountNumber);
    if (ps.cbeAccountName !== undefined) setCbeAccountName(ps.cbeAccountName);
    setTelebirrEnabled(ps.telebirrEnabled !== false);
    if (ps.telebirrPhone !== undefined) setTelebirrPhone(ps.telebirrPhone);
    if (ps.telebirrName !== undefined) setTelebirrName(ps.telebirrName);
    if (ps.telegramSupportUrl !== undefined) setTelegramSupportUrl(ps.telegramSupportUrl);
    if (ps.minDepositBirr !== undefined) setMinDepositBirr(String(ps.minDepositBirr));
    if (ps.minWithdrawalBirr !== undefined) setMinWithdrawalBirr(String(ps.minWithdrawalBirr));

    setPlatformControls({
      maintenanceMode: Boolean(pc.maintenanceMode),
      practiceBotEnabled: pc.practiceBotEnabled !== false,
      allowMatchmaking: pc.allowMatchmaking !== false,
      allowChallenges: pc.allowChallenges !== false,
      allowDeposits: pc.allowDeposits !== false,
      allowWithdrawals: pc.allowWithdrawals !== false,
    });

    if (cd.nameEn !== undefined) setCreditNameEn(cd.nameEn);
    if (cd.nameAm !== undefined) setCreditNameAm(cd.nameAm);
    if (ann.en !== undefined) setAnnouncementEn(ann.en);
    if (ann.am !== undefined) setAnnouncementAm(ann.am);
  }, [bootstrap]);

  const loadTab = useCallback(async () => {
    setError(null);
    setLoadingTab(true);
    try {
      if (tab === 'overview') {
        const res = await authedFetch<any>('/api/v1/admin/overview');
        setOverview(res);
        if (canModerate) {
          const uRes = await authedFetch<{ users: any[] }>('/api/v1/admin/users');
          setUsersList(uRes.users || []);
        }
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
      } else if (tab === 'tournaments') {
        const tRes = await authedFetch<{ tournaments: any[] }>('/api/v1/tournaments');
        setTournamentsList(tRes.tournaments || []);
      } else if (tab === 'support') {
        const sRes = await authedFetch<{ tickets: any[] }>('/api/v1/admin/support');
        setTicketsList(sRes.tickets || []);
      }
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    } finally {
      setLoadingTab(false);
    }
  }, [tab, authedFetch, adjUserId, canModerate, t.common.errorGeneric]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const handleBroadcastNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch('/api/v1/admin/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: broadcastTargetId === 'ALL' ? null : Number(broadcastTargetId),
          titleEn: broadcastTitleEn.trim(),
          titleAm: (broadcastTitleAm || broadcastTitleEn).trim(),
          bodyEn: broadcastBodyEn.trim(),
          bodyAm: (broadcastBodyAm || broadcastBodyEn).trim(),
        }),
      });
      setBroadcastTitleEn('');
      setBroadcastTitleAm('');
      setBroadcastBodyEn('');
      setBroadcastBodyAm('');
      setStatusMsg(t.admin.broadcast.sentSuccess);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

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

  const handleReviewWithdrawal = async (withdrawalId: number, decision: 'APPROVED' | 'REJECTED') => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/wallets/withdrawals/${withdrawalId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reason:
            withdrawReasons[withdrawalId] || (decision === 'APPROVED' ? 'Sent to account' : ''),
          payoutReference: withdrawRefs[withdrawalId] || '',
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
    setError(null);
    try {
      const csv = await authedFetch<string>('/api/v1/admin/wallets/transactions/export');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'checkers-arena-wallet-transactions.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleToggleVariant = async (code: string, currentEnabled: boolean) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/variants/${code}`, {
        method: 'PATCH',
        body: JSON.stringify({ isEnabled: !currentEnabled }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
      await refreshBootstrap();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleCreateRulesetDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch('/api/v1/admin/rulesets', {
        method: 'POST',
        body: JSON.stringify({
          variantCode: 'RUSSIAN',
          versionCode: draftVersion,
          changeNotes: draftNotes,
          configJson: {
            versionCode: draftVersion,
            boardSize: 8,
            mandatoryCapture: true,
            backwardManCapture: draftBackwardCap,
            flyingKings: draftFlyingKings,
            midCapturePromotion: true,
            maxHalfMovesWithoutProgress: 30,
            defaultTimeControlSeconds: 300,
            defaultIncrementSeconds: 3,
            entryFeeCredits: Number(draftEntryFee),
          },
        }),
      });
      setDraftNotes('');
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handlePublishRuleset = async (id: number) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/rulesets/${id}/publish`, { method: 'POST' });
      setStatusMsg(t.common.successSaved);
      await loadTab();
      await refreshBootstrap();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleUpdateUserRole = async (userId: number, newRole: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleUpdateUserRating = async (userId: number, currentRating: number) => {
    setError(null);
    setStatusMsg(null);
    const nextRating = Number(ratingDrafts[userId] ?? currentRating);
    try {
      await authedFetch(`/api/v1/admin/users/${userId}/rating`, {
        method: 'PATCH',
        body: JSON.stringify({ russianRating: nextRating }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleToggleUserStatus = async (userId: number, currentStatus: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          accountStatus: currentStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED',
          reason: 'Moderated from Admin Console',
        }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleUpdateReport = async (reportId: number, status: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/reports/${reportId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNotes: `Marked ${status} by admin` }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleCancelGame = async (gameId: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/games/${gameId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          reason: gameCancelReasons[gameId] || 'Cancelled and refunded by administrator',
        }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
      await refreshMe();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      const now = Date.now();
      await authedFetch('/api/v1/tournaments', {
        method: 'POST',
        body: JSON.stringify({
          name: tourneyName,
          description: tourneyDesc,
          variantCode: 'RUSSIAN',
          format: tourneyFormat,
          maxPlayers: Number(tourneyMaxPlayers),
          entryFeeCredits: Number(tourneyEntryFee),
          registrationDeadline: new Date(now + 48 * 3600 * 1000).toISOString(),
          startDate: new Date(now + 72 * 3600 * 1000).toISOString(),
        }),
      });
      setTourneyName('');
      setTourneyDesc('');
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleStartTournament = async (id: number) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/tournaments/${id}/start`, { method: 'POST' });
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleCancelTournament = async (id: number) => {
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch(`/api/v1/admin/tournaments/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          reason: tourneyCancelReasons[id] || 'Cancelled by administrator',
        }),
      });
      setStatusMsg(t.admin.tournamentsMgmt.cancelledSuccess);
      await loadTab();
      await refreshMe();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleInspectTournament = async (id: number) => {
    setError(null);
    try {
      const details = await authedFetch<any>(`/api/v1/tournaments/${id}`);
      setSelectedTournament(details);
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleUpdateTicket = async (tk: any) => {
    setError(null);
    setStatusMsg(null);
    try {
      const nextStatus = ticketStatuses[tk.id] || (tk.status === 'OPEN' ? 'RESOLVED' : tk.status);
      await authedFetch(`/api/v1/admin/support/${tk.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          adminResponse: ticketReplies[tk.id] ?? tk.adminResponse ?? 'Updated by support',
        }),
      });
      setStatusMsg(t.common.successSaved);
      await loadTab();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const handleAddStake = () => {
    const num = Number(newStakeInput);
    if (!Number.isInteger(num) || num <= 0 || num > 1000000) return;
    if (!stakeOptions.includes(num)) {
      setStakeOptions((prev) => [...prev, num].sort((a, b) => a - b));
    }
    setNewStakeInput('');
  };

  const handleToggleTimeControl = (sec: number) => {
    setAllowedTimeControls((prev) => {
      if (prev.includes(sec)) {
        return prev.length > 1 ? prev.filter((x) => x !== sec) : prev;
      }
      return [...prev, sec].sort((a, b) => a - b);
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      await authedFetch('/api/v1/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          creditDisplay: { nameEn: creditNameEn, nameAm: creditNameAm, symbol: 'ETB' },
          matchmaking: {
            defaultEntryFeeCredits: stakeOptions[0] ?? 0,
            stakeOptions,
            winnerPayoutPercent: Math.min(100, Math.max(1, Number(winnerPayoutPercent) || 100)),
            allowedTimeControls: allowedTimeControls.length > 0 ? allowedTimeControls : [300],
            maxRatingGap: Math.min(2000, Math.max(50, Number(maxRatingGap) || 400)),
          },
          paymentSettings: {
            cbeEnabled,
            cbeAccountNumber: cbeAccountNumber.trim(),
            cbeAccountName: cbeAccountName.trim(),
            telebirrEnabled,
            telebirrPhone: telebirrPhone.trim(),
            telebirrName: telebirrName.trim(),
            telegramSupportUrl: telegramSupportUrl.trim(),
            minDepositBirr: Math.max(1, Number(minDepositBirr) || 10),
            minWithdrawalBirr: Math.max(1, Number(minWithdrawalBirr) || 10),
          },
          platformControls,
          announcement: { en: announcementEn, am: announcementAm },
        }),
      });
      setStatusMsg(t.common.successSaved);
      await refreshBootstrap();
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    }
  };

  const filteredDeposits = (walletOverview?.requests || []).filter((r: any) =>
    depositStatusFilter === 'ALL' ? true : r.status === depositStatusFilter
  );

  const filteredWithdrawals = (walletOverview?.withdrawals || []).filter((w: any) =>
    withdrawStatusFilter === 'ALL' ? true : w.status === withdrawStatusFilter
  );

  const filteredTx = (walletOverview?.transactions || []).filter((tx: any) => {
    if (txFilterType !== 'ALL' && tx.type !== txFilterType) return false;
    const q = txFilterPlayer.trim().toLowerCase();
    if (q) {
      const uid = String(tx.userId);
      const uname = (tx.profile?.username || '').toLowerCase();
      const dname = (tx.profile?.displayName || '').toLowerCase();
      const descText = (tx.description || '').toLowerCase();
      if (!uid.includes(q) && !uname.includes(q) && !dname.includes(q) && !descText.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const filteredUsers = usersList.filter((u) => {
    if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) return false;
    if (userStatusFilter !== 'ALL' && u.accountStatus !== userStatusFilter) return false;
    const q = userSearch.trim().toLowerCase();
    if (q) {
      const uid = String(u.id);
      const email = (u.email || '').toLowerCase();
      const uname = (u.profile?.username || '').toLowerCase();
      const dname = (u.profile?.displayName || '').toLowerCase();
      if (!uid.includes(q) && !email.includes(q) && !uname.includes(q) && !dname.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const filteredGames = gamesList.filter((g) =>
    gameStatusFilter === 'ALL' ? true : g.status === gameStatusFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {t.admin.title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.admin.subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              loadTab();
              refreshBootstrap();
            }}
            disabled={loadingTab}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTab ? 'animate-spin' : ''}`} />
            {t.admin.overviewMgmt.refreshBtn}
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            {me?.user?.email ? `${me.user.email} · ` : ''}
            {role}
          </span>
        </div>
      </div>

      {!isFullAdmin && (
        <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
          {t.admin.roleLimitedNotice}
        </div>
      )}

      {/* Tab Strip */}
      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        {(
          [
            ['overview', t.admin.tabs.overview],
            ...(isFullAdmin ? [['wallets', t.admin.tabs.wallets]] : []),
            ...(isFullAdmin ? [['rules', t.admin.tabs.rules]] : []),
            ...(canModerate ? [['users', t.admin.tabs.users]] : []),
            ...(canModerate ? [['games', t.admin.tabs.games]] : []),
            ...(canManageTournaments ? [['tournaments', t.admin.tabs.tournaments]] : []),
            ...(canSupport ? [['support', t.admin.tabs.support]] : []),
            ...(isFullAdmin ? [['settings', t.admin.tabs.settings]] : []),
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setStatusMsg(null);
              setError(null);
            }}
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
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {(
              [
                [t.admin.metrics.registeredUsers, overview.metrics.registeredUsers, canModerate ? 'users' : undefined],
                [t.admin.metrics.onlinePlayers, overview.metrics.onlinePlayers, undefined],
                [t.admin.metrics.activeGames, overview.metrics.activeGames, canModerate ? 'games' : undefined],
                [t.admin.metrics.completedGames, overview.metrics.completedGames, canModerate ? 'games' : undefined],
                [t.admin.metrics.pendingCreditReqs, overview.metrics.pendingCreditRequests, isFullAdmin ? 'wallets' : undefined],
                [t.admin.metrics.pendingWithdrawals, overview.metrics.pendingWithdrawalRequests ?? 0, isFullAdmin ? 'wallets' : undefined],
                [t.admin.metrics.openTickets, overview.metrics.openSupportTickets, canSupport ? 'support' : undefined],
                [t.admin.metrics.openReports, overview.metrics.openReports ?? 0, canModerate ? 'users' : undefined],
                [t.admin.metrics.totalTournaments, overview.metrics.totalTournaments ?? 0, canManageTournaments ? 'tournaments' : undefined],
                ...(isFullAdmin
                  ? [
                      [t.admin.metrics.totalWalletBirr, overview.metrics.totalWalletBirr ?? 0, 'wallets'],
                      [t.admin.metrics.totalLockedBirr, overview.metrics.totalLockedBirr ?? 0, 'wallets'],
                      [t.admin.metrics.totalApprovedDepositsBirr, overview.metrics.totalApprovedDepositsBirr ?? 0, 'wallets'],
                      [t.admin.metrics.totalPaidWithdrawalsBirr, overview.metrics.totalPaidWithdrawalsBirr ?? 0, 'wallets'],
                    ]
                  : []),
              ] as Array<[string, number, AdminTab | undefined]>
            ).map(([label, val, jumpTab], idx) => (
              <div
                key={idx}
                onClick={() => jumpTab && setTab(jumpTab)}
                className={`p-4 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 ${
                  jumpTab ? 'cursor-pointer hover:border-emerald-500/50 transition-colors' : ''
                }`}
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatLocalizedNumber(Number(val), language)}
                </p>
              </div>
            ))}
          </div>

          {/* Broadcast / Direct Notification */}
          {isFullAdmin && (
            <form
              onSubmit={handleBroadcastNotification}
              className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-500" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {t.admin.broadcast.title}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.broadcast.targetPlayer}
                  </label>
                  <select
                    value={broadcastTargetId}
                    onChange={(e) => setBroadcastTargetId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-sm"
                  >
                    <option value="ALL">{t.admin.broadcast.targetAll}</option>
                    {usersList.map((u) => (
                      <option key={u.id} value={String(u.id)}>
                        #{u.id} {u.profile?.displayName || u.email} (@{u.profile?.username || 'user'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.broadcast.titleEnLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={broadcastTitleEn}
                    onChange={(e) => setBroadcastTitleEn(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.broadcast.titleAmLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={broadcastTitleAm}
                    onChange={(e) => setBroadcastTitleAm(e.target.value)}
                    placeholder={broadcastTitleEn}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.broadcast.bodyEnLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={500}
                    value={broadcastBodyEn}
                    onChange={(e) => setBroadcastBodyEn(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.broadcast.bodyAmLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={broadcastBodyAm}
                    onChange={(e) => setBroadcastBodyAm(e.target.value)}
                    placeholder={broadcastBodyEn}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                {t.admin.broadcast.sendBtn}
              </button>
            </form>
          )}

          {/* Audit Logs */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.overviewMgmt.auditLogsTitle}
            </h2>
            {!overview.recentAuditLogs?.length ? (
              <p className="text-xs text-slate-500">{t.admin.overviewMgmt.noLogs}</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {overview.recentAuditLogs.map((log: any) => (
                  <div
                    key={log.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                  >
                    <span>
                      {log.actorName || `Actor #${log.actorUserId}`} · {log.action} · {log.targetType}:{log.targetId}
                    </span>
                    <span className="text-slate-500">
                      {formatLocalizedDateTime(log.createdAt, language)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* WALLET MANAGEMENT */}
      {tab === 'wallets' && walletOverview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* CBE/Telebirr Deposits */}
            <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {t.admin.walletMgmt.pendingDeposits}
                </h2>
                <select
                  value={depositStatusFilter}
                  onChange={(e) => setDepositStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-xs"
                >
                  <option value="PENDING">{t.admin.walletMgmt.filterStatusPending}</option>
                  <option value="ALL">{t.common.all}</option>
                  <option value="APPROVED">{t.admin.walletMgmt.filterStatusApproved}</option>
                  <option value="REJECTED">{t.admin.walletMgmt.filterStatusRejected}</option>
                </select>
              </div>
              {!filteredDeposits.length ? (
                <p className="text-xs text-slate-500">{t.wallet.noRequests}</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredDeposits.map((r: any) => (
                    <div key={r.id} className="py-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {r.profile?.displayName || `User #${r.userId}`} (@{r.profile?.username}) —{' '}
                            <span className="font-mono text-emerald-500">+{r.requestedAmount} ETB</span>{' '}
                            <span className="text-xs font-mono text-sky-500">({r.paymentMethod})</span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {r.status} · Balance: {r.currentBalance}
                            {r.transactionId ? ` · Tx: ${r.transactionId}` : ''}
                            {r.note ? ` · ${r.note}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {r.screenshotDataUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewScreenshot(r.screenshotDataUrl)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {t.admin.walletMgmt.viewScreenshotBtn}
                            </button>
                          )}
                          <span className="text-xs font-mono text-slate-500">
                            {formatLocalizedDateTime(r.createdAt, language)}
                          </span>
                        </div>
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
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap"
                          >
                            {t.admin.walletMgmt.approveAndAddBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewRequest(r.id, 'REJECTED')}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold whitespace-nowrap"
                          >
                            {t.admin.walletMgmt.rejectBtn}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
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
                      #{u.id} {u.profile?.displayName || u.email} (@{u.profile?.username || 'user'}) —{' '}
                      {u.wallet?.balance ?? 0} Birr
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

          {/* CBE/Telebirr Withdrawals */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.admin.walletMgmt.pendingWithdrawals}
              </h2>
              <select
                value={withdrawStatusFilter}
                onChange={(e) => setWithdrawStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-xs"
              >
                <option value="PENDING">{t.admin.walletMgmt.filterStatusPending}</option>
                <option value="ALL">{t.common.all}</option>
                <option value="APPROVED">{t.admin.walletMgmt.filterStatusApproved}</option>
                <option value="REJECTED">{t.admin.walletMgmt.filterStatusRejected}</option>
              </select>
            </div>
            {!filteredWithdrawals.length ? (
              <p className="text-sm text-slate-500">{t.wallet.noWithdrawals}</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredWithdrawals.map((w: any) => (
                  <div key={w.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {w.profile?.displayName || `User #${w.userId}`} (@{w.profile?.username}) —{' '}
                          <span className="font-mono text-amber-500">{w.amount} ETB</span>{' '}
                          <span className="text-xs font-mono text-sky-500">({w.paymentMethod})</span>
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          {w.status} · Account: {w.accountNumber} · Holder: {w.accountHolderName} ·
                          Locked: {w.lockedBalance} ETB
                        </p>
                      </div>
                      <span className="text-xs font-mono text-slate-500">
                        {formatLocalizedDateTime(w.createdAt, language)}
                      </span>
                    </div>

                    {w.status === 'PENDING' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder={t.admin.walletMgmt.payoutRefPlaceholder}
                          value={withdrawRefs[w.id] || ''}
                          onChange={(e) =>
                            setWithdrawRefs((prev) => ({ ...prev, [w.id]: e.target.value }))
                          }
                          className="min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-mono"
                        />
                        <input
                          type="text"
                          placeholder={t.admin.walletMgmt.reasonLabel}
                          value={withdrawReasons[w.id] || ''}
                          onChange={(e) =>
                            setWithdrawReasons((prev) => ({ ...prev, [w.id]: e.target.value }))
                          }
                          className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewWithdrawal(w.id, 'APPROVED')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          {t.admin.walletMgmt.approveAndMarkSentBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewWithdrawal(w.id, 'REJECTED')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          {t.admin.walletMgmt.rejectBtn}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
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
                  <option value="REQUEST_APPROVAL">REQUEST_APPROVAL</option>
                  <option value="WITHDRAWAL_LOCK">WITHDRAWAL_LOCK</option>
                  <option value="WITHDRAWAL_PAID">WITHDRAWAL_PAID</option>
                  <option value="WITHDRAWAL_REFUND">WITHDRAWAL_REFUND</option>
                  <option value="GAME_ENTRY">GAME_ENTRY</option>
                  <option value="GAME_WIN_PAYOUT">GAME_WIN_PAYOUT</option>
                  <option value="GAME_REFUND">GAME_REFUND</option>
                  <option value="ADMIN_CREDIT">ADMIN_CREDIT</option>
                  <option value="ADMIN_DEBIT">ADMIN_DEBIT</option>
                </select>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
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
                  {filteredTx.slice(0, 60).map((tx: any) => (
                    <tr key={tx.id}>
                      <td className="py-2 px-3">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {tx.profile?.displayName || `#${tx.userId}`}
                        </span>{' '}
                        <span className="font-mono text-slate-500">
                          {tx.profile?.username ? `@${tx.profile.username}` : ''}
                        </span>
                      </td>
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
                <div
                  key={a.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                >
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

          <div className="grid grid-cols-1 gap-6">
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
                <button
                  type="button"
                  onClick={() => handleToggleVariant(v.code, v.isEnabled)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                >
                  {t.admin.rulesMgmt.toggleBtn}
                </button>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                placeholder="Default Stake (Birr)"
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
                      {rs.versionCode} · {rs.status}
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
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={t.admin.usersMgmt.searchPlaceholder}
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
              />
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-xs"
              >
                <option value="ALL">{t.admin.usersMgmt.filterRole}</option>
                {['PLAYER', 'MODERATOR', 'SUPPORT', 'TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN'].map(
                  (r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  )
                )}
              </select>
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-xs"
              >
                <option value="ALL">{t.admin.usersMgmt.filterStatus}</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 px-3 text-left">ID / Email</th>
                    <th className="py-2 px-3 text-left">Role</th>
                    <th className="py-2 px-3 text-left">{t.common.status}</th>
                    <th className="py-2 px-3 text-left">Elo</th>
                    <th className="py-2 px-3 text-right">Wallet (Locked)</th>
                    <th className="py-2 px-3 text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          #{u.id} {u.profile?.displayName}{' '}
                          {u.profile?.username ? (
                            <span className="font-mono text-slate-500">@{u.profile.username}</span>
                          ) : null}
                        </p>
                        <p className="font-mono text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {role === 'SUPER_ADMIN' && u.id !== me?.user?.id ? (
                          <select
                            value={u.role}
                            onChange={(e) => handleUpdateUserRole(u.id, e.target.value)}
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
                      <td className="py-2.5 px-3 font-mono">
                        <span
                          className={
                            u.accountStatus === 'SUSPENDED' ? 'text-rose-500' : 'text-emerald-500'
                          }
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {isFullAdmin && u.profile ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={100}
                              max={3500}
                              value={ratingDrafts[u.id] ?? String(u.profile.russianRating ?? 1200)}
                              onChange={(e) =>
                                setRatingDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                              }
                              className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateUserRating(u.id, u.profile.russianRating ?? 1200)
                              }
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              {t.admin.usersMgmt.editRatingBtn}
                            </button>
                          </div>
                        ) : (
                          u.profile?.russianRating ?? 1200
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {u.wallet?.balance ?? 0} ETB ({u.wallet?.lockedBalance ?? 0})
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {isFullAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdjUserId(u.id);
                                  setTab('wallets');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                              >
                                <Coins className="w-3 h-3" />
                                {t.admin.usersMgmt.adjustWalletBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBroadcastTargetId(String(u.id));
                                  setTab('overview');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-500/40 text-sky-600 dark:text-sky-400"
                              >
                                <Bell className="w-3 h-3" />
                                {t.admin.usersMgmt.notifyBtn}
                              </button>
                            </>
                          )}
                          {u.id !== me?.user?.id && (
                            <button
                              type="button"
                              onClick={() => handleToggleUserStatus(u.id, u.accountStatus)}
                              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                            >
                              {u.accountStatus === 'SUSPENDED'
                                ? t.admin.usersMgmt.restoreBtn
                                : t.admin.usersMgmt.suspendBtn}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-base font-semibold">{t.admin.usersMgmt.reportsTitle}</h3>
            {reportsList.length === 0 ? (
              <p className="text-xs text-slate-500">-</p>
            ) : (
              reportsList.map((rep) => (
                <div
                  key={rep.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-200 dark:border-slate-800"
                >
                  <span>
                    #{rep.id} ·{' '}
                    {rep.reportedProfile?.displayName || `User #${rep.reportedUserId}`} (by{' '}
                    {rep.reporterProfile?.displayName || `#${rep.reporterId}`}):{' '}
                    <strong>{rep.reason}</strong> · <span className="font-mono">{rep.status}</span>
                  </span>
                  {rep.status === 'OPEN' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateReport(rep.id, 'REVIEWED')}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                      >
                        {t.admin.usersMgmt.markReviewedBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateReport(rep.id, 'ACTION_TAKEN')}
                        className="px-2.5 py-1 rounded bg-amber-600 text-white"
                      >
                        {t.admin.usersMgmt.takeActionBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateReport(rep.id, 'DISMISSED')}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                      >
                        {t.admin.usersMgmt.dismissBtn}
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* GAMES */}
      {tab === 'games' && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.tabs.games}
            </h2>
            <select
              value={gameStatusFilter}
              onChange={(e) => setGameStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-xs"
            >
              <option value="ALL">{t.admin.gamesMgmt.filterStatus}</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="FINISHED">FINISHED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          {!filteredGames.length ? (
            <p className="text-xs text-slate-500">{t.admin.gamesMgmt.noGames}</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredGames.map((g) => (
                <div
                  key={g.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-mono font-semibold text-slate-900 dark:text-white">
                      {t.game.damaTitle} · {g.status} · {g.moveCount} moves · {g.entryFeeCredits} ETB
                    </p>
                    <p className="text-slate-500">
                      {g.playerOne?.displayName || `P1 #${g.playerOneId}`} vs{' '}
                      {g.isVsPracticeBot
                        ? 'Practice Bot'
                        : g.playerTwo?.displayName || `P2 #${g.playerTwoId}`}
                      {' · '}
                      {formatLocalizedDateTime(g.createdAt, language)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {g.status === 'ACTIVE' && (
                      <>
                        <input
                          type="text"
                          placeholder={t.admin.gamesMgmt.cancelReasonPlaceholder}
                          value={gameCancelReasons[g.id] || ''}
                          onChange={(e) =>
                            setGameCancelReasons((prev) => ({ ...prev, [g.id]: e.target.value }))
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleCancelGame(g.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {t.admin.gamesMgmt.cancelRefundBtn}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => openGame(g.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 whitespace-nowrap"
                    >
                      {t.admin.gamesMgmt.inspectBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TOURNAMENTS */}
      {tab === 'tournaments' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateTournament}
            className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.tournaments.createTitle}
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <input
                type="text"
                required
                minLength={3}
                placeholder="Tournament Name"
                value={tourneyName}
                onChange={(e) => setTourneyName(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <select
                value={tourneyFormat}
                onChange={(e) => setTourneyFormat(e.target.value as any)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-sm"
              >
                <option value="SINGLE_ELIMINATION">{t.tournaments.formats.SINGLE_ELIMINATION}</option>
                <option value="ROUND_ROBIN">{t.tournaments.formats.ROUND_ROBIN}</option>
                <option value="SWISS">{t.tournaments.formats.SWISS}</option>
              </select>
              <input
                type="number"
                min={2}
                max={64}
                value={tourneyMaxPlayers}
                onChange={(e) => setTourneyMaxPlayers(Number(e.target.value))}
                placeholder="Max Players"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
              />
              <input
                type="number"
                min={0}
                value={tourneyEntryFee}
                onChange={(e) => setTourneyEntryFee(Number(e.target.value))}
                placeholder="Entry Fee (Birr)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <input
                type="text"
                placeholder="Description"
                value={tourneyDesc}
                onChange={(e) => setTourneyDesc(e.target.value)}
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
              >
                {t.tournaments.createBtn}
              </button>
            </div>
          </form>

          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.tournamentsMgmt.title}
            </h2>
            {!tournamentsList.length ? (
              <p className="text-xs text-slate-500">{t.tournaments.noTournaments}</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {tournamentsList.map((tm) => (
                  <div key={tm.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {tm.name}{' '}
                          <span className="text-xs font-mono text-amber-500">({tm.status})</span>
                        </p>
                        <p className="text-xs font-mono text-slate-500">
                          {tm.format} · {tm.playerCount}/{tm.maxPlayers} players ·{' '}
                          {tm.entryFeeCredits} ETB
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleInspectTournament(tm.id)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                        >
                          {t.tournaments.viewDetailsBtn}
                        </button>
                        {tm.status === 'REGISTRATION_OPEN' && (
                          <button
                            type="button"
                            onClick={() => handleStartTournament(tm.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            {t.tournaments.startTournamentBtn}
                          </button>
                        )}
                      </div>
                    </div>

                    {tm.status !== 'CANCELLED' && tm.status !== 'COMPLETED' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder={t.admin.tournamentsMgmt.cancelReasonPlaceholder}
                          value={tourneyCancelReasons[tm.id] || ''}
                          onChange={(e) =>
                            setTourneyCancelReasons((prev) => ({
                              ...prev,
                              [tm.id]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleCancelTournament(tm.id)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          {t.admin.tournamentsMgmt.cancelAndRefundBtn}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedTournament && (
            <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {selectedTournament.tournament.name} — {t.tournaments.standingsTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedTournament(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  {t.common.close}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(selectedTournament.standings || []).map((s: any, idx: number) => (
                    <div key={s.id} className="py-2 flex justify-between">
                      <span>
                        #{idx + 1} {s.profile?.displayName || `Player ${s.userId}`}
                      </span>
                      <span className="font-mono text-emerald-500">
                        {s.points} pts ({s.wins}W-{s.losses}L-{s.draws}D)
                      </span>
                    </div>
                  ))}
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(selectedTournament.matches || []).map((m: any) => (
                    <div key={m.id} className="py-2 flex justify-between font-mono">
                      <span>
                        R{m.roundNumber} M{m.matchOrder} · {m.status}
                      </span>
                      {m.gameId && (
                        <button
                          type="button"
                          onClick={() => openGame(m.gameId)}
                          className="text-emerald-500 hover:underline"
                        >
                          {t.admin.gamesMgmt.inspectBtn}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUPPORT */}
      {tab === 'support' && (
        <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          {ticketsList.length === 0 ? (
            <p className="text-xs text-slate-500">{t.admin.supportMgmt.noTickets}</p>
          ) : (
            ticketsList.map((tk) => (
              <div
                key={tk.id}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    #{tk.id} {tk.subject} — {tk.profile?.displayName || `User #${tk.userId}`}
                    {tk.profile?.username ? ` (@${tk.profile.username})` : ''}
                  </span>
                  <span className="text-slate-500">
                    {tk.status} · {formatLocalizedDateTime(tk.createdAt, language)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{tk.message}</p>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={ticketStatuses[tk.id] ?? tk.status}
                    onChange={(e) =>
                      setTicketStatuses((prev) => ({ ...prev, [tk.id]: e.target.value }))
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-xs"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                  <input
                    type="text"
                    value={ticketReplies[tk.id] ?? tk.adminResponse ?? ''}
                    onChange={(e) =>
                      setTicketReplies((prev) => ({ ...prev, [tk.id]: e.target.value }))
                    }
                    placeholder={t.admin.supportMgmt.replyPlaceholder}
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleUpdateTicket(tk)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {t.admin.supportMgmt.updateBtn}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SETTINGS */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="space-y-6 max-w-3xl">
          {/* Platform Feature Toggles */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.admin.settingsMgmt.platformControlsTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-rose-500/30 bg-rose-500/5">
                <input
                  type="checkbox"
                  checked={platformControls.maintenanceMode}
                  onChange={(e) =>
                    setPlatformControls((p) => ({ ...p, maintenanceMode: e.target.checked }))
                  }
                />
                <span className="font-medium text-rose-700 dark:text-rose-300">
                  {t.admin.settingsMgmt.maintenanceModeLabel}
                </span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={platformControls.practiceBotEnabled}
                  onChange={(e) =>
                    setPlatformControls((p) => ({ ...p, practiceBotEnabled: e.target.checked }))
                  }
                />
                <span>{t.admin.settingsMgmt.practiceBotEnabledLabel}</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={platformControls.allowMatchmaking}
                  onChange={(e) =>
                    setPlatformControls((p) => ({ ...p, allowMatchmaking: e.target.checked }))
                  }
                />
                <span>{t.admin.settingsMgmt.allowMatchmakingLabel}</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={platformControls.allowChallenges}
                  onChange={(e) =>
                    setPlatformControls((p) => ({ ...p, allowChallenges: e.target.checked }))
                  }
                />
                <span>{t.admin.settingsMgmt.allowChallengesLabel}</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={platformControls.allowDeposits}
                  onChange={(e) =>
                    setPlatformControls((p) => ({ ...p, allowDeposits: e.target.checked }))
                  }
                />
                <span>{t.admin.settingsMgmt.allowDepositsLabel}</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={platformControls.allowWithdrawals}
                  onChange={(e) =>
                    setPlatformControls((p) => ({ ...p, allowWithdrawals: e.target.checked }))
                  }
                />
                <span>{t.admin.settingsMgmt.allowWithdrawalsLabel}</span>
              </label>
            </div>
          </div>

          {/* Stake Options, Winner Payout, Time Controls & Elo Gap */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.settingsMgmt.stakesTitle}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {stakeOptions.map((amt) => (
                <div
                  key={amt}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-mono font-semibold"
                >
                  <span>{amt} ETB</span>
                  <button
                    type="button"
                    onClick={() => setStakeOptions((prev) => prev.filter((x) => x !== amt))}
                    className="hover:text-rose-500"
                    aria-label={`Remove ${amt}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {stakeOptions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStakeOptions([])}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 text-xs font-medium whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.admin.settingsMgmt.removeAllStakesBtn}
                </button>
              )}
            </div>

            {stakeOptions.length === 0 && (
              <p className="text-xs text-amber-500">{t.admin.settingsMgmt.emptyStakesHint}</p>
            )}

            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min={1}
                max={1000000}
                value={newStakeInput}
                onChange={(e) => setNewStakeInput(e.target.value)}
                placeholder={t.admin.settingsMgmt.stakeAddPlaceholder}
                className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
              />
              <button
                type="button"
                onClick={handleAddStake}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.admin.settingsMgmt.addStakeBtn}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {t.admin.settingsMgmt.winnerPayoutPercent}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={winnerPayoutPercent}
                  onChange={(e) => setWinnerPayoutPercent(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {t.admin.settingsMgmt.maxRatingGapLabel}
                </label>
                <input
                  type="number"
                  min={50}
                  max={2000}
                  value={maxRatingGap}
                  onChange={(e) => setMaxRatingGap(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="block text-xs text-slate-500">
                {t.admin.settingsMgmt.allowedTimesLabel}
              </label>
              <div className="flex flex-wrap gap-2">
                {TIME_CONTROL_PRESETS.map((sec) => {
                  const active = allowedTimeControls.includes(sec);
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleToggleTimeControl(sec)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-mono ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {Math.round(sec / 60)} {t.lobby.minutes}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CBE, Telebirr & Telegram Settings */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {t.admin.settingsMgmt.paymentMethodsTitle}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* CBE */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <input
                    type="checkbox"
                    checked={cbeEnabled}
                    onChange={(e) => setCbeEnabled(e.target.checked)}
                  />
                  {t.admin.settingsMgmt.cbeEnabledLabel}
                </label>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.settingsMgmt.cbeAccountNumberLabel}
                  </label>
                  <input
                    type="text"
                    value={cbeAccountNumber}
                    onChange={(e) => setCbeAccountNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.settingsMgmt.cbeAccountNameLabel}
                  </label>
                  <input
                    type="text"
                    value={cbeAccountName}
                    onChange={(e) => setCbeAccountName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>

              {/* Telebirr */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <input
                    type="checkbox"
                    checked={telebirrEnabled}
                    onChange={(e) => setTelebirrEnabled(e.target.checked)}
                  />
                  {t.admin.settingsMgmt.telebirrEnabledLabel}
                </label>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.settingsMgmt.telebirrPhoneLabel}
                  </label>
                  <input
                    type="text"
                    value={telebirrPhone}
                    onChange={(e) => setTelebirrPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.admin.settingsMgmt.telebirrNameLabel}
                  </label>
                  <input
                    type="text"
                    value={telebirrName}
                    onChange={(e) => setTelebirrName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-1">
                <label className="block text-xs text-slate-500 mb-1">
                  {t.admin.settingsMgmt.minDepositBirrLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  value={minDepositBirr}
                  onChange={(e) => setMinDepositBirr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-slate-500 mb-1">
                  {t.admin.settingsMgmt.minWithdrawalBirrLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  value={minWithdrawalBirr}
                  onChange={(e) => setMinWithdrawalBirr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-slate-500 mb-1">
                  {t.admin.settingsMgmt.telegramSupportUrlLabel}
                </label>
                <input
                  type="text"
                  value={telegramSupportUrl}
                  onChange={(e) => setTelegramSupportUrl(e.target.value)}
                  placeholder="https://t.me/..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
                />
              </div>
            </div>
          </div>

          {/* Labels & Announcements */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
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
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
            >
              {t.admin.settingsMgmt.saveBtn}
            </button>
          </div>
        </form>
      )}

      {/* Screenshot Preview Modal */}
      {previewScreenshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewScreenshot(null)}
        >
          <div
            className="max-w-xl w-full rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.wallet.screenshotLabel}
              </span>
              <button
                type="button"
                onClick={() => setPreviewScreenshot(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewScreenshot}
              alt="Payment receipt"
              className="w-full max-h-[75vh] object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
};
