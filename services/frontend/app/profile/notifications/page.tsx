import { redirect } from "next/navigation";

/** Where older links point. It is a sheet over the account now. */
export default function Page() {
  redirect("/profile?open=reminders");
}
