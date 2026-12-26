const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HAS_TIMEZONE = /(?:z|[+-]\d{2}:?\d{2})$/i;

export type DatePresetKey = "TODAY" | "YESTERDAY" | "LAST_7_DAYS" | "THIS_MONTH";

export function parseApiDateTime(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = DATE_ONLY.test(trimmed) || HAS_TIMEZONE.test(trimmed)
    ? trimmed
    : `${trimmed}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parseApiDateTime(value);
  if (!date) return value?.trim() ? value : "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatTime(value: string | null | undefined): string {
  const date = parseApiDateTime(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getPresetDateRange(
  preset: DatePresetKey,
  now: Date = new Date()
): { startDate: string; endDate: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === "TODAY") {
    const iso = toLocalISODate(today);
    return { startDate: iso, endDate: iso };
  }
  if (preset === "YESTERDAY") {
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const iso = toLocalISODate(yesterday);
    return { startDate: iso, endDate: iso };
  }
  if (preset === "LAST_7_DAYS") {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { startDate: toLocalISODate(start), endDate: toLocalISODate(today) };
  }
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    startDate: toLocalISODate(firstOfMonth),
    endDate: toLocalISODate(today),
  };
}
