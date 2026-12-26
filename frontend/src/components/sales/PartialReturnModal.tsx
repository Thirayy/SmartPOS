"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { SaleItemResponse, SaleResponse } from "@/types/sales";
import { fetchApi } from "@/lib/api";
import { formatRupiah } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ErrorState } from "@/components/ui/states";

interface PartialReturnModalProps {
  businessId: number;
  sale: SaleResponse;
  taxName: string;
  onClose: () => void;
  onSuccess: (updatedSale: SaleResponse) => void;
}

const getRemainingQty = (item: SaleItemResponse): number => {
  if (typeof item.remaining_quantity === "number") {
    return Math.max(0, item.remaining_quantity);
  }
  return Math.max(0, item.quantity - (item.returned_quantity ?? 0));
};

export function PartialReturnModal({
  businessId,
  sale,
  taxName,
  onClose,
  onSuccess,
}: PartialReturnModalProps) {
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const items = useMemo(() => sale.items ?? [], [sale.items]);

  const setItemQty = (itemId: number, maxQty: number, nextQty: number) => {
    const clamped = Math.max(0, Math.min(maxQty, nextQty));
    setQuantities((prev) => ({
      ...prev,
      [itemId]: clamped,
    }));
    setError("");
  };

  const selectedEntries = useMemo(() => {
    return items
      .map((item) => {
        const maxQty = getRemainingQty(item);
        const qty = Math.min(maxQty, quantities[item.id] ?? 0);
        return { item, qty };
      })
      .filter((entry) => entry.qty > 0);
  }, [items, quantities]);

  const refundEstimate = useMemo(() => {
    if (selectedEntries.length === 0) {
      return {
        returnedSubtotal: 0,
        refundedDiscount: 0,
        refundedTax: 0,
        refundAmount: 0,
      };
    }

    const origSubtotal =
      sale.subtotal !== undefined && sale.subtotal !== null
        ? Number(sale.subtotal)
        : items.reduce((sum, it) => sum + Number(it.subtotal || 0), 0);
    const origDiscount = Number(sale.discount || 0);
    const origTax = Number(sale.tax_amount || 0);
    const origTotal = Number(sale.total_amount || 0);
    const taxRate = Number(sale.tax_rate_snapshot || 0);

    const existingReturns = sale.returns ?? [];
    const alreadyDisc = existingReturns.reduce(
      (sum, r) => sum + Number(r.refunded_discount || 0),
      0
    );
    const alreadyTax = existingReturns.reduce(
      (sum, r) => sum + Number(r.refunded_tax || 0),
      0
    );
    const alreadyAmount = existingReturns.reduce(
      (sum, r) => sum + Number(r.refund_amount || 0),
      0
    );

    const returnedSubtotal = selectedEntries.reduce(
      (sum, { item, qty }) => sum + Number(item.unit_selling_price || 0) * qty,
      0
    );

    const allFullyReturned = items.every((it) => {
      const prevRet = it.returned_quantity ?? 0;
      const curRet = quantities[it.id] ?? 0;
      return prevRet + curRet === it.quantity;
    });

    if (allFullyReturned) {
      return {
        returnedSubtotal,
        refundedDiscount: Math.max(0, Math.round((origDiscount - alreadyDisc) * 100) / 100),
        refundedTax: Math.max(0, Math.round((origTax - alreadyTax) * 100) / 100),
        refundAmount: Math.max(0, Math.round((origTotal - alreadyAmount) * 100) / 100),
      };
    }

    let refundedDiscount = 0;
    if (origSubtotal > 0 && origDiscount > 0) {
      const rawDisc = Math.round(((origDiscount * returnedSubtotal) / origSubtotal) * 100) / 100;
      refundedDiscount = Math.min(rawDisc, Math.max(0, origDiscount - alreadyDisc));
    }

    const taxable = returnedSubtotal - refundedDiscount;
    let refundedTax = 0;
    if (taxRate > 0 && origTax > 0) {
      const rawTax = Math.round(((taxable * taxRate) / 100) * 100) / 100;
      refundedTax = Math.min(rawTax, Math.max(0, origTax - alreadyTax));
    }

    const refundAmount = Math.round((taxable + refundedTax) * 100) / 100;

    return {
      returnedSubtotal,
      refundedDiscount,
      refundedTax,
      refundAmount,
    };
  }, [items, quantities, sale, selectedEntries]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (selectedEntries.length === 0) {
      setError("Pilih minimal 1 item dan jumlah yang akan diretur.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Alasan retur minimal 3 karakter.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const updated = (await fetchApi(
        `/businesses/${businessId}/sales/${sale.id}/partial-return`,
        {
          method: "POST",
          body: JSON.stringify({
            reason: reason.trim(),
            items: selectedEntries.map(({ item, qty }) => ({
              sale_item_id: item.id,
              quantity: qty,
            })),
          }),
        }
      )) as SaleResponse;

      onSuccess(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses retur sebagian.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title="Retur sebagian item"
      description={`${sale.transaction_number} · Pilih item & jumlah yang dikembalikan. Stok produk akan otomatis bertambah kembali.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button
            type="submit"
            form="partial-return-form"
            variant="danger"
            loading={saving}
            disabled={selectedEntries.length === 0}
          >
            <RotateCcw className="h-4 w-4" />
            Proses retur ({formatRupiah(refundEstimate.refundAmount)})
          </Button>
        </>
      }
      closeOnBackdrop={!saving}
    >
      <form id="partial-return-form" onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <ErrorState compact title="Retur sebagian belum diproses" message={error} />
        ) : null}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Item transaksi
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Tentukan qty retur
            </span>
          </div>

          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {items.map((item) => {
              const remaining = getRemainingQty(item);
              const selectedQty = Math.min(remaining, quantities[item.id] ?? 0);
              const optionsLabel =
                item.selected_options && item.selected_options.length > 0
                  ? item.selected_options.map((o) => o.option_name_snapshot).join(", ")
                  : null;

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {item.product_name}
                    </p>
                    {optionsLabel ? (
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {optionsLabel}
                      </p>
                    ) : null}
                    {item.note ? (
                      <p className="truncate text-[11px] italic text-slate-400 dark:text-slate-500">
                        Catatan: {item.note}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {formatRupiah(item.unit_selling_price)} · Beli {item.quantity}
                      {(item.returned_quantity ?? 0) > 0
                        ? ` · Sudah diretur ${item.returned_quantity}`
                        : ""}
                      {" · "}
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        Sisa {remaining}
                      </span>
                    </p>
                  </div>

                  {remaining > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setItemQty(item.id, remaining, selectedQty - 1)}
                        disabled={selectedQty <= 0 || saving}
                        aria-label={`Kurangi retur ${item.product_name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-bold text-slate-900 dark:text-white">
                        {selectedQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setItemQty(item.id, remaining, selectedQty + 1)}
                        disabled={selectedQty >= remaining || saving}
                        aria-label={`Tambah retur ${item.product_name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-lg bg-slate-200/70 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      Habis diretur
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex justify-between">
            <span>Subtotal item diretur</span>
            <span className="font-semibold">{formatRupiah(refundEstimate.returnedSubtotal)}</span>
          </div>
          {refundEstimate.refundedDiscount > 0 ? (
            <div className="flex justify-between">
              <span>Penyesuaian diskon proporsional</span>
              <span>-{formatRupiah(refundEstimate.refundedDiscount)}</span>
            </div>
          ) : null}
          {refundEstimate.refundedTax > 0 ? (
            <div className="flex justify-between">
              <span>Pengembalian pajak ({taxName})</span>
              <span>+{formatRupiah(refundEstimate.refundedTax)}</span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-amber-200/80 pt-1.5 text-sm font-bold dark:border-amber-500/30">
            <span>Total dana dikembalikan</span>
            <span>{formatRupiah(refundEstimate.refundAmount)}</span>
          </div>
        </div>

        <div>
          <label
            htmlFor="partial-return-reason"
            className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500"
          >
            Alasan retur
          </label>
          <textarea
            id="partial-return-reason"
            rows={2}
            required
            minLength={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Contoh: 1 item rusak / salah pesanan pelanggan"
            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950"
          />
        </div>
      </form>
    </Modal>
  );
}
