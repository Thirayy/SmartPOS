"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Filter,
  ScrollText,
} from "lucide-react";
import { fetchApi, getBusinessId } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { cn, formatRupiah } from "@/lib/utils";

interface AuditLog {
  id: number;
  business_id: number;
  user_id: number | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  description: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
}

interface SimpleAuditRow {
  key: string;
  label: string;
  beforeText: string;
  afterText: string;
  isChanged: boolean;
}

const PAGE_SIZE = 50;

const entityTypes = ["ALL", "PRODUCT", "SALE", "EXPENSE", "SHIFT"];
const actions = [
  "ALL",
  "CREATE",
  "UPDATE",
  "DELETE",
  "DEACTIVATE",
  "STOCK_ADJUST",
  "CHECKOUT",
  "PARTIAL_RETURN",
  "CANCEL",
  "RETURN",
  "SHIFT_OPEN",
  "SHIFT_CLOSE",
];

const entityLabels: Record<string, string> = {
  ALL: "Semua jenis",
  PRODUCT: "Produk",
  SALE: "Transaksi",
  EXPENSE: "Pengeluaran",
  SHIFT: "Shift Kasir",
  MEMBER: "Anggota Tim",
  BUSINESS: "Profil Toko",
};

const actionLabels: Record<string, string> = {
  ALL: "Semua aktivitas",
  CREATE: "Tambah Data",
  UPDATE: "Ubah Data",
  DELETE: "Hapus Data",
  DEACTIVATE: "Nonaktifkan",
  STOCK_ADJUST: "Ubah Stok",
  CHECKOUT: "Transaksi Baru",
  PARTIAL_RETURN: "Retur Sebagian",
  CANCEL: "Batal Transaksi",
  RETURN: "Retur Penuh",
  SHIFT_OPEN: "Buka Shift",
  SHIFT_CLOSE: "Tutup Shift",
};

const actionTones: Record<string, "emerald" | "rose" | "amber" | "sky" | "indigo" | "slate"> = {
  CREATE: "emerald",
  UPDATE: "sky",
  DELETE: "rose",
  DEACTIVATE: "rose",
  STOCK_ADJUST: "amber",
  CHECKOUT: "indigo",
  PARTIAL_RETURN: "amber",
  CANCEL: "rose",
  RETURN: "rose",
  SHIFT_OPEN: "indigo",
  SHIFT_CLOSE: "slate",
};

const fieldLabels: Record<string, string> = {
  name: "Nama",
  sku: "Kode SKU",
  category: "Kategori",
  selling_price: "Harga Jual",
  cost_price: "Harga Modal",
  stock: "Jumlah Stok",
  is_active: "Status Aktif",
  transaction_number: "No. Transaksi",
  return_number: "No. Retur",
  returned_items: "Barang Diretur",
  refund_amount: "Dana Dikembalikan",
  returned_amount: "Total Dana Diretur",
  net_total: "Total Bersih Transaksi",
  total_amount: "Total Transaksi",
  subtotal: "Subtotal",
  discount: "Diskon",
  tax_amount: "Pajak",
  payment_method: "Metode Pembayaran",
  order_type: "Tipe Pesanan",
  table_number: "Nomor Meja",
  status: "Status",
  cancel_reason: "Alasan",
  reason: "Alasan",
  amount: "Nominal",
  description: "Keterangan",
  notes: "Catatan",
  expense_date: "Tanggal Pengeluaran",
  opening_cash: "Modal Awal Kas",
  closing_cash: "Uang Kas Akhir",
  expected_cash: "Kas Seharusnya",
  discrepancy: "Selisih Kas",
  role: "Peran",
};

const currencyFields = new Set([
  "selling_price",
  "cost_price",
  "refund_amount",
  "returned_amount",
  "net_total",
  "total_amount",
  "subtotal",
  "discount",
  "tax_amount",
  "amount",
  "opening_cash",
  "closing_cash",
  "expected_cash",
  "discrepancy",
]);

const ignoredTechnicalFields = new Set([
  "tax_rate_snapshot",
  "total_cost",
  "business_id",
  "updated_at",
  "created_at",
]);

const valueDictionary: Record<string, string> = {
  CASH: "Tunai",
  TRANSFER: "Transfer",
  QRIS: "QRIS",
  DINE_IN: "Makan di Tempat (Dine-in)",
  TAKEAWAY: "Bawa Pulang (Takeaway)",
  DELIVERY: "Pesan Antar (Delivery)",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  OPEN: "Buka",
  CLOSED: "Tutup",
  OWNER: "Pemilik",
  MANAGER: "Manajer",
  CASHIER: "Kasir",
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Terjadi kesalahan saat memuat audit log.";

const inputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-950/40 dark:text-white dark:focus:border-indigo-500 dark:focus:bg-slate-950";

const labelClass =
  "mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500";

const formatActionLabel = (action: string) =>
  actionLabels[action] ??
  action
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

function formatHumanValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "" || value === "-") {
    return "Tidak ada";
  }
  if (typeof value === "boolean") {
    return value ? "Aktif" : "Nonaktif";
  }
  if (currencyFields.has(key)) {
    const num = Number(value);
    if (!Number.isNaN(num)) {
      return formatRupiah(num);
    }
  }
  if (key === "stock") {
    return `${value} pcs`;
  }
  const str = String(value);
  if (valueDictionary[str]) {
    return valueDictionary[str];
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return str;
}

