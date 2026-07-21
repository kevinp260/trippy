export function LoadingCard({ message }: { message: string }) {
  return (
    <div className="surface-card centered-card loading-card-upgrade" role="status">
      <span aria-hidden="true" className="loading-card-pulse" />
      <p className="muted-copy">{message}</p>
      <div aria-hidden="true" className="loading-card-lines">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
