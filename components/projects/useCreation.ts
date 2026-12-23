import { isAxiosError } from 'axios';
import { flushSync } from 'react-dom';
import { useState } from 'react';
import { useFormState } from '../../context/sessionDraft';
import { review, type Comparison, type Review } from '../../api/operations';
import { CreationConfirmed, RecoveryError } from '../../api/erpApi';

type Attempt = { key: string; body: string; uncertain: boolean; lookup: Comparison };
export function useCreation(name: string) {
  const [previous, remember] = useFormState<Attempt | undefined>('operation-' + name, undefined);
  const [result, display] = useState<Review>();
  async function run<T extends { id: string; version: number; pdf_path?: string | null }>(
    input: object,
    lookup: Comparison,
    send: (key: string) => Promise<T>,
    load: (id: string) => Promise<T>,
  ) {
    const body = JSON.stringify(input);

    const same = previous?.body === body;
    if (previous?.uncertain) {
      if (previous.lookup.sii_number || previous.lookup.folio) {
        const found = await review(previous.lookup, undefined, previous.key);
        display(found);
        if (found.state === 'STORAGE_UNAVAILABLE')
          throw new RecoveryError(
            'El almacenamiento no responde. Reintenta la consulta sin cambiar el archivo.',
          );
        if (found.state === 'CONFLICT' || (!same && found.state !== 'NOT_FOUND'))
          throw new RecoveryError(
            'Revisa la operación anterior antes de crear otra. Conservamos tus cambios.',
          );
        if (found.state !== 'NOT_FOUND') {
          const target = previous.lookup.sii_number ? found.invoice : found.project;
          if (!found.creation_confirmed || !target)
            throw new RecoveryError(
              'Existe una coincidencia sin confirmación de esta operación. Revisa el registro antes de adjuntar.',
            );
          const current = await load(target.id);
          if (current.id !== target.id || current.version !== 1 || current.pdf_path)
            throw new RecoveryError(
              'Ya hay cambios o un archivo guardado. Revisa la ficha antes de reemplazarlo.',
            );
          remember({ ...previous, uncertain: false });
          display(undefined);
          return current;
        }
      } else if (!same)
        throw new RecoveryError(
          'Confirma primero el borrador sin SII con los datos originales o revísalo en la ficha.',
        );
    }
    const attempt: Attempt = {
      body,
      key: same ? previous.key : crypto.randomUUID(),
      uncertain: true,
      lookup,
    };
    flushSync(() => remember(attempt));
    try {
      const record = await send(attempt.key);
      if (!record?.id || !record.version)
        throw new RecoveryError(
          'No se recibió confirmación. Verifica el registro antes de continuar.',
        );
      remember({ ...attempt, uncertain: false });
      if (same && (record.version > 1 || record.pdf_path))
        throw new RecoveryError(
          'El registro ya se guardó y tiene cambios posteriores. Revisa la ficha antes de adjuntar un archivo.',
        );
      display(undefined);
      return record;
    } catch (error) {
      if (isAxiosError(error) && error.response && error.response.status < 500)
        remember({ ...attempt, uncertain: false });
      if (
        isAxiosError(error) &&
        (!error.response || error.response.status >= 500 || error.response.data?.existing) &&
        (lookup.folio || lookup.sii_number)
      ) {
        try {
          const checked = await review(lookup, undefined, attempt.key);
          display(checked);
          if (checked.creation_confirmed && checked.action === 'RESUME_ATTACHMENT')
            throw new CreationConfirmed(
              'El registro ya se guardó. Continúa para completar la operación sin duplicarlo.',
            );
        } catch (inspection) {
          if (inspection instanceof RecoveryError) throw inspection;
          /* Preserve the original error and retry the lookup on reconnect. */
        }
      }
      throw error;
    }
  }
  return {
    run,
    result,
    resume: result?.creation_confirmed && result.action === 'RESUME_ATTACHMENT',
    clear: () => display(undefined),
  };
}
