"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { HudButton } from "@/components/hud/HudButton";

export function SignOutButton() {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return <HudButton onClick={signOut}>Sign out</HudButton>;
}
