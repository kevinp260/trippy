import { AuthLanding } from "../components/auth/auth-landing";

function getSingleParam(
  value: string | string[] | undefined,
  fallback: string,
) {
  if (Array.isArray(value)) {
    return value[0] ?? fallback;
  }
  return value ?? fallback;
}

function getInitialNotice(
  verified: string,
  registered: string,
) {
  if (verified === "success") {
    return "Your email is verified. You can log in now.";
  }
  if (verified === "invalid") {
    return "That verification link is invalid or has expired.";
  }
  if (registered === "1") {
    return "Verification email sent. Confirm your email before logging in.";
  }
  return null;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const mode = getSingleParam(params.mode, "login") === "register" ? "register" : "login";
  const nextPath = getSingleParam(params.next, "/globe");
  const verified = getSingleParam(params.verified, "");
  const registered = getSingleParam(params.registered, "");

  return (
    <AuthLanding
      initialMode={mode}
      initialNextPath={nextPath}
      initialNotice={getInitialNotice(verified, registered)}
    />
  );
}
