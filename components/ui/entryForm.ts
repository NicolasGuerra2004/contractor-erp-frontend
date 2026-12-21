import type { KeyboardEvent } from 'react';

// These dialogs also use noValidate and buttons that change the visible step.
export function hasPendingEntry(form: HTMLFormElement | null) {
  const field = form?.querySelector<HTMLInputElement>('input[data-entry-error]:enabled');
  field?.focus();
  return !!field;
}

export function preventImplicitSubmit(event: KeyboardEvent<HTMLFormElement>) {
  const target = event.target;
  if (
    event.key === 'Enter' &&
    !event.nativeEvent.isComposing &&
    target instanceof HTMLInputElement &&
    target.form === event.currentTarget &&
    ['text', 'search', 'tel', 'email', 'url', 'number', 'date', 'month'].includes(target.type)
  ) {
    event.preventDefault();
  }
}
