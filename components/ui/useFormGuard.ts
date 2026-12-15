import { useCallback, useRef } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router-dom';

export function confirmDiscard(
  message = 'Hay cambios sin guardar. ¿Quieres descartarlos y salir?',
) {
  return window.confirm(message);
}

export function useFormGuard(dirty: boolean, busy: boolean, message?: string) {
  const saved = useRef(false);
  useBlocker(() => !saved.current && (busy || (dirty && !confirmDiscard(message))));
  useBeforeUnload(
    useCallback(
      (event) => {
        if (!saved.current && (dirty || busy)) {
          event.preventDefault();
          event.returnValue = true;
        }
      },
      [dirty, busy],
    ),
  );
  return () => {
    saved.current = true;
  };
}
