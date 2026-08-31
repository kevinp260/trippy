"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** `/dashboard` is not a destination; the authenticated home is `/globe`. */
export default function DashboardPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/globe");
  }, [router]);

  return null;
}
