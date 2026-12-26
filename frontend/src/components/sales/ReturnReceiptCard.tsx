"use client";

import React from "react";
import { ArrowUpRight, Printer, RotateCcw, User } from "lucide-react";
import type { SaleResponse, SaleReturnResponse } from "@/types/sales";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/datetime";
import { formatRupiah } from "@/lib/utils";

interface ReturnReceiptCardProps {
  businessName: string;
  businessLocation?: string | null;
  taxName: string;
  parentSale: SaleResponse;
  saleReturn: SaleReturnResponse;
  onSelectParentSale: () => void;
}

const paymentLabels: Record<string, string> = {
  CASH: "Tunai",
  TRANSFER: "Transfer",
  QRIS: "QRIS",
};

export function ReturnReceiptCard({
  businessName,
  businessLocation,
  taxName,
  parentSale,
  saleReturn,
  onSelectParentSale,
}: ReturnReceiptCardProps) {
  const returnedSubtotal = Number(saleReturn.returned_subtotal || 0);
  const refundedDiscount = Number(saleReturn.refunded_discount || 0);
  const refundedTax = Number(saleReturn.refunded_tax || 0);
  const refundAmount = Number(saleReturn.refund_amount || 0);
  const items = saleReturn.items ?? [];

  const handlePrintReturnReceipt = () => {
    if (typeof window === "undefined") return;
    const printWin = window.open("", "_blank", "width=420,height=640");
    if (!printWin) return;

    const itemRowsHtml = items
      .map(
        (it) => `
        <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:6px;">
          <div>
            <div style="font-weight:700;">${it.product_name} × ${it.quantity}</div>
            <div style="font-size:11px;color:#555;">@ ${formatRupiah(it.unit_selling_price)}</div>
          </div>
          <div style="font-weight:700;">${formatRupiah(it.subtotal)}</div>
        </div>`
      )
      .join("");

    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Struk Retur ${saleReturn.return_number}</title>
          <style>
            body { font-family: monospace; font-size: 12px; color: #111; padding: 16px; max-width: 340px; margin: 0 auto; }
            .center { text-align: center; }
            .divider { border-top: 1px dashed #999; margin: 10px 0; }
            .row { display: flex; justify-content: space-between; margin: 4px 0; }
          </style>
        </head>
        <body>
          <div class="center">
            <div style="font-size:14px;font-weight:900;">${businessName.toUpperCase()}</div>
            ${businessLocation ? `<div style="font-size:11px;color:#555;">${businessLocation}</div>` : ""}
            <div style="margin-top:6px;font-weight:800;">BUKTI RETUR TRANSAKSI</div>
            <div style="font-weight:700;">${saleReturn.return_number}</div>
            <div style="font-size:11px;color:#555;">Retur dari: ${parentSale.transaction_number}</div>
            <div style="font-size:11px;color:#555;">${formatDateTime(saleReturn.created_at)}</div>
          </div>
          <div class="divider"></div>
          <div>${itemRowsHtml}</div>
          <div class="divider"></div>
          <div class="row"><span>Subtotal retur</span><span>${formatRupiah(returnedSubtotal)}</span></div>
          ${refundedDiscount > 0 ? `<div class="row"><span>Penyesuaian diskon</span><span>-${formatRupiah(refundedDiscount)}</span></div>` : ""}
          ${refundedTax > 0 ? `<div class="row"><span>Pengembalian ${taxName}</span><span>+${formatRupiah(refundedTax)}</span></div>` : ""}
          <div class="row" style="font-size:14px;font-weight:900;margin-top:6px;">
            <span>Dana Dikembalikan</span>
            <span>${formatRupiah(refundAmount)}</span>
          </div>
          <div class="divider"></div>
          <div style="font-size:11px;"><strong>Alasan:</strong> ${saleReturn.reason}</div>
          <div style="font-size:11px;margin-top:4px;"><strong>Metode:</strong> ${paymentLabels[parentSale.payment_method] ?? parentSale.payment_method}</div>
          <script>window.onload = function(){ window.print(); window.close(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="w-full">
      {/* Banner Referensi Transaksi Asal di bagian atas struk */}
      <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            Retur dari transaksi
          </p>
          <p className="truncate font-mono text-xs font-extrabold">
            {parentSale.transaction_number}
          </p>
        </div>
        <button
          type="button"
          onClick={onSelectParentSale}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
        >
          Struk asal
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Kartu Struk Retur */}
      <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/30 p-4 text-xs dark:border-amber-500/40 dark:bg-slate-900">
        <div className="border-b border-slate-200 pb-3 text-center dark:border-slate-700">
          <p className="text-sm font-black tracking-wider text-slate-900 dark:text-white">
            {businessName.toUpperCase()}
          </p>
          {businessLocation ? (
            <p className="mt-0.5 text-[10px] text-slate-600 dark:text-slate-300">
              {businessLocation}
            </p>
          ) : null}
          <p className="mt-1.5 inline-block rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
            Struk Retur Barang
          </p>
          <p className="mt-1 font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300">
            {saleReturn.return_number}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
            {formatDateTime(saleReturn.created_at)}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge tone="amber">
            <RotateCcw className="h-3 w-3" />
            Retur Sebagian
          </Badge>
          <Badge tone="slate">
            {paymentLabels[parentSale.payment_method] ?? parentSale.payment_method}
          </Badge>
          <Badge tone="slate">
            <User className="h-3 w-3" />
            {saleReturn.created_by_name || `User #${saleReturn.created_by_user_id}`}
          </Badge>
        </div>

        {/* Daftar Item yang Diretur */}
        <div className="mt-3 space-y-2.5 border-y border-slate-200 py-3 dark:border-slate-700">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Item yang diretur
          </p>
          {items.length > 0 ? (
            items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {item.product_name}{" "}
                    <span className="font-extrabold text-amber-700 dark:text-amber-300">
                      × {item.quantity}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                    Harga satuan: {formatRupiah(item.unit_selling_price)}
                  </p>
                </div>
                <span className="tabular-money shrink-0 text-[11px] font-bold text-slate-800 dark:text-slate-100">
                  {formatRupiah(item.subtotal)}
                </span>
              </div>
            ))
          ) : (
            <p className="text-[11px] text-slate-500">Tidak ada rincian item.</p>
          )}
        </div>

        {/* Rincian Pengembalian Dana */}
        <div className="mt-3 space-y-1.5">
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Subtotal item diretur</span>
            <span className="tabular-money font-medium text-slate-800 dark:text-slate-200">
              {formatRupiah(returnedSubtotal)}
            </span>
          </div>
          {refundedDiscount > 0 ? (
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Penyesuaian diskon</span>
              <span className="tabular-money font-medium text-slate-800 dark:text-slate-200">
                -{formatRupiah(refundedDiscount)}
              </span>
            </div>
          ) : null}
          {refundedTax > 0 ? (
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Pengembalian {taxName}</span>
              <span className="tabular-money font-medium text-slate-800 dark:text-slate-200">
                +{formatRupiah(refundedTax)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-black text-slate-900 dark:border-slate-700 dark:text-white">
            <span>Dana dikembalikan</span>
            <span className="tabular-money text-rose-600 dark:text-rose-400">
              -{formatRupiah(refundAmount)}
            </span>
          </div>
        </div>

        {/* Alasan Retur */}
        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Alasan retur
          </p>
          <p className="mt-0.5">{saleReturn.reason}</p>
        </div>
      </div>

      <div className="mt-3">
        <Button size="sm" variant="outline" className="w-full" onClick={handlePrintReturnReceipt}>
          <Printer className="h-3.5 w-3.5" />
          Cetak Struk Retur
        </Button>
      </div>
    </div>
  );
}
