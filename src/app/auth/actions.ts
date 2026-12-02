"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { consumeRateLimit } from "@/lib/rate-limit";

export type SignInState = { error: string } | null;

/**
 * GitHub sign-in as a Server Action behind a plain <form>. Forms with Server
 * Actions work before the page's JavaScript has loaded (progressive
 * enhancement), so an early click is never lost. The nextCookies plugin
 * stores Better Auth's OAuth state cookie from here.
 */
// useActionState passes the previous state first; this action does not need it.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function signInWithGitHub(_previous: SignInState): Promise<SignInState> {
  const requestHeaders = await headers();
  // Every attempt stores an OAuth state row: limit attempts per IP (ADR 015).
  const { allowed } = await consumeRateLimit("signIn", `ip:${clientIp(requestHeaders)}`);
  if (!allowed) return { error: "Too many sign-in attempts. Wait a minute and try again." };

  const result = await auth.api.signInSocial({
    body: { provider: "github", callbackURL: "/dashboard" },
    headers: requestHeaders,
  });
  if (!result?.url) throw new Error("GitHub sign-in did not return a redirect URL.");
  redirect(result.url);
}
