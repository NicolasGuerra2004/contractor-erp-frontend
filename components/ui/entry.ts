import { integer } from '../../utils/values.ts';
import { compactRut, formatRut, validRut } from '../clients/rut.ts';

export type EntryKind =
  | 'identifier'
  | 'reference'
  | 'item'
  | 'pesos'
  | 'positivePesos'
  | 'payment'
  | 'quantity'
  | 'markup'
  | 'advance'
  | 'rut'
  | 'phone';

export function isDecimal(kind: EntryKind) {
  return kind === 'quantity' || kind === 'markup' || kind === 'advance';
}

export function isMoney(kind: EntryKind) {
  return kind === 'pesos' || kind === 'positivePesos' || kind === 'payment';
}

export function entryHint(kind: EntryKind) {
  switch (kind) {
    case 'identifier':
      return 'Usa solo números, sin puntos ni guiones.';
    case 'reference':
      return 'Escribe el folio y, si corresponde, su adicional. Ejemplo 4484-1.';
    case 'item':
      return 'Numera la partida con dígitos y puntos, por ejemplo 1 o 1.2.';
    case 'phone':
      return 'Usa números, espacios, guiones o paréntesis. El signo + va al inicio.';
    case 'rut':
      return 'Usa números y el dígito verificador, que puede ser K.';
    case 'advance':
      return 'Escribe el anticipo entre 0,01 y 99,99 sin el símbolo %.';
    case 'markup':
      return 'Usa hasta dos decimales, por ejemplo 12,5 o 12.5.';
    case 'quantity':
      return 'Usa hasta dos decimales, por ejemplo 1,5. Para miles puedes escribir 1200 o 1.200,00.';
    default:
      return 'Escribe pesos enteros, por ejemplo 20000 o 20.000.';
  }
}

// Reject unsupported characters (undefined). Keep incomplete or ambiguous amounts
// visible for correction (null). Neither case updates the accepted value.
export function parseEntry(kind: EntryKind, raw: string): string | null | undefined {
  if (!raw) return '';
  switch (kind) {
    case 'identifier':
      return /^\d+$/.test(raw) ? raw.replace(/^0+(?=\d)/, '') : undefined;
    case 'reference':
      return /^\d+(?:-\d*)?$/.test(raw) ? raw : undefined;
    case 'item':
      return /^\d+(?:\.\d+)*\.?$/.test(raw) && raw.length <= 50 ? raw : undefined;
    case 'phone':
      return /^\+?[\d ()-]*$/.test(raw) && raw.length <= 20 ? raw : undefined;
    case 'rut':
      return /^[\dKk. -]+$/.test(raw) && /^(?:\d{0,9}|\d{0,8}K)$/.test(compactRut(raw))
        ? raw
        : undefined;
  }
  let input = isMoney(kind) ? raw.replace(/^\$\s*/, '') : raw;
  // A single dot before one or two digits cannot be a Chilean thousands group.
  // Normalize only on input. Stored decimal values already use a dot.
  if (isDecimal(kind) && /^\d+\.\d{1,2}$/.test(input)) input = input.replace('.', ',');
  if (!input || !/^[\d.,]+$/.test(input)) return undefined;
  const [whole, fraction = '', extra] = input.split(',');
  if (extra !== undefined || fraction.includes('.') || fraction.length > 2) return undefined;
  // A decimal comma must never turn a fractional peso into extra integer digits.
  if (isMoney(kind) && /[1-9]/.test(fraction)) return null;
  if (whole.includes('.') && !/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(whole)) return null;
  if (input.endsWith(',') || (isMoney(kind) && !whole)) return null;
  if (!whole && !fraction) return null;
  const digits = whole.replaceAll('.', '').replace(/^0+(?=\d)/, '') || '0';
  const decimals = fraction.replace(/0+$/, '');
  return digits + (decimals ? '.' + decimals : '');
}

export function entryIssue(kind: EntryKind, value: string) {
  if (!value) return;
  if (isDecimal(kind) && !/^\d+(?:[.,]\d{1,2})?$/.test(value)) return entryHint(kind);
  const number = Number(value.replace(',', '.'));
  switch (kind) {
    case 'identifier':
      if (!integer(value) || Number(value) < 1) return 'Ingresa un número entre 1 y 2.147.483.647.';
      break;
    case 'item':
      if (!/^[1-9]\d*(?:\.\d+)*$/.test(value)) return entryHint(kind);
      break;
    case 'reference':
      if (!/^[1-9]\d*(?:-[1-9]\d*)?$/.test(value)) return entryHint(kind);
      break;
    case 'rut':
      if (!validRut(value)) return 'Revisa el RUT y su dígito verificador.';
      break;
    case 'phone':
      if (value.length > 20 || !/^\+?[\d ()-]+$/.test(value) || !/\d/.test(value))
        return entryHint(kind);
      break;
    case 'quantity':
      if (number < 0.01 || number > 99999999.99)
        return 'La cantidad debe estar entre 0,01 y 99.999.999,99.';
      break;
    case 'advance':
      if (number <= 0 || number >= 100) return entryHint(kind);
      break;
    case 'markup':
      if (number > 999999.99) return 'El porcentaje máximo es 999.999,99 %.';
      break;
    case 'payment':
      if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 2555505540)
        return 'El pago debe ser de al menos $1 y no superar el total con IVA.';
      break;
    default:
      if (!integer(value) || (kind === 'positivePesos' && !Number(value)))
        return kind === 'pesos'
          ? 'Ingresa de $0 a $2.147.483.647.'
          : 'Ingresa de $1 a $2.147.483.647.';
  }
}

export function displayEntry(kind: EntryKind, value: string, editing: boolean) {
  if (kind === 'rut') return editing ? value : formatRut(value);
  if (!isMoney(kind) && !isDecimal(kind)) return value;
  // Group the original digits without rounding large, out-of-range inputs.
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) return value;
  const [whole, fraction] = value.split(/[.,]/);
  const digits =
    !editing && /^\d{1,10}$/.test(whole) ? Number(whole).toLocaleString('es-CL') : whole;
  return digits + (fraction ? ',' + fraction : '');
}
