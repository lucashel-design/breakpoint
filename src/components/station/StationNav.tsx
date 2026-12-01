"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULES, moduleForPath, type ModuleId } from "./modules";

/**
 * Reads the URL to highlight the current module. The URL is request data, so
 * with Cache Components this must render inside <Suspense>; the layout uses
 * <StationNavList /> (no highlight) as the fallback.
 */
export function StationNav() {
  const pathname = usePathname();
  return <StationNavList active={moduleForPath(pathname)} onStation={pathname === "/dashboard"} />;
}

export function StationNavList({ active = null, onStation = false }: { active?: ModuleId | null; onStation?: boolean }) {
  return (
    <nav aria-label="Station" className="px-6 sm:px-12">
      <ul className="flex flex-wrap gap-2">
        <li>
          <NavLink href="/dashboard" current={onStation}>
            Station
          </NavLink>
        </li>
        {MODULES.map((m) => (
          <li key={m.id}>
            <NavLink href={m.href} current={active === m.id}>
              {m.name}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function NavLink({ href, current, children }: { href: string; current: boolean; children: string }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`hud inline-block border px-3 py-2 transition-colors ${
        current ? "border-glow bg-blue/15 text-glow" : "border-line text-muted hover:border-line-strong hover:text-text"
      }`}
    >
      {children}
    </Link>
  );
}
