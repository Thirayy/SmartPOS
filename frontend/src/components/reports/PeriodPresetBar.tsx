"use client";

import React, { useSyncExternalStore } from "react";
import { DatePresetKey, getPresetDateRange, toLocalISODate } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface PeriodPresetBarProps {
  activeStartDate: string;
  activeEndDate: string;
  onSelectRange: (startDate: string, endDate: string) => void;
}

const PRESETS: { key: DatePresetKey; label: string }[] = [
  { key: "TODAY", label: "Hari Ini" },
  { key: "YESTERDAY", label: "Kemarin" },
  { key: "LAST_7_DAYS", label: "7 Hari Terakhir" },
  { key: "THIS_MONTH", label: "Bulan Ini" },
];

const emptySubscribe = () => () => {};

export function PeriodPresetBar({
  activeStartDate,
  activeEndDate,
  onSelectRange,
}: PeriodPresetBarProps) {
  const todayISO = useSyncExternalStore(
    emptySubscribe,
    () => toLocalISODate(new Date()),
    () => ""
  );
  const anchorDate = todayISO ? new Date(`${todayISO}T00:00:00`) : null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
        Preset cepat:
      </span>
      {PRESETS.map(({ key, label }) => {
        const range = anchorDate ? getPresetDateRange(key, anchorDate) : null;
        const isActive =
          range !== null &&
          activeStartDate === range.startDate &&
          activeEndDate === range.endDate;

        return (
          <button
            key={key}
            type="button"
            onClick={() => {
              const nextRange = getPresetDateRange(key, new Date());
              onSelectRange(nextRange.startDate, nextRange.endDate);
            }}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition active:scale-[0.98]",
              isActive
                ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700"
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
