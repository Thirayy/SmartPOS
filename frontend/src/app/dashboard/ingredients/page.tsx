"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Ban,
  Boxes,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import { fetchApi, getBusinessId } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import { isManagerRole, useSessionRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { cn, formatNumber, formatRupiah } from "@/lib/utils";

interface Ingredient {
  id: number;
  name: string;
  sku: string | null;
  unit: string;
  current_stock: number | string;
  low_stock_threshold: number | string;
  unit_cost: number | string;
  is_active: boolean;
}

interface IngredientMovement {
  id: number;
  ingredient_id: number;
  ingredient_name: string;
  ingredient_unit: string;
  movement_type: string;
  quantity: number | string;
  unit_cost_snapshot: number | string | null;
  reason: string | null;
  reference_sale_id: number | null;
  created_at: string;
}

const UNIT_PRESETS = ["gram", "ml", "pcs", "kg", "liter"];

const movementLabels: Record<
  string,
  { label: string; tone: "emerald" | "amber" | "rose" | "indigo" | "slate"; sign: "+" | "-" }
> = {
  STOCK_IN: { label: "Stok Masuk", tone: "emerald", sign: "+" },
  SALE_DEDUCT: { label: "Terpakai POS", tone: "indigo", sign: "-" },
  SALE_RETURN: { label: "Retur POS", tone: "emerald", sign: "+" },
  WASTE: { label: "Waste / Rusak", tone: "rose", sign: "-" },
  STOCK_OUT: { label: "Stok Keluar", tone: "amber", sign: "-" },
};

const inputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950";

const labelClass =
  "mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500";

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Gagal memuat atau menyimpan bahan baku.";

export default function IngredientsPage() {
  const businessId = getBusinessId();
  const sessionRole = useSessionRole();
  const canManage = isManagerRole(sessionRole);

  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [movements, setMovements] = useState<IngredientMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [unit, setUnit] = useState("gram");
  const [currentStock, setCurrentStock] = useState("");
  const [lowThreshold, setLowThreshold] = useState("100");
  const [unitCost, setUnitCost] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [editName, setEditName] = useState("");
  const [editSku, setEditSku] = useState("");
  const [editUnit, setEditUnit] = useState("gram");
  const [editThreshold, setEditThreshold] = useState("0");
  const [editUnitCost, setEditUnitCost] = useState("0");
  const [editError, setEditError] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const [adjusting, setAdjusting] = useState<Ingredient | null>(null);
  const [adjustType, setAdjustType] = useState<"STOCK_IN" | "WASTE" | "STOCK_OUT">("STOCK_IN");
  const [adjustQty, setAdjustQty] = useState("");
  const [adjustUnitCost, setAdjustUnitCost] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustError, setAdjustError] = useState("");
  const [adjustSaving, setAdjustSaving] = useState(false);

  const [deactivating, setDeactivating] = useState<Ingredient | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteSaving, setDeleteSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (businessId === null) {
        setError("Sesi login tidak ditemukan. Silakan masuk kembali.");
        return;
      }
      const [ingData, movData] = await Promise.all([
        fetchApi(`/businesses/${businessId}/ingredients/`),
        fetchApi(`/businesses/${businessId}/ingredients/movements?limit=30`),
      ]);
      setIngredients(Array.isArray(ingData) ? ingData : []);
      setMovements(Array.isArray(movData) ? movData : []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      if (businessId === null) {
        setError("Sesi login tidak ditemukan. Silakan masuk kembali.");
        setLoading(false);
        return;
      }
      try {
        const [ingData, movData] = await Promise.all([
          fetchApi(`/businesses/${businessId}/ingredients/`),
          fetchApi(`/businesses/${businessId}/ingredients/movements?limit=30`),
        ]);
        if (cancelled) return;
        setIngredients(Array.isArray(ingData) ? ingData : []);
        setMovements(Array.isArray(movData) ? movData : []);
        setError("");
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [businessId]);

  const lowStockCount = useMemo(
    () =>
      ingredients.filter(
        (ing) => Number(ing.current_stock) <= Number(ing.low_stock_threshold)
      ).length,
    [ingredients]
  );

  const filteredIngredients = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ingredients.filter((ing) => {
      const matchesQuery =
        !query ||
        ing.name.toLowerCase().includes(query) ||
        (ing.sku ?? "").toLowerCase().includes(query);
      const isLow = Number(ing.current_stock) <= Number(ing.low_stock_threshold);
      return matchesQuery && (!onlyLowStock || isLow);
    });
  }, [ingredients, search, onlyLowStock]);

  const openAddModal = () => {
    setName("");
    setSku("");
    setUnit("gram");
    setCurrentStock("");
    setLowThreshold("100");
    setUnitCost("");
    setFormError("");
    setShowAddModal(true);
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError("");
    if (!name.trim() || !unit.trim()) {
      setFormError("Nama bahan baku dan satuan wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      if (businessId === null) throw new Error("Sesi login tidak ditemukan.");
      await fetchApi(`/businesses/${businessId}/ingredients/`, {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          sku: sku.trim() || null,
          unit: unit.trim(),
          current_stock: Number(currentStock) || 0,
          low_stock_threshold: Number(lowThreshold) || 0,
          unit_cost: Number(unitCost) || 0,
        }),
      });
      setShowAddModal(false);
      await loadData();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (ing: Ingredient) => {
    setEditing(ing);
    setEditName(ing.name);
    setEditSku(ing.sku ?? "");
    setEditUnit(ing.unit);
    setEditThreshold(String(Number(ing.low_stock_threshold)));
    setEditUnitCost(String(Number(ing.unit_cost)));
    setEditError("");
  };

  const handleUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setEditError("");
    if (!editName.trim() || !editUnit.trim()) {
      setEditError("Nama bahan baku dan satuan wajib diisi.");
      return;
    }

    setEditSaving(true);
    try {
      if (businessId === null) throw new Error("Sesi login tidak ditemukan.");
      await fetchApi(`/businesses/${businessId}/ingredients/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim(),
          sku: editSku.trim() || null,
          unit: editUnit.trim(),
          low_stock_threshold: Number(editThreshold) || 0,
          unit_cost: Number(editUnitCost) || 0,
        }),
      });
      setEditing(null);
      await loadData();
    } catch (err) {
      setEditError(getErrorMessage(err));
    } finally {
      setEditSaving(false);
    }
  };

  const openAdjust = (ing: Ingredient) => {
    setAdjusting(ing);
    setAdjustType("STOCK_IN");
    setAdjustQty("");
    setAdjustUnitCost(String(Number(ing.unit_cost)));
    setAdjustReason("");
    setAdjustError("");
  };

  const handleAdjust = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!adjusting) return;
    setAdjustError("");

    const qty = Number(adjustQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setAdjustError("Jumlah mutasi harus lebih dari nol.");
      return;
    }
    if (adjustReason.trim().length < 2) {
      setAdjustError("Keterangan / alasan wajib diisi (minimal 2 karakter).");
      return;
    }

    setAdjustSaving(true);
    try {
      if (businessId === null) throw new Error("Sesi login tidak ditemukan.");
      await fetchApi(`/businesses/${businessId}/ingredients/${adjusting.id}/adjust`, {
        method: "POST",
        body: JSON.stringify({
          movement_type: adjustType,
          quantity: qty,
          unit_cost:
            adjustType === "STOCK_IN" && adjustUnitCost !== ""
              ? Number(adjustUnitCost)
              : null,
          reason: adjustReason.trim(),
        }),
      });
      setAdjusting(null);
      await loadData();
    } catch (err) {
      setAdjustError(getErrorMessage(err));
    } finally {
      setAdjustSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!deactivating) return;
    setDeleteSaving(true);
    setDeleteError("");
    try {
      if (businessId === null) throw new Error("Sesi login tidak ditemukan.");
      await fetchApi(`/businesses/${businessId}/ingredients/${deactivating.id}`, {
        method: "DELETE",
      });
      setDeactivating(null);
      await loadData();
    } catch (err) {
      setDeleteError(getErrorMessage(err));
    } finally {
      setDeleteSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Inventaris & Resep
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Bahan baku & waste
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pantau stok bahan baku resep (BOM), restock, dan pencatatan bahan rusak/terbuang.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {lowStockCount > 0 ? (
            <Badge tone="amber">
              <AlertTriangle className="h-3 w-3" />
              {lowStockCount} bahan menipis
            </Badge>
          ) : (
            <Badge tone="emerald">
              <Boxes className="h-3 w-3" />
              Stok bahan aman
            </Badge>
          )}
          {canManage ? (
            <Button onClick={openAddModal}>
              <Plus className="h-4 w-4" />
              Tambah bahan
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Daftar bahan baku</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {loading
                ? "Memuat bahan baku..."
                : `${formatNumber(filteredIngredients.length)} dari ${formatNumber(ingredients.length)} bahan aktif`}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari bahan atau SKU..."
                aria-label="Cari bahan baku"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setOnlyLowStock((v) => !v)}
              className={cn(
                "h-10 shrink-0 rounded-xl border px-3 text-xs font-semibold transition",
                onlyLowStock
                  ? "border-amber-500 bg-amber-50 text-amber-700 dark:border-amber-500 dark:bg-amber-500/10 dark:text-amber-300"
                  : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
              )}
            >
              Stok menipis
            </button>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="space-y-3 p-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </Card>
      ) : error ? (
        <ErrorState title="Bahan baku gagal dimuat" message={error} onRetry={() => void loadData()} />
      ) : ingredients.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="Belum ada bahan baku"
          description="Tambahkan bahan baku seperti biji kopi, susu, gula, atau tepung untuk dihubungkan ke resep menu."
          action={
            canManage ? (
              <Button onClick={openAddModal}>
                <Plus className="h-4 w-4" />
                Tambah bahan
              </Button>
            ) : undefined
          }
        />
      ) : filteredIngredients.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Bahan baku tidak ditemukan"
          description="Ubah kata kunci pencarian atau matikan filter stok menipis."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setOnlyLowStock(false);
              }}
            >
              Reset filter
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-500">
                  <th className="px-4 py-3 font-semibold">Bahan baku</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Harga satuan</th>
                  <th className="hidden px-4 py-3 font-semibold md:table-cell">Batas minimum</th>
                  <th className="px-4 py-3 text-right font-semibold">Stok saat ini</th>
                  {canManage ? <th className="px-4 py-3 text-right font-semibold">Aksi</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredIngredients.map((ing) => {
                  const stock = Number(ing.current_stock);
                  const threshold = Number(ing.low_stock_threshold);
                  const isOut = stock <= 0;
                  const isLow = stock > 0 && stock <= threshold;

                  return (
                    <tr key={ing.id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{ing.name}</p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                          {ing.sku || "Tanpa SKU"} · Satuan: {ing.unit}
                        </p>
                      </td>
                      <td className="hidden px-4 py-3 text-slate-600 dark:text-slate-300 sm:table-cell">
                        {formatRupiah(ing.unit_cost)} / {ing.unit}
                      </td>
                      <td className="hidden px-4 py-3 text-slate-500 dark:text-slate-400 md:table-cell">
                        {formatNumber(threshold)} {ing.unit}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Badge tone={isOut ? "rose" : isLow ? "amber" : "emerald"}>
                          {formatNumber(stock)} {ing.unit}
                        </Badge>
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(ing)}
                              title="Ubah bahan baku"
                              aria-label={`Ubah ${ing.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openAdjust(ing)}
                              title="Restock / Catat Waste"
                              aria-label={`Mutasi stok ${ing.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-sky-50 hover:text-sky-600"
                            >
                              <ArrowUpDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeactivating(ing);
                                setDeleteError("");
                              }}
                              title="Nonaktifkan bahan"
                              aria-label={`Nonaktifkan ${ing.name}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Riwayat mutasi & waste bahan baku
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Menampilkan 30 catatan mutasi terbaru (restock, pemakaian transaksi POS, retur, dan waste).
          </p>
        </div>

        {movements.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Belum ada riwayat mutasi bahan baku.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-500">
                  <th className="px-4 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 font-semibold">Bahan</th>
                  <th className="px-4 py-3 font-semibold">Jenis</th>
                  <th className="px-4 py-3 text-right font-semibold">Jumlah</th>
                  <th className="hidden px-4 py-3 font-semibold md:table-cell">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.map((mov) => {
                  const meta = movementLabels[mov.movement_type] ?? {
                    label: mov.movement_type,
                    tone: "slate" as const,
                    sign: "-" as const,
                  };
                  return (
                    <tr key={mov.id}>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(mov.created_at)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                        {mov.ingredient_name}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                        {meta.sign}
                        {formatNumber(mov.quantity)} {mov.ingredient_unit}
                      </td>
                      <td className="hidden px-4 py-3 text-xs text-slate-500 dark:text-slate-400 md:table-cell">
                        {mov.reason || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={showAddModal}
        onClose={() => !saving && setShowAddModal(false)}
        title="Tambah bahan baku"
        description="Simpan satuan takaran (gram, ml, pcs) agar sesuai dengan resep menu."
        footer={
          <>
            <Button variant="outline" onClick={() => setShowAddModal(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form="add-ingredient-form" loading={saving}>
              Simpan bahan
            </Button>
          </>
        }
        closeOnBackdrop={!saving}
      >
        <form id="add-ingredient-form" onSubmit={handleCreate} className="space-y-4">
          {formError ? <ErrorState compact title="Gagal menyimpan" message={formError} /> : null}
          <div>
            <label htmlFor="ing-name" className={labelClass}>Nama bahan baku</label>
            <input
              id="ing-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Biji Kopi Arabika"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ing-sku" className={labelClass}>Kode / SKU (opsional)</label>
              <input
                id="ing-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="ING-001"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="ing-unit" className={labelClass}>Satuan</label>
              <input
                id="ing-unit"
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="gram / ml / pcs"
                className={inputClass}
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {UNIT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setUnit(preset)}
                    className="rounded-md border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-100"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="ing-stock" className={labelClass}>Stok awal</label>
              <input
                id="ing-stock"
                type="number"
                step="0.001"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                placeholder="0"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="ing-threshold" className={labelClass}>Batas minimum</label>
              <input
                id="ing-threshold"
                type="number"
                step="0.001"
                min="0"
                value={lowThreshold}
                onChange={(e) => setLowThreshold(e.target.value)}
                placeholder="100"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="ing-cost" className={labelClass}>Harga / satuan</label>
              <input
                id="ing-cost"
                type="number"
                step="0.01"
                min="0"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                placeholder="0"
                className={inputClass}
              />
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={editing !== null}
        onClose={() => !editSaving && setEditing(null)}
        title="Ubah bahan baku"
        description={editing ? editing.name : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={editSaving}>
              Batal
            </Button>
            <Button type="submit" form="edit-ingredient-form" loading={editSaving}>
              Simpan perubahan
            </Button>
          </>
        }
        closeOnBackdrop={!editSaving}
      >
        <form id="edit-ingredient-form" onSubmit={handleUpdate} className="space-y-4">
          {editError ? <ErrorState compact title="Gagal memperbarui" message={editError} /> : null}
          <div>
            <label htmlFor="edit-ing-name" className={labelClass}>Nama bahan baku</label>
            <input
              id="edit-ing-name"
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-ing-sku" className={labelClass}>Kode / SKU</label>
              <input
                id="edit-ing-sku"
                type="text"
                value={editSku}
                onChange={(e) => setEditSku(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="edit-ing-unit" className={labelClass}>Satuan</label>
              <input
                id="edit-ing-unit"
                type="text"
                required
                value={editUnit}
                onChange={(e) => setEditUnit(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-ing-threshold" className={labelClass}>Batas minimum</label>
              <input
                id="edit-ing-threshold"
                type="number"
                step="0.001"
                min="0"
                value={editThreshold}
                onChange={(e) => setEditThreshold(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="edit-ing-cost" className={labelClass}>Harga / satuan</label>
              <input
                id="edit-ing-cost"
                type="number"
                step="0.01"
                min="0"
                value={editUnitCost}
                onChange={(e) => setEditUnitCost(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={adjusting !== null}
        onClose={() => !adjustSaving && setAdjusting(null)}
        title="Restock & pencatatan waste"
        description={
          adjusting
            ? `${adjusting.name} · Sisa stok: ${formatNumber(adjusting.current_stock)} ${adjusting.unit}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setAdjusting(null)} disabled={adjustSaving}>
              Batal
            </Button>
            <Button type="submit" form="adjust-ingredient-form" loading={adjustSaving}>
              Simpan mutasi
            </Button>
          </>
        }
        closeOnBackdrop={!adjustSaving}
      >
        <form id="adjust-ingredient-form" onSubmit={handleAdjust} className="space-y-4">
          {adjustError ? <ErrorState compact title="Mutasi gagal" message={adjustError} /> : null}
          <div>
            <label htmlFor="adjust-ing-type" className={labelClass}>Jenis mutasi</label>
            <select
              id="adjust-ing-type"
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}
              className={inputClass}
            >
              <option value="STOCK_IN">Stok masuk / Belanja bahan (+)</option>
              <option value="WASTE">Waste / Bahan rusak / Tumpah (−)</option>
              <option value="STOCK_OUT">Pemakaian non-POS / Koreksi (−)</option>
            </select>
          </div>
          <div className={adjustType === "STOCK_IN" ? "grid grid-cols-2 gap-3" : ""}>
            <div>
              <label htmlFor="adjust-ing-qty" className={labelClass}>
                Jumlah ({adjusting?.unit || "unit"})
              </label>
              <input
                id="adjust-ing-qty"
                type="number"
                step="0.001"
                min="0.001"
                required
                autoFocus
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder="0"
                className={inputClass}
              />
            </div>
            {adjustType === "STOCK_IN" ? (
              <div>
                <label htmlFor="adjust-ing-cost" className={labelClass}>
                  Harga beli / {adjusting?.unit || "unit"}
                </label>
                <input
                  id="adjust-ing-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={adjustUnitCost}
                  onChange={(e) => setAdjustUnitCost(e.target.value)}
                  className={inputClass}
                />
              </div>
            ) : null}
          </div>
          <div>
            <label htmlFor="adjust-ing-reason" className={labelClass}>Alasan / Keterangan</label>
            <input
              id="adjust-ing-reason"
              type="text"
              required
              minLength={2}
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder={
                adjustType === "WASTE"
                  ? "Contoh: Susu basi / Gelas tumpah saat kalibrasi"
                  : "Contoh: Restock supplier mingguan"
              }
              className={inputClass}
            />
          </div>
        </form>
      </Modal>

      <Modal
        open={deactivating !== null}
        onClose={() => !deleteSaving && setDeactivating(null)}
        title="Nonaktifkan bahan baku"
        description="Bahan tidak lagi muncul di daftar aktif, namun riwayat mutasi tetap tersimpan."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeactivating(null)} disabled={deleteSaving}>
              Batal
            </Button>
            <Button variant="danger" onClick={() => void handleDeactivate()} loading={deleteSaving}>
              Nonaktifkan
            </Button>
          </>
        }
        closeOnBackdrop={!deleteSaving}
      >
        {deleteError ? <ErrorState compact title="Gagal menonaktifkan" message={deleteError} /> : null}
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Nonaktifkan bahan baku <span className="font-bold">{deactivating?.name}</span>?
        </p>
      </Modal>
    </div>
  );
}
