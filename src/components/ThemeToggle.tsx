"use client";

import { useEffect, useId, useState } from "react";
import { flushSync } from "react-dom";

export type Theme = "dark" | "light";
export const THEME_KEY = "openflow-theme";

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light"
    ? "light"
    : "dark";
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* private mode — theme still applies for the session */
  }
}

/**
 * Sun/moon theme button. Switching uses the View Transitions API with a
 * circular clip-path reveal expanding from the button; browsers without
 * it (and reduced-motion users) get a smooth colour fade instead.
 */
export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("dark");
  const maskId = useId().replace(/:/g, "");

  useEffect(() => {
    setTheme(currentTheme());
    const observer = new MutationObserver(() => setTheme(currentTheme()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!reduced && typeof doc.startViewTransition === "function") {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );
      const transition = doc.startViewTransition(() => {
        flushSync(() => setTheme(next));
        applyTheme(next);
      });
      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${radius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 550,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {
          /* transition skipped — theme already applied */
        });
      return;
    }

    /* Fallback: brief global colour fade (skipped for reduced motion). */
    if (!reduced) {
      document.documentElement.classList.add("theme-fade");
      window.setTimeout(
        () => document.documentElement.classList.remove("theme-fade"),
        400,
      );
    }
    setTheme(next);
    applyTheme(next);
  };

  const isDark = theme === "dark";
  /* One minimal glyph that morphs: sun (rays out, full disc) in dark mode
     offering light, crescent moon (rays folded, bite slides in) in light. */
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={!isDark}
      title={isDark ? "Light theme" : "Dark theme"}
      className="group flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--of-border)] bg-[var(--of-surface)] transition-all duration-300 hover:rotate-12 hover:border-amber-300/50 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 motion-reduce:transition-none motion-reduce:hover:rotate-0"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect width="24" height="24" fill="white" />
            <circle
              cx="12" cy="12" r="6"
              fill="black"
              className="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: isDark ? "translate(10px,-10px)" : "translate(4.5px,-4.5px)" }}
            />
          </mask>
        </defs>
        <g
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
          className={`origin-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isDark ? "rotate-0 scale-100 text-amber-300 opacity-100" : "-rotate-90 scale-50 text-indigo-300 opacity-0"
          }`}
          style={{ transformBox: "fill-box" }}
        >
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19" />
        </g>
        <circle
          cx="12" cy="12" r="5.2"
          mask={`url(#${maskId})`}
          className={`origin-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isDark ? "scale-100 fill-amber-300" : "scale-[1.35] fill-indigo-300"
          }`}
          style={{ transformBox: "fill-box" }}
        />
      </svg>
    </button>
  );
}
