import { Search, UserPlus } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { formatLocalizedDateTime } from '../i18n/index.ts';

export const FriendsView: React.FC = () => {
  const { me, t, authedFetch, refreshMe } = useApp();
  const [data, setData] = useState<{ friends: any[]; incomingRequests: any[]; blocked: any[] }>({
    friends: [],
    incomingRequests: [],
    blocked: [],
  });
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [displayName, setDisplayName] = useState(me?.profile?.displayName || '');
  const [bio, setBio] = useState(me?.profile?.bio || '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadFriends = useCallback(async () => {
    const res = await authedFetch<any>('/api/v1/friends');
    setData(res);
  }, [authedFetch]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  useEffect(() => {
    if (!search.trim()) {
      setSearchResults([]);
      return;
    }
    authedFetch<{ players: any[] }>(`/api/v1/players?q=${encodeURIComponent(search)}`)
      .then((res) => setSearchResults(res.players || []))
      .catch(() => {});
  }, [search, authedFetch]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await authedFetch('/api/v1/profile', {
      method: 'PATCH',
      body: JSON.stringify({ displayName, bio }),
    });
    setSavedMsg(t.common.successSaved);
    refreshMe();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          {t.friends.title}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.friends.subtitle}</p>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Search & Add Friends */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.friends.searchPlayers}
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>

          {searchResults.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {searchResults.map((p) => (
                <div key={p.userId} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {p.displayName} <span className="text-xs font-mono text-slate-500">@{p.username}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await authedFetch('/api/v1/friends/request', {
                          method: 'POST',
                          body: JSON.stringify({ receiverId: p.userId }),
                        });
                        setSearch('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {t.friends.sendRequestBtn}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await authedFetch('/api/v1/blocks', {
                          method: 'POST',
                          body: JSON.stringify({ blockedId: p.userId }),
                        });
                        loadFriends();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                    >
                      {t.friends.blockBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Incoming Requests */}
          {data.incomingRequests.length > 0 && (
            <div className="pt-2 space-y-2">
              <h3 className="text-xs font-semibold text-slate-500">{t.friends.pendingRequests}</h3>
              {data.incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                >
                  <span className="text-sm font-medium">
                    {req.sender?.displayName || 'Player'}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await authedFetch(`/api/v1/friends/requests/${req.id}/respond`, {
                          method: 'POST',
                          body: JSON.stringify({ accept: true }),
                        });
                        loadFriends();
                      }}
                      className="px-3 py-1 rounded bg-emerald-600 text-white text-xs"
                    >
                      {t.lobby.acceptBtn}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await authedFetch(`/api/v1/friends/requests/${req.id}/respond`, {
                          method: 'POST',
                          body: JSON.stringify({ accept: false }),
                        });
                        loadFriends();
                      }}
                      className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs"
                    >
                      {t.lobby.rejectBtn}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Friends List */}
          <div className="pt-2 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.friends.friendsList}
            </h3>
            {data.friends.length === 0 ? (
              <p className="text-sm text-slate-500">{t.friends.noFriends}</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.friends.map((f) => (
                  <div key={f.userId} className="py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {f.displayName} <span className="text-xs font-mono text-slate-500">@{f.username}</span>
                      </p>
                      <p className="text-xs font-mono text-slate-500">
                        {f.isOnline ? 'Online' : 'Offline'} · Elo {f.russianRating}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await authedFetch(`/api/v1/friends/${f.userId}`, { method: 'DELETE' });
                        loadFriends();
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                    >
                      {t.friends.removeFriendBtn}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Profile Settings Card */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.onboarding.displayNameLabel}
          </h2>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={t.onboarding.bioLabel}
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          />
          {savedMsg && <p className="text-xs text-emerald-500">{savedMsg}</p>}
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            {t.common.save}
          </button>
        </form>
      </section>
    </div>
  );
};

export const SupportView: React.FC = () => {
  const { t, language, authedFetch } = useApp();
  const [tickets, setTickets] = useState<any[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = useCallback(async () => {
    const res = await authedFetch<{ tickets: any[] }>('/api/v1/support');
    setTickets(res.tickets || []);
  }, [authedFetch]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await authedFetch('/api/v1/support', {
        method: 'POST',
        body: JSON.stringify({ subject, message }),
      });
      setSubject('');
      setMessage('');
      await loadTickets();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          {t.support.title}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.support.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.support.newTicketTitle}
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              {t.support.subjectLabel}
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              {t.support.messageLabel}
            </label>
            <textarea
              required
              minLength={5}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            {t.support.submitBtn}
          </button>
        </form>

        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.support.myTicketsTitle}
          </h2>
          {tickets.length === 0 ? (
            <p className="text-sm text-slate-500">{t.support.noTickets}</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {tickets.map((tk) => (
                <div key={tk.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {tk.subject}
                    </p>
                    <span className="text-xs font-mono text-slate-500">
                      {tk.status} · {formatLocalizedDateTime(tk.createdAt, language)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{tk.message}</p>
                  {tk.adminResponse && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 pt-1">
                      {t.support.adminReplyLabel}: {tk.adminResponse}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
