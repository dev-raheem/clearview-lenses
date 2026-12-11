"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { THEME_STORAGE_KEY } from "@/lib/theme";

type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => { ready: Promise<void> } };

function apply(dark: boolean) {
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
  } catch {
    // Private mode: the choice simply isn't remembered.
  }
}

/**
 * Light/dark switch. Both icons are rendered and CSS shows the right one, so the server HTML never
 * disagrees with the theme the no-flash script picked. Where supported, the new theme spreads out
 * from the button in a circle.
 */
export function ThemeToggle({ className }: { className?: string }) {
  function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    const dark = !document.documentElement.classList.contains("dark");
    const doc = document as ViewTransitionDocument;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduceMotion) {
      apply(dark);
      return;
    }
    const x = event.clientX || window.innerWidth - 40;
    const y = event.clientY || 40;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const transition = doc.startViewTransition(() => apply(dark));
    transition.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 550, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
        );
      })
      .catch(() => undefined);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn("group relative flex size-10 items-center justify-center overflow-hidden rounded-full text-white/80 transition hover:bg-white/10 hover:text-white", className)}
      aria-label="Switch between light and dark mode"
      title="Light / dark mode"
    >
      <Sun className="size-[18px] transition duration-500 group-hover:rotate-45 dark:hidden" />
      <Moon className="hidden size-[18px] transition duration-500 group-hover:-rotate-12 dark:block" />
    </button>
  );
}
