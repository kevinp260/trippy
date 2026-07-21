import { TrippyRequestSurface } from "../trippy/trippy-integrated-common";
import { TrippyShell } from "../trippy/trippy-ui";

export function RouteLoading({ message = "Opening page..." }: { message?: string }) {
  const noun = message.replace(/\.+$/, "").replace(/^Opening\s+/i, "") || "page";

  return (
    <TrippyShell>
      <TrippyRequestSurface noun={noun} state="loading" />
    </TrippyShell>
  );
}
