export function LoadingState({ label }: { label: string }) {
  return (
    <p role="status" className="p-4 text-sm text-slate-500">
      {label}
    </p>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">
      {message}
    </p>
  );
}
