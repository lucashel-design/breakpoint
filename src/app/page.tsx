import { Logo } from "@/components/hud/Logo";
import { SignInButton } from "@/components/SignInButton";

// Temporary landing: the 3D scroll story (ADR 009) replaces it in a later step.
export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="px-6 py-6 sm:px-12">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-8 px-6 pb-24 sm:px-12">
        <p className="hud text-glow">AI inspection station · JS · TS · Python</p>
        <h1 className="text-6xl leading-[0.98] font-light tracking-[-0.035em] sm:text-7xl">
          Stop bugs
          <br />
          before they ship.
        </h1>
        <p className="max-w-xl text-lg text-muted">
          Upload a project. Breakpoint finds the code, dependencies, secrets and integrations that can break it, with
          the reason and a fix for each one.
        </p>
        <div className="flex flex-col items-start gap-3">
          <SignInButton />
          <span className="hud text-muted">20 free credits a month · your full code is never stored</span>
        </div>
      </main>
    </div>
  );
}
