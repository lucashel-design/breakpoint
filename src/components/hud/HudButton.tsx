import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "default" | "primary" | "danger";

const STYLES: Record<Variant, string> = {
  default: "glow-edge bg-blue/10 text-text hover:bg-blue/20",
  primary: "border border-glow bg-blue text-void hover:bg-glow",
  danger: "border border-critical/60 text-critical hover:bg-critical/10",
};

const BASE =
  "hud inline-flex items-center justify-center gap-2.5 px-5 py-3 text-xs transition-colors disabled:pointer-events-none disabled:opacity-50";

export function HudButton({
  variant = "default",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button {...props} className={`${BASE} ${STYLES[variant]} ${className}`} />;
}

export function HudLink({
  variant = "default",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...props} className={`${BASE} ${STYLES[variant]} ${className}`} />;
}
