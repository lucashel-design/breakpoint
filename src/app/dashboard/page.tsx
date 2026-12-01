import { Suspense } from "react";
import { getCurrentUser } from "@/lib/session";
import { SignOutButton } from "@/components/SignOutButton";
import { UploadPanel } from "@/components/upload/UploadPanel";
import { creditsLeft } from "@/lib/analysis/repository";
import { MONTHLY_CREDITS } from "@/lib/analysis/credits";

export const metadata = { title: "Dashboard · Breakpoint" };

// Server Actions on this page call the AI; give them up to the Hobby maximum.
export const maxDuration = 300;

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-24">
      {/* Reading the session happens at request time, so with Cache
          Components it must sit behind a Suspense boundary. */}
      <Suspense fallback={<p className="opacity-60">Loading…</p>}>
        <Welcome />
      </Suspense>
      <UploadPanel />
    </main>
  );
}

async function Welcome() {
  const user = await getCurrentUser();
  const credits = await creditsLeft(user.id);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">
          Hello, {user.name}
        </h1>
        <p className="mt-1 text-sm opacity-60">
          {credits} of {MONTHLY_CREDITS} credits left this month
        </p>
      </div>
      <SignOutButton />
    </div>
  );
}
