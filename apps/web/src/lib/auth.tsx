import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { restoreSession, send, setAccessToken, setSessionLostHandler } from './api';
import type { SessionUser } from './types';

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Aplica a cor do escritório no tema (white label). */
function applyBrand(color?: string): void {
  const hex = (color ?? '#0f766e').replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  document.documentElement.style.setProperty('--brand', `${r} ${g} ${b}`);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const accept = useCallback((data: { accessToken: string; user: SessionUser }) => {
    setAccessToken(data.accessToken);
    applyBrand(data.user.office.primaryColor);
    setUser(data.user);
    return data.user;
  }, []);

  // Ao abrir o app, tenta recuperar a sessão pelo cookie de refresh.
  useEffect(() => {
    restoreSession<{ accessToken: string; user: SessionUser }>()
      .then((session) => (session ? accept(session) : setUser(null)))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
    setSessionLostHandler(() => {
      setAccessToken(null);
      setUser(null);
    });
  }, [accept]);

  const login = useCallback(
    async (email: string, password: string) => accept(await send('POST', '/auth/login', { email, password })),
    [accept],
  );

  const logout = useCallback(async () => {
    await send('POST', '/auth/logout').catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fora do AuthProvider');
  return ctx;
}
