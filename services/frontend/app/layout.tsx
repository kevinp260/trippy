import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "../components/layout/auth-provider";

export const metadata: Metadata = {
  title: "Tripline",
  description: "Timeline-first travel planning for your personal trips.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
