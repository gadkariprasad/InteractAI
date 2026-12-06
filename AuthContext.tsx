import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  apiRequest,
  getStoredDemoToken,
  setAccessTokenProvider,
  setStoredDemoToken,
} from '../services/apiClient';
import { isFrontendSupabaseConfigured, supabase } from '../services/supabaseClient';
import type {
  NotificationLogRecord,
  ReminderRecord,
  SystemStatus,
  Theme,
  UserProfile,
} from '../types/interactai';
import { useToast } from './ToastContext';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  systemStatus: SystemStatus | null;
  dueReminders: ReminderRecord[];
  refreshProfile: () => Promise<void>;
  refreshRemindersCheck: () => Promise<void>;
  dismissDueReminder: (id: string) => Promise<void>;
  updateCreditsLocally: (newBalance: number, streakCount?: number) => void;
  demoQuickLogin: () => Promise<UserProfile>;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, fullName: string) => Promise<{ needsVerification?: boolean }>;
  requestPasswordReset: (email: string, newPassword?: string) => Promise<string>;
  logout: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyThemeToDocument(theme?: Theme): void {
  document.documentElement.dataset.theme = theme ?? 'cosmic-dark';
  if (theme === 'slate-light') {
    document.documentElement.classList.remove('dark');
  } else {
    document.documentElement.classList.add('dark');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { pushToast } = useToast();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [dueReminders, setDueReminders] = useState<ReminderRecord[]>([]);

  const loadSystemStatus = useCallback(async () => {
    try {
      const status = await apiRequest<SystemStatus>('/health', {}, false);
      setSystemStatus(status);
      return status;
    } catch {
      const fallback: SystemStatus = {
        status: 'offline',
        mode: 'demo',
        geminiConfigured: false,
        supabaseConfigured: false,
        geminiModel: null,
      };
      setSystemStatus(fallback);
      return fallback;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const res = await apiRequest<{ profile: UserProfile }>('/auth/profile');
    setUser(res.profile);
    applyThemeToDocument(res.profile.theme);
  }, []);

  const checkDueReminders = useCallback(async () => {
    try {
      const result = await apiRequest<{
        dueReminders: ReminderRecord[];
        dispatchedLogs: NotificationLogRecord[];
      }>('/reminders/check-due', { method: 'POST' });

      setDueReminders(result.dueReminders ?? []);

      if (Array.isArray(result.dispatchedLogs) && result.dispatchedLogs.length > 0) {
        const externalChannels = result.dispatchedLogs
          .filter((l) => l.channel !== 'in_app' && l.status !== 'failed')
          .map((l) => l.channel.toUpperCase());
        if (externalChannels.length > 0) {
          pushToast({
            title: `Reminder dispatched via ${Array.from(new Set(externalChannels)).join(' & ')}`,
            description: result.dispatchedLogs[0]?.subject,
            variant: 'reminder',
          });
        }
      }
    } catch {
      // Ignore transient polling failures
    }
  }, [pushToast]);

  const updateCreditsLocally = useCallback((newBalance: number, streakCount?: number) => {
    setUser((prev) =>
      prev
        ? {
            ...prev,
            credits_balance: newBalance,
            streak_count: streakCount ?? prev.streak_count,
          }
        : prev,
    );
  }, []);

  // Configure token provider and hydrate initial session
  useEffect(() => {
    let mounted = true;

    setAccessTokenProvider(async () => {
      if (isFrontendSupabaseConfigured && supabase) {
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token ?? null;
      }
      return getStoredDemoToken();
    });

    async function bootstrap() {
      const status = await loadSystemStatus();
      try {
        if (status.supabaseConfigured && isFrontendSupabaseConfigured && supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            await refreshProfile();
          }
        } else if (getStoredDemoToken()) {
          await refreshProfile();
        }
      } catch {
        setStoredDemoToken(null);
        if (mounted) setUser(null);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void bootstrap();

    if (isFrontendSupabaseConfigured && supabase) {
      const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (session) {
          try {
            await refreshProfile();
          } catch {
            setUser(null);
          }
        } else {
          setUser(null);
          applyThemeToDocument('cosmic-dark');
        }
      });
      return () => {
        mounted = false;
        listener.subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, [loadSystemStatus, refreshProfile]);

  // In-app reminder polling while authenticated (every 30s)
  useEffect(() => {
    if (!user) {
      setDueReminders([]);
      return;
    }
    void checkDueReminders();
    const timer = window.setInterval(() => {
      void checkDueReminders();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [user, checkDueReminders]);

  const dismissDueReminder = useCallback(
    async (id: string) => {
      const res = await apiRequest<{ creditsAwarded?: number; newBalance?: number }>(
        `/reminders/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'completed' }),
        },
      );
      setDueReminders((prev) => prev.filter((r) => r.id !== id));
      if (typeof res.newBalance === 'number') {
        updateCreditsLocally(res.newBalance);
      }
      pushToast({
        title:
          res.creditsAwarded && res.creditsAwarded > 0
            ? `Reminder completed (+${res.creditsAwarded} credits)`
            : 'Reminder marked completed',
        variant: 'success',
      });
    },
    [pushToast, updateCreditsLocally],
  );

  const demoQuickLogin = useCallback(async () => {
    const res = await apiRequest<{ accessToken: string; user: UserProfile }>(
      '/auth/demo-login',
      { method: 'POST' },
      false,
    );
    setStoredDemoToken(res.accessToken);
    setUser(res.user);
    applyThemeToDocument(res.user.theme);
    return res.user;
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      if (systemStatus?.supabaseConfigured && isFrontendSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message);
        await refreshProfile();
        return;
      }

      const res = await apiRequest<{ accessToken: string; user: UserProfile }>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
        false,
      );
      setStoredDemoToken(res.accessToken);
      setUser(res.user);
      applyThemeToDocument(res.user.theme);
    },
    [systemStatus, refreshProfile],
  );

  const signup = useCallback(
    async (email: string, password: string, fullName: string) => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      if (systemStatus?.supabaseConfigured && isFrontendSupabaseConfigured && supabase) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (error) throw new Error(error.message);
        if (!data.session) {
          return { needsVerification: true };
        }
        await refreshProfile();
        return {};
      }

      const res = await apiRequest<{ accessToken: string; user: UserProfile }>(
        '/auth/signup',
        {
          method: 'POST',
          body: JSON.stringify({ email, password, fullName, timezone: tz }),
        },
        false,
      );
      setStoredDemoToken(res.accessToken);
      setUser(res.user);
      applyThemeToDocument(res.user.theme);
      return {};
    },
    [systemStatus, refreshProfile],
  );

  const requestPasswordReset = useCallback(
    async (email: string, newPassword?: string) => {
      if (systemStatus?.supabaseConfigured && isFrontendSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth`,
        });
        if (error) throw new Error(error.message);
        return 'Password reset link sent to your email address.';
      }

      const res = await apiRequest<{ message: string }>(
        '/auth/reset-password',
        { method: 'POST', body: JSON.stringify({ email, newPassword }) },
        false,
      );
      return res.message;
    },
    [systemStatus],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    if (isFrontendSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setStoredDemoToken(null);
    setUser(null);
    setDueReminders([]);
    applyThemeToDocument('cosmic-dark');
  }, []);

  const updateProfile = useCallback(async (patch: Partial<UserProfile>) => {
    const res = await apiRequest<{ profile: UserProfile }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setUser(res.profile);
    applyThemeToDocument(res.profile.theme);
    return res.profile;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        systemStatus,
        dueReminders,
        refreshProfile,
        refreshRemindersCheck: checkDueReminders,
        dismissDueReminder,
        updateCreditsLocally,
        demoQuickLogin,
        login,
        signup,
        requestPasswordReset,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
