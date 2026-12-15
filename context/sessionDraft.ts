import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './auth-context';

// Tras un 401 o una renovación en otra pestaña, solo la misma cuenta recupera el borrador en memoria.
const mounted = new Map<string, unknown>();
let recovery: { owner: string; values: Map<string, unknown> } | undefined;

export function preserveFormOnExpiry(owner?: string) {
  recovery = owner && mounted.size ? { owner, values: new Map(mounted) } : undefined;
}

export function clearRecoveredFormUnless(owner?: string) {
  if (owner !== recovery?.owner) recovery = undefined;
}

export function useFormState<T>(key: string, initial: T | (() => T)) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const id = pathname + '/' + key;
  const [value, setValue] = useState<T>(() => {
    if (recovery && recovery.owner === user?.id && recovery.values.has(id)) {
      return recovery.values.get(id) as T;
    }
    return initial instanceof Function ? initial() : initial;
  });

  useEffect(() => {
    recovery?.values.delete(id);
    mounted.set(id, value);
    return () => {
      mounted.delete(id);
    };
  }, [id, value]);

  return [value, setValue] as const;
}
