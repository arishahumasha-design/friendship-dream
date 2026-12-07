import { Amiri } from "next/font/google";

/**
 * The one Arabic font of the site (Arabic letters only). Not preloaded: the browser fetches it
 * only when Arabic text is on the page. Every Arabic text uses this same instance.
 */
export const arabicFont = Amiri({ subsets: ["arabic"], weight: "400", display: "swap", preload: false });
