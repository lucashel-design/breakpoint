import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * One session lookup per request: the layout (header) and the page both need
 * the user, and React's cache() shares the answer between them (ADR 018).
 */
const readSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export type CurrentUser = {
  id: string;
  name: string;
  image: string | null;
};

/**
 * Data Access Layer entry point: the only place that reads the session.
 * Every page, Server Action and Route Handler that needs the user calls this.
 * It returns a narrow object, so sensitive session fields never reach the client.
 * The proxy only does a quick cookie check; this is the real verification.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const session = await readSession();

  if (!session) {
    redirect("/");
  }

  const { id, name, image } = session.user;
  return { id, name, image: image ?? null };
}
