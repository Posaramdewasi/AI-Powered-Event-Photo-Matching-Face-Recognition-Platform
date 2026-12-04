import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "../lib/supabaseClient";
import { authService } from "../services/authService";
import { userService } from "../services/userService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (activeSession) => {
    if (!activeSession?.access_token) {
      setUser(null);
      return null;
    }
    try {
      const profile = await userService.getProfile();
      setUser(profile);
      return profile;
    } catch (err) {
      console.error("[AuthContext] Failed to load profile:", err.message);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session: initialSession } }) => {
      if (!mounted) return;
      setSession(initialSession);
      await loadProfile(initialSession);
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        await loadProfile(nextSession);
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const login = async (credentials) => {
    const result = await authService.login(credentials);
    if (result?.session) {
      setSession(result.session);
    }
    if (result?.user) {
      setUser(result.user);
    } else if (result?.session) {
      await loadProfile(result.session);
    }
    return result;
  };

  const logout = async () => {
    await authService.logout();
    setSession(null);
    setUser(null);
  };

  const refreshProfile = async () => {
    if (!session) return null;
    return loadProfile(session);
  };

  const value = {
    session,
    accessToken: session?.access_token || null,
    user,
    loading,
    isAuthenticated: Boolean(session && user),
    isSupabaseConfigured,
    login,
    logout,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}

