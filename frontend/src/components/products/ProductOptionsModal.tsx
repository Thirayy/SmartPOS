"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, X, SlidersHorizontal, AlertCircle } from "lucide-react";
import { fetchApi } from "@/lib/api";

export interface OptionItemDraft {
  name: string;
  price_delta: string;
  is_active: boolean;
}

export interface OptionGroupDraft {
  name: string;
  is_required: boolean;
  min_selections: number;
  max_selections: number;
  is_active: boolean;
  items: OptionItemDraft[];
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
  const [groups, setGroups] = useState<OptionGroupDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetchApi(`/businesses/${businessId}/products/${product.id}/options/?include_inactive=true`)
      .then((data) => {
        if (cancelled) return;
        const loaded: OptionGroupDraft[] = (data || []).map(
          (g: {
            name: string;
            is_required: boolean;
            min_selections: number;
            max_selections: number;
            is_active: boolean;
            items: { name: string; price_delta: number | string; is_active: boolean }[];
          }) => ({
            name: g.name,
            is_required: g.is_required,
            min_selections: g.min_selections,
            max_selections: g.max_selections,
            is_active: g.is_active,
            items: (g.items || []).map((it) => ({
              name: it.name,
              price_delta: String(Number(it.price_delta) || 0),
              is_active: it.is_active,
            })),
          })
        );
        setGroups(loaded);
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

  const addPresetGroup = (type: "VARIANT" | "MODIFIER") => {
    if (type === "VARIANT") {
      setGroups((prev) => [
        ...prev,
        {
          name: "Ukuran / Suhu",
          is_required: true,
          min_selections: 1,
          max_selections: 1,
          is_active: true,
          items: [
            { name: "Regular", price_delta: "0", is_active: true },
            { name: "Large", price_delta: "4000", is_active: true },
          ],
        },
      ]);
    } else {
      setGroups((prev) => [
        ...prev,
        {
          name: "Tambahan / Topping",
          is_required: false,
          min_selections: 0,
          max_selections: 3,
          is_active: true,
          items: [{ name: "Extra Shot", price_delta: "5000", is_active: true }],
        },
      ]);
    }
  };

  const updateGroup = (index: number, patch: Partial<OptionGroupDraft>) => {
    setGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== index) return g;
        const next = { ...g, ...patch };
        if (patch.is_required === true && next.min_selections < 1) {
          next.min_selections = 1;
        }
        if (patch.is_required === false) {
          next.min_selections = 0;
        }
        if (next.max_selections < Math.max(1, next.min_selections)) {
          next.max_selections = Math.max(1, next.min_selections);
        }
        return next;
      })
    );
  };

  const removeGroup = (index: number) => {
    setGroups((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addOptionItem = (groupIndex: number) => {
    setGroups((prev) =>
      prev.map((g, idx) =>
        idx === groupIndex
          ? {
              ...g,
              items: [...g.items, { name: "", price_delta: "0", is_active: true }],
            }
          : g
      )
    );
  };

  const updateOptionItem = (
    groupIndex: number,
    itemIndex: number,
    patch: Partial<OptionItemDraft>
  ) => {
    setGroups((prev) =>
      prev.map((g, idx) =>
        idx === groupIndex
          ? {
              ...g,
              items: g.items.map((it, iIdx) => (iIdx === itemIndex ? { ...it, ...patch } : it)),
            }
          : g
      )
    );
  };

  const removeOptionItem = (groupIndex: number, itemIndex: number) => {
    setGroups((prev) =>
      prev.map((g, idx) =>
        idx === groupIndex
          ? { ...g, items: g.items.filter((_, iIdx) => iIdx !== itemIndex) }
          : g
      )
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    for (const g of groups) {
      if (!g.name.trim()) {
        setError("Nama grup varian/modifier tidak boleh kosong.");
        return;
      }
      if (g.items.length === 0) {
        setError(`Grup "${g.name}" minimal harus memiliki 1 pilihan.`);
        return;
      }
      for (const it of g.items) {
        if (!it.name.trim()) {
          setError(`Nama pilihan pada grup "${g.name}" wajib diisi.`);
          return;
        }
        if (Number(it.price_delta) < 0 || Number.isNaN(Number(it.price_delta))) {
          setError(`Tambahan harga "${it.name}" tidak valid.`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const payload = {
        groups: groups.map((g, gIdx) => ({
          name: g.name.trim(),
          is_required: g.is_required,
          min_selections: g.is_required ? Math.max(1, g.min_selections) : 0,
          max_selections: Math.max(1, g.max_selections),
          sort_order: gIdx,
          is_active: g.is_active,
          items: g.items.map((it, iIdx) => ({
            name: it.name.trim(),
            price_delta: Number(it.price_delta) || 0,
            sort_order: iIdx,
            is_active: it.is_active,
          })),
        })),
      };

      await fetchApi(`/businesses/${businessId}/products/${product.id}/options/`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      onSaved?.();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan varian produk.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-[#FAF7F0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1C2522]/10 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#28665A]/10 text-[#28665A]">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1C2522]">Varian & Modifier Menu</h2>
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
        <form id="product-options-form" onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => addPresetGroup("VARIANT")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#28665A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#205248]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Varian (Pilih 1)
            </button>
            <button
              type="button"
              onClick={() => addPresetGroup("MODIFIER")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#28665A]/30 bg-white px-3.5 py-2 text-xs font-bold text-[#28665A] hover:bg-[#28665A]/5"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Topping / Modifier
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[#5C6B66]">Memuat konfigurasi opsi...</div>
          ) : groups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#1C2522]/15 bg-white/60 p-8 text-center">
              <p className="text-sm font-semibold text-[#1C2522]">Belum ada varian atau modifier</p>
              <p className="mt-1 text-xs text-[#5C6B66]">
                Tambahkan grup seperti Ukuran Cup, Level Gula, atau Topping berbayar.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map((group, gIdx) => (
                <div
                  key={gIdx}
                  className="space-y-3 rounded-2xl border border-[#1C2522]/10 bg-white p-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      placeholder="Nama grup (misal: Ukuran Cup)"
                      value={group.name}
                      onChange={(e) => updateGroup(gIdx, { name: e.target.value })}
                      className="min-w-[200px] flex-1 rounded-xl border border-[#1C2522]/15 px-3 py-2 text-sm font-bold text-[#1C2522] focus:border-[#28665A] focus:outline-none"
                    />
                    <div className="flex items-center gap-3">
                      <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#1C2522]">
                        <input
                          type="checkbox"
                          checked={group.is_required}
                          onChange={(e) => updateGroup(gIdx, { is_required: e.target.checked })}
                          className="h-4 w-4 accent-[#28665A]"
                        />
                        Wajib pilih
                      </label>
                      <div className="flex items-center gap-1 text-xs text-[#5C6B66]">
                        <span>Maks:</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={group.max_selections}
                          onChange={(e) =>
                            updateGroup(gIdx, { max_selections: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className="w-14 rounded-lg border border-[#1C2522]/15 px-2 py-1 text-center text-xs font-bold text-[#1C2522]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeGroup(gIdx)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        title="Hapus grup"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Daftar Item Opsi */}
                  <div className="space-y-2 pl-1">
                    {group.items.map((item, iIdx) => (
                      <div key={iIdx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Nama pilihan (misal: Large)"
                          value={item.name}
                          onChange={(e) => updateOptionItem(gIdx, iIdx, { name: e.target.value })}
                          className="flex-1 rounded-xl border border-[#1C2522]/15 bg-[#FAF7F0]/50 px-3 py-1.5 text-xs font-medium text-[#1C2522] focus:border-[#28665A] focus:outline-none"
                        />
                        <div className="flex items-center rounded-xl border border-[#1C2522]/15 bg-[#FAF7F0]/50 px-2.5 py-1.5">
                          <span className="mr-1 text-[11px] font-semibold text-[#5C6B66]">+Rp</span>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={item.price_delta}
                            onChange={(e) =>
                              updateOptionItem(gIdx, iIdx, { price_delta: e.target.value })
                            }
                            className="tabular-money w-20 bg-transparent text-right text-xs font-bold text-[#1C2522] focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeOptionItem(gIdx, iIdx)}
                          disabled={group.items.length <= 1}
                          className="rounded-lg p-1.5 text-[#5C6B66] hover:bg-stone-100 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addOptionItem(gIdx)}
                      className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-[#28665A] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah pilihan
                    </button>
                  </div>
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
            {saving ? "Menyimpan..." : "Simpan Varian & Modifier"}
          </button>
        </div>
      </div>
    </div>
  );
}