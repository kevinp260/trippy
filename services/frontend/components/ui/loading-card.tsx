export function LoadingCard({ message }: { message: string }) {
  return (
    <div className="surface-card centered-card">
      <p className="muted-copy">{message}</p>
    </div>
  );
}
