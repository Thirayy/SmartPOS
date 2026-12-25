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
  onPrintReceipt: () => void;
  onPrintKitchen: () => void;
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
  onPrintReceipt,
  onPrintKitchen,
  footerExtra,
}: ReceiptCardViewProps) {
  const isCancelled = data.status === "CANCELLED";

  return (
    <div className="w-full">
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-950/40">
        <div className="border-b border-slate-200 pb-3 text-center dark:border-slate-700">
          <p className="text-sm font-black tracking-wider text-slate-900 dark:text-white">
            {data.businessName.toUpperCase()}
          </p>
          {data.businessLocation ? (
            <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {data.businessLocation}
            </p>
          ) : null}
          <p className="mt-1 font-mono text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
            {data.transactionNumber}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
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
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/80 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200"
                      >
                        <span>{v.label}</span>
                        <span className="font-extrabold">{v.quantity}</span>
                      </span>
                    ))}
                  </div>
                ) : null}

                {item.notes.length > 0 ? (
                  <p className="mt-0.5 text-[10px] italic text-slate-500 dark:text-slate-400">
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
          <div className="flex justify-between text-slate-500 dark:text-slate-400">
            <span>Subtotal</span>
            <span className="tabular-money">{formatRupiah(data.subtotal)}</span>
          </div>
          <div className="flex justify-between text-slate-500 dark:text-slate-400">
            <span>Diskon</span>
            <span className="tabular-money">{formatRupiah(data.discount)}</span>
          </div>
          {data.taxAmount > 0 ? (
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>{data.taxLabel || "Pajak"}</span>
              <span className="tabular-money">{formatRupiah(data.taxAmount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-sm font-black text-slate-900 dark:text-white">
            <span>Total</span>
            <span className="tabular-money text-indigo-700 dark:text-indigo-300">
              {formatRupiah(data.totalAmount)}
            </span>
          </div>
          <div className="flex justify-between text-slate-500 dark:text-slate-400">
            <span>Diterima</span>
            <span className="tabular-money">{formatRupiah(data.amountReceived)}</span>
          </div>
          <div className="flex justify-between text-slate-500 dark:text-slate-400">
            <span>Kembalian</span>
            <span className="tabular-money">{formatRupiah(data.changeAmount)}</span>
          </div>
        </div>

        {isCancelled ? (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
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
