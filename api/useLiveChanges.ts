import { useEffect, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/auth-context';
import { erpApi } from './erpApi';
import { minimumVersion, subscribeVersion } from './clientVersion';
import { liveSchedule } from './liveSchedule';

type Revisions = Record<string, string>;
const dependencies: Record<string, string[]> = {
  clients: ['clients', 'projects', 'invoices', 'reports', 'editor'],
  projects: [
    'projects',
    'clients',
    'invoices',
    'reports',
    'materials',
    'editor',
    'additional-parent',
  ],
  invoices: ['projects', 'invoices', 'reports', 'finance-editor/invoice', 'editor'],
  project_supports: ['projects'],
  project_orders: ['projects', 'reports/notifications', 'editor'],
  materials: ['materials', 'projects', 'reports/project', 'finance-editor/purchase'],
  purchase_documents: ['materials', 'projects', 'reports', 'finance-editor/purchase'],
  debts: ['debts', 'reports/dashboard', 'reports/notifications'],
  personal: ['reports/notifications'],
  day: ['reports', 'debts', 'invoices'],
};

export function useLiveChanges() {
  const cache = useQueryClient();
  const required = useSyncExternalStore(subscribeVersion, minimumVersion);
  const { user } = useAuth();
  useEffect(() => {
    if (!user || required) return;
    const controller = new AbortController();
    const { signal } = controller;
    let previous: Revisions | undefined;
    const native = '__TAURI_INTERNALS__' in window;
    let desktopHidden = native;
    const available = () =>
      !signal.aborted && !document.hidden && !desktopHidden && navigator.onLine;
    const schedule = liveSchedule(async (requestSignal) => {
      try {
        if (native) await visibility();
        if (requestSignal.aborted || !available()) return;
        const { data } = await erpApi.get<Revisions>('/reports/changes', {
          signal: requestSignal,
          timeout: 5000,
        });
        if (requestSignal.aborted || !data.day) return;
        const keys = new Set<string>();
        if (previous)
          for (const [scope, targets] of Object.entries(dependencies)) {
            if (previous[scope] !== data[scope]) for (const key of targets) keys.add(key);
          }
        previous = data;
        if (keys.size)
          void cache.invalidateQueries({
            predicate: ({ queryKey: [module, view] }) =>
              keys.has(String(module)) || keys.has(module + '/' + String(view)),
          });
      } catch {
        // Retry an interrupted first load as well as subsequent changes.
        if (!requestSignal.aborted) previous ??= {};
      }
    }, available);
    let sequence = 0;
    const visibility = async (wake = false) => {
      const generation = ++sequence;
      if (document.hidden || !navigator.onLine) {
        schedule.pause();
        return;
      }
      const wasHidden = desktopHidden;
      if (native) {
        try {
          const { getCurrentWindow } = await import('@tauri-apps/api/window');
          const app = getCurrentWindow();
          const [minimized, visible] = await Promise.all([app.isMinimized(), app.isVisible()]);
          if (generation !== sequence || signal.aborted) return;
          desktopHidden = minimized || !visible;
        } catch {
          if (generation !== sequence || signal.aborted) return;
          // WebView visibility remains available if the native bridge is unavailable.
          desktopHidden = false;
        }
      }
      if (!available()) schedule.pause();
      else if (wake || wasHidden) schedule.resume();
    };
    const wake = () => void visibility(true);
    for (const event of ['pointerdown', 'pointermove', 'keydown', 'scroll'])
      window.addEventListener(event, schedule.input, { signal, passive: true });
    for (const event of ['focus', 'pageshow', 'online'])
      window.addEventListener(event, wake, { signal });
    window.addEventListener('offline', schedule.pause, { signal });
    window.addEventListener('pagehide', schedule.pause, { signal });
    document.addEventListener('visibilitychange', wake, { signal });
    if (native) {
      const check = () => void visibility();
      window.addEventListener('blur', check, { signal });
      window.addEventListener('resize', check, { signal });
      void import('@tauri-apps/api/window')
        .then(async ({ getCurrentWindow }) => {
          const unlisten = await getCurrentWindow().onResized(check);
          if (signal.aborted) unlisten();
          else signal.addEventListener('abort', unlisten, { once: true });
        })
        .catch(() => {
          /* Use browser resize and visibility events. */
        });
      check();
    }
    return () => {
      controller.abort();
      schedule.stop();
    };
  }, [cache, user, required]);
}
