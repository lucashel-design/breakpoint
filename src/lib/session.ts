import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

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
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/");
  }

  const { id, name, image } = session.user;
  return { id, name, image: image ?? null };
}
