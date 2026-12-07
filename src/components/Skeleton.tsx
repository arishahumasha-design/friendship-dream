import type { ReactNode } from "react";
import { cn } from "./ui";

/** Grey placeholder block shown while a page loads (gentle shimmer; still with reduced motion). */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden className={cn("fd-skeleton block rounded-xl", className)} />;
}

/** Card-shaped placeholder that matches the glass cards. */
export function SkeletonCard({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div aria-hidden className={cn("rounded-3xl border border-border bg-surface p-6 backdrop-blur-xl sm:p-8", className)}>
      {children}
    </div>
  );
}

/** Page wrapper: screen readers hear one "loading" message instead of empty boxes. */
export function SkeletonPage({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" className={cn("mx-auto w-full px-4 py-8 sm:py-10", className)}>
      <span className="sr-only">Loading… / লোড হচ্ছে…</span>
      {children}
    </div>
  );
}
