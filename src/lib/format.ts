import { daysUntil } from "./metrics";

export function money(value: number, currency = "USD", exact = false) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: exact ? 2 : 0,
  }).format(value);
}
export function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function dueLabel(date: string, today: string) {
  const days = daysUntil(date, today);
  if (days < 0) return "Overdue";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return "In " + days + " days";
}
export function relativeTime(date: string, now: string) {
  const minutes = Math.floor((Date.parse(now) - Date.parse(date)) / 60000);
  if (minutes < 1) return "Just now";
  const [count, unit] =
    minutes < 60
      ? [minutes, "min"]
      : minutes < 1440
        ? [Math.floor(minutes / 60), "hour"]
        : [Math.floor(minutes / 1440), "day"];
  return minutes >= 10080
    ? formatDate(date)
    : count + " " + unit + (count === 1 || unit === "min" ? "" : "s") + " ago";
}
