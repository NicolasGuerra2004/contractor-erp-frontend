import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { canInstall, minimumVersion, subscribeVersion } from '../../api/clientVersion';
import { Dialog } from '../ui/Dialog';

async function available() {
  const { invoke } = await import('@tauri-apps/api/core');
  if (!(await invoke<boolean>('updates_enabled'))) return null;
  const { check } = await import('@tauri-apps/plugin-updater');
  return check({ timeout: 12000 });
}

export function Updater() {
  const required = useSyncExternalStore(subscribeVersion, minimumVersion);
  const [attempt, retry] = useState(0);
  const desktop = '__TAURI_INTERNALS__' in window;
  const [update, setUpdate] = useState<Update | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [hidden, hide] = useState(false);
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    let resource: Update | null = null;
    const start = window.setTimeout(() => {
      void available()
        .then((result) => {
          if (!active) {
            void result?.close();
            return;
          }
          resource = result;
          setUpdate(result);
          setStatus(
            required && (!result || !canInstall(result.version, required))
              ? 'La versión requerida aún no está disponible. Solicita el instalador al responsable.'
              : '',
          );
        })
        .catch(() => {
          if (active) setStatus('No se pudo comprobar la actualización.');
        });
    }, 500);
    return () => {
      active = false;
      window.clearTimeout(start);
      void resource?.close();
    };
  }, [desktop, required, attempt]);
  async function install() {
    if (!update || busy || !canInstall(update.version, required)) return;
    if (
      document.querySelector('dialog[open],form:not([data-login])') ||
      !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    ) {
      setStatus('Guarda y cierra los formularios antes de actualizar.');
      return;
    }
    if (
      !window.confirm(
        required
          ? 'Copia tus cambios pendientes antes de reiniciar. ¿Descargar la actualización y reiniciar Contractor ERP?'
          : '¿Descargar la actualización y reiniciar Contractor ERP?',
      )
    )
      return;
    setBusy(true);
    setStatus('Descargando…');
    let total = 0,
      received = 0;
    try {
      await update.downloadAndInstall((e) => {
        if (e.event === 'Started') total = e.data.contentLength ?? 0;
        if (e.event === 'Progress') {
          received += e.data.chunkLength;
          setStatus(
            'Descargando ' +
              (total
                ? Math.floor((received / total) * 100) + '%'
                : Math.ceil(received / 1024) + ' KiB'),
          );
        }
        if (e.event === 'Finished') setStatus('Verificando firma e iniciando la instalación…');
      });
    } catch {
      setStatus(
        required
          ? 'No se pudo verificar o instalar la actualización. Vuelve a intentarlo.'
          : 'No se pudo verificar o instalar la actualización. Puedes seguir trabajando.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (!required && (hidden || (!update && !status))) return null;
  if (busy)
    return (
      <Dialog className="dialog-panel max-w-md p-4" label="Actualizando" onDismiss={() => {}}>
        <p role="status">{status}</p>
      </Dialog>
    );
  return (
    <div className="fixed bottom-3 right-3 z-40 card shadow-lg space-y-2 max-w-sm text-sm">
      {required && (
        <div role="alert">
          <h2 className="section-title">Actualización obligatoria</h2>
          <p>
            Se requiere Contractor ERP {required} o posterior. Copia los cambios que tengas sin
            guardar.
          </p>
          {!desktop && (
            <button className="btn mt-2" onClick={() => location.reload()}>
              Recargar aplicación
            </button>
          )}
        </div>
      )}
      {update && canInstall(update.version, required) && (
        <button className="btn" onClick={() => void install()}>
          Actualizar a {update.version}
        </button>
      )}
      {status && <p role="status">{status}</p>}
      {required ? (
        desktop && (
          <button
            className="text-link"
            onClick={() => {
              setUpdate(null);
              setStatus('Buscando actualización…');
              retry((n) => n + 1);
            }}
          >
            Buscar actualización
          </button>
        )
      ) : (
        <button className="text-link ml-3" onClick={() => hide(true)}>
          Más tarde
        </button>
      )}
    </div>
  );
}
