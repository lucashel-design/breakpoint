// The four station modules (ADR 009). Shared by the 2D menu, the header nav
// and, later, the 3D station: one source of truth for routes and labels.
export const MODULES = [
  { id: "scan", name: "Scan Bay", href: "/analyses/new", blurb: "New analysis: drop a file, a .zip or a folder" },
  { id: "archive", name: "Archive", href: "/archive", blurb: "Every analysis and its report" },
  { id: "hangars", name: "Hangars", href: "/projects", blurb: "Projects and their history over time" },
  { id: "core", name: "Core", href: "/core", blurb: "Credits, account and the AI" },
] as const;

export type ModuleId = (typeof MODULES)[number]["id"];

/** Which module a URL belongs to (used to highlight the nav, later to move the camera). */
export function moduleForPath(pathname: string): ModuleId | null {
  if (pathname.startsWith("/analyses/new")) return "scan";
  if (pathname.startsWith("/archive") || pathname.startsWith("/analyses/")) return "archive";
  if (pathname.startsWith("/projects")) return "hangars";
  if (pathname.startsWith("/core")) return "core";
  return null;
}
