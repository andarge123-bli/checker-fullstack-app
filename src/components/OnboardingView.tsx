import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';

export const OnboardingView: React.FC = () => {
  const { me, t, language, setLanguage, authedFetch, refreshMe, setTutorialOpen } = useApp();
  const [username, setUsername] = useState(me?.profile?.username || '');
  const [displayName, setDisplayName] = useState(me?.profile?.displayName || '');
  const [preferredVariant, setPreferredVariant] = useState<'RUSSIAN' | 'ETHIOPIAN'>(
    me?.profile?.preferredVariant || 'RUSSIAN'
  );
  const [bio, setBio] = useState(me?.profile?.bio || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await authedFetch('/api/v1/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          username,
          displayName,
          preferredVariant,
          bio,
          onboardingCompleted: true,
        }),
      });
      await refreshMe();
      setTutorialOpen(true);
    } catch (err: any) {
      setError(err?.message || t.common.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-stone-50 dark:bg-[#0B0F17]">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {t.onboarding.title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t.onboarding.subtitle}</p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            {t.onboarding.chooseLanguage}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setLanguage('am')}
              className={`py-2.5 px-4 rounded-lg text-sm font-medium border transition-colors ${
                language === 'am'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              አማርኛ (Amharic)
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`py-2.5 px-4 rounded-lg text-sm font-medium border transition-colors ${
                language === 'en'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.onboarding.usernameLabel}
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.onboarding.displayNameLabel}
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.onboarding.preferredVariantLabel}
            </label>
            <select
              value={preferredVariant}
              onChange={(e) => setPreferredVariant(e.target.value as 'RUSSIAN' | 'ETHIOPIAN')}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131924] text-slate-900 dark:text-white text-sm"
            >
              <option value="RUSSIAN">{t.landing.russianTitle}</option>
              <option value="ETHIOPIAN">{t.landing.ethiopianTitle}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.onboarding.bioLabel}
            </label>
            <textarea
              rows={2}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white text-sm"
            />
          </div>

          {error && <p className="text-sm text-rose-500">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors disabled:opacity-60"
          >
            {saving ? t.onboarding.saving : t.onboarding.completeBtn}
          </button>
        </form>
      </div>
    </div>
  );
};
