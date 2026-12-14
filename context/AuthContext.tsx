import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { erpApi } from '../api/erpApi';
import type { AuthResponse, AuthStatus, User } from '../types/auth.types';
import { AuthContext } from './auth-context';

function extractUser(data: AuthResponse): User {
  if (data.user) {
    return data.user;
  }

  return {
    id: data.id ?? '',
    email: data.email ?? '',
    full_name: data.full_name ?? '',
    roles: data.roles ?? [],
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() =>
    localStorage.getItem('erp_token') ? 'checking' : 'not-authenticated',
  );

  const logout = useCallback(() => {
    localStorage.removeItem('erp_token');
    setUser(null);
    setStatus('not-authenticated');
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('erp_token')) {
      return;
    }

    void erpApi
      .get<AuthResponse>('/auth/check-status')
      .then(({ data }) => {
        localStorage.setItem('erp_token', data.token);
        setUser(extractUser(data));
        setStatus('authenticated');
      })
      .catch(logout);
  }, [logout]);

  const login = async (email: string, password: string) => {
    const { data } = await erpApi.post<AuthResponse>('/auth/login', {
      email,
      password,
    });
    localStorage.setItem('erp_token', data.token);
    setUser(extractUser(data));
    setStatus('authenticated');
  };

  return (
    <AuthContext.Provider value={{ user, status, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}