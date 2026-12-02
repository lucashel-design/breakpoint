import { Logo } from "@/components/hud/Logo";
import { LandingStory } from "@/components/landing/LandingStory";

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="fixed inset-x-0 top-0 z-20 px-6 py-6 sm:px-12">
        <Logo />
      </header>
      <main className="flex-1">
        <LandingStory />
      </main>
      <footer className="flex flex-col items-start gap-3 px-6 py-24 sm:px-12">
        <p className="hud text-muted">Breakpoint · a portfolio project by Lucas Helfensteller</p>
      </footer>
    </div>
  );
}
