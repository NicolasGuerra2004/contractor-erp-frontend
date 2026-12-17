import { useEffect, useState } from 'react';
import type { Update } from '@tauri-apps/plugin-updater';
import { Dialog } from '../ui/Dialog';

async function available() {
  const { invoke } = await import('@tauri-apps/api/core');
  if (!(await invoke<boolean>('updates_enabled'))) return null;
  const { check } = await import('@tauri-apps/plugin-updater');
  return check({ timeout: 12000 });
}

export function Updater() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [hidden, hide] = useState(false);
  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) return;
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
  }, []);
  async function install() {
    if (!update || busy) return;
    if (
      document.querySelector('dialog[open],form') ||
      !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    ) {
      setStatus('Guarda y cierra los formularios antes de actualizar.');
      return;
    }
    if (!window.confirm('¿Descargar la actualización y reiniciar Contractor ERP?')) return;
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
      setStatus('No se pudo verificar o instalar la actualización. Puedes seguir trabajando.');
    } finally {
      setBusy(false);
    }
  }
  if (hidden || (!update && !status)) return null;
  if (busy)
    return (
      <Dialog className="dialog-panel max-w-md p-4" label="Actualizando" onDismiss={() => {}}>
        <p role="status">{status}</p>
      </Dialog>
    );
  return (
    <div className="fixed bottom-3 right-3 z-40 card shadow-lg space-y-2 max-w-sm text-sm">
      {update && (
        <button className="btn" onClick={() => void install()}>
          Actualizar a {update.version}
        </button>
      )}
      {status && <p role="status">{status}</p>}
      <button className="text-link ml-3" onClick={() => hide(true)}>
        Más tarde
      </button>
    </div>
  );
}
