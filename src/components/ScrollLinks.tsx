"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps, MouseEvent, ReactNode } from "react";
import { ButtonLink } from "./ui";

const behavior = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

/** Ctrl / middle click etc. keep their normal browser meaning. */
const plainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** A "#hash" left in the address bar would make the browser think it is already there. */
function dropHash() {
  if (window.location.hash) {
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
}

/**
 * Button that scrolls to a section of the same page, every time it is pressed.
 * The section needs the id `target`; its heading (id `${target}-title`, tabIndex -1) gets the focus.
 * Without JavaScript it is still a normal #anchor.
 */
export function SectionLink({
  target,
  variant,
  children,
}: {
  target: string;
  variant?: ComponentProps<typeof ButtonLink>["variant"];
  children: ReactNode;
}) {
  function onClick(e: MouseEvent) {
    const section = document.getElementById(target);
    if (!section || !plainClick(e)) return;
    e.preventDefault();
    section.scrollIntoView({ behavior: behavior(), block: "start" });
    document.getElementById(`${target}-title`)?.focus({ preventScroll: true });
    dropHash();
  }
  return (
    <ButtonLink href={`#${target}`} variant={variant} onClick={onClick}>
      {children}
    </ButtonLink>
  );
}

/** The header logo: on the welcome page itself it scrolls to the top instead of loading the page again. */
export function LogoLink({ className, children }: { className?: string; children: ReactNode }) {
  const pathname = usePathname();
  function onClick(e: MouseEvent) {
    if (pathname !== "/" || !plainClick(e)) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: behavior() });
    dropHash();
  }
  return (
    <Link href="/" className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
