"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  Trash2,
  ShoppingCart,
  Banknote,
  CreditCard,
  CheckCircle2,
  X,
  UtensilsCrossed,
  ShoppingBag,
  Bike,
  Pencil,
} from "lucide-react";
import { fetchApi, getBusinessId } from "@/lib/api";
import {
  PosOptionGroup,
  PosOptionPickerModal,
  SelectedBatchItem,
} from "@/components/pos/PosOptionPickerModal";

interface Product {
  id: number;
  name: string;
  sku?: string;
  selling_price: number;
  stock: number;
}

interface BusinessTaxConfig {
  tax_enabled: boolean;
  tax_name: string;
  tax_rate: number | string;
}

interface SelectedOptionSummary {
  id: number;
  groupName: string;
  name: string;
  priceDelta: number;
}

interface CartItem {
  cartKey: string;
  matchSignature: string;
  productId: number;
  name: string;
  sku?: string;
  basePrice: number;
  unitPrice: number;
  stock: number;
  quantity: number;
  selectedOptions: SelectedOptionSummary[];
  note: string;
}

interface GroupedCartProduct {
  productId: number;
  name: string;
  sku?: string;
  stock: number;
  totalQuantity: number;
  totalSubtotal: number;
  lines: CartItem[];
}

interface LastReceiptSummary {
  transactionNumber: string;
  orderBadge: string;
  groupedItems: GroupedCartProduct[];
  subtotal: number;
  taxLabel: string;
  taxAmount: number;
  totalAmount: number;
  amountReceived: number;
  changeAmount: number;
}

type OrderType = "DINE_IN" | "TAKEAWAY" | "DELIVERY";

const ORDER_TYPE_OPTIONS: {
  value: OrderType;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: "DINE_IN", label: "Dine-in", Icon: UtensilsCrossed },
  { value: "TAKEAWAY", label: "Takeaway", Icon: ShoppingBag },
  { value: "DELIVERY", label: "Delivery", Icon: Bike },
];

