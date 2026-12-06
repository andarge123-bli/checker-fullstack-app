import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { getDictionary, type LanguageCode, type TranslationDictionary } from '../i18n/index.ts';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiFetch, ApiError } from '../utils/api.ts';

export type ActiveRoute =
  | 'overview'
  | 'play'
  | 'game'
  | 'tournaments'
  | 'leaderboard'
  | 'wallet'
  | 'friends'
  | 'support'
  | 'admin';

export interface PlatformBootstrap {
  variants: any[];
  rulesets: any[];
  settings: Record<string, any>;
}

export interface MePayload {
  user: {
    id: number;
    uid: string;
    email: string;
    role: string;
    accountStatus: string;
    suspensionReason: string | null;
  };
  profile: any;
  preferences: { language: LanguageCode; theme: 'dark' | 'light' };
  wallet: { id: number; userId: number; balance: number; lockedBalance?: number };
  recentGames: any[];
}

interface AppContextValue {
  firebaseUser: User | null;
  authLoading: boolean;
  signingIn: boolean;
  suspendedError: string | null;
  idToken: string | null;
  me: MePayload | null;
  bootstrap: PlatformBootstrap | null;
  language: LanguageCode;
  theme: 'dark' | 'light';
  t: TranslationDictionary;
  route: ActiveRoute;
  activeGameId: string | null;
  notifications: any[];
  socket: Socket | null;
  socketConnected: boolean;
  tutorialOpen: boolean;
  setTutorialOpen: (open: boolean) => void;
  setRoute: (r: ActiveRoute) => void;
  openGame: (gameId: string) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  setLanguage: (lang: LanguageCode) => Promise<void>;
  setTheme: (theme: 'dark' | 'light') => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  authedFetch: <T>(path: string, options?: RequestInit) => Promise<T>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [suspendedError, setSuspendedError] = useState<string | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);

  const [me, setMe] = useState<MePayload | null>(null);
  const [bootstrap, setBootstrap] = useState<PlatformBootstrap | null>(null);
  const [language, setLanguageState] = useState<LanguageCode>('am');
  const [theme, setThemeState] = useState<'dark' | 'light'>('dark');
  const [route, setRoute] = useState<ActiveRoute>('overview');
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  // Apply theme & lang attributes on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = language;
  }, [theme, language]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<PlatformBootstrap>('/api/v1/bootstrap');
      setBootstrap(data);
    } catch (err) {
      console.error('Bootstrap fetch failed:', err);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  const authedFetch = useCallback(
    async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      let token = tokenRef.current;
      if (auth.currentUser) {
        token = await auth.currentUser.getIdToken();
        tokenRef.current = token;
      }
      return apiFetch<T>(path, options, token);
    },
    []
  );

  const refreshMe = useCallback(async () => {
    if (!tokenRef.current) return;
    try {
      const data = await authedFetch<MePayload>('/api/v1/me');
      setMe(data);
      setSuspendedError(null);
      if (data.preferences?.language === 'am' || data.preferences?.language === 'en') {
        setLanguageState(data.preferences.language);
      }
      if (data.preferences?.theme === 'dark' || data.preferences?.theme === 'light') {
        setThemeState(data.preferences.theme);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ACCOUNT_SUSPENDED') {
        setSuspendedError(err.message);
        setMe(null);
      } else {
        console.error('Failed to fetch /me:', err);
      }
    }
  }, [authedFetch]);

  const refreshNotifications = useCallback(async () => {
    if (!tokenRef.current) return;
    try {
      const data = await authedFetch<{ notifications: any[] }>('/api/v1/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // Ignore notification fetch error
    }
  }, [authedFetch]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        tokenRef.current = null;
        setIdToken(null);
        setMe(null);
        setNotifications([]);
        setAuthLoading(false);
        return;
      }
      try {
        const token = await user.getIdToken();
        tokenRef.current = token;
        setIdToken(token);
        await refreshMe();
        await refreshNotifications();
      } catch (err) {
        console.error('Auth state init error:', err);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsubscribe();
  }, [refreshMe, refreshNotifications]);

  // Socket.IO lifecycle
  useEffect(() => {
    if (!idToken || suspendedError) {
      setSocket((prev) => {
        prev?.disconnect();
        return null;
      });
      setSocketConnected(false);
      return;
    }

    const s = io({
      auth: { token: idToken },
      transports: ['websocket', 'polling'],
    });

    s.on('connect', () => {
      setSocketConnected(true);
      refreshBootstrap();
    });
    s.on('disconnect', () => setSocketConnected(false));

    s.on('notification:new', () => {
      refreshNotifications();
      refreshMe();
    });

    s.on('matchmaking:matched', (payload: { gameId: string }) => {
      if (payload?.gameId) {
        setActiveGameId(payload.gameId);
        setRoute('game');
        refreshMe();
      }
    });

    s.on('challenge:accepted', (payload: { gameId: string }) => {
      if (payload?.gameId) {
        setActiveGameId(payload.gameId);
        setRoute('game');
        refreshMe();
      }
    });

    setSocket(s);

    return () => {
      s.disconnect();
      setSocketConnected(false);
    };
  }, [idToken, suspendedError, refreshNotifications, refreshMe]);

  const loginWithGoogle = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } finally {
      setSigningIn(false);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setMe(null);
    setRoute('overview');
    setActiveGameId(null);
  };

  const setLanguage = async (lang: LanguageCode) => {
    setLanguageState(lang);
    if (tokenRef.current) {
      try {
        await authedFetch('/api/v1/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ language: lang }),
        });
      } catch {
        // Best-effort persist
      }
    }
  };

  const setTheme = async (nextTheme: 'dark' | 'light') => {
    setThemeState(nextTheme);
    if (tokenRef.current) {
      try {
        await authedFetch('/api/v1/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ theme: nextTheme }),
        });
      } catch {
        // Best-effort persist
      }
    }
  };

  const openGame = (gameId: string) => {
    setActiveGameId(gameId);
    setRoute('game');
  };

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        authLoading,
        signingIn,
        suspendedError,
        idToken,
        me,
        bootstrap,
        language,
        theme,
        t: getDictionary(language),
        route,
        activeGameId,
        notifications,
        socket,
        socketConnected,
        tutorialOpen,
        setTutorialOpen,
        setRoute,
        openGame,
        loginWithGoogle,
        logout,
        setLanguage,
        setTheme,
        refreshMe,
        refreshBootstrap,
        refreshNotifications,
        authedFetch,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
