export interface ClientInput {
  rut: string;
  name: string;
  email?: string | null;
  phone?: string | null;
}

export interface Client extends ClientInput {
  id: string;
}

export interface Page<T> {
  data: T[];
  meta: { total: number; limit: number; offset: number };
}
