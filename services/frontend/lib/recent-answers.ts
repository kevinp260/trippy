/**
 * What the server last said, for as long as the app is open.
 *
 * A page that was open a moment ago shows what it showed then, at once, and
 * asks again behind it. Kept in memory and nowhere else: not on the device, and
 * not past a sign-out. Any change empties it, so nothing that was just deleted
 * can come back for a moment.
 */

/** Enough for the trips somebody goes back and forth between. */
const MOST = 40;

const answers = new Map<string, unknown>();

export function rememberAnswer(path: string, answer: unknown) {
  // Last in is newest, so the first is what to drop.
  answers.delete(path);
  answers.set(path, answer);
  if (answers.size > MOST) answers.delete(answers.keys().next().value as string);
}

export function recentAnswer<T>(path: string): T | null {
  return (answers.get(path) as T | undefined) ?? null;
}

export function forgetAnswers() {
  answers.clear();
}
