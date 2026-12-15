export interface Versioned {
  id: string;
  version: number;
}

export function expectedVersion(version: number) {
  if (!Number.isInteger(version) || version < 1 || version > 2147483647)
    throw new Error('Versión de registro inválida');
  return { expected_version: version };
}
