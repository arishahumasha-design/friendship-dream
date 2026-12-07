import type { Message } from "@/lib/messages";
import { MessageText } from "./MessageText";

const SECONDS = 6;
const FADE = 0.8;

/**
 * Cross-fades through the messages with CSS only (about 6 s each), starting with `first`.
 * Hover or focus pauses it; with reduced motion only the first one is shown (see globals.css).
 */
export function RotatingMessages({
  messages,
  first,
  kindLabels,
}: {
  messages: Message[];
  first: Message;
  kindLabels: Record<Message["kind"], string>;
}) {
  const start = Math.max(0, messages.findIndex((m) => m.id === first.id));
  const ordered = [...messages.slice(start), ...messages.slice(0, start)];
  const n = ordered.length;
  const total = n * SECONDS;
  const pct = (s: number) => `${((s / total) * 100).toFixed(3)}%`;
  // the keyframes depend on the number of messages: each one is visible for its own slot of the loop
  const css = `@keyframes fd-rotate-${n}{0%{opacity:0}${pct(FADE)}{opacity:1}${pct(SECONDS)}{opacity:1}${pct(SECONDS + FADE)}{opacity:0}100%{opacity:0}}`;

  return (
    <>
      {n > 1 && <style>{css}</style>}
      <div tabIndex={0} className="fd-rotate grid items-center rounded-2xl focus-visible:outline-2 focus-visible:outline-accent">
        {ordered.map((m, i) => (
          <div
            key={m.id}
            // negative offset: the first message is already fully visible when the page opens
            style={n > 1 ? { animation: `fd-rotate-${n} ${total}s linear ${i * SECONDS - FADE}s infinite` } : undefined}
          >
            <MessageText message={m} kindLabel={kindLabels[m.kind]} />
          </div>
        ))}
      </div>
    </>
  );
}
