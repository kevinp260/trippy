import { notFound } from "next/navigation";

import { DesignSystemView } from "../../components/kit/catalog";

export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <DesignSystemView />;
}
