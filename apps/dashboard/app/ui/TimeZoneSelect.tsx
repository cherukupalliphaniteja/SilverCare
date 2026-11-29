"use client";

import { useEffect, useState } from "react";

const COMMON = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "Europe/London",
  "Asia/Kolkata",
  "Australia/Sydney",
];

/** Time zone picker that starts on this browser's zone when nothing is set. */
export function TimeZoneSelect({ name = "timeZone", value }: { name?: string; value?: string }) {
  const [tz, setTz] = useState(value ?? "");
  const [all, setAll] = useState<string[]>(COMMON);
  useEffect(() => {
    if (!value) setTz(Intl.DateTimeFormat().resolvedOptions().timeZone);
    try {
      setAll(Intl.supportedValuesOf("timeZone"));
    } catch {
      /* older browsers: keep the short list */
    }
  }, [value]);
  const options = [...new Set([...(tz ? [tz] : []), ...COMMON, ...all])];
  return (
    <select name={name} value={tz} onChange={(e) => setTz(e.target.value)}>
      {options.map((z) => (
        <option key={z} value={z}>
          {z.replace(/_/g, " ")}
        </option>
      ))}
    </select>
  );
}
