"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "./I18nProvider";
import { cn } from "./ui";

const HIDE_AFTER_MS = 6000;

type Tone = "success" | "error";
type Options = {
  /** After a form is sent: scroll to the top of the page and move focus to the message. */
  toTop?: boolean;
};
type Item = { id: number; tone: Tone; text: string; focus: boolean };

type ToastApi = {
  success: (text: string, options?: Options) => void;
  error: (text: string, options?: Options) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function useToast() {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside ToastProvider");
  return api;
}

/**
 * One message at a time, shown at the top of the screen. It lives in the layout, so it stays visible
 * when the form or list row that caused it disappears after a refresh.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [item, setItem] = useState<Item | null>(null);
  const nextId = useRef(0);

  const show = useCallback((tone: Tone, text: string, options?: Options) => {
    const toTop = !!options?.toTop;
    setItem({ id: ++nextId.current, tone, text, focus: toTop });
    if (toTop) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: still ? "instant" : "smooth" });
    }
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (text, options) => show("success", text, options),
      error: (text, options) => show("error", text, options),
    }),
    [show],
  );
  const dismiss = useCallback(() => setItem(null), []);

  return (
    <ToastContext value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] mx-auto max-w-md">
        {/* both live regions are always in the page, so screen readers announce what is put into them */}
        <div role="status">{item?.tone === "success" && <ToastCard key={item.id} item={item} onDismiss={dismiss} />}</div>
        <div role="alert">{item?.tone === "error" && <ToastCard key={item.id} item={item} onDismiss={dismiss} />}</div>
      </div>
    </ToastContext>
  );
}

function ToastCard({ item, onDismiss }: { item: Item; onDismiss: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const ok = item.tone === "success";

  useEffect(() => {
    if (item.focus) ref.current?.focus({ preventScroll: true });
    const timer = setTimeout(onDismiss, HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [item, onDismiss]);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={cn(
        "fd-toast pointer-events-auto flex items-start gap-3 rounded-2xl border bg-surface-strong py-3 pr-2 pl-4 text-sm font-semibold shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        ok ? "border-accent" : "border-danger",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-xs",
          ok ? "bg-accent text-accent-fg" : "bg-danger-soft text-danger",
        )}
      >
        {ok ? "✓" : "!"}
      </span>
      <p className={cn("min-w-0 flex-1 break-words py-0.5", ok ? "text-fg" : "text-danger")}>{item.text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t.common.dismiss}
        className="grid size-8 shrink-0 place-items-center rounded-full text-lg leading-none text-muted hover:bg-accent-soft hover:text-fg"
      >
        ×
      </button>
    </div>
  );
}
