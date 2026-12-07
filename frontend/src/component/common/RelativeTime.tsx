"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parsePublishedTime, relativeTimeLabel } from "@/utils/getDate";
import { relativeClockNow, subscribeToRelativeClock } from "@/utils/relativeClock";

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export default function RelativeTime({ timestamp, fallback }: { timestamp?: string | null; fallback?: string | null }) {
  const time = useMemo(() => parsePublishedTime(timestamp) ?? parsePublishedTime(fallback), [timestamp, fallback]);
  const label = useSyncExternalStore(
    subscribeToRelativeClock,
    () => time === null ? "" : relativeTimeLabel(time, relativeClockNow()),
    () => time === null ? "" : dateFormat.format(time),
  );

  if (time === null) return null;
  return <time dateTime={new Date(time).toISOString()} title={timeFormat.format(time) + " UTC"}>{label}</time>;
}
