"use client";

import React, { useMemo, useState } from "react";
import { Minus, Plus, X, MessageSquare, CheckCircle2 } from "lucide-react";

export interface PosOptionItem {
  id: number;
  name: string;
  price_delta: number | string;
}

export interface PosOptionGroup {
  id: number;
  name: string;
  is_required: boolean;
  min_selections: number;
  max_selections: number;
  items: PosOptionItem[];
}

export interface PosProductSummary {
  id: number;
  name: string;
  selling_price: number | string;
  stock: number;
}

export interface SelectedBatchItem {
  quantity: number;
  selectedOptions: {
    id: number;
    groupName: string;
    name: string;
    priceDelta: number;
  }[];
  note: string;
}

interface PosOptionPickerModalProps {
  product: PosProductSummary | null;
  groups: PosOptionGroup[];
  maxAddableQty: number;
  isEditing?: boolean;
  initialTargetQty?: number;
  initialQtyByOptionId?: Record<number, number>;
  initialOriginalQty?: number;
  initialNote?: string;
  onClose: () => void;
  onConfirm: (selections: SelectedBatchItem[]) => void;
}

const ORIGINAL_KEY = "ORIGINAL";

export function PosOptionPickerModal({
  product,
  groups,
  maxAddableQty,
  isEditing = false,
  initialTargetQty = 1,
  initialQtyByOptionId,
  initialOriginalQty = 0,
  initialNote = "",
  onClose,
  onConfirm,
}: PosOptionPickerModalProps) {
  const requiredGroups = useMemo(
    () => groups.filter((g) => g.is_required && (g.items || []).length > 0),
    [groups]
  );
  const hasRequiredGroup = requiredGroups.length > 0;

  const flatItems = useMemo(() => {
    const list: {
      key: string;
      id: number;
      groupId: number;
      groupName: string;
      name: string;
      priceDelta: number;
    }[] = [];
    for (const g of groups) {
      for (const it of g.items || []) {
        list.push({
          key: `OPT_${it.id}`,
          id: it.id,
          groupId: g.id,
          groupName: g.name,
          name: it.name,
          priceDelta: Number(it.price_delta) || 0,
        });
      }
    }
    return list;
  }, [groups]);

  const hasVariants = flatItems.length > 0;

  const [pickerForm, setPickerForm] = useState<{
    targetQty: number;
    hasManualTarget: boolean;
    qtyByKey: Record<string, number>;
  }>(() => {
    if (isEditing) {
      const initialMap: Record<string, number> = {};
      if (hasVariants && !hasRequiredGroup && initialOriginalQty > 0) {
        initialMap[ORIGINAL_KEY] = initialOriginalQty;
      }
      if (initialQtyByOptionId) {
        for (const [optIdStr, qty] of Object.entries(initialQtyByOptionId)) {
          if (qty > 0) {
            initialMap[`OPT_${optIdStr}`] = qty;
          }
        }
      }
      const initialSum = Object.values(initialMap).reduce((s, v) => s + v, 0);
      return {
        targetQty: Math.max(1, initialSum || initialTargetQty),
        hasManualTarget: true,
        qtyByKey: initialMap,
      };
    }

    return {
      targetQty: Math.max(1, initialTargetQty),
      hasManualTarget: false,
      qtyByKey: {},
    };
  });

  const [note, setNote] = useState(initialNote);

  if (!product) return null;

  const basePrice = Number(product.selling_price) || 0;
  const safeMax = Math.max(1, maxAddableQty);

  const { targetQty, hasManualTarget, qtyByKey } = pickerForm;
  const assignedQty = Object.values(qtyByKey).reduce((sum, q) => sum + q, 0);
  const effectiveTarget = Math.min(safeMax, Math.max(1, targetQty));
  const remainingToAssign = Math.max(0, effectiveTarget - assignedQty);
  const isComplete = !hasVariants || (assignedQty === effectiveTarget && effectiveTarget > 0);

  const updateTargetTotal = (nextVal: number) => {
    const clamped = Math.min(safeMax, Math.max(1, Math.floor(nextVal || 1)));
    setPickerForm((prev) => {
      const currentSum = Object.values(prev.qtyByKey).reduce((s, v) => s + v, 0);
      const nextMap = { ...prev.qtyByKey };

      if (currentSum > clamped) {
        let excess = currentSum - clamped;
        const keys = Object.keys(nextMap).reverse();
        for (const k of keys) {
          if (excess <= 0) break;
          const take = Math.min(nextMap[k], excess);
          nextMap[k] -= take;
          excess -= take;
          if (nextMap[k] <= 0) delete nextMap[k];
        }
      }

      return {
        targetQty: clamped,
        hasManualTarget: true,
        qtyByKey: nextMap,
      };
    });
  };

  const adjustVariantQty = (key: string, delta: number) => {
    setPickerForm((prev) => {
      const current = prev.qtyByKey[key] || 0;
      const currentSum = Object.values(prev.qtyByKey).reduce((s, v) => s + v, 0);

      if (delta > 0) {
        if (prev.hasManualTarget) {
          const room = prev.targetQty - currentSum;
          if (room <= 0) return prev;
          const added = Math.min(delta, room);
          return {
            ...prev,
            qtyByKey: {
              ...prev.qtyByKey,
              [key]: current + added,
            },
          };
        }

        const room = safeMax - currentSum;
        if (room <= 0) return prev;
        const added = Math.min(delta, room);
        const newSum = currentSum + added;
        return {
          ...prev,
          targetQty: newSum,
          qtyByKey: {
            ...prev.qtyByKey,
            [key]: current + added,
          },
        };
      }

      const nextVal = Math.max(0, current + delta);
      const nextMap = { ...prev.qtyByKey };
      if (nextVal === 0) {
        delete nextMap[key];
      } else {
        nextMap[key] = nextVal;
      }
      const newSum = Object.values(nextMap).reduce((s, v) => s + v, 0);
      return {
        ...prev,
        targetQty: prev.hasManualTarget ? prev.targetQty : Math.max(1, newSum),
        qtyByKey: nextMap,
      };
    });
  };

  const buildOptionsForItem = (it: (typeof flatItems)[number]) => {
    const selected: {
      id: number;
      groupName: string;
      name: string;
      priceDelta: number;
    }[] = [
      {
        id: it.id,
        groupName: it.groupName,
        name: it.name,
        priceDelta: it.priceDelta,
      },
    ];

    for (const rg of requiredGroups) {
      if (rg.id !== it.groupId && rg.items.length > 0) {
        const fallback = rg.items[0];
        selected.unshift({
          id: fallback.id,
          groupName: rg.name,
          name: fallback.name,
          priceDelta: Number(fallback.price_delta) || 0,
        });
      }
    }
    return selected;
  };

  const originalQty = !hasVariants
    ? effectiveTarget
    : !hasRequiredGroup
    ? qtyByKey[ORIGINAL_KEY] || 0
    : 0;

  const estimatedTotalPrice = !hasVariants
    ? effectiveTarget * basePrice
    : originalQty * basePrice +
      flatItems.reduce((sum, it) => {
        const q = qtyByKey[it.key] || 0;
        if (q <= 0) return sum;
        const opts = buildOptionsForItem(it);
        const unit = basePrice + opts.reduce((s, o) => s + o.priceDelta, 0);
        return sum + q * unit;
      }, 0);

  const canSubmit = maxAddableQty > 0 && isComplete;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const cleanedNote = note.trim();
    const batches: SelectedBatchItem[] = [];

    if (!hasVariants) {
      batches.push({
        quantity: effectiveTarget,
        selectedOptions: [],
        note: cleanedNote,
      });
      onConfirm(batches);
      return;
    }

    if (originalQty > 0) {
      batches.push({
        quantity: originalQty,
        selectedOptions: [],
        note: cleanedNote,
      });
    }

    for (const it of flatItems) {
      const q = qtyByKey[it.key] || 0;
      if (q > 0) {
        batches.push({
          quantity: q,
          selectedOptions: buildOptionsForItem(it),
          note: cleanedNote,
        });
      }
    }

    if (batches.length === 0) return;
    onConfirm(batches);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-[#FAF7F0] shadow-2xl sm:rounded-3xl"
      >
        {/* TOP BAR: KIRI = NAMA PRODUK, KANAN = JUMLAH KESELURUHAN */}
        <div className="flex items-center justify-between gap-3 border-b border-[#1C2522]/10 bg-white px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-base font-extrabold text-[#1C2522]">
                {product.name}
              </h3>
              {isEditing && (
                <span className="shrink-0 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  Edit Pesanan
                </span>
              )}
            </div>
            <p className="tabular-money text-xs font-semibold text-[#28665A]">
              Rp{basePrice.toLocaleString("id-ID")} · Stok tersedia: {maxAddableQty}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#1C2522]/10 bg-[#FAF7F0] p-1">
              <button
                type="button"
                onClick={() => updateTargetTotal(effectiveTarget - 1)}
                disabled={effectiveTarget <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#1C2522] shadow-2xs hover:bg-stone-100 disabled:opacity-40"
                title="Kurangi jumlah keseluruhan"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={safeMax}
                value={effectiveTarget}
                onChange={(e) => updateTargetTotal(parseInt(e.target.value, 10))}
                aria-label="Jumlah keseluruhan produk"
                className="tabular-money h-9 w-12 bg-transparent text-center text-sm font-extrabold text-[#1C2522] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => updateTargetTotal(effectiveTarget + 1)}
                disabled={effectiveTarget >= safeMax}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#28665A] text-white shadow-2xs hover:bg-[#205248] disabled:opacity-40"
                title="Tambah jumlah keseluruhan"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-[#5C6B66] hover:bg-stone-100"
              title="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* BODY: KETUK VARIAN SESUAI JUMLAH KESELURUHAN */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {hasVariants && (
            <>
              <div
                className={`flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs ${
                  isComplete
                    ? "border-[#28665A]/30 bg-[#28665A]/10 text-[#28665A]"
                    : "border-amber-200 bg-amber-50/80 text-amber-900"
                }`}
              >
                <span className="font-semibold">
                  {isComplete ? (
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <CheckCircle2 className="h-4 w-4" />
                      Varian lengkap ({assignedQty}/{effectiveTarget})
                    </span>
                  ) : (
                    `Ketuk varian di bawah untuk mengisi ${remainingToAssign} item lagi`
                  )}
                </span>
                <span className="tabular-money shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-[#28665A] shadow-2xs">
                  {assignedQty} / {effectiveTarget}
                </span>
              </div>

              {/* Grid Kartu Varian */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {!hasRequiredGroup && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => adjustVariantQty(ORIGINAL_KEY, 1)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        adjustVariantQty(ORIGINAL_KEY, 1);
                      }
                    }}
                    className={`relative flex min-h-[88px] cursor-pointer select-none flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                      originalQty > 0
                        ? "border-2 border-[#28665A] bg-[#28665A]/10 shadow-xs"
                        : "border-[#1C2522]/10 bg-white hover:border-[#28665A]/40"
                    } ${hasManualTarget && isComplete && originalQty === 0 ? "opacity-45" : ""}`}
                  >
                    <div>
                      <p className="line-clamp-2 text-xs font-extrabold text-[#1C2522]">
                        Original / Polos
                      </p>
                      <p className="tabular-money mt-0.5 text-[11px] font-medium text-[#5C6B66]">
                        Rp{basePrice.toLocaleString("id-ID")}
                      </p>
                    </div>

                    {originalQty > 0 ? (
                      <div
                        className="mt-2 flex items-center justify-between"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => adjustVariantQty(ORIGINAL_KEY, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1C2522]/15 bg-white text-[#1C2522] hover:bg-stone-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="tabular-money rounded-lg bg-[#28665A] px-2.5 py-0.5 text-xs font-extrabold text-white">
                          {originalQty}×
                        </span>
                      </div>
                    ) : (
                      <span className="mt-2 text-[10px] font-bold text-[#28665A]">+ Ketuk</span>
                    )}
                  </div>
                )}

                {flatItems.map((item) => {
                  const count = qtyByKey[item.key] || 0;
                  const opts = buildOptionsForItem(item);
                  const totalDelta = opts.reduce((s, o) => s + o.priceDelta, 0);
                  const disabledAdd = hasManualTarget && isComplete && count === 0;

                  return (
                    <div
                      key={item.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => adjustVariantQty(item.key, 1)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          adjustVariantQty(item.key, 1);
                        }
                      }}
                      className={`relative flex min-h-[88px] cursor-pointer select-none flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                        count > 0
                          ? "border-2 border-[#28665A] bg-[#28665A]/10 shadow-xs"
                          : "border-[#1C2522]/10 bg-white hover:border-[#28665A]/40"
                      } ${disabledAdd ? "opacity-45" : ""}`}
                    >
                      <div>
                        <p className="line-clamp-2 text-xs font-extrabold text-[#1C2522]">
                          {item.name}
                        </p>
                        <p className="tabular-money mt-0.5 text-[11px] font-medium text-[#5C6B66]">
                          {totalDelta > 0
                            ? `+Rp${totalDelta.toLocaleString("id-ID")}`
                            : "Gratis"}
                        </p>
                      </div>

                      {count > 0 ? (
                        <div
                          className="mt-2 flex items-center justify-between"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => adjustVariantQty(item.key, -1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1C2522]/15 bg-white text-[#1C2522] hover:bg-stone-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="tabular-money rounded-lg bg-[#28665A] px-2.5 py-0.5 text-xs font-extrabold text-white">
                            {count}×
                          </span>
                        </div>
                      ) : (
                        <span className="mt-2 text-[10px] font-bold text-[#28665A]">+ Ketuk</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Catatan Dapur */}
          <div className="space-y-1.5 rounded-2xl bg-white p-3.5 shadow-2xs">
            <label
              htmlFor="pos-item-note"
              className="flex items-center gap-1.5 text-xs font-bold text-[#1C2522]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#28665A]" />
              Catatan Dapur (opsional)
            </label>
            <input
              id="pos-item-note"
              type="text"
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: less sugar, es sedikit, pisah saus..."
              className="w-full rounded-xl border border-[#1C2522]/15 bg-[#FAF7F0]/50 px-3.5 py-2 text-xs text-[#1C2522] placeholder-[#5C6B66] focus:border-[#28665A] focus:outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-[#1C2522]/10 bg-white px-5 py-4">
          <button
            type="submit"
            disabled={!canSubmit}
            className="tabular-money w-full rounded-xl bg-[#28665A] py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#205248] disabled:opacity-50 sm:text-sm"
          >
            {canSubmit
              ? isEditing
                ? `Simpan Perubahan (${effectiveTarget} Item) · Rp${estimatedTotalPrice.toLocaleString("id-ID")}`
                : `Tambah ${effectiveTarget} Item · Rp${estimatedTotalPrice.toLocaleString("id-ID")}`
              : `Pilih ${remainingToAssign} Varian Lagi (${assignedQty}/${effectiveTarget})`}
          </button>
        </div>
      </form>
    </div>
  );
}
