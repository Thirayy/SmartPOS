"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Ban,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  History,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import type {
  SaleItemResponse,
  SaleResponse,
  SaleReturnResponse,
} from "@/types/sales";
import { downloadApiFile, fetchApi, getBusinessId } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import { isManagerRole, useSessionRole } from "@/lib/session";
import { PeriodPresetBar } from "@/components/reports/PeriodPresetBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { cn, formatRupiah } from "@/lib/utils";
import {
  PrintableTicketData,
  PrintTicketModal,
} from "@/components/pos/PrintTicketModal";
import { ReceiptCardView } from "@/components/pos/ReceiptCardView";
import { PartialReturnModal } from "@/components/sales/PartialReturnModal";
import { ReturnReceiptCard } from "@/components/sales/ReturnReceiptCard";

type FilterState = {
  startDate: string;
  endDate: string;
  paymentMethod: string;
  status: string;
};

type SelectedReceiptEntry =
  | { kind: "SALE"; saleId: number }
  | { kind: "RETURN"; saleId: number; returnId: number };

type HistoryRow =
  | {
      kind: "SALE";
      key: string;
      sortTime: number;
      sale: SaleResponse;
    }
  | {
      kind: "RETURN";
      key: string;
      sortTime: number;
      sale: SaleResponse;
      saleReturn: SaleReturnResponse;
    };

interface GroupedReceiptProduct {
  key: string;
  productName: string;
  totalQuantity: number;
  totalSubtotal: number;
  lines: SaleItemResponse[];
}

const emptyFilters: FilterState = {
  startDate: "",
  endDate: "",
  paymentMethod: "ALL",
  status: "ALL",
};

const PAGE_SIZE = 100;

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Gagal memuat histori transaksi.";

const inputClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950";

const labelClass =
  "mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500";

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

function parseSortTime(value?: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getSaleReturnInfo(sale: SaleResponse) {
  const returnedAmount = Number(sale.returned_amount || 0);
  const hasPartialReturns = returnedAmount > 0 || (sale.returns?.length ?? 0) > 0;
  const items = sale.items ?? [];
  const hasReturnableItems =
    sale.status === "COMPLETED" &&
    items.some((it) => {
      const rem =
        typeof it.remaining_quantity === "number"
          ? it.remaining_quantity
          : it.quantity - (it.returned_quantity ?? 0);
      return rem > 0;
    });
  const isFullyReturnedByPartial =
    sale.status === "COMPLETED" && hasPartialReturns && !hasReturnableItems;

  return {
    returnedAmount,
    hasPartialReturns,
    hasReturnableItems,
    isFullyReturnedByPartial,
  };
}

function groupSaleItems(items: SaleItemResponse[] | undefined): GroupedReceiptProduct[] {
  if (!items || items.length === 0) return [];
  const map = new Map<string, GroupedReceiptProduct>();
  for (const item of items) {
    const key = item.product_id ? `PROD_${item.product_id}` : `NAME_${item.product_name}`;
    const lineSub = Number(item.subtotal) || 0;
    const existing = map.get(key);
    if (existing) {
      existing.totalQuantity += item.quantity;
      existing.totalSubtotal += lineSub;
      existing.lines.push(item);
    } else {
      map.set(key, {
        key,
        productName: item.product_name,
        totalQuantity: item.quantity,
        totalSubtotal: lineSub,
        lines: [item],
      });
    }
  }
  return Array.from(map.values());
}

function SalesSkeleton() {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-44" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </div>
  );
}

