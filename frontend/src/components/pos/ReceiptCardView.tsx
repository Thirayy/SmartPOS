"use client";

import React from "react";
import { ChefHat, Printer, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/datetime";
import { formatRupiah } from "@/lib/utils";
import type { PrintableTicketData } from "./PrintTicketModal";

interface ReceiptCardViewProps {
  data: PrintableTicketData;
  variant?: "pos" | "dashboard";
  onPrintReceipt: () => void;
  onPrintKitchen: () => void;
  topBanner?: React.ReactNode;
  footerExtra?: React.ReactNode;
}

const paymentLabels: Record<string, string> = {
  CASH: "Tunai",
  TRANSFER: "Transfer",
  QRIS: "QRIS",
};

const orderTypeLabels: Record<string, string> = {
  DINE_IN: "Dine-in",
  TAKEAWAY: "Takeaway",
  DELIVERY: "Delivery",
};

export function ReceiptCardView({
  data,
  variant = "dashboard",
  onPrintReceipt,
  onPrintKitchen,
  topBanner,
  footerExtra,
}: ReceiptCardViewProps) {
  const isCancelled = data.status === "CANCELLED";
  const isPos = variant === "pos";

  if (isPos) {
    return (
      <div className="w-full">
        <div className="rounded-2xl border border-dashed border-[#1C2522]/25 bg-white p-4 text-xs shadow-2xs">
          <div className="border-b border-dashed border-[#1C2522]/15 pb-3 text-center">
            <p className="text-sm font-black tracking-wider text-[#1C2522]">
              {data.businessName.toUpperCase()}
            </p>
            {data.businessLocation ? (
              <p className="mt-0.5 text-[11px] font-medium text-[#5C6B66]">
                {data.businessLocation}
              </p>
            ) : null}
            <p className="mt-1.5 font-mono text-[11px] font-bold text-[#28665A]">
              {data.transactionNumber}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5C6B66]">
              {formatDateTime(data.createdAt)}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                isCancelled
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {isCancelled ? "Dibatalkan" : "Selesai"}
            </span>
            <span className="inline-flex items-center rounded-full border border-[#1C2522]/15 bg-[#FAF7F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#1C2522]">
              {orderTypeLabels[data.orderType] ?? data.orderType}
              {data.tableNumber ? ` · Meja ${data.tableNumber}` : ""}
            </span>
            <span className="inline-flex items-center rounded-full border border-[#1C2522]/15 bg-[#FAF7F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#1C2522]">
              {paymentLabels[data.paymentMethod] ?? data.paymentMethod}
            </span>
            {data.cashierName ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#1C2522]/15 bg-[#FAF7F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#1C2522]">
                <User className="h-3 w-3 text-[#5C6B66]" />
                {data.cashierName}
              </span>
            ) : null}
          </div>

          <div className="mt-3 max-h-60 space-y-2.5 overflow-y-auto border-y border-dashed border-[#1C2522]/15 py-3">
            {data.items.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#1C2522]">
                    {item.name}{" "}
                    <span className="font-extrabold text-[#28665A]">
                      × {item.totalQuantity}
                    </span>
                  </p>

                  {item.variantLines.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {item.variantLines.map((v, vIdx) => (
                        <span
                          key={vIdx}
                          className="inline-flex items-center gap-1 rounded-md border border-[#28665A]/20 bg-[#FAF7F0] px-2 py-0.5 text-[10px] font-semibold text-[#1C2522]"
                        >
                          <span>{v.label}</span>
                          <span className="font-extrabold text-[#28665A]">
                            {v.quantity}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {item.notes.length > 0 ? (
                    <p className="mt-1 text-[10px] italic text-[#5C6B66]">
                      Catatan: {item.notes.join("; ")}
                    </p>
                  ) : null}
                </div>

                <span className="tabular-money shrink-0 text-[11px] font-bold text-[#1C2522]">
                  {formatRupiah(item.totalSubtotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="flex justify-between text-[#5C6B66]">
              <span>Subtotal</span>
              <span className="tabular-money font-semibold text-[#1C2522]">
                {formatRupiah(data.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-[#5C6B66]">
              <span>Diskon</span>
              <span className="tabular-money font-semibold text-[#1C2522]">
                {formatRupiah(data.discount)}
              </span>
            </div>
            {data.taxAmount > 0 ? (
              <div className="flex justify-between text-[#5C6B66]">
                <span>{data.taxLabel || "Pajak"}</span>
                <span className="tabular-money font-semibold text-[#1C2522]">
                  {formatRupiah(data.taxAmount)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-dashed border-[#1C2522]/15 pt-2 text-sm font-black text-[#1C2522]">
              <span>Total</span>
              <span className="tabular-money text-[#28665A]">
                {formatRupiah(data.totalAmount)}
              </span>
            </div>
            <div className="flex justify-between text-[#5C6B66]">
              <span>Diterima</span>
              <span className="tabular-money font-semibold text-[#1C2522]">
                {formatRupiah(data.amountReceived)}
              </span>
            </div>
            <div className="flex justify-between text-[#5C6B66]">
              <span>Kembalian</span>
              <span className="tabular-money font-bold text-[#28665A]">
                {formatRupiah(data.changeAmount)}
              </span>
            </div>
          </div>

          {isCancelled ? (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-700">
              <p className="font-bold">Transaksi dibatalkan</p>
              <p className="mt-0.5">{data.cancelReason || "Tanpa alasan tercatat."}</p>
              {data.cancelledAt ? (
                <p className="mt-1 text-[10px] opacity-80">
                  {formatDateTime(data.cancelledAt)}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onPrintReceipt}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#28665A] px-3 py-2.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#205248] active:scale-[0.99]"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak Struk
          </button>
          <button
            type="button"
            onClick={onPrintKitchen}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#28665A]/30 bg-white px-3 py-2.5 text-xs font-bold text-[#28665A] transition hover:bg-[#28665A]/10 active:scale-[0.99]"
          >
            <ChefHat className="h-3.5 w-3.5" />
            Tiket Dapur
          </button>
        </div>

        {footerExtra}
      </div>
    );
  }

  return (
    <div className="w-full">
      {topBanner}
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-slate-200 pb-3 text-center dark:border-slate-700">
          <p className="text-sm font-black tracking-wider text-slate-900 dark:text-white">
            {data.businessName.toUpperCase()}
          </p>
          {data.businessLocation ? (
            <p className="mt-0.5 text-[10px] text-slate-600 dark:text-slate-300">
              {data.businessLocation}
            </p>
          ) : null}
          <p className="mt-1 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
            {data.transactionNumber}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
            {formatDateTime(data.createdAt)}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge tone={isCancelled ? "rose" : "emerald"}>
            {isCancelled ? "Dibatalkan" : "Selesai"}
          </Badge>
          <Badge tone="slate">
            {orderTypeLabels[data.orderType] ?? data.orderType}
            {data.tableNumber ? ` · Meja ${data.tableNumber}` : ""}
          </Badge>
          <Badge tone="slate">
            {paymentLabels[data.paymentMethod] ?? data.paymentMethod}
          </Badge>
          {data.cashierName ? (
            <Badge tone="slate">
              <User className="h-3 w-3" />
              {data.cashierName}
            </Badge>
          ) : null}
        </div>

        <div className="mt-3 max-h-60 space-y-2.5 overflow-y-auto border-y border-slate-200 py-3 dark:border-slate-700">
          {data.items.map((item, idx) => (
            <div key={`${item.name}-${idx}`} className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {item.name}{" "}
                  <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                    × {item.totalQuantity}
                  </span>
                </p>

                {item.variantLines.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {item.variantLines.map((v, vIdx) => (
                      <span
                        key={vIdx}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/80 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200"
                      >
                        <span>{v.label}</span>
                        <span className="font-extrabold">{v.quantity}</span>
                      </span>
                    ))}
                  </div>
                ) : null}

                {item.notes.length > 0 ? (
                  <p className="mt-0.5 text-[10px] italic text-slate-600 dark:text-slate-300">
                    Catatan: {item.notes.join("; ")}
                  </p>
                ) : null}
              </div>

              <span className="tabular-money shrink-0 text-[11px] font-bold text-slate-800 dark:text-slate-100">
                {formatRupiah(item.totalSubtotal)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Subtotal</span>
            <span className="tabular-money font-medium text-slate-800 dark:text-slate-200">
              {formatRupiah(data.subtotal)}
            </span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Diskon</span>
            <span className="tabular-money font-medium text-slate-800 dark:text-slate-200">
              {formatRupiah(data.discount)}
            </span>
          </div>
          {data.taxAmount > 0 ? (
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>{data.taxLabel || "Pajak"}</span>
              <span className="tabular-money font-medium text-slate-800 dark:text-slate-200">
                {formatRupiah(data.taxAmount)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between text-sm font-black text-slate-900 dark:text-white">
            <span>Total</span>
            <span className="tabular-money text-indigo-700 dark:text-indigo-300">
              {formatRupiah(data.totalAmount)}
            </span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Diterima</span>
            <span className="tabular-money font-medium text-slate-800 dark:text-slate-200">
              {formatRupiah(data.amountReceived)}
            </span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Kembalian</span>
            <span className="tabular-money font-semibold text-emerald-700 dark:text-emerald-300">
              {formatRupiah(data.changeAmount)}
            </span>
          </div>
        </div>

        {isCancelled ? (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            <p className="font-bold">Transaksi dibatalkan</p>
            <p className="mt-0.5">{data.cancelReason || "Tanpa alasan tercatat."}</p>
            {data.cancelledAt ? (
              <p className="mt-1 text-[10px] opacity-80">
                {formatDateTime(data.cancelledAt)}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button size="sm" onClick={onPrintReceipt}>
          <Printer className="h-3.5 w-3.5" />
          Cetak Struk
        </Button>
        <Button variant="outline" size="sm" onClick={onPrintKitchen}>
          <ChefHat className="h-3.5 w-3.5" />
          Tiket Dapur
        </Button>
      </div>

      {footerExtra}
    </div>
  );
}
