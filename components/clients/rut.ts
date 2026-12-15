export function compactRut(value: string) {
  return value.replace(/[.\s-]/g, '').toUpperCase();
}

export function formatRut(value: string) {
  const compact = compactRut(value);
  if (!/^\d{7,8}[0-9K]$/.test(compact)) return value;
  const body = compact.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${body}-${compact.at(-1)}`;
}

export function validRut(value: string) {
  const compact = compactRut(value);
  if (!/^\d{7,8}[0-9K]$/.test(compact)) return false;
  const sum = [...compact.slice(0, -1)]
    .reverse()
    .reduce((result, digit, i) => result + Number(digit) * (2 + (i % 6)), 0);
  const verifier = (11 - (sum % 11)) % 11;
  return compact.at(-1) === (verifier === 10 ? 'K' : String(verifier));
}
