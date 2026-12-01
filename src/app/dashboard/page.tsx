import { Suspense } from "react";
import { getCurrentUser } from "@/lib/session";
import { SignOutButton } from "@/components/SignOutButton";

export const metadata = { title: "Dashboard · Breakpoint" };

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-24">
      {/* Reading the session happens at request time, so with Cache
          Components it must sit behind a Suspense boundary. */}
      <Suspense fallback={<p className="opacity-60">Loading…</p>}>
        <Welcome />
      </Suspense>
    </main>
  );
}

async function Welcome() {
  const user = await getCurrentUser();

  return (
    <div className="flex flex-col items-start gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">
        Hello, {user.name}
      </h1>
      <p className="opacity-70">
        Your projects and analyses will appear here.
      </p>
      <SignOutButton />
    </div>
  );
}
