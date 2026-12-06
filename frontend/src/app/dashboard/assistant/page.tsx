"use client";

import Link from "next/link";
import { Bot, Clock, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default function AssistantPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Insight
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Asisten AI
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Bantu memahami ringkasan dan aktivitas bisnis Anda.
          </p>
        </div>
        <Badge tone="amber" className="w-fit">
          <Clock className="h-3 w-3" />
          Belum tersedia
        </Badge>
      </div>

      <Card className="overflow-hidden">
        <div className="grid gap-0 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="p-6 sm:p-8">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
              <Bot className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Fitur sedang disiapkan
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">
              Layanan analisis dan diskusi AI sedang dalam penyiapan. Saat sudah aktif, Anda dapat
              melihat ringkasan performa, observasi, dan rekomendasi aksi dari data bisnis.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/dashboard" className={cn(buttonStyles({ variant: "primary" }))}>
                Lihat Ringkasan
              </Link>
              <Link href="/dashboard/sales" className={cn(buttonStyles({ variant: "secondary" }))}>
                Lihat Penjualan
              </Link>
            </div>
          </div>
          <div className="border-t border-slate-100 bg-slate-50 p-6 sm:p-8 lg:border-l lg:border-t-0 dark:border-slate-800 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              Rencana kemampuan
            </p>
            <ul className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
              {[
                "Ringkasan kesehatan bisnis",
                "Observasi dari data penjualan dan pengeluaran",
                "Rekomendasi aksi prioritas",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
