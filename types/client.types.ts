export interface ClientInput {
  requires_order?: boolean;
  rut: string;
  name: string;
  email?: string | null;
  phone?: string | null;
}

export interface Client extends ClientInput {
  updated_at?: string;
  id: string;
}

export interface Page<T> {
  data: T[];
  meta: { total: number; limit: number; offset: number };
}