export default function SalesHistoryPage() {
  const businessId = getBusinessId();
  const sessionRole = useSessionRole();
  const canCancel = isManagerRole(sessionRole);

  const [businessMeta, setBusinessMeta] = useState<{
    name: string;
    location: string | null;
    taxName: string;
  }>({
    name: "SmartPOS",
    location: null,
    taxName: "PB1",
  });

  const [salesHistory, setSalesHistory] = useState<SaleResponse[]>([]);
  const [selectedEntry, setSelectedEntry] = useState<SelectedReceiptEntry | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [offset, setOffset] = useState(0);

  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState<FilterState>(emptyFilters);
  const [filterError, setFilterError] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<SaleResponse | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const [partialReturnTarget, setPartialReturnTarget] = useState<SaleResponse | null>(null);
  const [successMessage, setSuccessMessage] = useState("");

  const [printMode, setPrintMode] = useState<"RECEIPT" | "KITCHEN" | null>(null);

  useEffect(() => {
    if (businessId === null) return;
    fetchApi(`/businesses/${businessId}`)
      .then((biz) => {
        if (!biz) return;
        setBusinessMeta({
          name: biz.name || "SmartPOS",
          location: biz.location || null,
          taxName: biz.tax_name || "PB1",
        });
      })
      .catch(() => {});
  }, [businessId]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(offset),
    });
    if (appliedFilters.startDate) params.set("start_date", appliedFilters.startDate);
    if (appliedFilters.endDate) params.set("end_date", appliedFilters.endDate);
    if (appliedFilters.paymentMethod !== "ALL") params.set("payment_method", appliedFilters.paymentMethod);
    if (appliedFilters.status !== "ALL" && appliedFilters.status !== "RETURNED") {
      params.set("status", appliedFilters.status);
    }
    return params.toString();
  }, [appliedFilters, offset]);

  const fetchSalesHistory = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError("");

    try {
      if (businessId === null) {
        throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
      }

      const data = (await fetchApi(
        `/businesses/${businessId}/sales/?${queryString}`
      )) as SaleResponse[];
      const list = Array.isArray(data) ? data : [];
      setSalesHistory(list);

      const requestedTx =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("tx")
          : null;

      setSelectedEntry((current) => {
        if (current) {
          const matchedSale = list.find((s) => s.id === current.saleId);
          if (matchedSale) {
            if (current.kind === "RETURN") {
              const matchedRet = matchedSale.returns?.find(
                (r) => r.id === current.returnId
              );
              if (matchedRet) return current;
            }
            return { kind: "SALE", saleId: matchedSale.id };
          }
        }
        if (requestedTx) {
          const matchedByTx = list.find(
            (sale) => sale.transaction_number === requestedTx
          );
          if (matchedByTx) return { kind: "SALE", saleId: matchedByTx.id };
        }
        return list[0] ? { kind: "SALE", saleId: list[0].id } : null;
      });
    } catch (error) {
      setHistoryError(getErrorMessage(error));
      setSalesHistory([]);
      setSelectedEntry(null);
    } finally {
      setLoadingHistory(false);
    }
  }, [businessId, queryString]);

  useEffect(() => {
    void (async () => {
      await fetchSalesHistory();
    })();
  }, [fetchSalesHistory]);

  // Gabungkan transaksi normal + setiap catatan retur menjadi baris histori terpisah yang terurut kronologis
  const historyRows = useMemo<HistoryRow[]>(() => {
    const rows: HistoryRow[] = [];

    for (const sale of salesHistory) {
      const returnsList = sale.returns ?? [];
      const hasReturns = returnsList.length > 0 || Number(sale.returned_amount || 0) > 0;

      if (appliedFilters.status === "RETURNED") {
        // Hanya tampilkan entri retur & transaksi yang diretur
        for (const ret of returnsList) {
          rows.push({
            kind: "RETURN",
            key: `RET-${ret.id}`,
            sortTime: parseSortTime(ret.created_at) || parseSortTime(sale.created_at) + 1,
            sale,
            saleReturn: ret,
          });
        }
        if (hasReturns) {
          rows.push({
            kind: "SALE",
            key: `SALE-${sale.id}`,
            sortTime: parseSortTime(sale.created_at),
            sale,
          });
        }
        continue;
      }

      for (const ret of returnsList) {
        rows.push({
          kind: "RETURN",
          key: `RET-${ret.id}`,
          sortTime: parseSortTime(ret.created_at) || parseSortTime(sale.created_at) + 1,
          sale,
          saleReturn: ret,
        });
      }

      rows.push({
        kind: "SALE",
        key: `SALE-${sale.id}`,
        sortTime: parseSortTime(sale.created_at),
        sale,
      });
    }

    rows.sort((a, b) => b.sortTime - a.sortTime);
    return rows;
  }, [salesHistory, appliedFilters.status]);

  const selectedSale = useMemo(() => {
    if (!selectedEntry) return null;
    return salesHistory.find((s) => s.id === selectedEntry.saleId) ?? null;
  }, [salesHistory, selectedEntry]);

  const selectedReturn = useMemo(() => {
    if (!selectedEntry || selectedEntry.kind !== "RETURN" || !selectedSale) {
      return null;
    }
    return (
      selectedSale.returns?.find((r) => r.id === selectedEntry.returnId) ?? null
    );
  }, [selectedEntry, selectedSale]);

  const groupedReceiptItems = useMemo(
    () => groupSaleItems(selectedSale?.items),
    [selectedSale]
  );

  const printableSelectedSale: PrintableTicketData | null = useMemo(() => {
    if (!selectedSale) return null;
    const computedSubtotal =
      selectedSale.subtotal !== undefined && selectedSale.subtotal !== null
        ? Number(selectedSale.subtotal)
        : Number(selectedSale.total_amount) +
          Number(selectedSale.discount || 0) -
          Number(selectedSale.tax_amount || 0);
    const rate = Number(selectedSale.tax_rate_snapshot || 0);

    return {
      businessName: businessMeta.name,
      businessLocation: businessMeta.location,
      transactionNumber: selectedSale.transaction_number,
      createdAt: selectedSale.created_at,
      orderType: selectedSale.order_type || "DINE_IN",
      tableNumber: selectedSale.table_number,
      cashierName:
        selectedSale.cashier_name || `User #${selectedSale.cashier_user_id}`,
      paymentMethod: selectedSale.payment_method,
      status: selectedSale.status,
      cancelReason: selectedSale.cancel_reason,
      cancelledAt: selectedSale.cancelled_at,
      items: groupedReceiptItems.map((g) => ({
        name: g.productName,
        totalQuantity: g.totalQuantity,
        totalSubtotal: g.totalSubtotal,
        variantLines: g.lines.some(
          (l) => l.selected_options && l.selected_options.length > 0
        )
          ? g.lines.map((l) => ({
              label:
                l.selected_options && l.selected_options.length > 0
                  ? l.selected_options
                      .map((opt) =>
                        Number(opt.price_delta_snapshot) > 0
                          ? `${opt.option_name_snapshot} (+${formatRupiah(opt.price_delta_snapshot)})`
                          : opt.option_name_snapshot
                      )
                      .join(" + ")
                  : "Original",
              quantity: l.quantity,
            }))
          : [],
        notes: Array.from(
          new Set(
            g.lines
              .map((l) => l.note)
              .filter((n): n is string => Boolean(n && n.trim()))
          )
        ),
      })),
      subtotal: computedSubtotal,
      discount: Number(selectedSale.discount || 0),
      taxLabel: rate > 0 ? `${businessMeta.taxName} (${rate}%)` : businessMeta.taxName,
      taxAmount: Number(selectedSale.tax_amount || 0),
      totalAmount: Number(selectedSale.total_amount || 0),
      amountReceived: Number(selectedSale.amount_received || 0),
      changeAmount: Number(selectedSale.change_amount || 0),
    };
  }, [selectedSale, groupedReceiptItems, businessMeta]);

  const applyPresetRange = (startDate: string, endDate: string) => {
    const nextFilters = { ...filters, startDate, endDate };
    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setFilterError("");
    setOffset(0);
    setSuccessMessage("");
  };

  const handleExportSalesCsv = async () => {
    if (businessId === null) return;
    setExportingCsv(true);
    setFilterError("");
    try {
      const params = new URLSearchParams();
      if (appliedFilters.startDate) params.set("start_date", appliedFilters.startDate);
      if (appliedFilters.endDate) params.set("end_date", appliedFilters.endDate);
      if (appliedFilters.paymentMethod !== "ALL") {
        params.set("payment_method", appliedFilters.paymentMethod);
      }
      if (appliedFilters.status !== "ALL" && appliedFilters.status !== "RETURNED") {
        params.set("status", appliedFilters.status);
      }
      const query = params.toString();
      await downloadApiFile(
        `/businesses/${businessId}/reports/export/sales.csv${query ? `?${query}` : ""}`,
        "laporan-penjualan.csv"
      );
    } catch (err) {
      setFilterError(getErrorMessage(err));
    } finally {
      setExportingCsv(false);
    }
  };

  const applyFilters = () => {
    if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
      setFilterError("Tanggal mulai tidak boleh setelah tanggal akhir.");
      return;
    }
    setFilterError("");
    setOffset(0);
    setSuccessMessage("");
    setAppliedFilters({ ...filters });
  };

  const resetFilters = () => {
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setFilterError("");
    setOffset(0);
    setSuccessMessage("");
  };

  const openCancelModal = (sale: SaleResponse) => {
    setCancelTarget(sale);
    setCancelReason("");
    setCancelError("");
    setSuccessMessage("");
  };

  const handleCancel = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!cancelTarget) return;

    if (cancelReason.trim().length < 3) {
      setCancelError("Alasan minimal 3 karakter.");
      return;
    }

    setCancelling(true);
    setCancelError("");

    try {
      if (businessId === null) {
        throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
      }
      await fetchApi(`/businesses/${businessId}/sales/${cancelTarget.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      setSuccessMessage(
        `Transaksi ${cancelTarget.transaction_number} dibatalkan dan stok dikembalikan.`
      );
      setCancelTarget(null);
      await fetchSalesHistory();
    } catch (cancelFailure) {
      setCancelError(getErrorMessage(cancelFailure));
    } finally {
      setCancelling(false);
    }
  };

  const selectedReturnInfo = useMemo(
    () => (selectedSale ? getSaleReturnInfo(selectedSale) : null),
    [selectedSale]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Penjualan
          </div>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Histori transaksi
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pantau transaksi, cetak struk & tiket dapur, serta proses retur sebagian atau pembatalan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCancel ? (
            <Button
              variant="outline"
              loading={exportingCsv}
              onClick={() => void handleExportSalesCsv()}
            >
              <Download className="h-4 w-4" />
              Ekspor CSV
            </Button>
          ) : null}
          <Button
            variant="outline"
            onClick={() => void fetchSalesHistory()}
            disabled={loadingHistory}
          >
            <RefreshCw className={cn("h-4 w-4", loadingHistory && "animate-spin")} />
            Muat ulang
          </Button>
        </div>
      </div>

      {successMessage ? (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <RotateCcw className="mt-0.5 h-4 w-4 shrink-0" />
          {successMessage}
        </div>
      ) : null}

      <Card className="space-y-3 p-4 sm:p-5">
        <PeriodPresetBar
          activeStartDate={appliedFilters.startDate}
          activeEndDate={appliedFilters.endDate}
          onSelectRange={applyPresetRange}
        />
        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 dark:border-slate-800 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="sales-start" className={labelClass}>Dari tanggal</label>
              <input
                id="sales-start"
                type="date"
                value={filters.startDate}
                onChange={(event) => {
                  setFilters((previous) => ({ ...previous, startDate: event.target.value }));
                  setFilterError("");
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="sales-end" className={labelClass}>Sampai tanggal</label>
              <input
                id="sales-end"
                type="date"
                value={filters.endDate}
                onChange={(event) => {
                  setFilters((previous) => ({ ...previous, endDate: event.target.value }));
                  setFilterError("");
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="sales-payment" className={labelClass}>Metode</label>
              <select
                id="sales-payment"
                value={filters.paymentMethod}
                onChange={(event) => setFilters((previous) => ({ ...previous, paymentMethod: event.target.value }))}
                className={inputClass}
              >
                <option value="ALL">Semua metode</option>
                <option value="CASH">Tunai</option>
                <option value="TRANSFER">Transfer</option>
                <option value="QRIS">QRIS</option>
              </select>
            </div>
            <div>
              <label htmlFor="sales-status" className={labelClass}>Status</label>
              <select
                id="sales-status"
                value={filters.status}
                onChange={(event) => setFilters((previous) => ({ ...previous, status: event.target.value }))}
                className={inputClass}
              >
                <option value="ALL">Semua status</option>
                <option value="COMPLETED">Selesai</option>
                <option value="RETURNED">Retur</option>
                <option value="CANCELLED">Dibatalkan</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={applyFilters}>
              <Filter className="h-4 w-4" />
              Terapkan
            </Button>
            <Button variant="outline" onClick={resetFilters}>
              Reset
            </Button>
          </div>
        </div>
        {filterError ? (
          <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{filterError}</p>
        ) : null}
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="min-w-0 overflow-hidden">
          <div className="border-b border-slate-100 p-4 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Daftar transaksi & retur</h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {loadingHistory
                ? "Memuat transaksi..."
                : `${historyRows.length} catatan ditampilkan${offset > 0 ? ` · mulai data ke-${offset + 1}` : ""}`}
            </p>
          </div>

          {loadingHistory ? (
            <div className="p-4">
              <SalesSkeleton />
            </div>
          ) : historyError ? (
            <div className="p-4">
              <ErrorState title="Histori gagal dimuat" message={historyError} onRetry={() => void fetchSalesHistory()} />
            </div>
          ) : historyRows.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                icon={Search}
                title="Belum ada transaksi"
                description="Transaksi dan catatan retur yang sesuai filter akan muncul di sini."
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-500">
                      <th className="px-4 py-3 font-semibold">No. transaksi / retur</th>
                      <th className="hidden px-4 py-3 font-semibold sm:table-cell">Waktu</th>
                      <th className="hidden px-4 py-3 font-semibold lg:table-cell">Kasir / Admin</th>
                      <th className="px-4 py-3 font-semibold">Metode</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {historyRows.map((row) => {
                      if (row.kind === "RETURN") {
                        const { sale, saleReturn } = row;
                        const isSelected =
                          selectedEntry?.kind === "RETURN" &&
                          selectedEntry.returnId === saleReturn.id;
                        const itemsPreview =
                          saleReturn.items && saleReturn.items.length > 0
                            ? saleReturn.items
                                .map((it) => `${it.product_name} ×${it.quantity}`)
                                .join(", ")
                            : "";

                        return (
                          <tr
                            key={row.key}
                            onClick={() =>
                              setSelectedEntry({
                                kind: "RETURN",
                                saleId: sale.id,
                                returnId: saleReturn.id,
                              })
                            }
                            className={cn(
                              "cursor-pointer bg-amber-50/35 transition hover:bg-amber-50/80 dark:bg-amber-500/5 dark:hover:bg-amber-500/10",
                              isSelected && "bg-amber-100/70 dark:bg-amber-500/15"
                            )}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <RotateCcw className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <p className="font-mono text-xs font-bold text-amber-800 dark:text-amber-300">
                                  {saleReturn.return_number}
                                </p>
                              </div>
                              <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                Retur dari{" "}
                                <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                                  {sale.transaction_number}
                                </span>
                              </p>
                              {itemsPreview ? (
                                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                                  {itemsPreview}
                                </p>
                              ) : null}
                              <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 sm:hidden">
                                {formatDateTime(saleReturn.created_at)}
                              </p>
                            </td>
                            <td className="hidden px-4 py-3 text-xs text-slate-500 dark:text-slate-400 sm:table-cell">
                              {formatDateTime(saleReturn.created_at)}
                            </td>
                            <td className="hidden px-4 py-3 text-xs text-slate-600 dark:text-slate-300 lg:table-cell">
                              {saleReturn.created_by_name || `User #${saleReturn.created_by_user_id}`}
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone="slate">
                                {paymentLabels[sale.payment_method] ?? sale.payment_method}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone="amber">Retur Sebagian</Badge>
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-rose-600 dark:text-rose-400">
                              -{formatRupiah(saleReturn.refund_amount)}
                            </td>
                          </tr>
                        );
                      }

                      const { sale } = row;
                      const selected =
                        selectedEntry?.kind === "SALE" &&
                        selectedEntry.saleId === sale.id;
                      const cancelled = sale.status === "CANCELLED";
                      const retInfo = getSaleReturnInfo(sale);
                      const netTotal = Math.max(
                        0,
                        Number(sale.total_amount || 0) - retInfo.returnedAmount
                      );

                      return (
                        <tr
                          key={row.key}
                          onClick={() =>
                            setSelectedEntry({ kind: "SALE", saleId: sale.id })
                          }
                          className={cn(
                            "cursor-pointer transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30",
                            selected && "bg-indigo-50/50 dark:bg-indigo-500/5"
                          )}
                        >
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300">
                              {sale.transaction_number}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {orderTypeLabels[sale.order_type ?? "DINE_IN"] ?? sale.order_type}
                              {sale.table_number ? ` · Meja ${sale.table_number}` : ""}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 sm:hidden">
                              {formatDateTime(sale.created_at)}
                            </p>
                          </td>
                          <td className="hidden px-4 py-3 text-xs text-slate-500 dark:text-slate-400 sm:table-cell">
                            {formatDateTime(sale.created_at)}
                          </td>
                          <td className="hidden px-4 py-3 text-xs text-slate-600 dark:text-slate-300 lg:table-cell">
                            {sale.cashier_name || `User #${sale.cashier_user_id}`}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone="slate">{paymentLabels[sale.payment_method] ?? sale.payment_method}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            {cancelled ? (
                              <Badge tone="rose">Dibatalkan</Badge>
                            ) : retInfo.isFullyReturnedByPartial ? (
                              <Badge tone="amber">Diretur Penuh</Badge>
                            ) : retInfo.hasPartialReturns ? (
                              <Badge tone="amber">Ada Retur</Badge>
                            ) : (
                              <Badge tone="emerald">Selesai</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={cn(
                                "font-bold",
                                cancelled
                                  ? "text-slate-400 line-through dark:text-slate-500"
                                  : "text-slate-900 dark:text-white"
                              )}
                            >
                              {formatRupiah(retInfo.hasPartialReturns ? netTotal : sale.total_amount)}
                            </span>
                            {!cancelled && retInfo.hasPartialReturns ? (
                              <p className="mt-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                Awal {formatRupiah(sale.total_amount)}
                              </p>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Sebelumnya
                </Button>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Halaman {Math.floor(offset / PAGE_SIZE) + 1}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={salesHistory.length < PAGE_SIZE}
                  onClick={() => setOffset((value) => value + PAGE_SIZE)}
                >
                  Berikutnya
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </>
          )}
        </Card>

        <Card className="min-w-0 lg:sticky lg:top-24">
          <div className="border-b border-slate-100 p-4 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {selectedReturn ? "Struk retur barang" : "Detail struk"}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {selectedReturn
                ? `Catatan pengembalian item dari ${selectedSale?.transaction_number ?? ""}`
                : "Pilih transaksi atau retur untuk melihat rincian struk."}
            </p>
          </div>

          {selectedSale && selectedReturn ? (
            <div className="p-4">
              <ReturnReceiptCard
                businessName={businessMeta.name}
                businessLocation={businessMeta.location}
                taxName={businessMeta.taxName}
                parentSale={selectedSale}
                saleReturn={selectedReturn}
                onSelectParentSale={() =>
                  setSelectedEntry({ kind: "SALE", saleId: selectedSale.id })
                }
              />
            </div>
          ) : selectedSale && printableSelectedSale && selectedReturnInfo ? (
            <div className="space-y-4 p-4">
              <ReceiptCardView
                data={printableSelectedSale}
                onPrintReceipt={() => setPrintMode("RECEIPT")}
                onPrintKitchen={() => setPrintMode("KITCHEN")}
                topBanner={
                  selectedSale.returns && selectedSale.returns.length > 0 ? (
                    <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                          Transaksi memiliki retur ({selectedSale.returns.length})
                        </p>
                        <p className="truncate font-mono text-[11px] font-bold">
                          {selectedSale.returns.map((r) => r.return_number).join(", ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedEntry({
                            kind: "RETURN",
                            saleId: selectedSale.id,
                            returnId: selectedSale.returns![0].id,
                          })
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
                      >
                        Struk retur
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null
                }
                footerExtra={
                  canCancel && selectedSale.status === "COMPLETED" ? (
                    <div
                      className={cn(
                        "mt-2 grid gap-2",
                        !selectedReturnInfo.hasPartialReturns && selectedReturnInfo.hasReturnableItems
                          ? "grid-cols-2"
                          : "grid-cols-1"
                      )}
                    >
                      {selectedReturnInfo.hasReturnableItems ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSuccessMessage("");
                            setPartialReturnTarget(selectedSale);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retur sebagian
                        </Button>
                      ) : null}
                      {!selectedReturnInfo.hasPartialReturns ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => openCancelModal(selectedSale)}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Batalkan
                        </Button>
                      ) : null}
                    </div>
                  ) : null
                }
              />

              {selectedSale.returns && selectedSale.returns.length > 0 ? (
                <div className="space-y-2 rounded-2xl border border-amber-200/90 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Catatan retur ({selectedSale.returns.length})
                    </span>
                    <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      -{formatRupiah(selectedReturnInfo.returnedAmount)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {selectedSale.returns.map((ret) => (
                      <button
                        key={ret.id}
                        type="button"
                        onClick={() =>
                          setSelectedEntry({
                            kind: "RETURN",
                            saleId: selectedSale.id,
                            returnId: ret.id,
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white/90 px-3 py-2 text-left text-xs transition hover:bg-amber-50 dark:border-amber-500/20 dark:bg-slate-900/70 dark:hover:bg-slate-800"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            {ret.return_number}
                          </p>
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {ret.items?.map((i) => `${i.product_name} ×${i.quantity}`).join(", ")}
                          </p>
                        </div>
                        <span className="shrink-0 font-bold text-rose-600 dark:text-rose-400">
                          -{formatRupiah(ret.refund_amount)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="p-4">
              <EmptyState
                compact
                icon={History}
                title="Belum ada transaksi dipilih"
                description="Klik salah satu baris transaksi atau retur untuk melihat rincian struk."
              />
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={cancelTarget !== null}
        onClose={() => !cancelling && setCancelTarget(null)}
        title="Batalkan transaksi"
        description={
          cancelTarget
            ? `${cancelTarget.transaction_number} · ${formatRupiah(cancelTarget.total_amount)}. Stok seluruh produk akan dikembalikan otomatis.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              Batal
            </Button>
            <Button
              type="submit"
              form="cancel-sale-form"
              variant="danger"
              loading={cancelling}
            >
              Batalkan transaksi
            </Button>
          </>
        }
        closeOnBackdrop={!cancelling}
      >
        <form id="cancel-sale-form" onSubmit={handleCancel} className="space-y-4">
          {cancelError ? <ErrorState compact title="Transaksi belum diproses" message={cancelError} /> : null}
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <CalendarDays className="mb-1 h-3.5 w-3.5" />
            Pembatalan menandai transaksi sebagai dibatalkan secara penuh serta mengembalikan seluruh stok produk dan tercatat di audit log.
          </div>
          <div>
            <label htmlFor="cancel-reason" className={labelClass}>Alasan</label>
            <textarea
              id="cancel-reason"
              rows={3}
              required
              minLength={3}
              autoFocus
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Contoh: salah input / pelanggan membatalkan seluruh pesanan"
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950"
            />
          </div>
        </form>
      </Modal>

      {businessId !== null && partialReturnTarget !== null ? (
        <PartialReturnModal
          key={`partial-return-${partialReturnTarget.id}`}
          businessId={businessId}
          sale={partialReturnTarget}
          taxName={businessMeta.taxName}
          onClose={() => setPartialReturnTarget(null)}
          onSuccess={(updatedSale) => {
            setPartialReturnTarget(null);
            const newestReturn =
              updatedSale.returns && updatedSale.returns.length > 0
                ? updatedSale.returns[updatedSale.returns.length - 1]
                : null;
            if (newestReturn) {
              setSelectedEntry({
                kind: "RETURN",
                saleId: updatedSale.id,
                returnId: newestReturn.id,
              });
            } else {
              setSelectedEntry({ kind: "SALE", saleId: updatedSale.id });
            }
            setSuccessMessage(
              `Retur sebagian ${newestReturn ? `(${newestReturn.return_number}) ` : ""}dari ${updatedSale.transaction_number} berhasil dicatat dan stok produk telah dikembalikan.`
            );
            void fetchSalesHistory();
          }}
        />
      ) : null}

      {printMode && printableSelectedSale && (
        <PrintTicketModal
          data={printableSelectedSale}
          initialMode={printMode}
          onClose={() => setPrintMode(null)}
        />
      )}
    </div>
  );
}
