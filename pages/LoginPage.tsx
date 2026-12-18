import { HardHat, LockKeyhole, LogIn, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { getApiErrorMessage } from '../api/erpApi';
import { ErrorMessage, Loading } from '../components/ui/Feedback';
import { Field } from '../components/ui/Field';
import { useAuth } from '../context/auth-context';

export function LoginPage() {
  const auth = useAuth();
  const [error, setError] = useState<string | null>(
    auth.status === 'not-authenticated' ? (auth.error ?? null) : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    const form = new FormData(event.currentTarget);
    setError(null);
    setIsSubmitting(true);
    try {
      await auth.login(String(form.get('email')).trim(), String(form.get('password')));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-sidebar p-4">
      <section className="card w-full max-w-sm p-6 sm:p-8" aria-labelledby="login-title">
        <header className="mb-6 flex items-center gap-3 border-b border-line/70 pb-5">
          <span className="grid size-11 place-items-center rounded-lg bg-primary text-card">
            <HardHat size={26} aria-hidden />
          </span>
          <div>
            <h1 id="login-title" className="text-xl font-semibold tracking-tight">
              Contractor ERP
            </h1>
            <p className="text-muted">Gestión de obras y finanzas</p>
          </div>
        </header>
        <form data-login onSubmit={handleSubmit} className="space-y-4">
          <Field
            label="Correo electrónico"
            icon={Mail}
            name="email"
            type="email"
            autoComplete="username"
            placeholder="nombre@empresa.cl"
            required
          />
          <Field
            label="Contraseña"
            icon={LockKeyhole}
            name="password"
            type="password"
            autoComplete="current-password"
            minLength={6}
            maxLength={50}
            required
          />
          {error && <ErrorMessage message={error} />}
          <button className="btn mt-1 h-10 w-full text-sm" type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <Loading label="Ingresando…" />
            ) : (
              <>
                <LogIn size={17} aria-hidden /> Iniciar sesión
              </>
            )}
          </button>
        </form>
      </section>
    </main>
  );
}
