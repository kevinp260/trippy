"use client";

import { Archivo, Instrument_Sans, Martian_Mono } from "next/font/google";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { AuthLanding } from "../components/auth/auth-landing";

const display = Archivo({ subsets: ["latin"], variable: "--landing-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--landing-body", display: "swap" });
const data = Martian_Mono({ subsets: ["latin"], variable: "--landing-data", display: "swap" });

function getInitialNotice(params: URLSearchParams) {
  const verified = params.get("verified") ?? "";
  if (verified === "success") return "Your email is verified. You can log in now.";
  if (verified === "invalid") return "That verification link is invalid or has expired.";
  if (params.get("registered") === "1") {
    return "Verification email sent. Confirm your email before logging in.";
  }
  if (params.get("reset") === "success") return "Your password is set. Log in with it now.";
  if (params.get("expired") === "1") {
    return "Your session ended. Log in to pick up where you left off.";
  }
  return null;
}

function HomeScreen() {
  const params = useSearchParams();
  const mode = params.get("mode") === "register" ? "register" : "login";

  return (
    <AuthLanding
      fontClassName={`${display.variable} ${body.variable} ${data.variable}`}
      initialMode={mode}
      initialNextPath={params.get("next") ?? "/globe"}
      initialNotice={getInitialNotice(params)}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeScreen />
    </Suspense>
  );
}
