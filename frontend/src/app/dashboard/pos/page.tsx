"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Banknote,
  CreditCard,
  CheckCircle2,
  X,
  UtensilsCrossed,
  ShoppingBag,
  Bike,
  MessageSquare,
} from "lucide-react";
import { fetchApi, getBusinessId } from "@/lib/api";
import {
  PosOptionGroup,
  PosOptionPickerModal,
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
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [orderType, setOrderType] = useState<OrderType>("DINE_IN");
  const [tableNumber, setTableNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [amountReceived, setAmountReceived] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [receiptSuccess, setReceiptSuccess] = useState<string | null>(null);

  const [optionsCache, setOptionsCache] = useState<Record<number, PosOptionGroup[]>>({});
  const [loadingOptionProductId, setLoadingOptionProductId] = useState<number | null>(null);
  const [pickerState, setPickerState] = useState<{
    product: Product;
    groups: PosOptionGroup[];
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

  const getProductQtyInCart = (productId: number) =>
    cart
      .filter((item) => item.productId === productId)
      .reduce((sum, item) => sum + item.quantity, 0);

  const commitCartLine = (
    product: Product,
    quantity: number,
    selectedOptions: SelectedOptionSummary[],
    note: string
  ) => {
    const remainingStock = product.stock - getProductQtyInCart(product.id);
    if (remainingStock <= 0) return;

    const addQty = Math.min(quantity, remainingStock);
    const optionIds = selectedOptions.map((o) => o.id);
    const cleanedNote = note.trim();
    const signature = buildMatchSignature(product.id, optionIds, cleanedNote);
    const basePrice = Number(product.selling_price) || 0;
    const optionsDelta = selectedOptions.reduce((sum, o) => sum + o.priceDelta, 0);
    const unitPrice = basePrice + optionsDelta;

    setCart((prev) => {
      const existing = prev.find((item) => item.matchSignature === signature);
      if (existing) {
        return prev.map((item) =>
          item.cartKey === existing.cartKey
            ? { ...item, quantity: item.quantity + addQty }
            : item
        );
      }
      const uniqueKey = `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      return [
        ...prev,
        {
          cartKey: uniqueKey,
          matchSignature: signature,
          productId: product.id,
          name: product.name,
          sku: product.sku,
          basePrice,
          unitPrice,
          stock: product.stock,
          quantity: addQty,
          selectedOptions,
          note: cleanedNote,
        },
      ];
    });
  };

  const handleProductClick = async (product: Product) => {
    if (!businessId || product.stock <= 0) return;
    const remainingStock = product.stock - getProductQtyInCart(product.id);
    if (remainingStock <= 0) return;

    const cached = optionsCache[product.id];
    if (cached) {
      if (cached.length > 0) {
        setPickerState({ product, groups: cached });
      } else {
        commitCartLine(product, 1, [], "");
      }
      return;
    }

    setLoadingOptionProductId(product.id);
    try {
      const groups: PosOptionGroup[] =
        (await fetchApi(`/businesses/${businessId}/products/${product.id}/options/`)) || [];
      setOptionsCache((prev) => ({ ...prev, [product.id]: groups }));

      if (groups.length > 0) {
        setPickerState({ product, groups });
      } else {
        commitCartLine(product, 1, [], "");
      }
    } catch (err: unknown) {
      alert(
        err instanceof Error
          ? `Gagal memuat varian produk: ${err.message}`
          : "Gagal memuat varian produk. Pastikan server backend sudah dijalankan ulang."
      );
    } finally {
      setLoadingOptionProductId(null);
    }
  };

  const updateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartKey !== cartKey) return item;
          if (delta > 0) {
            const totalUsed = prev
              .filter((c) => c.productId === item.productId)
              .reduce((sum, c) => sum + c.quantity, 0);
            if (totalUsed >= item.stock) return item;
          }
          return { ...item, quantity: item.quantity + delta };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const updateItemNote = (cartKey: string, nextNote: string) => {
    const trimmedMax = nextNote.slice(0, 255);
    setCart((prev) =>
      prev.map((item) => {
        if (item.cartKey !== cartKey) return item;
        const optionIds = item.selectedOptions.map((o) => o.id);
        return {
          ...item,
          note: trimmedMax,
          matchSignature: buildMatchSignature(item.productId, optionIds, trimmedMax),
        };
      })
    );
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
      const payload = {
        idempotency_key: generateIdempotencyKey(),
        order_type: orderType,
        table_number: cleanedTable || null,
        payment_method: paymentMethod,
        amount_received: paymentMethod === "CASH" ? receivedNum : grandTotal,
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

      setReceiptSuccess(`${res.transaction_number || "Transaksi Berhasil"} (${orderBadge})`);
      setCart([]);
      setEditingNoteKey(null);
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

        {/* Cart List */}
        <div className="my-3 max-h-[34vh] space-y-2.5 overflow-y-auto pr-1 lg:max-h-[38vh]">
          {cart.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5C6B66]">
              Belum ada produk dipilih. Ketuk produk di katalog untuk menambah.
            </div>
          ) : (
            cart.map((item) => {
              const totalUsedForProduct = getProductQtyInCart(item.productId);
              const isEditingNote = editingNoteKey === item.cartKey;
              return (
                <div
                  key={item.cartKey}
                  className="space-y-2 rounded-xl border border-[#1C2522]/5 bg-white/80 p-2.5"
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0 flex-1 pr-2">
                      <p className="truncate text-xs font-bold text-[#1C2522]">{item.name}</p>
                      {item.selectedOptions.length > 0 && (
                        <p className="mt-0.5 text-[11px] leading-snug text-[#28665A]">
                          {item.selectedOptions
                            .map((o) =>
                              o.priceDelta > 0
                                ? `${o.name} (+Rp${o.priceDelta.toLocaleString("id-ID")})`
                                : o.name
                            )
                            .join(", ")}
                        </p>
                      )}
                      {item.note && !isEditingNote && (
                        <p className="mt-0.5 truncate text-[10px] italic text-[#5C6B66]">
                          Catatan: {item.note}
                        </p>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <span className="tabular-money text-[11px] font-semibold text-[#5C6B66]">
                          Rp{item.unitPrice.toLocaleString("id-ID")} × {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingNoteKey(isEditingNote ? null : item.cartKey)
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-[#28665A]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#28665A] hover:bg-[#28665A]/20"
                        >
                          <MessageSquare className="h-2.5 w-2.5" />
                          {item.note ? "Ubah catatan" : "+ Catatan"}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => updateQty(item.cartKey, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1C2522]/10 bg-white text-[#1C2522] hover:bg-stone-100"
                      >
                        {item.quantity === 1 ? (
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        ) : (
                          <Minus className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <span className="tabular-money w-6 text-center text-xs font-bold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.cartKey, 1)}
                        disabled={totalUsedForProduct >= item.stock}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#28665A] text-white disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditingNote && (
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <input
                        type="text"
                        maxLength={255}
                        autoFocus
                        value={item.note}
                        onChange={(e) => updateItemNote(item.cartKey, e.target.value)}
                        placeholder="Catatan dapur (misal: less sugar, es sedikit)..."
                        className="flex-1 rounded-lg border border-[#28665A]/30 bg-white px-2.5 py-1 text-[11px] text-[#1C2522] placeholder-[#5C6B66] focus:border-[#28665A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingNoteKey(null)}
                        className="rounded-lg bg-[#28665A] px-2.5 py-1 text-[10px] font-bold text-white"
                      >
                        OK
                      </button>
                    </div>
                  )}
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
            <div className="flex gap-1.5">
              {[grandTotal, 20000, 50000, 100000].map((preset, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setAmountReceived(String(preset))}
                  className="tabular-money flex-1 rounded-lg border border-[#1C2522]/10 bg-white/80 py-1.5 text-[11px] font-semibold text-[#1C2522] hover:bg-white"
                >
                  {i === 0 ? "Uang Pas" : `${preset / 1000}rb`}
                </button>
              ))}
            </div>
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
      {receiptSuccess && (
        <div className="gnome-glass flex items-center justify-between rounded-2xl border-l-4 border-l-[#28665A] p-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#28665A]" />
            <div>
              <p className="text-xs font-bold text-[#1C2522]">Transaksi Berhasil Disimpan</p>
              <p className="text-[11px] text-[#5C6B66]">Nomor Struk: {receiptSuccess}</p>
            </div>
          </div>
          <button type="button" onClick={() => setReceiptSuccess(null)} className="text-[#5C6B66]">
            <X className="h-4 w-4" />
          </button>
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

      {/* MODAL PILIH VARIAN, MODIFIER & CATATAN */}
      {pickerState && (
        <PosOptionPickerModal
          product={pickerState.product}
          groups={pickerState.groups}
          maxAddableQty={Math.max(
            0,
            pickerState.product.stock - getProductQtyInCart(pickerState.product.id)
          )}
          onClose={() => setPickerState(null)}
          onConfirm={({ quantity, selectedOptions, note }) => {
            commitCartLine(pickerState.product, quantity, selectedOptions, note);
            setPickerState(null);
          }}
        />
      )}
    </div>
  );
}