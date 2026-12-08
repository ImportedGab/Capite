"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Moon, Sun, Clock, Sparkles } from "lucide-react";

const subscribe = () => () => {};
function useHasMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

/** Minimalist geometric Capinned mark */
export function CapinnedMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-ink text-canvas ${className}`}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
        <rect x="3" y="4" width="18" height="12" rx="3" stroke="currentColor" strokeWidth="2.2" />
        <path d="M7.5 10h4.5M14.5 10h2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M12 16v4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="12" cy="20.5" r="1.25" fill="currentColor" />
      </svg>
    </span>
  );
}

export function Header() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const mounted = useHasMounted();

  // Studio editor (/captions/[id]) renders its own dedicated slim top bar
  if (pathname?.startsWith("/captions/")) {
    return null;
  }

  const isStudio = pathname === "/";
  const isHistory = pathname?.startsWith("/history");

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-line bg-canvas/90 backdrop-blur-md">
      <nav className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-ink outline-none"
          aria-label="Capinned — Studio"
        >
          <CapinnedMark />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">
            Capinned
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5">
            <Link
              href="/"
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                isStudio
                  ? "bg-surface-3 text-ink"
                  : "text-ink-subtle hover:text-ink"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Studio
            </Link>
            <Link
              href="/history"
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                isHistory
                  ? "bg-surface-3 text-ink"
                  : "text-ink-subtle hover:text-ink"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              History
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border border-line bg-surface text-ink-subtle transition-colors hover:border-line-strong hover:text-ink"
            aria-label="Toggle color theme"
            title="Toggle light / dark theme"
          >
            {mounted && theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
        </div>
      </nav>
    </header>
  );
}
