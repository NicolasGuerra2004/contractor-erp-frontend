import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import {
  cancelSessionRequests,
  erpApi,
  getApiErrorMessage,
  onSessionExpired,
  TOKEN_KEY,
} from '../api/erpApi';
import type { AuthResponse, AuthSession, User } from '../types/auth.types';
import { AuthContext } from './auth-context';
import { clearRecoveredFormUnless, preserveFormOnExpiry } from './sessionDraft';

const signedOut = { status: 'not-authenticated', user: null } as const;
const checking = { status: 'checking', user: null } as const;

function authenticatedUser(data: AuthResponse): User {
  if (
    typeof data?.token !== 'string' ||
    !data.token.trim() ||
    typeof data.id !== 'string' ||
    !data.id ||
    typeof data.email !== 'string' ||
    !data.email ||
    typeof data.full_name !== 'string' ||
    !data.full_name ||
    data.is_active !== true ||
    !Array.isArray(data.roles)
  ) {
    throw new Error('Respuesta de autenticación inválida');
  }

  const { id, email, full_name, is_active, roles } = data;
  return { id, email, full_name, is_active, roles };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSession>(() =>
    localStorage.getItem(TOKEN_KEY) ? checking : signedOut,
  );
  const [attempt, setAttempt] = useState(0);

  const clearSession = useCallback(
    (error?: string) => {
      cancelSessionRequests();
      if (!error) clearRecoveredFormUnless();
      localStorage.removeItem(TOKEN_KEY);
      queryClient.clear();
      setSession({ ...signedOut, error });
    },
    [queryClient],
  );

  const logout = useCallback(() => {
    clearSession();
    if (window.location.pathname !== '/login') window.location.assign('/login');
  }, [clearSession]);

  const owner = session.user?.id;
  useEffect(
    () =>
      onSessionExpired((message) => {
        if (owner) preserveFormOnExpiry(owner);
        clearSession(message);
      }),
    [clearSession, owner],
  );

  const preserveDraft = useEffectEvent(() => {
    if (owner) preserveFormOnExpiry(owner);
  });

  useEffect(() => {
    let request: AbortController | undefined;

    async function restore(token: string, renew: boolean) {
      const controller = new AbortController();
      request = controller;
      const { signal } = controller;
      try {
        const { data } = await erpApi.get<AuthResponse>('/auth/check-status', { signal });
        if (signal.aborted || localStorage.getItem(TOKEN_KEY) !== token) return;
        const user = authenticatedUser(data);
        clearRecoveredFormUnless(user.id);
        // Al sincronizar pestañas, evitar que cada una renueve el JWT de la otra.
        if (renew) localStorage.setItem(TOKEN_KEY, data.token);
        setSession({ status: 'authenticated', user });
      } catch (error) {
        if (signal.aborted || localStorage.getItem(TOKEN_KEY) !== token) return;
        setSession({ status: 'unavailable', user: null, error: getApiErrorMessage(error) });
      }
    }

    const token = localStorage.getItem(TOKEN_KEY);
    if (token) void restore(token, true);

    function syncSession(event: StorageEvent) {
      if (event.storageArea !== localStorage || (event.key !== TOKEN_KEY && event.key !== null))
        return;
      request?.abort();
      const current = localStorage.getItem(TOKEN_KEY);
      if (current) preserveDraft();
      else clearRecoveredFormUnless();
      cancelSessionRequests();
      queryClient.clear();
      setSession(current ? checking : signedOut);
      if (current) void restore(current, false);
    }

    window.addEventListener('storage', syncSession);
    return () => {
      request?.abort();
      window.removeEventListener('storage', syncSession);
    };
  }, [attempt, queryClient]);

  function retry() {
    setSession(localStorage.getItem(TOKEN_KEY) ? checking : signedOut);
    setAttempt((value) => value + 1);
  }

  async function login(email: string, password: string) {
    const previous = localStorage.getItem(TOKEN_KEY);
    const { data } = await erpApi.post<AuthResponse>('/auth/login', { email, password });
    if (localStorage.getItem(TOKEN_KEY) !== previous) return;
    const user = authenticatedUser(data);
    clearRecoveredFormUnless(user.id);
    localStorage.setItem(TOKEN_KEY, data.token);
    setSession({ status: 'authenticated', user });
  }

  async function changePassword(currentPassword: string, newPassword: string) {
    await erpApi.patch('/auth/change-password', { currentPassword, newPassword });
    clearSession();
    window.alert(
      'La contraseña se cambió correctamente. Las sesiones anteriores quedaron invalidadas. Inicia sesión con tu nueva contraseña.',
    );
    window.location.replace('/login');
  }

  return (
    <AuthContext.Provider value={{ ...session, login, changePassword, logout, retry }}>
      {children}
    </AuthContext.Provider>
  );
}
