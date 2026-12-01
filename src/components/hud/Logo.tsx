import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 font-mono text-[13px] font-medium tracking-[0.22em]">
      <span aria-hidden className="block size-3 rotate-45 border-[1.5px] border-glow shadow-[0_0_10px_#3d8bff]" />
      BREAKPOINT
    </Link>
  );
}
