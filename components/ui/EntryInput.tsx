import { useId, useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { useFormState } from '../../context/sessionDraft';
import {
  displayEntry,
  entryHint,
  entryIssue,
  isDecimal,
  isMoney,
  parseEntry,
  type EntryKind,
} from './entry';

export type EntryProps = {
  kind: EntryKind;
  value: string;
  onValue: (value: string) => void;
};

type Edit = { raw: string; value: string };
type Pending = { raw?: string; rejected: boolean; show?: boolean };

export function EntryInput({
  kind,
  value,
  onValue,
  ...props
}: EntryProps & Omit<ComponentProps<'input'>, 'onChange' | 'value'>) {
  const input = useRef<HTMLInputElement>(null);
  const note = useId();
  const [focused, setFocused] = useState(false);
  const [edit, setEdit] = useState<Edit>();
  // Preserve the block along with the draft if the session expires mid-edit.
  const [pending, setPending] = useFormState<Pending | undefined>(
    'entry/' + (props.name ?? props['aria-label']),
    undefined,
  );
  const current = edit?.value === value ? edit.raw : undefined;
  const issue = entryIssue(kind, value);
  const decimal = isDecimal(kind);
  const money = isMoney(kind);
  const hint = pending
    ? (!focused || pending.show || pending.rejected) &&
      (pending.rejected ? 'Cambio rechazado. ' : '') +
        entryHint(kind) +
        ' Corrige el campo o presiona Esc para descartar el intento.'
    : (!focused || (kind !== 'rut' && kind !== 'phone' && kind !== 'item')) && issue;
  useLayoutEffect(() => {
    if (focused && (money || decimal)) input.current?.select();
  }, [focused, money, decimal]);

  function discard() {
    input.current?.focus();
    setPending(undefined);
    setEdit(undefined);
  }

  return (
    <>
      <input
        {...props}
        ref={input}
        inputMode={
          decimal || kind === 'item'
            ? 'decimal'
            : money || kind === 'identifier'
              ? 'numeric'
              : undefined
        }
        title={entryHint(kind)}
        data-entry-error={pending ? true : undefined}
        aria-invalid={!!pending || !!issue}
        aria-describedby={hint ? note : undefined}
        value={pending?.raw ?? current ?? displayEntry(kind, value, focused)}
        onFocus={() => {
          if (pending) setPending({ ...pending, show: true });
          setFocused(true);
        }}
        onPaste={(event) => {
          // A single-line input silently joins rows copied from a spreadsheet.
          const cell = event.clipboardData.getData('text/plain').replace(/\r?\n$/, '');
          if (/[\t\r\n]/.test(cell)) {
            event.preventDefault();
            setPending({ raw: pending?.raw, rejected: true });
          }
        }}
        onChange={(event) => {
          const raw =
            kind === 'phone' || kind === 'rut'
              ? event.target.value.trimStart()
              : event.target.value.trim();
          const next = parseEntry(kind, raw);
          if (next == null) {
            event.stopPropagation();
            setPending({ raw: next === null ? raw : pending?.raw, rejected: next === undefined });
            return;
          }
          setPending(undefined);
          setEdit({ raw, value: next });
          onValue(next);
        }}
        onBlur={() => {
          if (pending) setPending({ ...pending, show: true });
          setFocused(false);
          setEdit(undefined);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && pending) {
            event.preventDefault();
            discard();
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
      {hint && (
        <span
          id={note}
          role="status"
          className="mt-1 block font-sans text-xs font-normal text-error"
        >
          {hint}
        </span>
      )}
      {pending && hint && (
        <button type="button" className="text-link text-xs" onClick={discard}>
          {value ? 'Conservar ' + displayEntry(kind, value, false) : 'Descartar entrada'}
        </button>
      )}
    </>
  );
}
