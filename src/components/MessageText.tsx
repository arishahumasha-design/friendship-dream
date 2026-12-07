import { arabicFont } from "@/lib/arabic-font";
import type { Message } from "@/lib/messages";
import { cn } from "./ui";

/** One message: type, Arabic (if any), Bengali text and source. The text is shown exactly as stored. */
export function MessageText({ message, kindLabel, large }: { message: Message; kindLabel: string; large?: boolean }) {
  return (
    <figure className="space-y-3 text-center">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{kindLabel}</p>
      {message.arabic && (
        <p dir="rtl" lang="ar" className={cn(arabicFont.className, "break-words leading-loose", large ? "text-2xl sm:text-3xl" : "text-xl")}>
          {message.arabic}
        </p>
      )}
      <blockquote
        lang="bn"
        className={cn("whitespace-pre-line break-words text-pretty", large ? "text-xl sm:text-2xl" : "text-lg")}
      >
        {message.bodyBn}
      </blockquote>
      {message.source && (
        <figcaption lang="bn" className="text-sm font-semibold text-[#6e5518] dark:text-gold">
          — {message.source}
        </figcaption>
      )}
    </figure>
  );
}
