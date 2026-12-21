import { santiagoToday, SANTIAGO_TIME_ZONE } from '../../utils/values.ts';

const pesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });
const integers = new Intl.NumberFormat('es-CL');

export const money = pesos.format;
export const count = integers.format;

export function quantity(value: number, singular: string, plural = singular + 's') {
  return `${count(value)} ${value === 1 ? singular : plural}`;
}

export function currentPeriod(date = new Date()) {
  return santiagoToday(date).slice(0, 7);
}

export const updateTime = new Intl.DateTimeFormat('es-CL', {
  timeZone: SANTIAGO_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
}).format;

export const reportDate = new Intl.DateTimeFormat('es-CL', {
  timeZone: SANTIAGO_TIME_ZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
}).format;

// Preserve the civil date returned by the API without timezone conversion.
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
