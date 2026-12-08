"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * The <main> of every page. When the route changes it starts the new page at the top and plays a short
 * fade-and-rise. It only reacts AFTER the new route is on screen, so navigation is never delayed,
 * and it does not remount anything. The first page load is not animated.
 */
export function PageMain({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  const shown = useRef(pathname);
  const wentBack = useRef(false);

  // back / forward: the browser restores the old scroll position, leave it alone
  useEffect(() => {
    const onPop = () => {
      wentBack.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (!wentBack.current && !window.location.hash) window.scrollTo({ top: 0, behavior: "instant" });
    wentBack.current = false;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // opacity and transform only (handled by the GPU); no fill, so nothing stays on the element afterwards
    ref.current?.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 250, easing: "ease-out" },
    );
  }, [pathname]);

  return (
    <main ref={ref} className="flex flex-1 flex-col">
      {children}
    </main>
  );
}
