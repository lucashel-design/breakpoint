import type { ComponentProps } from "react";

/** Dark glass panel with glowing corner brackets: the container for all content. */
export function HudPanel({ className = "", children, ...props }: ComponentProps<"section">) {
  return (
    <section
      {...props}
      className={`relative border border-line bg-panel/85 p-6 shadow-[0_0_40px_rgb(61_139_255/0.12)] backdrop-blur-md sm:p-8 ${className}`}
    >
      <Corner className="top-[-1px] left-[-1px] border-t-2 border-l-2" />
      <Corner className="top-[-1px] right-[-1px] border-t-2 border-r-2" />
      <Corner className="bottom-[-1px] left-[-1px] border-b-2 border-l-2" />
      <Corner className="right-[-1px] bottom-[-1px] border-r-2 border-b-2" />
      {children}
    </section>
  );
}

function Corner({ className }: { className: string }) {
  return <span aria-hidden className={`pointer-events-none absolute size-3.5 border-glow ${className}`} />;
}
