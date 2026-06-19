import { redirect } from "next/navigation";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  const resolved = await searchParams;

  params.set("mode", "login");

  for (const [key, value] of Object.entries(resolved)) {
    if (key === "mode" || typeof value === "undefined") {
      continue;
    }
    if (Array.isArray(value)) {
      value.forEach((entry) => params.append(key, entry));
      continue;
    }
    params.set(key, value);
  }

  redirect(`/?${params.toString()}`);
}
