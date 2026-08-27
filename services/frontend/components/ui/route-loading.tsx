import { RequestSurface } from "../trippy/common";
import { Shell } from "../trippy/ui";

export function RouteLoading({ message = "Opening page..." }: { message?: string }) {
  const noun = message.replace(/\.+$/, "").replace(/^Opening\s+/i, "") || "page";

  return (
    <Shell>
      <RequestSurface noun={noun} state="loading" />
    </Shell>
  );
}
