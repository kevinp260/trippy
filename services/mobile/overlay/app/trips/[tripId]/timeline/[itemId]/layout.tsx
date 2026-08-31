/**
 * A static export enumerates every dynamic segment at build time, but trip and
 * token ids only exist at runtime. One placeholder is enough to emit the
 * route's shell; the shell is served for any id, and the page reads the real
 * one from the URL. See lib/mobile/route-params.ts.
 */
export function generateStaticParams() {
  return [{ itemId: "_id" }];
}

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
