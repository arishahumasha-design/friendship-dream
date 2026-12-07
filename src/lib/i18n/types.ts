import type { en } from "./en";

export type Lang = "en" | "bn";
export const LANGS: Lang[] = ["en", "bn"];
export const DEFAULT_LANG: Lang = "en";
export const LANG_COOKIE = "fd_lang";
/** Set by the proxy: the language to use when there is no cookie (Bengali on the welcome page). */
export const DEFAULT_LANG_HEADER = "x-fd-default-lang";

/** Same shape as the English dictionary, every value a string. */
export type Dictionary = {
  [Section in keyof typeof en]: { [Key in keyof (typeof en)[Section]]: string };
};

export type ErrorKey = keyof Dictionary["errors"];

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "bn";
}
