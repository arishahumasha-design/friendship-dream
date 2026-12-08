"use client";

import { useEffect, useRef, useState } from "react";
import { takaBn } from "@/lib/investmentDetail";

/**
 * A money amount that counts up once, when it is first scrolled into view.
 * The final amount is always in the layout (invisible while counting), so nothing shifts.
 * With reduced motion, or without JavaScript, it is simply the final amount.
 */
export function TakaCountUp({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        let start = 0;
        const step = (now: number) => {
          start ||= now;
          const p = Math.min((now - start) / 1200, 1);
          setShown(p < 1 ? Math.floor(value * (1 - (1 - p) ** 3)) : null);
          if (p < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      },
      { threshold: 0.4 },
    );
    seen.observe(el);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      setShown(null);
    };
  }, [value]);

  return (
    <span ref={ref} className={className}>
      <span aria-hidden className="grid tabular-nums">
        <span className={shown === null ? "col-start-1 row-start-1" : "invisible col-start-1 row-start-1"}>{takaBn(value)}</span>
        {shown !== null && <span className="col-start-1 row-start-1">{takaBn(shown)}</span>}
      </span>
      <span className="sr-only">{takaBn(value)}</span>
    </span>
  );
}
