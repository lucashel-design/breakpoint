"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useRef, useState, useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import { SignInButton } from "@/components/SignInButton";

gsap.registerPlugin(ScrollTrigger, useGSAP);

// three.js is downloaded only on desktop with WebGL (ADR 014).
const LandingScene = dynamic(() => import("./LandingScene"), { ssr: false });

const ENHANCED = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * The scroll story. Without JavaScript, on small screens or with reduced
 * motion, the four chapters are stacked, each over a pre-rendered image.
 * On desktop the section is pinned and the scroll drives one progress value
 * shared by the HTML chapters (GSAP timeline) and the 3D scene.
 */
export function LandingStory() {
  const section = useRef<HTMLElement>(null);
  const progress = useRef(0);
  const [enhanced, setEnhanced] = useState(false);
  const [playing, setPlaying] = useState(false);
  // Autoplay controls, filled once GSAP and Lenis exist (see useGSAP below).
  const autoplay = useRef<{ play: () => void; stop: () => void } | null>(null);

  useEffect(() => {
    const media = window.matchMedia(ENHANCED);
    const webgl = hasWebGL();
    const update = () => setEnhanced(media.matches && webgl);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useGSAP(
    () => {
      if (!enhanced || !section.current) return;

      // Smooth scrolling, synced with ScrollTrigger (same pattern as the portfolio).
      const lenis = new Lenis({ lerp: 0.08, wheelMultiplier: 0.85 });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const chapters = gsap.utils.toArray<HTMLElement>("[data-chapter]", section.current);
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: "+=450%",
          pin: true,
          scrub: 1.2,
        },
        // The timeline's own update (not the ScrollTrigger's): with scrub it keeps
        // easing after the scroll stops, and the 3D must follow until it settles.
        onUpdate: () => {
          progress.current = tl.progress();
        },
      });

      // Chapter i is visible around i/4 of the timeline (total length 4).
      gsap.set(chapters.slice(1), { autoAlpha: 0, y: 40 });
      chapters.forEach((chapter, i) => {
        if (i > 0) tl.to(chapter, { autoAlpha: 1, y: 0, duration: 0.3 }, i - 0.15);
        if (i < chapters.length - 1) tl.to(chapter, { autoAlpha: 0, y: -40, duration: 0.3 }, i + 0.7);
      });
      // The QUEUE of chapter 3 advances while it is on screen.
      tl.to("[data-step='analyze']", { color: "#6fb2ff", duration: 0.1 }, 2.2);
      tl.to("[data-redacted]", { autoAlpha: 1, duration: 0.2 }, 2.35);
      tl.set({}, {}, 4); // total length: 4 chapters

      // --- Autoplay: the story tells itself, chapter by chapter ----------------
      // Any user input (wheel, touch, key, click) hands control back at once.
      // A visible toggle lets people pause and restart it (WCAG 2.2.2).
      const st = tl.scrollTrigger!;
      // Chapter i is fully shown at timeline time ≈ i + 0.35; the last stop is the
      // very end, where the eye has fully opened.
      const stops = [1.35 / 4, 2.35 / 4, 1];
      const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      let run = 0; // increments to cancel the current run

      const scrollToProgress = (progressTarget: number, duration: number) =>
        new Promise<void>((resolve) =>
          lenis.scrollTo(st.start + progressTarget * (st.end - st.start), {
            duration,
            easing: easeInOut,
            onComplete: () => resolve(),
          }),
        );
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

      const stop = () => {
        if (!run) return;
        run = 0;
        lenis.scrollTo(window.scrollY, { immediate: true }); // halt the programmatic scroll
        setPlaying(false);
      };

      const play = async () => {
        const id = ++run;
        setPlaying(true);
        for (const target of stops) {
          if (st.progress >= target - 0.01) continue; // already past this chapter
          await scrollToProgress(target, 4.5);
          if (run !== id) return;
          await wait(2400); // time to read
          if (run !== id) return;
        }
        run = 0;
        setPlaying(false);
      };
      autoplay.current = { play, stop };

      const onUserInput = (e: Event) => {
        // Clicking or pressing a key on the toggle is handled by the toggle itself;
        // scrolling (wheel/touch) always takes control, wherever the pointer is.
        const onToggle = (e.target as Element | null)?.closest?.("[data-autoplay-toggle]");
        if (onToggle && (e.type === "pointerdown" || e.type === "keydown")) return;
        stop();
      };
      const inputs = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
      inputs.forEach((type) => window.addEventListener(type, onUserInput, { passive: true }));

      // Start by itself if the visitor is at the top and does nothing for a moment.
      const startTimer = window.setTimeout(() => {
        if (window.scrollY < 10) play();
      }, 1800);

      return () => {
        window.clearTimeout(startTimer);
        inputs.forEach((type) => window.removeEventListener(type, onUserInput));
        run = 0;
        autoplay.current = null;
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    },
    { dependencies: [enhanced], scope: section, revertOnUpdate: true },
  );

  return (
    <section ref={section} aria-label="What Breakpoint does" className={`story ${enhanced ? "story--pinned" : ""}`}>
      {enhanced && (
        <div className="story-canvas" aria-hidden>
          <LandingScene progress={progress} />
        </div>
      )}
      {enhanced && (
        <button
          type="button"
          data-autoplay-toggle
          aria-pressed={playing}
          onClick={() => (playing ? autoplay.current?.stop() : autoplay.current?.play())}
          className="hud absolute right-6 bottom-6 z-10 border border-line-strong bg-panel/70 px-4 py-2 backdrop-blur-sm hover:border-glow hover:text-glow sm:right-12"
        >
          {playing ? "❚❚ Pause tour" : "▶ Play tour"}
        </button>
      )}

      <Chapter index={0} poster="/landing/hero.webp" focus="70% center" priority>
        <p className="hud mb-5 text-glow">AI inspection station · JS · TS · Python</p>
        <h1 className="text-6xl leading-[0.98] font-light tracking-[-0.035em] sm:text-7xl xl:text-[5.25rem]">
          Stop bugs
          <br />
          before they ship.
        </h1>
        <p className="mt-6 max-w-md text-lg text-muted">
          Upload a project. Breakpoint finds the bugs, build errors, fragile integrations, exposed secrets and
          security holes that can break it.
        </p>
      </Chapter>

      <Chapter index={1} poster="/landing/tunnel.webp" align="center">
        <p className="hud mb-5 text-glow">Ingest · node_modules ignored · prepared in your browser</p>
        <h2 className="text-5xl leading-[1.02] font-light tracking-[-0.03em] sm:text-6xl">
          Every file
          <br />
          becomes a module.
        </h2>
      </Chapter>

      <Chapter index={2} poster="/landing/decouple.webp" align="bottom">
        <ol className="hud mb-8 flex flex-col gap-3 text-muted" aria-label="Pipeline">
          <li>✓ Prepare</li>
          <li>✓ Mask secrets</li>
          <li data-step="analyze">● Analyze</li>
          <li>○ Report</li>
        </ol>
        <h2 className="text-5xl leading-[1.02] font-light tracking-[-0.03em] sm:text-6xl">
          Split into fragments.
          <br />
          Read by AI.
        </h2>
        <p data-redacted className="hud mt-6 inline-block border border-line-strong bg-panel/70 px-3 py-2">
          api_key = <span className="text-glow">[REDACTED]</span> · masked before upload
        </p>
      </Chapter>

      <Chapter index={3} poster="/landing/eye.webp" focus="78% center">
        <p className="hud mb-5 text-glow">Your secrets never leave your computer</p>
        <h2 className="text-6xl leading-[0.98] font-light tracking-[-0.035em] sm:text-7xl">
          Some things
          <br />
          stay <span className="text-glow">[REDACTED]</span>.
        </h2>
        <div className="mt-10 flex flex-col items-start gap-3">
          <SignInButton />
          <span className="hud text-muted">20 free credits a month · your full code is never stored</span>
        </div>
      </Chapter>
    </section>
  );
}

function Chapter({
  index,
  poster,
  priority = false,
  align = "left",
  focus = "center",
  children,
}: {
  index: number;
  poster: string;
  /** Which part of the poster stays visible when cropped on narrow screens. */
  focus?: string;
  priority?: boolean;
  align?: "left" | "center" | "bottom";
  children: React.ReactNode;
}) {
  const place =
    align === "center"
      ? "items-center justify-center text-center"
      : align === "bottom"
        ? "items-start justify-end pb-24"
        : "items-start justify-center";
  return (
    <article data-chapter={index} className={`story-chapter relative flex min-h-svh flex-col px-6 sm:px-12 ${place}`}>
      {/* Pre-rendered frame of the 3D scene: the whole story on mobile / without 3D. */}
      <Image
        src={poster}
        alt=""
        fill
        sizes="100vw"
        priority={priority}
        className="story-poster -z-10 object-cover opacity-70"
        style={{ objectPosition: focus }}
      />
      <div className="relative">{children}</div>
    </article>
  );
}
