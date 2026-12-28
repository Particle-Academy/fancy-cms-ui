/**
 * Date formatting for table columns, mirrored byte-for-byte by the PHP renderer
 * (`FancyCms\Render\DateFormat`).
 *
 * Not `Intl.DateTimeFormat`, for the reason number-format.ts gives: its wording
 * follows the ICU build of the runtime. The words here are fixed tables, the
 * same in both packages. No `Date` object either: the calendar date WRITTEN in
 * the value is the one printed, so no time zone can move it by a day.
 */
import { isIsoDate } from "./inputs";

export const DATE_STYLES = ["short", "medium", "long"] as const;
export type DateStyle = (typeof DATE_STYLES)[number];
export const DATE_LOCALES = ["en", "es", "de", "ru", "zh"] as const;
export type DateLocale = (typeof DATE_LOCALES)[number];

/**
 * Per language, a pattern for each style and the month names it uses. `{D}` and
 * `{M}` are plain numbers, `{DD}` and `{MM}` two digits, `{MMM}` the abbreviated
 * month and `{MMMM}` the full one.
 */
const LOCALES: Record<DateLocale, Record<DateStyle, string> & { abbreviated: string[]; full: string[] }> = {
  en: {
    // ISO: the all-digit form every English reader takes the same way.
    short: "{Y}-{MM}-{DD}",
    medium: "{MMM} {D}, {Y}",
    long: "{MMMM} {D}, {Y}",
    abbreviated: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    full: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  },
  es: {
    short: "{D}/{M}/{Y}",
    medium: "{D} {MMM} {Y}",
    long: "{D} de {MMMM} de {Y}",
    abbreviated: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
    full: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  },
  de: {
    short: "{DD}.{MM}.{Y}",
    medium: "{D}. {MMM} {Y}",
    long: "{D}. {MMMM} {Y}",
    abbreviated: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."],
    full: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
  },
  ru: {
    short: "{DD}.{MM}.{Y}",
    medium: "{D} {MMM} {Y} г.",
    long: "{D} {MMMM} {Y} г.",
    abbreviated: ["янв.", "февр.", "мар.", "апр.", "мая", "июн.", "июл.", "авг.", "сент.", "окт.", "нояб.", "дек."],
    full: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  },
  zh: { short: "{Y}/{M}/{D}", medium: "{Y}年{M}月{D}日", long: "{Y}年{M}月{D}日", abbreviated: [], full: [] },
};

/** A page's `meta.locale` as a built-in language: the tag's own language (`de-AT` is `de`), or English. */
export function dateLocale(raw: unknown): DateLocale {
  if (typeof raw !== "string" || !/^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{1,8})*$/.test(raw)) return "en";
  const language = raw.split(/[-_]/)[0]!.toLowerCase();
  return DATE_LOCALES.find((l) => l === language) ?? "en";
}

/** A column's `dateStyle`, or medium. */
export function dateStyle(raw: unknown): DateStyle {
  return DATE_STYLES.find((s) => s === raw) ?? "medium";
}

/** What may follow the calendar date: T or a space, hh:mm, optional seconds and fraction, optional Z or offset. */
const TIME = /^[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(?:Z|([+-])(\d{2}):?(\d{2}))?$/;

interface ParsedDate {
  year: string;
  month: number;
  day: number;
  /** Seconds from the start of the written day, less the offset. */
  seconds: number;
  nanos: number;
}

/** A calendar date (2026-12-03) or an ISO date-time; null for anything that is not a real one. */
function parse(value: unknown): ParsedDate | null {
  if (typeof value !== "string") return null;
  const date = value.slice(0, 10);
  if (!isIsoDate(date)) return null;
  const parsed: ParsedDate = { year: date.slice(0, 4), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)), seconds: 0, nanos: 0 };
  if (value.length === 10) return parsed;
  const m = TIME.exec(value.slice(10));
  if (!m) return null;
  const n = (i: number): number => Number(m[i] ?? 0);
  // Second 60 is a leap second.
  if (n(1) > 23 || n(2) > 59 || n(3) > 60 || n(6) > 23 || n(7) > 59) return null;
  const offset = (n(6) * 3600 + n(7) * 60) * (m[5] === "-" ? -1 : 1);
  return { ...parsed, seconds: n(1) * 3600 + n(2) * 60 + n(3) - offset, nanos: Number((m[4] ?? "").slice(0, 9).padEnd(9, "0")) };
}

/** The date as text, or null when the value is not a real date (a table then prints it unformatted). */
export function formatDate(value: unknown, style: DateStyle = "medium", locale: DateLocale = "en"): string | null {
  const d = parse(value);
  if (!d) return null;
  const words = LOCALES[locale];
  const parts: Record<string, string> = {
    Y: d.year,
    M: String(d.month),
    MM: String(d.month).padStart(2, "0"),
    MMM: words.abbreviated[d.month - 1] ?? "",
    MMMM: words.full[d.month - 1] ?? "",
    D: String(d.day),
    DD: String(d.day).padStart(2, "0"),
  };
  return words[style].replace(/\{([YMD]+)\}/g, (_, key: string) => parts[key]!);
}

/**
 * Where a value falls in time, as [seconds, nanoseconds] to compare, or null
 * when it is not a date. A date without a time is the start of its day, and a
 * value without an offset counts as UTC.
 */
export function dateInstant(value: unknown): [number, number] | null {
  const d = parse(value);
  if (!d) return null;
  // Days in the Gregorian calendar, counting years from March so that a leap day comes last.
  const y = Number(d.year) - (d.month <= 2 ? 1 : 0);
  const days = 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + Math.floor((153 * ((d.month + 9) % 12) + 2) / 5) + d.day;
  return [days * 86400 + d.seconds, d.nanos];
}
