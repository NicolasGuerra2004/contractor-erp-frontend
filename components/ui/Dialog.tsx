import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface DialogProps {
  label: string;
  className: string;
  onDismiss: () => void;
  children: ReactNode;
}

export function Dialog({ label, className, onDismiss, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  // Cerrar antes de desmontar el nodo permite al navegador devolver el foco al botón de origen.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`text-ink ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      {children}
    </dialog>
  );
}
