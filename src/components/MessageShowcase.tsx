"use client";

import { Amiri } from "next/font/google";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { Message } from "@/lib/messages";
import { useI18n } from "./I18nProvider";
import { cn } from "./ui";

// Arabic letters only, used by this component alone (not preloaded: fetched when Arabic text is shown).
const amiri = Amiri({ subsets: ["arabic"], weight: "400", display: "swap", preload: false });

/** Above this many messages the dots are replaced by a "3 / 20" counter (they would not fit on a phone). */
const MAX_DOTS = 12;
const WORD_STAGGER_MS = 40;
const MAX_STAGGERED_WORDS = 60;
const SWIPE_PX = 50;

/** How long a message stays: 7 s for a short one, up to 12 s for a long one. */
const holdSeconds = (m: Message) => 7 + Math.min(5, Math.max(0, m.bodyBn.length + m.arabic.length - 60) / 60);

function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/**
 * Large animated showcase of the published messages (CSS animations only).
 * The thin gold line is the clock: when its animation ends the slide fades out and the next one comes,
 * so pausing the animation pauses the autoplay without losing the position.
 * With reduced motion nothing moves by itself: the visitor changes the slide.
 * All text is rendered as plain React text.
 */
export function MessageShowcase({ messages, startIndex }: { messages: Message[]; startIndex: number }) {
  const { t } = useI18n();
  const w = t.welcome;
  const count = messages.length;
  const many = count > 1;

  const [index, setIndex] = useState(startIndex);
  const [leaving, setLeaving] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [keyFocus, setKeyFocus] = useState(false);
  const [touching, setTouching] = useState(false);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [announce, setAnnounce] = useState("");

  const sectionRef = useRef<HTMLElement>(null);
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const patternId = useId();

  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const tabHidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: 0.35 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const safeIndex = ((index % count) + count) % count;
  const message = messages[safeIndex];
  const autoplay = many && !reduced;
  const paused = userPaused || hover || keyFocus || touching || expanded || !inView || tabHidden;
  const kindLabel = { hadith: w.kind_hadith, quran: w.chip_quran, quote: w.kind_quote };

  const show = (next: number) => {
    setLeaving(false);
    setExpanded(false);
    setIndex(((next % count) + count) % count);
  };
  /** A change made by the visitor: also read out by screen readers. */
  const go = (next: number) => {
    if (!many) return;
    const m = messages[((next % count) + count) % count];
    setAnnounce(`${kindLabel[m.kind]}. ${m.bodyBn} ${m.source}`);
    show(next);
  };
  const autoNext = () => {
    setAnnounce("");
    show(safeIndex + 1);
  };

  const togglePlay = () => {
    // pressing "play" must start it, although the pointer / focus is still on the card
    if (userPaused) {
      setHover(false);
      setKeyFocus(false);
    }
    setUserPaused(!userPaused);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(safeIndex + (e.key === "ArrowRight" ? 1 : -1));
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse") return;
    setTouching(true);
    swipeFrom.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerEnd = (e: PointerEvent) => {
    if (e.pointerType === "mouse") return;
    setTouching(false);
    const from = swipeFrom.current;
    swipeFrom.current = null;
    if (!from || e.type === "pointercancel") return;
    const dx = e.clientX - from.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - from.y)) go(safeIndex + (dx < 0 ? 1 : -1));
  };

  return (
    <section
      ref={sectionRef}
      role="region"
      aria-label={w.showcaseLabel}
      aria-roledescription="carousel"
      tabIndex={0}
      onKeyDown={onKeyDown}
      data-seen={seen}
      data-moving={inView && !tabHidden && !userPaused}
      className="fd-show relative isolate h-[36rem] w-full overflow-hidden py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:h-[34rem] lg:h-[36rem]"
    >
      {/* background: drifting blobs, a faint geometric pattern and a big quote mark */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="fd-blob -left-24 top-4 size-[26rem] [--blob:rgb(11_37_69/0.28)] dark:[--blob:rgb(76_117_184/0.26)]" />
        <div className="fd-blob -right-20 bottom-0 size-[24rem] [--blob:rgb(184_144_47/0.30)] [animation-delay:-7s]" />
        <div className="fd-blob left-1/3 top-1/4 size-[20rem] [--blob:rgb(32_134_134/0.20)] [animation-delay:-13s]" />
        <svg className="absolute inset-0 size-full text-accent opacity-[0.05]">
          <defs>
            <pattern id={patternId} width="64" height="64" patternUnits="userSpaceOnUse">
              <g fill="none" stroke="currentColor" strokeWidth="1.2">
                <path d="M16 16h32v32H16z" />
                <path d="M32 9.4 54.6 32 32 54.6 9.4 32z" />
                <path d="M0 32h9.4M54.6 32H64M32 0v9.4M32 54.6V64" />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
      </div>

      <div className="mx-auto h-full w-full max-w-4xl px-4">
        <div
          className="relative flex h-full touch-pan-y flex-col rounded-[2rem] border border-border bg-surface/80 px-5 py-5 shadow-card backdrop-blur-md sm:px-10"
          onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onFocus={(e) => setKeyFocus(e.target.matches(":focus-visible"))}
          onBlur={() => setKeyFocus(false)}
        >
          <span aria-hidden className="pointer-events-none absolute left-4 top-1 select-none font-serif text-[9rem] leading-none text-gold/20 sm:left-8">
            “
          </span>

          <Slide
            key={message.id}
            message={message}
            kindLabel={kindLabel[message.kind]}
            leaving={leaving}
            expanded={expanded}
            onToggleExpanded={() => {
              setLeaving(false);
              setExpanded((v) => !v);
            }}
            onLeft={autoNext}
          />

          {many && (
            <div className="relative space-y-2 pt-2">
              <div aria-hidden className="mx-auto h-0.5 w-full max-w-xs overflow-hidden rounded-full bg-border">
                {autoplay && (
                  <div
                    key={message.id}
                    className="fd-progress h-full bg-gold"
                    style={{ animationDuration: `${holdSeconds(message)}s`, animationPlayState: paused ? "paused" : "running" }}
                    onAnimationEnd={() => setLeaving(true)}
                  />
                )}
              </div>
              <div className="flex h-6 items-center justify-center">
                {count <= MAX_DOTS ? (
                  messages.map((m, i) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-label={w.goTo.replace("{n}", String(i + 1))}
                      aria-current={i === safeIndex ? "true" : undefined}
                      onClick={() => i !== safeIndex && go(i)}
                      className="grid size-6 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <span className={cn("h-2 rounded-full transition-all", i === safeIndex ? "w-5 bg-gold" : "w-2 bg-muted/45")} />
                    </button>
                  ))
                ) : (
                  <span className="text-sm text-muted">
                    {safeIndex + 1} / {count}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-center gap-3">
                <ControlButton label={w.prev} onClick={() => go(safeIndex - 1)} path="M15 5l-7 7 7 7" />
                {!reduced && (
                  <ControlButton
                    label={userPaused ? w.play : w.pause}
                    onClick={togglePlay}
                    path={userPaused ? "M8 5l11 7-11 7z" : "M9 5v14M15 5v14"}
                  />
                )}
                <ControlButton label={w.next} onClick={() => go(safeIndex + 1)} path="M9 5l7 7-7 7" />
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </section>
  );
}

function ControlButton({ label, onClick, path }: { label: string; onClick: () => void; path: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="fd-press grid size-10 place-items-center rounded-full border border-border bg-surface text-fg hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={path} />
      </svg>
    </button>
  );
}

/**
 * One message. The text area has a fixed size: if the message does not fit, the font goes one step
 * down; if it still does not fit, the lines are clamped and "read all" lets the visitor scroll it.
 */
function Slide({
  message,
  kindLabel,
  leaving,
  expanded,
  onToggleExpanded,
  onLeft,
}: {
  message: Message;
  kindLabel: string;
  leaving: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onLeft: () => void;
}) {
  const { t } = useI18n();
  const areaRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const quoteRef = useRef<HTMLQuoteElement>(null);
  const arabicRef = useRef<HTMLParagraphElement>(null);
  const [fit, setFit] = useState<0 | 1 | 2>(0);
  const [lines, setLines] = useState(3);

  useEffect(() => {
    const area = areaRef.current;
    const text = textRef.current;
    if (!area || !text) return;
    let size = "";
    const observer = new ResizeObserver(() => {
      const now = `${area.clientWidth}x${area.clientHeight}`;
      if (size && now !== size) {
        size = now;
        setFit(0); // screen size changed: measure again from the large size
        return;
      }
      size = now;
      if (text.offsetHeight > area.clientHeight) setFit((f) => (f === 0 ? 1 : 2));
    });
    observer.observe(area);
    observer.observe(text);
    return () => observer.disconnect();
  }, []);

  const clamped = fit === 2 && !expanded;

  // clamped: as many Bengali lines as fit in the space left under the Arabic
  useLayoutEffect(() => {
    const area = areaRef.current;
    const quote = quoteRef.current;
    if (!clamped || !area || !quote) return;
    const lineHeight = parseFloat(getComputedStyle(quote).lineHeight) || 32;
    const arabic = arabicRef.current ? arabicRef.current.offsetHeight + 16 : 0;
    setLines(Math.max(2, Math.floor((area.clientHeight - arabic) / lineHeight)));
  }, [clamped]);
  // words and the spaces / line breaks between them; only the words are wrapped
  const parts = message.bodyBn.split(/(\s+)/);

  return (
    <div
      className={cn("relative flex min-h-0 flex-1 flex-col items-center text-center", leaving && "fd-leave")}
      onAnimationEnd={(e) => leaving && e.target === e.currentTarget && onLeft()}
    >
      <p className="rounded-full border border-gold/40 bg-gold/15 px-3 py-0.5 text-xs font-semibold text-[#6e5518] dark:text-gold">
        {kindLabel}
      </p>

      <div ref={areaRef} className={cn("mt-3 flex min-h-0 w-full flex-1 flex-col", expanded ? "overflow-y-auto" : "overflow-hidden")}>
        <div ref={textRef} className="my-auto w-full space-y-4">
          {message.arabic && (
            // one block: splitting Arabic into pieces would break the joining of the letters
            <p
              ref={arabicRef}
              dir="rtl"
              lang="ar"
              className={cn(
                amiri.className,
                "fd-arabic break-words leading-[1.9]",
                fit === 0 ? "text-3xl sm:text-4xl lg:text-[2.75rem]" : "text-2xl sm:text-3xl",
                clamped && "line-clamp-2",
              )}
            >
              {message.arabic}
            </p>
          )}
          <blockquote
            ref={quoteRef}
            lang="bn"
            style={clamped ? { WebkitLineClamp: lines } : undefined}
            className={cn(
              "whitespace-pre-line font-medium leading-relaxed [overflow-wrap:anywhere]",
              fit === 0 ? "text-2xl sm:text-3xl" : "text-lg sm:text-2xl",
              clamped && "line-clamp-3",
            )}
          >
            {parts.map((part, i) =>
              /^\s*$/.test(part) ? (
                part
              ) : (
                <span
                  key={i}
                  className="fd-word"
                  style={{ animationDelay: `${Math.min(i / 2, MAX_STAGGERED_WORDS) * WORD_STAGGER_MS}ms` } as CSSProperties}
                >
                  {part}
                </span>
              ),
            )}
          </blockquote>
        </div>
      </div>

      {/* the slot is always there, so showing the button never changes the text area's size */}
      <div className="flex h-8 items-center">
        {fit === 2 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggleExpanded}
            className="rounded-lg px-2 text-sm font-semibold text-accent underline underline-offset-4"
          >
            {expanded ? t.welcome.readLess : t.welcome.readMore}
          </button>
        )}
      </div>

      {message.source && (
        <div className="w-full">
          <div aria-hidden className="mx-auto h-px w-16 bg-gold/60" />
          <p lang="bn" className="line-clamp-2 pt-2 text-sm font-semibold text-[#6e5518] sm:text-base dark:text-gold">
            {message.source}
          </p>
        </div>
      )}
    </div>
  );
}
