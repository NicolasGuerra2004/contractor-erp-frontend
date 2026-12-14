const pesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });
const integers = new Intl.NumberFormat('es-CL');
const santiago = 'America/Santiago';

export const money = pesos.format;
export const count = integers.format;

export function quantity(value: number, singular: string, plural = singular + 's') {
  return `${count(value)} ${value === 1 ? singular : plural}`;
}

export function currentPeriod(date = new Date()) {
  const parts = new Intl.DateTimeFormat('es-CL', {
    timeZone: santiago,
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')!.value;
  const month = parts.find((part) => part.type === 'month')!.value;
  return `${year}-${month}`;
}

export const updateTime = new Intl.DateTimeFormat('es-CL', {
  timeZone: santiago,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
}).format;

export const reportDate = new Intl.DateTimeFormat('es-CL', {
  timeZone: santiago,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
}).format;

// Las fechas comerciales vienen sin hora. Conservar el día informado por NestJS.
export function dueDate(date: string) {
  return date.slice(0, 10).split('-').reverse().join('-');
}

export const months = Array.from({ length: 12 }, (_, index) => {
  const name = new Date(2000, index, 1).toLocaleString('es-CL', { month: 'long' });
  return name[0].toUpperCase() + name.slice(1);
});

export function periodLabel(period: string) {
  return `${months[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;
}
