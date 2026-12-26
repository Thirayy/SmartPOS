"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, ChefHat, Plus, Trash2 } from "lucide-react";
import { fetchApi } from "@/lib/api";
import { formatNumber, formatRupiah } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

interface IngredientOption {
  id: number;
  name: string;
  unit: string;
  unit_cost: number | string;
  current_stock: number | string;
}

interface RecipeDraftRow {
  ingredient_id: string;
  quantity_required: string;
}

interface ProductRecipeModalProps {
  businessId: number;
  product: { id: number; name: string; cost_price: number | string };
  onClose: () => void;
  onSaved?: () => void;
}

const inputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950";

export function ProductRecipeModal({
  businessId,
  product,
  onClose,
  onSaved,
}: ProductRecipeModalProps) {
  const [ingredients, setIngredients] = useState<IngredientOption[]>([]);
  const [rows, setRows] = useState<RecipeDraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetchApi(`/businesses/${businessId}/ingredients/`),
      fetchApi(`/businesses/${businessId}/products/${product.id}/recipe`),
    ])
      .then(([ingRes, recipeRes]) => {
        if (cancelled) return;
        const ingList: IngredientOption[] = Array.isArray(ingRes) ? ingRes : [];
        setIngredients(ingList);

        const initialRows: RecipeDraftRow[] = Array.isArray(recipeRes?.items)
          ? recipeRes.items.map(
              (item: { ingredient_id: number; quantity_required: number | string }) => ({
                ingredient_id: String(item.ingredient_id),
                quantity_required: String(Number(item.quantity_required)),
              })
            )
          : [];
        setRows(initialRows);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat data resep.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [businessId, product.id]);

  const ingredientsById = useMemo(() => {
    const map = new Map<string, IngredientOption>();
    for (const ing of ingredients) {
      map.set(String(ing.id), ing);
    }
    return map;
  }, [ingredients]);

  const selectedIds = useMemo(
    () => new Set(rows.map((r) => r.ingredient_id).filter(Boolean)),
    [rows]
  );

  const estimatedCost = useMemo(() => {
    let total = 0;
    for (const row of rows) {
      const ing = ingredientsById.get(row.ingredient_id);
      const qty = Number(row.quantity_required);
      if (ing && Number.isFinite(qty) && qty > 0) {
        total += qty * Number(ing.unit_cost);
      }
    }
    return total;
  }, [rows, ingredientsById]);

  const addRow = () => {
    const nextAvailable = ingredients.find(
      (ing) => !selectedIds.has(String(ing.id))
    );
    setRows((prev) => [
      ...prev,
      {
        ingredient_id: nextAvailable ? String(nextAvailable.id) : "",
        quantity_required: "",
      },
    ]);
  };

  const updateRow = (index: number, patch: Partial<RecipeDraftRow>) => {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    const payloadItems: { ingredient_id: number; quantity_required: number }[] = [];
    const seen = new Set<number>();

    for (const row of rows) {
      const ingId = Number(row.ingredient_id);
      const qty = Number(row.quantity_required);
      if (!ingId) {
        setError("Pilih bahan baku pada setiap baris resep.");
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        setError("Takaran bahan baku harus lebih dari nol.");
        return;
      }
      if (seen.has(ingId)) {
        setError("Bahan baku yang sama tidak boleh dipilih dua kali.");
        return;
      }
      seen.add(ingId);
      payloadItems.push({ ingredient_id: ingId, quantity_required: qty });
    }

    setSaving(true);
    try {
      await fetchApi(`/businesses/${businessId}/products/${product.id}/recipe`, {
        method: "PUT",
        body: JSON.stringify({ items: payloadItems }),
      });
      onSaved?.();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan resep produk.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !saving && onClose()}
      title="Resep & takaran bahan baku"
      description={`${product.name} · Stok bahan baku berkurang otomatis saat produk terjual di kasir.`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="submit" form="product-recipe-form" loading={saving} disabled={loading}>
            Simpan resep
          </Button>
        </>
      }
      closeOnBackdrop={!saving}
    >
      <form id="product-recipe-form" onSubmit={handleSave} className="space-y-4">
        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Estimasi HPP dari Resep</p>
            <p className="mt-0.5 text-sm font-bold text-indigo-700 dark:text-indigo-300">
              {formatRupiah(estimatedCost)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Harga Beli / Modal Produk</p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
              {formatRupiah(product.cost_price)}
            </p>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-slate-500">Memuat komposisi resep...</p>
        ) : ingredients.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            Belum ada master bahan baku. Tambahkan bahan baku terlebih dahulu di menu{" "}
            <span className="font-bold">Bahan Baku</span> sebelum menyusun resep.
          </div>
        ) : (
          <div className="space-y-2.5">
            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <ChefHat className="mx-auto mb-1.5 h-5 w-5 text-slate-400" />
                Produk ini belum memiliki resep bahan baku. Klik tombol di bawah untuk menambah bahan.
              </div>
            ) : (
              rows.map((row, index) => {
                const selectedIng = ingredientsById.get(row.ingredient_id);
                const qty = Number(row.quantity_required);
                const rowCost =
                  selectedIng && Number.isFinite(qty) && qty > 0
                    ? qty * Number(selectedIng.unit_cost)
                    : 0;

                return (
                  <div
                    key={index}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-[minmax(0,1.5fr)_130px_110px_36px] sm:items-center"
                  >
                    <div>
                      <select
                        aria-label={`Pilih bahan baku baris ${index + 1}`}
                        value={row.ingredient_id}
                        onChange={(e) =>
                          updateRow(index, { ingredient_id: e.target.value })
                        }
                        className={inputClass}
                      >
                        <option value="">Pilih bahan baku...</option>
                        {ingredients.map((ing) => {
                          const idStr = String(ing.id);
                          const disabled =
                            idStr !== row.ingredient_id && selectedIds.has(idStr);
                          return (
                            <option key={ing.id} value={idStr} disabled={disabled}>
                              {ing.name} (Sisa: {formatNumber(ing.current_stock)} {ing.unit})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="relative">
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        placeholder="Takaran"
                        aria-label={`Takaran bahan baris ${index + 1}`}
                        value={row.quantity_required}
                        onChange={(e) =>
                          updateRow(index, { quantity_required: e.target.value })
                        }
                        className={`${inputClass} pr-12`}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                        {selectedIng?.unit || "unit"}
                      </span>
                    </div>

                    <div className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {formatRupiah(rowCost)}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeRow(index)}
                      aria-label="Hapus bahan dari resep"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addRow}
              disabled={rows.length >= ingredients.length}
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah bahan baku
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
