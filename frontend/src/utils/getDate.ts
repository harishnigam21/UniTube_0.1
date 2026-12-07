import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { addDays, differenceInMonths, differenceInYears } from "date-fns";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const formatter = new Intl.RelativeTimeFormat("en");

export function parsePublishedTime(value?: string | null): number | null {
  if (!value) return null;
  const legacy = /^(\d{2})-(\d{2})-(\d{4})_(\d{2}:\d{2}:\d{2})$/.exec(value);
  // Older posts stored a wall-clock time in Asia/Kolkata without an offset.
  const time = legacy
    ? fromZonedTime(`${legacy[3]}-${legacy[2]}-${legacy[1]}T${legacy[4]}`, "Asia/Kolkata").getTime()
    : Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function relativeTimeLabel(time: number, now: number): string {
  const elapsed = now - time;
  if (elapsed < minute) return "Just now";
  if (elapsed < hour) return formatter.format(-Math.floor(elapsed / minute), "minute");
  if (elapsed < day) return formatter.format(-Math.floor(elapsed / hour), "hour");
  if (elapsed < 7 * day) return formatter.format(-Math.floor(elapsed / day), "day");
  const years = differenceInYears(now, time);
  if (years > 0) return formatter.format(-years, "year");
  const months = differenceInMonths(now, time);
  if (months > 0) return formatter.format(-months, "month");
  return formatter.format(-Math.floor(elapsed / (7 * day)), "week");
}

export const getNextDate = (daysToAdd = 0) => {
  const now = new Date();
  const futureDate = addDays(now, daysToAdd);
  const timeZone = "Asia/Kolkata";

  return formatInTimeZone(futureDate, timeZone, "dd-MM-yyyy_HH:mm:ss");
};
export const formatDateTime = (isoString: string) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${dd}-${mm}-${yyyy}_${hh}:${min}:${ss}`;
};
