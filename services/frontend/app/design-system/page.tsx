import { notFound } from "next/navigation";

import { TrippyDesignSystemView } from "../../components/trippy/trippy-ui";

export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <TrippyDesignSystemView />;
}