function humanizeDescription(log: AuditLog): string {
  const raw = (log.description || "").trim();
  if (!raw) {
    return `${formatActionLabel(log.action)} pada ${(entityLabels[log.entity_type] ?? log.entity_type).toLowerCase()}`;
  }

  // Format lama: PARTIAL_RETURN TRX-XXX (RTR-YYY): alasan
  const partialMatch = raw.match(/^PARTIAL_RETURN\s+(\S+)\s+\(([^)]+)\):\s*(.+)$/i);
  if (partialMatch) {
    return `Retur sebagian transaksi ${partialMatch[1]} (No. Retur: ${partialMatch[2]}) — Alasan: ${partialMatch[3]}`;
  }

  // Format lama: CANCEL TRX-XXX: alasan atau RETURN TRX-XXX: alasan
  const cancelMatch = raw.match(/^(CANCEL|RETURN)\s+(\S+):\s*(.+)$/i);
  if (cancelMatch) {
    const prefix = cancelMatch[1].toUpperCase() === "RETURN" ? "Retur penuh transaksi" : "Membatalkan transaksi";
    return `${prefix} ${cancelMatch[2]} — Alasan: ${cancelMatch[3]}`;
  }

  // Format lama: CHECKOUT TRX-XXX
  const checkoutMatch = raw.match(/^CHECKOUT\s+(\S+)$/i);
  if (checkoutMatch) {
    return `Transaksi penjualan baru ${checkoutMatch[1]}`;
  }

  return raw;
}

function buildSimpleAuditRows(log: AuditLog): SimpleAuditRow[] {
  const before = log.before_data ?? {};
  const after = log.after_data ?? {};
  const hasBefore = Boolean(log.before_data && Object.keys(log.before_data).length > 0);
  const hasAfter = Boolean(log.after_data && Object.keys(log.after_data).length > 0);

  const allKeys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).filter(
    (k) => !ignoredTechnicalFields.has(k)
  );

  // Jika keduanya ada (misal Ubah Data, Ubah Stok, Retur Sebagian, Batal, Tutup Shift),
  // tampilkan hanya bagian yang benar-benar berubah agar ringkas dan mudah dibaca pemula
  if (hasBefore && hasAfter) {
    const changedRows: SimpleAuditRow[] = [];
    for (const key of allKeys) {
      const bVal = before[key];
      const aVal = after[key];
      const bText = formatHumanValue(key, bVal);
      const aText = formatHumanValue(key, aVal);
      if (bText !== aText) {
        changedRows.push({
          key,
          label: fieldLabels[key] ?? key.replace(/_/g, " "),
          beforeText: bText,
          afterText: aText,
          isChanged: true,
        });
      }
    }
    if (changedRows.length > 0) return changedRows;
  }

  // Jika hanya after_data (Data Baru) atau hanya before_data (Hapus Data)
  return allKeys.map((key) => ({
    key,
    label: fieldLabels[key] ?? key.replace(/_/g, " "),
    beforeText: hasBefore ? formatHumanValue(key, before[key]) : "—",
    afterText: hasAfter ? formatHumanValue(key, after[key]) : "—",
    isChanged: false,
  }));
}

