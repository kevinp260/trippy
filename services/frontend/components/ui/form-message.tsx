export function FormMessage({
  tone = "error",
  children,
}: {
  tone?: "error" | "success";
  children: React.ReactNode;
}) {
  return <p className={`form-message ${tone}`}>{children}</p>;
}