function buildMatchSignature(productId: number, optionIds: number[], note: string): string {
  const sortedIds = [...optionIds].sort((a, b) => a - b).join(",");
  return `${productId}|${sortedIds}|${note.trim()}`;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function calculateTaxHalfUp(taxableAmount: number, taxRatePercent: number): number {
  if (taxableAmount <= 0 || taxRatePercent <= 0) return 0;
  return Math.round(taxableAmount * taxRatePercent + 1e-9) / 100;
}

function getCashPresets(total: number): number[] {
  const cleanTotal = Math.ceil(Math.max(0, total));
  if (cleanTotal <= 0) return [];

  const tier1 = Math.floor(cleanTotal / 5000) * 5000 + 5000;
  const next10k = Math.floor(cleanTotal / 10000) * 10000 + 10000;
  const next20k = Math.floor(cleanTotal / 20000) * 20000 + 20000;
  const tier2 = next10k > tier1 ? next10k : next20k > tier1 ? next20k : tier1 + 10000;

  const next50k = Math.floor(cleanTotal / 50000) * 50000 + 50000;
  const next100k = Math.floor(cleanTotal / 100000) * 100000 + 100000;
  const tier3 =
    next50k > tier2
      ? next50k
      : next100k > tier2
      ? next100k
      : Math.ceil((tier2 + 1) / 50000) * 50000;

  return Array.from(new Set([cleanTotal, tier1, tier2, tier3])).filter(
    (v, idx) => idx === 0 || v > cleanTotal
  );
}

function formatPresetLabel(amount: number, isExact: boolean): string {
  if (isExact) return "Uang Pas";
  if (amount % 1000 === 0) {
    return `${(amount / 1000).toLocaleString("id-ID")}rb`;
  }
  return `Rp${amount.toLocaleString("id-ID")}`;
}

function groupCartLines(lines: CartItem[]): GroupedCartProduct[] {
  const map = new Map<number, GroupedCartProduct>();
  for (const line of lines) {
    const lineSubtotal = line.unitPrice * line.quantity;
    const existing = map.get(line.productId);
    if (existing) {
      existing.totalQuantity += line.quantity;
      existing.totalSubtotal += lineSubtotal;
      existing.lines.push(line);
    } else {
      map.set(line.productId, {
        productId: line.productId,
        name: line.name,
        sku: line.sku,
        stock: line.stock,
        totalQuantity: line.quantity,
        totalSubtotal: lineSubtotal,
        lines: [line],
      });
    }
  }
  return Array.from(map.values());
}

export default function PosPage() {
  const businessId = getBusinessId();
  const [products, setProducts] = useState<Product[]>([]);
  const [taxConfig, setTaxConfig] = useState<BusinessTaxConfig>({
    tax_enabled: false,
    tax_name: "PB1",
    tax_rate: 10,
  });
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>("DINE_IN");
  const [tableNumber, setTableNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [amountReceived, setAmountReceived] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<LastReceiptSummary | null>(null);

  const [optionsCache, setOptionsCache] = useState<Record<number, PosOptionGroup[]>>({});
  const [loadingOptionProductId, setLoadingOptionProductId] = useState<number | null>(null);
  const [pickerState, setPickerState] = useState<{
    product: Product;
    groups: PosOptionGroup[];
    isEditing?: boolean;
    initialTargetQty?: number;
    initialQtyByOptionId?: Record<number, number>;
    initialOriginalQty?: number;
    initialNote?: string;
  } | null>(null);

  useEffect(() => {
    if (!businessId) return;

    fetchApi(`/businesses/${businessId}/products/`)
      .then((data) => setProducts(data || []))
      .catch(console.error);

    fetchApi(`/businesses/${businessId}`)
      .then((biz) => {
        if (!biz) return;
        setTaxConfig({
          tax_enabled: Boolean(biz.tax_enabled),
          tax_name: biz.tax_name || "PB1",
          tax_rate: Number(biz.tax_rate) || 0,
        });
      })
      .catch(console.error);
  }, [businessId]);

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(search.toLowerCase()))
  );

  const groupedCart = useMemo(() => groupCartLines(cart), [cart]);

  const getProductQtyInCart = (productId: number) =>
    cart
      .filter((item) => item.productId === productId)
      .reduce((sum, item) => sum + item.quantity, 0);

  const commitCartBatches = (
    product: Product,
    batches: SelectedBatchItem[],
    replaceExistingProduct = false
  ) => {
    if (batches.length === 0) return;

    setCart((prev) => {
      let nextCart = replaceExistingProduct
        ? prev.filter((item) => item.productId !== product.id)
        : [...prev];
      const basePrice = Number(product.selling_price) || 0;

      for (const batch of batches) {
        if (batch.quantity <= 0) continue;
        const alreadyInCart = nextCart
          .filter((item) => item.productId === product.id)
          .reduce((sum, item) => sum + item.quantity, 0);
        const remainingStock = product.stock - alreadyInCart;
        if (remainingStock <= 0) break;

        const addQty = Math.min(batch.quantity, remainingStock);
        const optionIds = batch.selectedOptions.map((o) => o.id);
        const cleanedNote = batch.note.trim();
        const signature = buildMatchSignature(product.id, optionIds, cleanedNote);
        const optionsDelta = batch.selectedOptions.reduce((sum, o) => sum + o.priceDelta, 0);
        const unitPrice = basePrice + optionsDelta;

        const existingIdx = nextCart.findIndex((item) => item.matchSignature === signature);
        if (existingIdx >= 0) {
          nextCart = nextCart.map((item, idx) =>
            idx === existingIdx ? { ...item, quantity: item.quantity + addQty } : item
          );
        } else {
          const uniqueKey = `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          nextCart.push({
            cartKey: uniqueKey,
            matchSignature: signature,
            productId: product.id,
            name: product.name,
            sku: product.sku,
            basePrice,
            unitPrice,
            stock: product.stock,
            quantity: addQty,
            selectedOptions: batch.selectedOptions,
            note: cleanedNote,
          });
        }
      }

      return nextCart;
    });
  };

  const fetchOrGetOptions = async (productId: number): Promise<PosOptionGroup[]> => {
    if (optionsCache[productId]) {
      return optionsCache[productId];
    }
    const groups: PosOptionGroup[] =
      (await fetchApi(`/businesses/${businessId}/products/${productId}/options/`)) || [];
    setOptionsCache((prev) => ({ ...prev, [productId]: groups }));
    return groups;
  };

  const handleProductClick = async (product: Product) => {
    if (!businessId || product.stock <= 0) return;
    const remainingStock = product.stock - getProductQtyInCart(product.id);
    if (remainingStock <= 0) return;

    setLoadingOptionProductId(product.id);
    try {
      const groups = await fetchOrGetOptions(product.id);
      const hasAnyOption = groups.some((g) => (g.items || []).length > 0);
      if (hasAnyOption) {
        setPickerState({ product, groups, isEditing: false });
      } else {
        commitCartBatches(product, [{ quantity: 1, selectedOptions: [], note: "" }]);
      }
    } catch (err: unknown) {
      alert(
        err instanceof Error
          ? `Gagal memuat varian produk: ${err.message}`
          : "Gagal memuat varian produk."
      );
    } finally {
      setLoadingOptionProductId(null);
    }
  };

  const handleEditProductGroup = async (group: GroupedCartProduct) => {
    if (!businessId) return;
    const firstLine = group.lines[0];
    const prod = products.find((p) => p.id === group.productId) || {
      id: group.productId,
      name: group.name,
      sku: group.sku,
      selling_price: firstLine?.basePrice ?? 0,
      stock: group.stock,
    };

    setLoadingOptionProductId(group.productId);
    try {
      const groups = await fetchOrGetOptions(group.productId);
      const qtyByOptionId: Record<number, number> = {};
      let originalCount = 0;
      let existingNote = "";

      for (const line of group.lines) {
        if (!existingNote && line.note) existingNote = line.note;
        if (line.selectedOptions.length === 0) {
          originalCount += line.quantity;
        } else {
          const primaryOpt = line.selectedOptions[line.selectedOptions.length - 1];
          qtyByOptionId[primaryOpt.id] = (qtyByOptionId[primaryOpt.id] || 0) + line.quantity;
        }
      }

      setPickerState({
        product: prod,
        groups,
        isEditing: true,
        initialTargetQty: group.totalQuantity,
        initialQtyByOptionId: qtyByOptionId,
        initialOriginalQty: originalCount,
        initialNote: existingNote,
      });
    } catch (err: unknown) {
      alert(
        err instanceof Error
          ? `Gagal membuka editor pesanan: ${err.message}`
          : "Gagal membuka editor pesanan."
      );
    } finally {
      setLoadingOptionProductId(null);
    }
  };

  const removeProductGroup = (productId: number) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const subtotalAmount = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const taxRateNum = Number(taxConfig.tax_rate) || 0;
  const taxAmount = taxConfig.tax_enabled
    ? calculateTaxHalfUp(subtotalAmount, taxRateNum)
    : 0;
  const grandTotal = subtotalAmount + taxAmount;
  const cashPresets = getCashPresets(grandTotal);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const receivedNum = Number(amountReceived) || 0;
  const changeAmount = paymentMethod === "CASH" ? Math.max(0, receivedNum - grandTotal) : 0;

  const handleCheckout = async () => {
    if (!businessId || cart.length === 0) return;
    if (paymentMethod === "CASH" && receivedNum < grandTotal) {
      alert("Nominal uang diterima kurang dari total tagihan.");
      return;
    }

    setLoading(true);
    try {
      const cleanedTable = tableNumber.trim();
      const snapshotGrouped = groupCartLines(cart);
      const snapshotSubtotal = subtotalAmount;
      const snapshotTax = taxAmount;
      const snapshotGrand = grandTotal;
      const snapshotPaid = paymentMethod === "CASH" ? receivedNum : grandTotal;
      const snapshotChange = paymentMethod === "CASH" ? Math.max(0, receivedNum - grandTotal) : 0;

      const payload = {
        idempotency_key: generateIdempotencyKey(),
        order_type: orderType,
        table_number: cleanedTable || null,
        payment_method: paymentMethod,
        amount_received: snapshotPaid,
        discount: 0,
        items: cart.map((item) => ({
          product_id: item.productId,
          quantity: item.quantity,
          option_item_ids: item.selectedOptions.map((o) => o.id),
          note: item.note.trim() || null,
        })),
      };

      const res = await fetchApi(`/businesses/${businessId}/sales/checkout`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const orderBadge =
        res.order_type === "DINE_IN"
          ? res.table_number
            ? `Dine-in · Meja ${res.table_number}`
            : "Dine-in"
          : res.order_type === "TAKEAWAY"
          ? "Takeaway"
          : "Delivery";

      setLastReceipt({
        transactionNumber: res.transaction_number || "Transaksi Berhasil",
        orderBadge,
        groupedItems: snapshotGrouped,
        subtotal: snapshotSubtotal,
        taxLabel: `${taxConfig.tax_name} (${taxRateNum}%)`,
        taxAmount: snapshotTax,
        totalAmount: snapshotGrand,
        amountReceived: snapshotPaid,
        changeAmount: snapshotChange,
      });

      setCart([]);
      setTableNumber("");
      setAmountReceived("");
      setMobileCartOpen(false);

      const updated = await fetchApi(`/businesses/${businessId}/products/`);
      setProducts(updated || []);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Gagal memproses transaksi.");
    } finally {
      setLoading(false);
    }
  };

  const CartPanelContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between border-b border-[#1C2522]/10 pb-3">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4 text-[#28665A]" />
            <h2 className="text-sm font-bold text-[#1C2522]">Keranjang Belanja</h2>
          </div>
          <span className="rounded-lg bg-[#28665A]/10 px-2 py-0.5 text-xs font-bold text-[#28665A]">
            {totalItems} item
          </span>
        </div>

        {/* Tipe Order & Nomor Meja */}
        <div className="mt-3 space-y-2 border-b border-[#1C2522]/10 pb-3">
          <div className="grid grid-cols-3 gap-1.5">
            {ORDER_TYPE_OPTIONS.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setOrderType(value)}
                className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-bold transition ${
                  orderType === value
                    ? "bg-[#28665A] text-white shadow-2xs"
                    : "border border-[#1C2522]/10 bg-white/70 text-[#5C6B66] hover:bg-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
          <input
            type="text"
            maxLength={32}
            value={tableNumber}
            onChange={(e) => setTableNumber(e.target.value)}
            placeholder={
              orderType === "DINE_IN"
                ? "Nomor meja (opsional, misal: A-04)"
                : "No. antrean / nama pemesan (opsional)"
            }
            className="w-full rounded-xl border border-[#1C2522]/10 bg-white/90 px-3 py-1.5 text-xs text-[#1C2522] placeholder-[#5C6B66] focus:border-[#28665A] focus:outline-none"
          />
        </div>

        {/* Grouped Cart List per Produk */}
        <div className="my-3 max-h-[34vh] space-y-2.5 overflow-y-auto pr-1 lg:max-h-[38vh]">
          {groupedCart.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5C6B66]">
              Belum ada produk dipilih. Ketuk produk di katalog untuk menambah.
            </div>
          ) : (
            groupedCart.map((group) => {
              const hasVariantBreakdown = group.lines.some(
                (l) => l.selectedOptions.length > 0
              );
              const groupNotes = Array.from(
                new Set(group.lines.map((l) => l.note).filter(Boolean))
              );
              const isLoadingThis = loadingOptionProductId === group.productId;

              return (
                <div
                  key={group.productId}
                  className="space-y-2 rounded-xl border border-[#1C2522]/10 bg-white/90 p-3 shadow-2xs"
                >
                  {/* Baris Utama: Nama Produk × Total Qty & Subtotal Produk */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-extrabold text-[#1C2522]">
                          {group.name}
                        </p>
                        <span className="tabular-money shrink-0 rounded-md bg-[#28665A]/15 px-1.5 py-0.5 text-[11px] font-extrabold text-[#28665A]">
                          × {group.totalQuantity}
                        </span>
                      </div>

                      {/* Indikator Rincian Varian (misal: peach 2, stroberi 2) */}
                      {hasVariantBreakdown && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {group.lines.map((line) => {
                            const optNames =
                              line.selectedOptions.length > 0
                                ? line.selectedOptions.map((o) => o.name).join(" + ")
                                : "Original";
                            return (
                              <span
                                key={line.cartKey}
                                className="tabular-money inline-flex items-center gap-1 rounded-md border border-[#28665A]/20 bg-[#FAF7F0] px-2 py-0.5 text-[10px] font-bold text-[#1C2522]"
                              >
                                <span>{optNames}</span>
                                <span className="text-[#28665A]">{line.quantity}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {groupNotes.length > 0 && (
                        <p className="mt-1 truncate text-[10px] italic text-[#5C6B66]">
                          Catatan: {groupNotes.join("; ")}
                        </p>
                      )}
                    </div>

                    <span className="tabular-money shrink-0 text-xs font-extrabold text-[#1C2522]">
                      Rp{group.totalSubtotal.toLocaleString("id-ID")}
                    </span>
                  </div>

                  {/* Aksi per Produk: Edit (buka pop-up terisi) & Hapus */}
                  <div className="flex items-center justify-end gap-1.5 border-t border-[#1C2522]/5 pt-2">
                    <button
                      type="button"
                      disabled={isLoadingThis}
                      onClick={() => void handleEditProductGroup(group)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#28665A]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#28665A] transition hover:bg-[#28665A]/10 disabled:opacity-50"
                    >
                      <Pencil className="h-3 w-3" />
                      {isLoadingThis ? "Memuat..." : "Edit"}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeProductGroup(group.productId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-2 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-100"
                      title="Hapus produk dari keranjang"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Checkout Controls */}
      <div className="space-y-3 border-t border-[#1C2522]/10 pt-3">
        <div className="space-y-1">
          {taxConfig.tax_enabled && (
            <>
              <div className="flex items-center justify-between text-xs text-[#5C6B66]">
                <span>Subtotal</span>
                <span className="tabular-money font-semibold text-[#1C2522]">
                  Rp{subtotalAmount.toLocaleString("id-ID")}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#5C6B66]">
                <span>
                  {taxConfig.tax_name} ({taxRateNum}%)
                </span>
                <span className="tabular-money font-semibold text-[#1C2522]">
                  Rp{taxAmount.toLocaleString("id-ID")}
                </span>
              </div>
            </>
          )}
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-xs font-medium text-[#5C6B66]">Total Tagihan</span>
            <span className="tabular-money text-xl font-extrabold text-[#1C2522]">
              Rp{grandTotal.toLocaleString("id-ID")}
            </span>
          </div>
        </div>

        {/* Metode Pembayaran */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPaymentMethod("CASH")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
              paymentMethod === "CASH"
                ? "bg-[#28665A] text-white shadow-sm"
                : "border border-[#1C2522]/10 bg-white/70 text-[#5C6B66]"
            }`}
          >
            <Banknote className="h-4 w-4" />
            Tunai
          </button>
          <button
            type="button"
            onClick={() => setPaymentMethod("TRANSFER")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
              paymentMethod === "TRANSFER"
                ? "bg-[#28665A] text-white shadow-sm"
                : "border border-[#1C2522]/10 bg-white/70 text-[#5C6B66]"
            }`}
          >
            <CreditCard className="h-4 w-4" />
            Transfer / QRIS
          </button>
        </div>

        {paymentMethod === "CASH" && (
          <div className="space-y-2">
            <input
              type="number"
              inputMode="numeric"
              placeholder="Uang diterima (Rp)..."
              value={amountReceived}
              onChange={(e) => setAmountReceived(e.target.value)}
              className="tabular-money w-full rounded-xl border border-[#1C2522]/15 bg-white px-3.5 py-2.5 text-sm font-semibold focus:border-[#28665A] focus:outline-none focus:ring-2 focus:ring-[#28665A]/20"
            />
            {cashPresets.length > 0 && (
              <div className="flex gap-1.5">
                {cashPresets.map((preset, i) => (
                  <button
                    key={`${preset}-${i}`}
                    type="button"
                    onClick={() => setAmountReceived(String(preset))}
                    className={`tabular-money flex-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                      receivedNum === preset
                        ? "border-[#28665A] bg-[#28665A]/15 text-[#28665A]"
                        : "border-[#1C2522]/10 bg-white/80 text-[#1C2522] hover:bg-white"
                    }`}
                  >
                    {formatPresetLabel(preset, i === 0)}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between rounded-xl bg-[#28665A]/10 px-3 py-2 text-xs">
              <span className="font-medium text-[#28665A]">Kembalian</span>
              <span className="tabular-money font-extrabold text-[#28665A]">
                Rp{changeAmount.toLocaleString("id-ID")}
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleCheckout}
          disabled={loading || cart.length === 0}
          className="w-full rounded-xl bg-[#28665A] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#205248] active:scale-[0.99] disabled:opacity-50"
        >
          {loading ? "Memproses..." : "Selesaikan Pembayaran"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {lastReceipt && (
        <div className="gnome-glass space-y-2.5 rounded-2xl border-l-4 border-l-[#28665A] p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#28665A]" />
              <div>
                <p className="text-xs font-extrabold text-[#1C2522]">
                  Transaksi Berhasil · {lastReceipt.transactionNumber}
                </p>
                <p className="text-[11px] font-medium text-[#5C6B66]">
                  {lastReceipt.orderBadge}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastReceipt(null)}
              className="rounded-lg p-1 text-[#5C6B66] hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5 border-y border-[#1C2522]/10 py-2 text-xs">
            {lastReceipt.groupedItems.map((g) => {
              const hasVars = g.lines.some((l) => l.selectedOptions.length > 0);
              return (
                <div key={g.productId} className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#1C2522]">
                      {g.name} × {g.totalQuantity}
                    </p>
                    {hasVars && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {g.lines.map((l) => (
                          <span
                            key={l.cartKey}
                            className="rounded bg-[#28665A]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#28665A]"
                          >
                            {l.selectedOptions.length > 0
                              ? l.selectedOptions.map((o) => o.name).join(" + ")
                              : "Original"}{" "}
                            {l.quantity}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="tabular-money font-bold text-[#1C2522]">
                    Rp{g.totalSubtotal.toLocaleString("id-ID")}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C6B66]">
            <span>
              Total: <strong className="text-[#1C2522]">Rp{lastReceipt.totalAmount.toLocaleString("id-ID")}</strong>
              {lastReceipt.taxAmount > 0
                ? ` (termasuk ${lastReceipt.taxLabel} Rp${lastReceipt.taxAmount.toLocaleString("id-ID")})`
                : ""}
            </span>
            <span>
              Diterima: <strong className="text-[#1C2522]">Rp{lastReceipt.amountReceived.toLocaleString("id-ID")}</strong> · Kembalian:{" "}
              <strong className="text-[#28665A]">Rp{lastReceipt.changeAmount.toLocaleString("id-ID")}</strong>
            </span>
          </div>
        </div>
      )}

      {/* ASYMMETRIC POS WORKSPACE */}
      <div className="grid gap-6 lg:grid-cols-[1.85fr_1fr]">
        {/* LEFT: KATALOG PRODUK */}
        <div className="space-y-4">
          <div className="gnome-glass flex items-center gap-2.5 rounded-2xl px-4 py-2.5">
            <Search className="h-4 w-4 text-[#5C6B66]" />
            <input
              type="text"
              placeholder="Cari nama produk atau scan SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-sm text-[#1C2522] placeholder-[#5C6B66] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const usedInCart = getProductQtyInCart(product.id);
              const remainingStock = Math.max(0, product.stock - usedInCart);
              const outOfStock = remainingStock <= 0;
              const isCheckingOptions = loadingOptionProductId === product.id;

              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => handleProductClick(product)}
                  disabled={outOfStock || isCheckingOptions}
                  className={`gnome-glass group flex flex-col justify-between rounded-2xl p-3.5 text-left transition active:scale-[0.98] ${
                    outOfStock
                      ? "cursor-not-allowed opacity-50"
                      : "hover:border-[#28665A]/40 hover:bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <span className="rounded-md bg-[#1C2522]/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-[#5C6B66]">
                        {product.sku || "ITEM"}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          outOfStock
                            ? "bg-red-100 text-red-700"
                            : remainingStock <= 5
                            ? "bg-[#D98652]/20 text-[#B56B3D]"
                            : "bg-[#28665A]/10 text-[#28665A]"
                        }`}
                      >
                        Stok: {remainingStock}
                      </span>
                    </div>
                    <h3 className="mt-2.5 line-clamp-2 text-xs font-bold text-[#1C2522] sm:text-sm">
                      {product.name}
                    </h3>
                  </div>

                  <p className="tabular-money mt-3 text-sm font-extrabold text-[#28665A]">
                    {isCheckingOptions
                      ? "Memuat opsi..."
                      : `Rp${Number(product.selling_price).toLocaleString("id-ID")}`}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT: DESKTOP STICKY CART PANEL */}
        <div className="hidden lg:block">
          <div className="gnome-glass sticky top-24 rounded-2xl p-5">
            {CartPanelContent}
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET FLOATING CHECKOUT BAR (< 1024px) */}
      {cart.length > 0 && (
        <div className="fixed bottom-20 left-3 right-3 z-30 md:bottom-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#28665A] px-5 py-3.5 text-white shadow-xl"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingCart className="h-5 w-5" />
              <span className="text-xs font-bold">{totalItems} Produk di Keranjang</span>
            </div>
            <span className="tabular-money text-sm font-extrabold">
              Rp{grandTotal.toLocaleString("id-ID")} →
            </span>
          </button>
        </div>
      )}

      {/* MOBILE / TABLET BOTTOM SHEET MODAL */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40 backdrop-blur-xs lg:hidden">
          <div className="w-full rounded-t-3xl bg-[#FAF7F0] p-5 shadow-2xl">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="rounded-xl bg-white p-2 text-[#5C6B66]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {CartPanelContent}
          </div>
        </div>
      )}

      {/* MODAL PILIH / EDIT VARIAN SEKALI BUKA */}
      {pickerState && (
        <PosOptionPickerModal
          product={pickerState.product}
          groups={pickerState.groups}
          isEditing={pickerState.isEditing}
          initialTargetQty={pickerState.initialTargetQty}
          initialQtyByOptionId={pickerState.initialQtyByOptionId}
          initialOriginalQty={pickerState.initialOriginalQty}
          initialNote={pickerState.initialNote}
          maxAddableQty={
            pickerState.isEditing
              ? pickerState.product.stock
              : Math.max(
                  0,
                  pickerState.product.stock - getProductQtyInCart(pickerState.product.id)
                )
          }
          onClose={() => setPickerState(null)}
          onConfirm={(batches) => {
            commitCartBatches(
              pickerState.product,
              batches,
              Boolean(pickerState.isEditing)
            );
            setPickerState(null);
          }}
        />
      )}
    </div>
  );
}
