import pkg from '../package.json' with { type: 'json' };

export const clientVersion = pkg.version;
let minimum = '';
const listeners = new Set<() => void>();
export const minimumVersion = () => minimum;
export function subscribeVersion(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function requireUpdate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{1,8}\.\d{1,8}\.\d{1,8}$/.test(value) || minimum === value)
    return;
  minimum = value;
  for (const listener of listeners) listener();
}
export function canInstall(version: string, required: string) {
  if (!required) return true;
  if (!/^\d+\.\d+\.\d+$/.test(version)) return false;
  const parts = required.split('.').map(Number);
  for (const [i, n] of version.split('.').entries()) {
    const diff = Number(n) - parts[i];
    if (diff !== 0) return diff > 0;
  }
  return true;
}
