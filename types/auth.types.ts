export interface User {
  id: string;
  email: string;
  full_name: string;
  roles: string[];
}

export interface AuthResponse {
  token: string;
  user?: User;
  id?: string;
  email?: string;
  full_name?: string;
  roles?: string[];
}

export type AuthStatus = 'checking' | 'authenticated' | 'not-authenticated';