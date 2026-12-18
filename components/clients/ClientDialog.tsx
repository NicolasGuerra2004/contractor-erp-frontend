import { useMutation, useQueryClient } from '@tanstack/react-query';
import { UserRound, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { saveClient } from '../../api/clients';
import { getApiErrorMessage, isVersionConflict } from '../../api/erpApi';
import { refreshProjects } from '../../api/projects';
import { useFormState } from '../../context/sessionDraft';
import type { Client, ClientInput } from '../../types/client.types';
import { Dialog } from '../ui/Dialog';
import { ErrorMessage, Loading } from '../ui/Feedback';
import { Field } from '../ui/Field';
import { confirmDiscard } from '../ui/useFormGuard';
import { formatRut, validRut } from './rut';

interface ClientDialogProps {
  client?: Client;
  onSaved: (client: Client) => void;
  onClose: () => void;
  onDirty: (dirty: boolean) => void;
}

export function ClientDialog({ client, onSaved, onClose, onDirty }: ClientDialogProps) {
  const title = client ? 'Editar cliente' : 'Nuevo cliente';
  const cache = useQueryClient();
  const [baseline, setBaseline] = useFormState('client-original', client);
  const changed = !!client && baseline?.updated_at !== client.updated_at;
  const [rut, setRut] = useFormState('rut', formatRut(client?.rut ?? ''));
  const [name, setName] = useFormState('client-name', client?.name ?? '');
  const [email, setEmail] = useFormState('email', client?.email ?? '');
  const [requiresOrder, setRequiresOrder] = useFormState(
    'client-order',
    client?.requires_order ?? false,
  );
  const [phone, setPhone] = useFormState('phone', client?.phone ?? '');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useFormState('client-changed', false);
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: (values: ClientInput) => saveClient(values, client?.id, baseline?.updated_at),
    onError: (error) => {
      if (isVersionConflict(error)) void cache.invalidateQueries({ queryKey: ['clients'] });
    },
    onSuccess: (saved) => {
      void cache.invalidateQueries({ queryKey: ['clients'] });
      if (client) refreshProjects(cache);
      onDirty(false);
      onSaved(saved);
    },
  });

  function close() {
    if (!mutation.isPending && (!dirty || confirmDiscard())) {
      onDirty(false);
      onClose();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending || changed) return;
    if (!validRut(rut))
      return setError('Ingresa un RUT chileno válido, incluido el dígito verificador.');
    if (name.trim().length < 2)
      return setError('El nombre o razón social debe tener al menos dos caracteres.');
    setError('');
    mutation.mutate({
      name: name.trim(),
      requires_order: requiresOrder,
      rut: formatRut(rut),
      email: email.trim() || (client?.email ? null : undefined),
      phone: phone.trim() || (client?.phone ? null : undefined),
    });
  }

  return (
    <Dialog label={title} className="dialog-panel max-w-lg" onDismiss={close}>
      <form
        onSubmit={submit}
        onChange={() => {
          setDirty(true);
          onDirty(true);
          setError('');
          mutation.reset();
        }}
      >
        <header className="form-bar border-b">
          <h2 className="section-title">
            <UserRound className="text-primary" size={18} aria-hidden />
            {title}
          </h2>
          <button type="button" className="icon-btn" aria-label="Cerrar cliente" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <fieldset className="grid min-w-0 gap-3 p-4 sm:grid-cols-2" disabled={mutation.isPending}>
          <Field
            label="RUT"
            name="rut"
            required
            value={rut}
            placeholder="12.345.678-5"
            onChange={(e) => setRut(e.target.value)}
            onBlur={() => setRut(formatRut(rut))}
          />
          <Field
            label="Teléfono (opcional)"
            name="phone"
            type="tel"
            maxLength={20}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <div className="sm:col-span-2">
            <Field
              label="Nombre o razón social"
              name="name"
              required
              minLength={2}
              maxLength={150}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <Field
              label="Correo electrónico (opcional)"
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <label className="sm:col-span-2">
            <input
              type="checkbox"
              checked={requiresOrder}
              onChange={(e) => setRequiresOrder(e.target.checked)}
            />{' '}
            Requiere orden de compra en folios nuevos
          </label>
          {changed && client && (
            <div className="notice sm:col-span-2" role="alert">
              <p>El cliente cambió en otra sesión. Revisa los datos actuales antes de guardar.</p>
              <p>
                {[
                  client.name,
                  client.rut,
                  client.email,
                  client.phone,
                  client.requires_order ? 'Con OC' : 'Sin OC',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  if (name === baseline?.name) setName(client.name);
                  if (formatRut(rut) === formatRut(baseline?.rut ?? ''))
                    setRut(formatRut(client.rut));
                  if (email === (baseline?.email ?? '')) setEmail(client.email ?? '');
                  if (phone === (baseline?.phone ?? '')) setPhone(client.phone ?? '');
                  if (requiresOrder === baseline?.requires_order)
                    setRequiresOrder(!!client.requires_order);
                  setBaseline(client);
                  mutation.reset();
                }}
              >
                Conservar mis cambios sobre esta versión
              </button>
            </div>
          )}
          {(error || mutation.error) && (
            <div className="sm:col-span-2">
              <ErrorMessage message={error || getApiErrorMessage(mutation.error)} />
            </div>
          )}
        </fieldset>
        <footer className="form-bar border-t">
          <button
            className="btn btn-secondary"
            type="button"
            disabled={mutation.isPending}
            onClick={close}
          >
            Cancelar
          </button>
          <button className="btn" disabled={mutation.isPending || changed}>
            {mutation.isPending ? <Loading label="Guardando…" /> : 'Guardar cliente'}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