function AuditSkeleton() {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="mt-2 h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export default function AuditPage() {
  const businessId = getBusinessId();

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [entityType, setEntityType] = useState("ALL");
  const [action, setAction] = useState("ALL");
  const [offset, setOffset] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [showRawJson, setShowRawJson] = useState<Record<number, boolean>>({});

  const appliedEntityType = useMemo(() => (entityType === "ALL" ? "" : entityType), [entityType]);
  const appliedAction = useMemo(() => (action === "ALL" ? "" : action), [action]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      if (businessId === null) {
        throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
      }
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (appliedEntityType) params.set("entity_type", appliedEntityType);
      if (appliedAction) params.set("action", appliedAction);

      const data = await fetchApi(`/businesses/${businessId}/audit/?${params.toString()}`);
      setLogs(Array.isArray(data) ? data : []);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [businessId, appliedEntityType, appliedAction, offset]);

  useEffect(() => {
    void (async () => {
      await loadLogs();
    })();
  }, [loadLogs]);

  const resetFilters = () => {
    setEntityType("ALL");
    setAction("ALL");
    setOffset(0);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Keamanan
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Audit log
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Catatan ringkas setiap perubahan stok, harga, transaksi, retur, pengeluaran, dan shift kasir.
          </p>
        </div>
        <Badge tone="slate">
          <ScrollText className="h-3 w-3" />
          {logs.length} catatan
        </Badge>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label htmlFor="audit-entity" className={labelClass}>Jenis data</label>
              <select
                id="audit-entity"
                value={entityType}
                onChange={(event) => {
                  setEntityType(event.target.value);
                  setOffset(0);
                  setExpanded(null);
                }}
                className={cn(inputClass, "sm:w-44")}
              >
                {entityTypes.map((value) => (
                  <option key={value} value={value}>
                    {entityLabels[value] ?? value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="audit-action" className={labelClass}>Aktivitas</label>
              <select
                id="audit-action"
                value={action}
                onChange={(event) => {
                  setAction(event.target.value);
                  setOffset(0);
                  setExpanded(null);
                }}
                className={cn(inputClass, "sm:w-48")}
              >
                {actions.map((value) => (
                  <option key={value} value={value}>
                    {formatActionLabel(value)}
                  </option>
                ))}
              </select>
            </div>
            <Button type="button" variant="outline" onClick={resetFilters}>
              <Filter className="h-4 w-4" />
              Reset
            </Button>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Menampilkan {PAGE_SIZE} catatan per halaman, terbaru lebih dulu.
          </p>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        {loading ? (
          <AuditSkeleton />
        ) : error ? (
          <ErrorState title="Audit log gagal dimuat" message={error} onRetry={() => void loadLogs()} />
        ) : logs.length === 0 ? (
          <EmptyState
            compact
            icon={ScrollText}
            title="Belum ada catatan"
            description="Aktivitas perubahan data akan tercatat di sini secara otomatis."
          />
        ) : (
          <div className="space-y-2.5">
            {logs.map((log) => {
              const isExpanded = expanded === log.id;
              const simpleRows = buildSimpleAuditRows(log);
              const hasDetails = simpleRows.length > 0;
              const hasBeforeAndAfter = Boolean(
                log.before_data &&
                  Object.keys(log.before_data).length > 0 &&
                  log.after_data &&
                  Object.keys(log.after_data).length > 0
              );

              return (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/30"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={actionTones[log.action] ?? "slate"}>
                        {formatActionLabel(log.action)}
                      </Badge>
                      <Badge tone="slate">
                        {entityLabels[log.entity_type] ?? log.entity_type}
                      </Badge>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {formatDateTime(log.created_at)}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {log.user_id ? `User #${log.user_id}` : "Sistem"}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {humanizeDescription(log)}
                  </p>

                  {hasDetails ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setExpanded(isExpanded ? null : log.id)}
                        aria-expanded={isExpanded}
                        className="mt-1.5 flex min-h-8 cursor-pointer items-center gap-1 py-1 text-xs font-semibold text-indigo-700 transition hover:text-indigo-600 dark:text-indigo-300 dark:hover:text-indigo-200"
                      >
                        <ChevronDown className={cn("h-3.5 w-3.5 transition", isExpanded && "rotate-180")} />
                        {isExpanded ? "Sembunyikan rincian" : "Lihat rincian perubahan"}
                      </button>

                      {isExpanded ? (
                        <div className="mt-2 rounded-xl border border-slate-200/90 bg-white p-3 dark:border-slate-700 dark:bg-slate-950/70">
                          <div className="space-y-2">
                            {simpleRows.map((row) => (
                              <div
                                key={row.key}
                                className="flex flex-col gap-1 border-b border-slate-100 pb-2 text-xs last:border-b-0 last:pb-0 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"
                              >
                                <span className="font-semibold text-slate-600 dark:text-slate-300">
                                  {row.label}
                                </span>

                                {hasBeforeAndAfter ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded-md bg-rose-50 px-2 py-0.5 font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                                      {row.beforeText}
                                    </span>
                                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                      {row.afterText}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {row.afterText !== "—" ? row.afterText : row.beforeText}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>

                          <div className="mt-2.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() =>
                                setShowRawJson((prev) => ({
                                  ...prev,
                                  [log.id]: !prev[log.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                            >
                              <Code2 className="h-3 w-3" />
                              {showRawJson[log.id] ? "Sembunyikan data teknis" : "Data teknis (JSON)"}
                            </button>

                            {showRawJson[log.id] ? (
                              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                <pre className="max-h-36 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-[10px] leading-4 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                  {log.before_data ? JSON.stringify(log.before_data, null, 2) : "—"}
                                </pre>
                                <pre className="max-h-36 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2 text-[10px] leading-4 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                  {log.after_data ? JSON.stringify(log.after_data, null, 2) : "—"}
                                </pre>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={offset === 0 || loading}
                onClick={() => {
                  setOffset((value) => Math.max(0, value - PAGE_SIZE));
                  setExpanded(null);
                }}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </Button>
              <span className="order-first w-full text-center text-[11px] text-slate-400 dark:text-slate-500 sm:order-none sm:w-auto">
                Halaman {Math.floor(offset / PAGE_SIZE) + 1}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={logs.length < PAGE_SIZE || loading}
                onClick={() => {
                  setOffset((value) => value + PAGE_SIZE);
                  setExpanded(null);
                }}
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
