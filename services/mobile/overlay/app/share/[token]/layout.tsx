/**
* A static export enumerates every dynamic segment at build time, but trip and
 * token ids only exist at runtime. The page below is a client component that
 * reads the real id from `useParams()`, so one placeholder is enough to emit
 * the route's shell; Capacitor serves that shell for any id.
 */
export function generateStaticParams() {
  return [{ token: "_token" }];
}

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
