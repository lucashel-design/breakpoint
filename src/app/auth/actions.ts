"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * GitHub sign-in as a Server Action behind a plain <form>. Forms with Server
 * Actions work before the page's JavaScript has loaded (progressive
 * enhancement), so an early click is never lost. The nextCookies plugin
 * stores Better Auth's OAuth state cookie from here.
 */
export async function signInWithGitHub() {
  const result = await auth.api.signInSocial({
    body: { provider: "github", callbackURL: "/dashboard" },
    headers: await headers(),
  });
  if (!result?.url) throw new Error("GitHub sign-in did not return a redirect URL.");
  redirect(result.url);
}
