import { useState } from 'react';
import { useFormState } from '../../context/sessionDraft';
import type { DebtAction, OpenDebt } from './model';

export function useDebtActions() {
  const [action, setAction] = useFormState<DebtAction | undefined>('debt-action', undefined);
  const [notice, setNotice] = useState('');
  const open: OpenDebt = (next) => {
    setNotice('');
    setAction(next);
  };
  const close = () => setAction(undefined);
  function done(message: string) {
    close();
    setNotice(message);
  }
  return { action, open, close, notice, done };
}
