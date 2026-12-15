import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/auth-context';
import { getApiErrorMessage } from '../../api/erpApi';
import { Dialog } from '../ui/Dialog';
import { ErrorMessage } from '../ui/Feedback';
import { Field } from '../ui/Field';

export function PasswordDialog({ close }: { close: () => void }) {
  const { changePassword } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const current = String(form.get('current'));
    const next = String(form.get('next'));
    if (next !== form.get('repeat')) return setError('Las contraseñas nuevas no coinciden.');
    setError('');
    setBusy(true);
    try {
      await changePassword(current, next);
    } catch (error) {
      setError(getApiErrorMessage(error));
      setBusy(false);
    }
  }

  return (
    <Dialog
      label="Cambiar contraseña"
      className="dialog-panel max-w-sm"
      onDismiss={() => !busy && close()}
    >
      <form onSubmit={submit} className="space-y-4 p-5">
        <h2 className="section-title">Cambiar contraseña</h2>
        <Field
          label="Contraseña actual"
          name="current"
          type="password"
          autoComplete="current-password"
          minLength={6}
          maxLength={50}
          required
        />
        <Field
          label="Contraseña nueva"
          name="next"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={50}
          required
        />
        <Field
          label="Repite la contraseña nueva"
          name="repeat"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={50}
          required
        />
        <p className="text-xs text-muted">
          Usa de 8 a 50 caracteres. Deberás volver a iniciar sesión en todos tus dispositivos.
        </p>
        {error && <ErrorMessage message={error} />}
        <div className="toolbar">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>
            Cancelar
          </button>
          <button type="submit" className="btn" disabled={busy}>
            Guardar contraseña
          </button>
        </div>
      </form>
    </Dialog>
  );
}
