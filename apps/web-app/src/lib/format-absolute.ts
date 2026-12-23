import { formatDay } from "./dashboard-format";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Deterministic absolute timestamp: identical on server and client, so it is
 * hydration-safe and never leaks the server's timezone or locale.
 */
export function formatAbsoluteUtc(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** A time without its year, in UTC: "14 Dec, 09:12 UTC". */
export function formatDayTimeUtc(iso: string): string {
  const utc = new Date(iso).toISOString();
  return `${formatDay(utc)}, ${utc.slice(11, 16)} UTC`;
}

/** A time with its year, in UTC: "14 Dec 2026, 09:12 UTC". */
export function formatDateTimeUtc(iso: string): string {
  const utc = new Date(iso).toISOString();
  return `${formatDay(utc)} ${utc.slice(0, 4)}, ${utc.slice(11, 16)} UTC`;
}
