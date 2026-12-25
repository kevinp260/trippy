import { redirect } from "next/navigation";

/** The globe is the head of the trips now. Old links and the installed app still ask for it. */
export default function GlobePage() {
  redirect("/trips");
}
