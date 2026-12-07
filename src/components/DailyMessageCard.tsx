import type { Dictionary } from "@/lib/i18n/types";
import { dayPart, FALLBACK_REFLECTIONS, type Message } from "@/lib/messages";
import { MessageText } from "./MessageText";
import { Reflections } from "./Reflections";
import { cn } from "./ui";

/**
 * Message of the day (hadith / ayah) with a greeting for the time of day in Dhaka and calm
 * "ask yourself" questions. `hour` and `friday` are worked out on the server (Asia/Dhaka).
 */
export function DailyMessageCard({
  message,
  kindLabel,
  hour,
  friday,
  t,
}: {
  message: Message;
  kindLabel: string;
  hour: number;
  friday: boolean;
  t: Dictionary;
}) {
  const w = t.welcome;
  const questions = message.reflections.length ? message.reflections : FALLBACK_REFLECTIONS;

  return (
    <div
      className={cn(
        "fd-fade-in relative mx-auto max-w-3xl overflow-hidden rounded-3xl border p-5 shadow-card sm:p-10",
        "border-gold/45 bg-[#fbf6ea] dark:border-gold/30 dark:bg-surface/70 dark:backdrop-blur-md",
      )}
    >
      {/* thin top band: gold, green and gold on Fridays */}
      <div
        aria-hidden
        className={cn(
          "absolute inset-x-0 top-0 h-1",
          friday ? "bg-gradient-to-r from-[#1f7a5a] via-gold to-[#1f7a5a]" : "bg-gold",
        )}
      />

      <div className="space-y-5">
        <div className="space-y-1.5 text-center">
          <p className="text-sm text-muted">{w[`greeting_${dayPart(hour)}`]}</p>
          <h2 className="text-xl font-bold">{w.todaysAyahHadith}</h2>
          {friday && (
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#1f7a5a]/35 bg-[#1f7a5a]/10 px-3 py-1 text-sm font-medium text-[#17604a] dark:text-[#7fd1b0]">
              <span aria-hidden className="size-1.5 rounded-full bg-[#1f7a5a] dark:bg-[#7fd1b0]" />
              {w.friday}
            </p>
          )}
        </div>

        <MessageText message={message} kindLabel={kindLabel} large />

        <div className="space-y-3 border-t border-gold/30 pt-5">
          <div className="text-center">
            <h3 lang="bn" className="font-semibold">
              {w.askYourself}
            </h3>
            <p className="text-xs text-muted">{w.askYourselfHint}</p>
          </div>
          <Reflections questions={questions} />
          <p lang="bn" className="pt-1 text-center text-sm text-[#6e5518] dark:text-gold">
            {w.tawfiq}
          </p>
        </div>
      </div>
    </div>
  );
}
