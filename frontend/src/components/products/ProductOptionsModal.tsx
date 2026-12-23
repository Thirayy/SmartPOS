"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, X, SlidersHorizontal, AlertCircle } from "lucide-react";
import { fetchApi } from "@/lib/api";

export interface OptionItemDraft {
  name: string;
  price_delta: string;
  is_active: boolean;
}

interface ProductOptionsModalProps {
  businessId: number;
  product: { id: number; name: string; selling_price: number | string };
  onClose: () => void;
  onSaved?: () => void;
}

export function ProductOptionsModal({
  businessId,
  product,
  onClose,
  onSaved,
}: ProductOptionsModalProps) {
  const [items, setItems] = useState<OptionItemDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetchApi(`/businesses/${businessId}/products/${product.id}/options/?include_inactive=true`)
      .then((data) => {
        if (cancelled) return;
        const flattened: OptionItemDraft[] = [];
        for (const g of data || []) {
          for (const it of g.items || []) {
            flattened.push({
              name: it.name,
              price_delta: String(Number(it.price_delta) || 0),
              is_active: it.is_active ?? true,
            });
          }
        }
        setItems(flattened);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat opsi produk.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [businessId, product.id]);

  const addOptionItem = () => {
    setItems((prev) => [...prev, { name: "", price_delta: "0", is_active: true }]);
  };

  const updateOptionItem = (index: number, patch: Partial<OptionItemDraft>) => {
    setItems((prev) =>
      prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it))
    );
  };

  const removeOptionItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    for (const it of items) {
      if (!it.name.trim()) {
        setError("Nama varian / add-on tidak boleh kosong.");
        return;
      }
      const parsedDelta = Number(it.price_delta);
      if (Number.isNaN(parsedDelta) || parsedDelta < 0) {
        setError(`Tambahan harga untuk "${it.name}" tidak valid.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        groups:
          items.length === 0
            ? []
            : [
                {
                  name: "Varian & Add-on",
                  is_required: false,
                  min_selections: 0,
                  max_selections: Math.max(1, items.length),
                  sort_order: 0,
                  is_active: true,
                  items: items.map((it, idx) => ({
                    name: it.name.trim(),
                    price_delta: Number(it.price_delta) || 0,
                    sort_order: idx,
                    is_active: it.is_active,
                  })),
                },
              ],
      };

      await fetchApi(`/businesses/${businessId}/products/${product.id}/options/`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      onSaved?.();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan varian & add-on.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-[#FAF7F0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1C2522]/10 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#28665A]/10 text-[#28665A]">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1C2522]">Varian & Add-on Produk</h2>
              <p className="text-xs text-[#5C6B66]">
                {product.name} · Harga dasar Rp{Number(product.selling_price).toLocaleString("id-ID")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl p-2 text-[#5C6B66] hover:bg-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form
          id="product-options-form"
          onSubmit={handleSave}
          className="flex-1 space-y-4 overflow-y-auto p-6"
        >
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#5C6B66]">
              Isi harga <span className="font-bold text-[#1C2522]">0</span> jika gratis (varian rasa), atau isi nominal tambahan untuk topping berbayar.
            </p>
            <button
              type="button"
              onClick={addOptionItem}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#28665A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#205248]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Pilihan
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[#5C6B66]">
              Memuat daftar varian & add-on...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#1C2522]/15 bg-white/70 p-8 text-center">
              <p className="text-sm font-semibold text-[#1C2522]">Belum ada varian / add-on</p>
              <p className="mt-1 text-xs text-[#5C6B66]">
                Contoh: Coklat (+Rp0), Stroberi (+Rp0), Extra Keju (+Rp3.000).
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-2xl border border-[#1C2522]/10 bg-white p-4 shadow-2xs">
              {items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Nama varian / topping (misal: Coklat)"
                    value={item.name}
                    onChange={(e) => updateOptionItem(idx, { name: e.target.value })}
                    className="flex-1 rounded-xl border border-[#1C2522]/15 bg-[#FAF7F0]/50 px-3 py-2 text-xs font-semibold text-[#1C2522] focus:border-[#28665A] focus:outline-none"
                  />
                  <div className="flex items-center rounded-xl border border-[#1C2522]/15 bg-[#FAF7F0]/50 px-2.5 py-2">
                    <span className="mr-1 text-[11px] font-semibold text-[#5C6B66]">+Rp</span>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={item.price_delta}
                      onChange={(e) => updateOptionItem(idx, { price_delta: e.target.value })}
                      className="tabular-money w-20 bg-transparent text-right text-xs font-bold text-[#1C2522] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeOptionItem(idx)}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                    title="Hapus pilihan"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#1C2522]/10 bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-[#1C2522]/15 px-4 py-2.5 text-xs font-bold text-[#1C2522] hover:bg-stone-50"
          >
            Batal
          </button>
          <button
            type="submit"
            form="product-options-form"
            disabled={saving || loading}
            className="rounded-xl bg-[#28665A] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#205248] disabled:opacity-50"
          >
            {saving ? "Menyimpan..." : "Simpan Varian & Add-on"}
          </button>
        </div>
      </div>
    </div>
  );
}
