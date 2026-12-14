import { CircleAlert, LoaderCircle } from 'lucide-react';

export function Loading({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center justify-center gap-2">
      <LoaderCircle size={18} className="motion-safe:animate-spin" aria-hidden />
      {label}
    </span>
  );
}

export function ErrorMessage({ message }: { message: string }) {
  return (
    <div role="alert" className="flex gap-2 rounded bg-error-bg/60 p-3 text-body text-error">
      <CircleAlert size={17} className="shrink-0" aria-hidden />
      {message}
    </div>
  );
}
