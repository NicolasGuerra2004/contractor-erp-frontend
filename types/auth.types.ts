export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  roles: ('admin' | 'user' | 'accountant')[];
}

export interface AuthResponse extends User {
  token: string;
}

export type AuthSession =
  | { status: 'checking'; user: null }
  | { status: 'not-authenticated'; user: null; error?: string }
  | { status: 'unavailable'; user: null; error: string }
  | { status: 'authenticated'; user: User };
