import { Suspense } from "react";
import { Logo } from "@/components/hud/Logo";
import { StationNav, StationNavList } from "@/components/station/StationNav";
import { UserStatus } from "@/components/station/UserStatus";
import { StationBackdrop } from "@/components/three/StationBackdrop";

// Shell shared by every signed-in page. The persistent 3D canvas (ADR 009)
// will live here too, so it is not recreated when the route changes.
export default function StationLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <div className="station-content relative z-10 flex min-h-full flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 px-6 py-6 sm:px-12">
          <Logo href="/dashboard" />
          <Suspense
            fallback={<span className="hud text-muted">Connecting…</span>}
          >
            <UserStatus />
          </Suspense>
        </header>
        <Suspense fallback={<StationNavList />}>
          <StationNav />
        </Suspense>
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 pt-10 pb-24 sm:px-12">
          {children}
        </main>
      </div>
      {/* Persistent 3D layer, behind the content: rendered once here, so it
          survives route changes. */}
      <Suspense>
        <StationBackdrop />
      </Suspense>
    </>
  );
}
