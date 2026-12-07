import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from './api/auth.js';
import { setAuthToken, setUnauthorizedHandler } from './api/request.js';

// localStorage holds exactly { token, user } under this key: never the
// password, nothing else.
const STORAGE_KEY = 'readinglist.session';

function readStoredSession() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (typeof stored?.token === 'string' && stored.user) {
      return { token: stored.token, user: stored.user };
    }
  } catch {
    // A broken value is treated like no session at all
  }
  return null;
}

// Read once when this module loads, i.e. before any component renders and
// therefore before the first request of a reloaded page.
const initialSession = readStoredSession();
setAuthToken(initialSession?.token ?? null);

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(initialSession);
  // A short message for the login page, e.g. after the session expired
  const [notice, setNotice] = useState('');

  // The one place where a session starts or ends: state, storage and the
  // request helper are always changed together.
  const saveSession = useCallback((next) => {
    setAuthToken(next?.token ?? null);
    if (next) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: next.token, user: next.user }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    setSession(next);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const { token, user } = await authApi.login(email, password);
      setNotice('');
      saveSession({ token, user });
      return user;
    },
    [saveSession],
  );

  // Registration does not return a token, so the new account logs in next
  const register = useCallback(
    async (email, password) => {
      await authApi.register(email, password);
      return login(email, password);
    },
    [login],
  );

  const logout = useCallback(
    (message = '') => {
      setNotice(message);
      saveSession(null);
    },
    [saveSession],
  );

  // A 401 to a request that carried the token: the session is over.
  // ProtectedRoute then sends the user to the login page.
  useEffect(() => {
    setUnauthorizedHandler(() => logout('Your session has expired. Please log in again.'));
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const token = session?.token ?? null;

  // After a reload, ask the server who the token belongs to. This refreshes
  // the stored user (e.g. a changed role) and, if the token has expired in
  // the meantime, the 401 handler above logs out.
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    authApi
      .getMe(controller.signal)
      .then((user) => saveSession({ token, user }))
      .catch(() => {
        // 401 is handled by the unauthorized handler; other errors keep the session
      });
    return () => controller.abort();
  }, [token, saveSession]);

  const value = useMemo(
    () => ({ user: session?.user ?? null, token, notice, login, register, logout }),
    [session, token, notice, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// useAuth() gives { user, token, notice, login, register, logout }
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
