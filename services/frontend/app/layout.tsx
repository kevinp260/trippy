import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";

import "../components/kit/tokens.css";
import "./globals.css";
import { Providers } from "./providers";

// Both declared variable (no `weight`), because the app CSS uses 650, 750, 760
// and 850 alongside the usual cuts. A static face rounds those to the nearest
// available weight and flattens the hierarchy.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });

export const metadata: Metadata = {
  title: "Trippy",
  description: "Your trips, their plans and their photos.",
  applicationName: "Trippy",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Trippy",
  },
  // Raise ?v= when the drawing changes: browsers hold on to an icon by its address.
  icons: {
    icon: [
      { url: "/pwa/trippy-mark.svg?v=2", type: "image/svg+xml" },
      { url: "/pwa/favicon-32.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/pwa/favicon-16.png?v=2", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/pwa/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" }],
    shortcut: [{ url: "/pwa/favicon-32.png?v=2", sizes: "32x32", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The deep band a trip and the globe open with runs under the status bar.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0b4f71" },
    { media: "(prefers-color-scheme: dark)", color: "#0a3650" },
  ],
  // Required for env(safe-area-inset-*) to resolve to anything but zero. The
  // phone tab bar needs it to clear the home indicator, and it also switches on
  // the safe-area padding already written for the full-screen dialogs.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html className={`${inter.variable} ${fraunces.variable}`} lang="en-GB">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
