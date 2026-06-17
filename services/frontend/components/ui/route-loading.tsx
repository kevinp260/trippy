import { LoadingCard } from "./loading-card";

export function RouteLoading({ message = "Opening page..." }: { message?: string }) {
  return (
    <main className="page-shell">
      <LoadingCard message={message} />
    </main>
  );
}
