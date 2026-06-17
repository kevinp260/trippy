export function StatusBadge({
  tone,
  children,
}: {
  tone: "neutral" | "accent" | "warning" | "success" | "danger";
  children: React.ReactNode;
}) {
  return <span className={`status-badge tone-${tone}`}>{children}</span>;
}
