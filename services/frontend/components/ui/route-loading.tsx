import { TrippyRequestSurface } from "../trippy/integrated-common";
import { TrippyShell } from "../trippy/ui";

export function RouteLoading({ message = "Opening page..." }: { message?: string }) {
  const noun = message.replace(/\.+$/, "").replace(/^Opening\s+/i, "") || "page";

  return (
    <TrippyShell>
      <TrippyRequestSurface noun={noun} state="loading" />
    </TrippyShell>
  );
}
