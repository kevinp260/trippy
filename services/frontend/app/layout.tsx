import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Tripline",
  description: "Timeline-first travel planning for your personal trips.",
  applicationName: "Tripline",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Tripline",
  },
  icons: {
    icon: [
      { url: "/pwa/tripline-monogram.svg", type: "image/svg+xml" },
      { url: "/pwa/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/pwa/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/pwa/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: [{ url: "/pwa/favicon-32.png", sizes: "32x32", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
