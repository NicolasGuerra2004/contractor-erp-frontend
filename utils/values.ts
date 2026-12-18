// Civil dates carry no time component.
export const SANTIAGO_TIME_ZONE = 'America/Santiago';
export const MAX_INT32 = 2147483647;

const localDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: SANTIAGO_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function santiagoToday(now = new Date()) {
  return localDay.format(now);
}

export function civilDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year > 0 && day > 0 && day <= days[month - 1];
}

// PostgreSQL stores these amounts and identifiers as signed integers.
export function integer(value: string) {
  return /^\d+$/.test(value) && Number(value) <= MAX_INT32;
}
