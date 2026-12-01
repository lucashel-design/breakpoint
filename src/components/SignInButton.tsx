"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignInButton() {
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    // Redirects to GitHub; GitHub sends the user back to /api/auth/callback/github,
    // and Better Auth then redirects to the dashboard.
    const { error } = await authClient.signIn.social({
      provider: "github",
      callbackURL: "/dashboard",
    });
    if (error) setPending(false);
  }

  return (
    <button
      type="button"
      onClick={signIn}
      disabled={pending}
      className="rounded-full bg-foreground px-6 py-3 font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-50"
    >
      {pending ? "Redirecting…" : "Sign in with GitHub"}
    </button>
  );
}
