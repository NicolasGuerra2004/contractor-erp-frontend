// Las fechas comerciales de la API no llevan hora.
export function santiagoToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

// Importes y numeración se almacenan como integer en PostgreSQL.
export function integer(value: string) {
  return /^\d+$/.test(value) && Number(value) <= 2147483647;
}
