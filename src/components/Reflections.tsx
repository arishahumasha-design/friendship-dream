"use client";

import { useId, useState } from "react";
import { useI18n } from "./I18nProvider";
import { cn } from "./ui";

/**
 * "Ask yourself" questions: each row is a button that shows its question in place.
 * The label and the question share one grid cell, so the row is already as tall as the question
 * and opening it never moves the page. Nothing is stored anywhere.
 */
export function Reflections({ questions }: { questions: string[] }) {
  const { t, lang } = useI18n();
  const w = t.welcome;
  const baseId = useId();
  const [open, setOpen] = useState<boolean[]>(() => questions.map(() => false));

  return (
    <ul className="space-y-2">
      {questions.map((q, k) => {
        const isOpen = open[k];
        return (
          <li key={k}>
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`${baseId}-${k}`}
              onClick={() => setOpen((s) => s.map((v, j) => (j === k ? !v : v)))}
              className="fd-press grid w-full grid-cols-[1fr_auto] items-center gap-3 rounded-2xl border border-gold/35 bg-surface/60 px-4 py-3 text-left hover:border-gold/70 focus-visible:outline-2 focus-visible:outline-accent dark:bg-surface/40"
            >
              <span className="grid">
                <span
                  aria-hidden={isOpen}
                  className={cn(
                    "col-start-1 row-start-1 self-center text-sm font-semibold text-muted transition duration-300 motion-reduce:transition-none",
                    isOpen ? "-translate-y-1 opacity-0" : "opacity-100",
                  )}
                >
                  {w.questionN.replace("{n}", new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-US").format(k + 1))}
                </span>
                <span
                  id={`${baseId}-${k}`}
                  lang="bn"
                  aria-hidden={!isOpen}
                  className={cn(
                    "col-start-1 row-start-1 break-words text-base transition duration-300 motion-reduce:transition-none",
                    isOpen ? "opacity-100" : "translate-y-1 opacity-0",
                  )}
                >
                  {q}
                </span>
              </span>
              <svg
                viewBox="0 0 24 24"
                className={cn("size-5 text-[#6e5518] transition duration-300 motion-reduce:transition-none dark:text-gold", isOpen && "rotate-180")}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
