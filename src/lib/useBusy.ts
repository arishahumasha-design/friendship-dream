"use client";

import { unstable_rethrow } from "next/navigation";
import { useCallback, useRef, useState } from "react";

/**
 * One submit at a time. The ref blocks a second click even before the button re-renders as disabled.
 * `onCrash` runs when the task throws (for example the network dropped), so the form never stays stuck.
 */
export function useBusy() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async (task: () => Promise<unknown>, onCrash: () => void) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      unstable_rethrow(error); // redirects from server actions must pass through
      onCrash();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  return [busy, run] as const;
}
