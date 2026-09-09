import { AuthCard } from "../../components/auth/auth-card";
import {
  getInitialNotice,
  getNextPath,
  getSingleParam,
  googleErrorMessage,
} from "../../lib/auth-notices";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  return (
    <AuthCard
      initialError={googleErrorMessage(getSingleParam(params.error) || null)}
      initialNotice={getInitialNotice(params)}
      mode="login"
      nextPath={getNextPath(params)}
    />
  );
}
