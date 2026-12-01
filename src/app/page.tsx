import { SignInButton } from "@/components/SignInButton";

// Temporary landing page: the real design comes in a later step.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center gap-8 px-6 py-24">
      <p className="font-mono text-sm uppercase tracking-widest opacity-60">
        Breakpoint
      </p>
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
        Find what can break your project before it breaks.
      </h1>
      <p className="max-w-xl text-lg opacity-70">
        Upload a file, a .zip or a folder. Breakpoint reports bugs, risky
        dependencies, exposed secrets and fragile integrations, with the reason
        and a fix for each one.
      </p>
      <SignInButton />
    </main>
  );
}
