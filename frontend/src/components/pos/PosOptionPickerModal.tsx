"use client";

import React, { useMemo, useState } from "react";
import { Check, Minus, Plus, X, MessageSquare } from "lucide-react";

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

interface PosOptionPickerModalProps {
  product: PosProductSummary | null;
  groups: PosOptionGroup[];
  maxAddableQty: number;
  onClose: () => void;
  onConfirm: (selection: {
    quantity: number;
    selectedOptions: {
      id: number;
      groupName: string;
      name: string;
      priceDelta: number;
    }[];
    note: string;
  }) => void;
}

export function PosOptionPickerModal({
  product,
  groups,
  maxAddableQty,
  onClose,
  onConfirm,
}: PosOptionPickerModalProps) {
  const [selectedByGroup, setSelectedByGroup] = useState<Record<number, number[]>>(() => {
    const initial: Record<number, number[]> = {};
    for (const g of groups) {
      if (g.is_required && g.min_selections === 1 && g.items.length > 0) {
        initial[g.id] = [g.items[0].id];
      } else {
        initial[g.id] = [];
      }
    }
    return initial;
  });
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");

  const selectedItemsFlat = useMemo(() => {
    const result: { id: number; groupName: string; name: string; priceDelta: number }[] = [];
    for (const g of groups) {
      const chosenIds = selectedByGroup[g.id] || [];
      for (const it of g.items) {
        if (chosenIds.includes(it.id)) {
          result.push({
            id: it.id,
            groupName: g.name,
            name: it.name,
            priceDelta: Number(it.price_delta) || 0,
          });
        }
      }
    }
    return result;
  }, [groups, selectedByGroup]);

  if (!product) return null;

  const basePrice = Number(product.selling_price) || 0;
  const optionsDelta = selectedItemsFlat.reduce((sum, it) => sum + it.priceDelta, 0);
  const unitPrice = basePrice + optionsDelta;
  const lineTotal = unitPrice * quantity;

  const isSelectionValid = groups.every((g) => {
    const count = (selectedByGroup[g.id] || []).length;
    return count >= g.min_selections && count <= g.max_selections;
  });

  const toggleOption = (group: PosOptionGroup, itemId: number) => {
    setSelectedByGroup((prev) => {
      const current = prev[group.id] || [];
      const exists = current.includes(itemId);

      if (group.max_selections === 1) {
        if (exists && !group.is_required) {
          return { ...prev, [group.id]: [] };
        }
        return { ...prev, [group.id]: [itemId] };
      }

      if (exists) {
        return { ...prev, [group.id]: current.filter((id) => id !== itemId) };
      }
      if (current.length >= group.max_selections) {
        return prev;
      }
      return { ...prev, [group.id]: [...current, itemId] };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSelectionValid || maxAddableQty <= 0) return;
    onConfirm({
      quantity,
      selectedOptions: selectedItemsFlat,
      note: note.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#FAF7F0] shadow-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#1C2522]/10 bg-white px-5 py-4">
          <div>
            <h3 className="text-base font-extrabold text-[#1C2522]">{product.name}</h3>
            <p className="tabular-money text-xs font-semibold text-[#28665A]">
              Harga dasar Rp{basePrice.toLocaleString("id-ID")} · Sisa stok: {maxAddableQty}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#5C6B66] hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Option Groups & Note */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {groups.map((group) => {
            const chosenIds = selectedByGroup[group.id] || [];
            const isSatisfied = chosenIds.length >= group.min_selections;
            return (
              <div key={group.id} className="space-y-2.5 rounded-2xl bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1C2522]">{group.name}</span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      isSatisfied
                        ? "bg-[#28665A]/10 text-[#28665A]"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {group.is_required
                      ? `Wajib · Pilih ${group.min_selections}`
                      : `Opsional · Maks ${group.max_selections}`}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {group.items.map((item) => {
                    const checked = chosenIds.includes(item.id);
                    const delta = Number(item.price_delta) || 0;
                    const disabled =
                      !checked &&
                      group.max_selections > 1 &&
                      chosenIds.length >= group.max_selections;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleOption(group, item.id)}
                        className={`flex min-h-[44px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                          checked
                            ? "border-[#28665A] bg-[#28665A]/10 text-[#1C2522]"
                            : "border-[#1C2522]/10 bg-[#FAF7F0]/40 text-[#1C2522] hover:bg-white"
                        } disabled:cursor-not-allowed disabled:opacity-40`}
                      >
                        <div className="pr-2">
                          <p className="text-xs font-bold">{item.name}</p>
                          <p className="tabular-money text-[11px] font-medium text-[#5C6B66]">
                            {delta > 0 ? `+Rp${delta.toLocaleString("id-ID")}` : "Gratis"}
                          </p>
                        </div>
                        <div
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            checked
                              ? "border-[#28665A] bg-[#28665A] text-white"
                              : "border-[#1C2522]/25 bg-white"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Catatan Dapur */}
          <div className="space-y-1.5 rounded-2xl bg-white p-4 shadow-2xs">
            <label
              htmlFor="pos-item-note"
              className="flex items-center gap-1.5 text-xs font-bold text-[#1C2522]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#28665A]" />
              Catatan Dapur / Barista (opsional)
            </label>
            <input
              id="pos-item-note"
              type="text"
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: es batu sedikit, less sugar, pisah saus..."
              className="w-full rounded-xl border border-[#1C2522]/15 bg-[#FAF7F0]/50 px-3.5 py-2 text-xs text-[#1C2522] placeholder-[#5C6B66] focus:border-[#28665A] focus:outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#1C2522]/10 bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1C2522]/15 bg-white text-[#1C2522] hover:bg-stone-100"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="tabular-money w-7 text-center text-sm font-extrabold text-[#1C2522]">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(maxAddableQty, q + 1))}
              disabled={quantity >= maxAddableQty}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#28665A] text-white disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={!isSelectionValid || maxAddableQty <= 0}
            className="tabular-money flex-1 rounded-xl bg-[#28665A] py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#205248] disabled:opacity-50 sm:text-sm"
          >
            Tambah · Rp{lineTotal.toLocaleString("id-ID")}
          </button>
        </div>
      </form>
    </div>
  );
}