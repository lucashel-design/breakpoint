"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { HudButton } from "@/components/hud/HudButton";

export function SignInButton() {
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    // Redirects to GitHub; GitHub sends the user back to /api/auth/callback/github,
    // and Better Auth then redirects to the station.
    const { error } = await authClient.signIn.social({
      provider: "github",
      callbackURL: "/dashboard",
    });
    if (error) setPending(false);
  }

  return (
    <HudButton variant="primary" onClick={signIn} disabled={pending}>
      {pending ? "Redirecting…" : "Sign in with GitHub"}
    </HudButton>
  );
}
