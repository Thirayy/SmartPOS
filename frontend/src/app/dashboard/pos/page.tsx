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
} from "lucide-react";
import { fetchApi, getBusinessId } from "@/lib/api";

interface Product {
  id: number;
  name: string;
  sku?: string;
  selling_price: number;
  stock: number;
}

interface CartItem extends Product {
  quantity: number;
}

export default function PosPage() {
  const businessId = getBusinessId();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [amountReceived, setAmountReceived] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [receiptSuccess, setReceiptSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!businessId) return;
    fetchApi(`/businesses/${businessId}/products/`)
      .then((data) => setProducts(data || []))
      .catch(console.error);
  }, [businessId]);

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(search.toLowerCase()))
  );

  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const updateQty = (id: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id !== id) return item;
          const nextQty = item.quantity + delta;
          if (nextQty > item.stock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + Number(item.selling_price) * item.quantity,
    0
  );
  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const receivedNum = Number(amountReceived) || 0;
  const changeAmount = paymentMethod === "CASH" ? Math.max(0, receivedNum - totalAmount) : 0;

  const handleCheckout = async () => {
    if (!businessId || cart.length === 0) return;
    if (paymentMethod === "CASH" && receivedNum < totalAmount) {
      alert("Nominal uang diterima kurang dari total belanja.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        payment_method: paymentMethod,
        amount_received: paymentMethod === "CASH" ? receivedNum : totalAmount,
        discount: 0,
        items: cart.map((item) => ({
          product_id: item.id,
          quantity: item.quantity,
        })),
      };

      const res = await fetchApi(`/businesses/${businessId}/sales/checkout`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setReceiptSuccess(res.transaction_number || "Transaksi Berhasil");
      setCart([]);
      setAmountReceived("");
      setMobileCartOpen(false);

      // Refresh stok produk terbaru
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

        {/* Cart List */}
        <div className="my-3 max-h-[42vh] space-y-2.5 overflow-y-auto pr-1 lg:max-h-[46vh]">
          {cart.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5C6B66]">
              Belum ada produk dipilih. Ketuk produk di katalog untuk menambah.
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-[#1C2522]/5 bg-white/80 p-2.5"
              >
                <div className="min-w-0 flex-1 pr-2">
                  <p className="truncate text-xs font-bold text-[#1C2522]">{item.name}</p>
                  <p className="tabular-money text-[11px] font-medium text-[#5C6B66]">
                    Rp{Number(item.selling_price).toLocaleString("id-ID")}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => updateQty(item.id, -1)}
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
                    onClick={() => updateQty(item.id, 1)}
                    disabled={item.quantity >= item.stock}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#28665A] text-white disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Checkout Controls */}
      <div className="space-y-3 border-t border-[#1C2522]/10 pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#5C6B66]">Total Tagihan</span>
          <span className="tabular-money text-xl font-extrabold text-[#1C2522]">
            Rp{totalAmount.toLocaleString("id-ID")}
          </span>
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
              {[totalAmount, 20000, 50000, 100000].map((preset, i) => (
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
          <button onClick={() => setReceiptSuccess(null)} className="text-[#5C6B66]">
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
              const outOfStock = product.stock <= 0;
              return (
                <button
                  key={product.id}
                  onClick={() => addToCart(product)}
                  disabled={outOfStock}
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
                            : product.stock <= 5
                            ? "bg-[#D98652]/20 text-[#B56B3D]"
                            : "bg-[#28665A]/10 text-[#28665A]"
                        }`}
                      >
                        Stok: {product.stock}
                      </span>
                    </div>
                    <h3 className="mt-2.5 line-clamp-2 text-xs font-bold text-[#1C2522] sm:text-sm">
                      {product.name}
                    </h3>
                  </div>

                  <p className="tabular-money mt-3 text-sm font-extrabold text-[#28665A]">
                    Rp{Number(product.selling_price).toLocaleString("id-ID")}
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
            onClick={() => setMobileCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#28665A] px-5 py-3.5 text-white shadow-xl"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingCart className="h-5 w-5" />
              <span className="text-xs font-bold">{totalItems} Produk di Keranjang</span>
            </div>
            <span className="tabular-money text-sm font-extrabold">
              Rp{totalAmount.toLocaleString("id-ID")} →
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
    </div>
  );
}