"use client";

import React, { useState } from "react";
import {
  Printer,
  Receipt,
  ChefHat,
  X,
  Usb,
  Bluetooth,
  Globe,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { formatDateTime } from "@/lib/datetime";
import {
  buildEscPosPayload,
  isWebBluetoothSupported,
  isWebSerialSupported,
  loadPrinterSettings,
  PrinterTransportMode,
  savePrinterSettings,
  sendEscPosViaBluetooth,
  sendEscPosViaSerial,
  ThermalPaperWidth,
} from "@/lib/escpos";

export interface PrintableOptionLine {
  label: string;
  quantity: number;
}

export interface PrintableGroupedItem {
  name: string;
  totalQuantity: number;
  totalSubtotal: number;
  variantLines: PrintableOptionLine[];
  notes: string[];
}

export interface PrintableTicketData {
  businessName: string;
  businessLocation?: string | null;
  transactionNumber: string;
  createdAt?: string | null;
  orderType: string;
  tableNumber?: string | null;
  cashierName?: string | null;
  paymentMethod: string;
  status?: string;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  items: PrintableGroupedItem[];
  subtotal: number;
  discount: number;
  taxLabel?: string | null;
  taxAmount: number;
  totalAmount: number;
  amountReceived: number;
  changeAmount: number;
}

interface PrintTicketModalProps {
  data: PrintableTicketData | null;
  initialMode?: "RECEIPT" | "KITCHEN";
  onClose: () => void;
}

const ORDER_LABELS: Record<string, string> = {
  DINE_IN: "DINE-IN",
  TAKEAWAY: "TAKEAWAY",
  DELIVERY: "DELIVERY",
};

const PAYMENT_LABELS: Record<string, string> = {
  CASH: "Tunai",
  TRANSFER: "Transfer",
  QRIS: "QRIS",
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatRp(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

export function triggerBrowserThermalPrint(
  data: PrintableTicketData,
  mode: "RECEIPT" | "KITCHEN",
  paperWidth: ThermalPaperWidth
): void {
  const html = buildThermalPrintHtml(data, mode, paperWidth);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 1500);
  }, 150);
}

function buildThermalPrintHtml(
  data: PrintableTicketData,
  mode: "RECEIPT" | "KITCHEN",
  paperWidth: ThermalPaperWidth
): string {
  const orderLabel = ORDER_LABELS[data.orderType] || data.orderType || "DINE-IN";
  const tableSuffix = data.tableNumber ? ` · MEJA ${data.tableNumber}` : "";
  const timeText = data.createdAt
    ? formatDateTime(data.createdAt)
    : formatDateTime(new Date().toISOString());
  const is58 = paperWidth === "58mm";
  const bodyFontSize = is58 ? "10.5px" : "12px";

  if (mode === "KITCHEN") {
    const kitchenItemsHtml = data.items
      .map((item) => {
        const variantsHtml =
          item.variantLines.length > 0
            ? item.variantLines
                .map(
                  (v) =>
                    `<div class="k-var">&rarr; ${v.quantity}&times; ${escapeHtml(v.label)}</div>`
                )
                .join("")
            : "";
        const notesHtml =
          item.notes.length > 0
            ? `<div class="k-note">CATATAN: ${escapeHtml(item.notes.join("; "))}</div>`
            : "";
        return `
          <div class="k-item">
            <div class="k-title">${item.totalQuantity}&times; ${escapeHtml(item.name)}</div>
            ${variantsHtml}
            ${notesHtml}
          </div>
        `;
      })
      .join("");

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Tiket Dapur - ${escapeHtml(data.transactionNumber)}</title>
<style>
  @page { size: ${paperWidth} auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    width: ${paperWidth};
    max-width: ${paperWidth};
    margin: 0;
    padding: 3mm;
    font-family: 'Courier New', Courier, monospace;
    font-size: ${bodyFontSize};
    color: #000;
    line-height: 1.35;
  }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .banner {
    border: 2px solid #000;
    padding: 5px 4px;
    margin: 6px 0;
    text-align: center;
    font-size: ${is58 ? "12.5px" : "15px"};
    font-weight: 700;
  }
  .sep { border-top: 1px dashed #000; margin: 6px 0; }
  .meta { font-size: ${is58 ? "9.5px" : "11px"}; word-break: break-word; }
  .k-item { padding: 5px 0; border-bottom: 1px dashed #000; }
  .k-title { font-size: ${is58 ? "12px" : "14px"}; font-weight: 700; }
  .k-var { padding-left: 8px; font-weight: 700; margin-top: 2px; }
  .k-note {
    margin-top: 3px;
    padding: 2px 4px;
    border: 1px solid #000;
    font-weight: 700;
    font-size: ${is58 ? "9.5px" : "11px"};
  }
</style>
</head>
<body>
  <div class="center bold">*** TIKET DAPUR ***</div>
  <div class="center meta">${escapeHtml(data.businessName)}</div>
  <div class="banner">${escapeHtml(orderLabel + tableSuffix)}</div>
  <div class="meta">No: ${escapeHtml(data.transactionNumber)}</div>
  <div class="meta">Waktu: ${escapeHtml(timeText)}</div>
  ${data.cashierName ? `<div class="meta">Kasir: ${escapeHtml(data.cashierName)}</div>` : ""}
  <div class="sep"></div>
  ${kitchenItemsHtml}
  <div class="center meta" style="margin-top:8px;">-- SELESAI --</div>
</body>
</html>`;
  }

  const itemsHtml = data.items
    .map((item) => {
      const variantsHtml =
        item.variantLines.length > 0
          ? item.variantLines
              .map(
                (v) =>
                  `<div class="sub-line">&bull; ${escapeHtml(v.label)} (${v.quantity}&times;)</div>`
              )
              .join("")
          : "";
      const notesHtml =
        item.notes.length > 0
          ? `<div class="sub-line italic">Catatan: ${escapeHtml(item.notes.join("; "))}</div>`
          : "";

      return `
        <div class="item-block">
          <div class="row bold">
            <span class="item-name">${escapeHtml(item.name)} &times;${item.totalQuantity}</span>
            <span class="item-price">${formatRp(item.totalSubtotal)}</span>
          </div>
          ${variantsHtml}
          ${notesHtml}
        </div>
      `;
    })
    .join("");

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Struk - ${escapeHtml(data.transactionNumber)}</title>
<style>
  @page { size: ${paperWidth} auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    width: ${paperWidth};
    max-width: ${paperWidth};
    margin: 0;
    padding: 3mm;
    font-family: 'Courier New', Courier, monospace;
    font-size: ${bodyFontSize};
    color: #000;
    line-height: 1.35;
  }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .italic { font-style: italic; }
  .store-name { font-size: ${is58 ? "13px" : "16px"}; font-weight: 700; text-transform: uppercase; }
  .meta { font-size: ${is58 ? "9.5px" : "11px"}; word-break: break-word; }
  .sep { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 6px; }
  .item-block { margin-bottom: 5px; }
  .item-name { flex: 1; word-break: break-word; }
  .item-price { white-space: nowrap; }
  .sub-line { padding-left: 8px; font-size: ${is58 ? "9.5px" : "11px"}; }
  .total-row { font-size: ${is58 ? "12.5px" : "14px"}; font-weight: 700; margin-top: 3px; }
  .cancelled-box { border: 1px solid #000; padding: 3px; text-align: center; font-weight: 700; margin: 5px 0; }
</style>
</head>
<body>
  <div class="center store-name">${escapeHtml(data.businessName)}</div>
  ${data.businessLocation ? `<div class="center meta">${escapeHtml(data.businessLocation)}</div>` : ""}
  <div class="sep"></div>
  <div class="meta">No: ${escapeHtml(data.transactionNumber)}</div>
  <div class="meta">Tgl: ${escapeHtml(timeText)}</div>
  <div class="meta">Order: ${escapeHtml(orderLabel + tableSuffix)}</div>
  ${data.cashierName ? `<div class="meta">Kasir: ${escapeHtml(data.cashierName)}</div>` : ""}
  ${data.status === "CANCELLED" ? `<div class="cancelled-box">STATUS: DIBATALKAN</div>` : ""}
  <div class="sep"></div>
  ${itemsHtml}
  <div class="sep"></div>
  <div class="row meta"><span>Subtotal</span><span>${formatRp(data.subtotal)}</span></div>
  ${data.discount > 0 ? `<div class="row meta"><span>Diskon</span><span>-${formatRp(data.discount)}</span></div>` : ""}
  ${
    data.taxAmount > 0
      ? `<div class="row meta"><span>${escapeHtml(data.taxLabel || "Pajak")}</span><span>${formatRp(data.taxAmount)}</span></div>`
      : ""
  }
  <div class="row total-row"><span>TOTAL</span><span>${formatRp(data.totalAmount)}</span></div>
  <div class="sep"></div>
  <div class="row meta"><span>Bayar (${escapeHtml(PAYMENT_LABELS[data.paymentMethod] || data.paymentMethod)})</span><span>${formatRp(data.amountReceived)}</span></div>
  <div class="row meta bold"><span>Kembalian</span><span>${formatRp(data.changeAmount)}</span></div>
  <div class="sep"></div>
  <div class="center meta">Terima kasih atas kunjungan Anda!</div>
</body>
</html>`;
}

export function PrintTicketModal({
  data,
  initialMode = "RECEIPT",
  onClose,
}: PrintTicketModalProps) {
  const [mode, setMode] = useState<"RECEIPT" | "KITCHEN">(initialMode);
  const [settings, setSettings] = useState(() => loadPrinterSettings());
  const [printing, setPrinting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(null);

  if (!data) return null;

  const updateSettings = (patch: Partial<typeof settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      savePrinterSettings(next);
      return next;
    });
  };

  const orderLabel = ORDER_LABELS[data.orderType] || data.orderType || "DINE-IN";
  const tableSuffix = data.tableNumber ? ` · MEJA ${data.tableNumber}` : "";
  const timeText = data.createdAt
    ? formatDateTime(data.createdAt)
    : formatDateTime(new Date().toISOString());

  const handleTriggerPrint = async () => {
    setStatusNotice(null);

    if (settings.mode === "BROWSER") {
      triggerBrowserThermalPrint(data, mode, settings.paperWidth);
      return;
    }

    setPrinting(true);
    try {
      const payload = buildEscPosPayload(
        data,
        mode,
        settings.paperWidth,
        mode === "RECEIPT" && settings.openDrawer
      );
      if (settings.mode === "SERIAL") {
        await sendEscPosViaSerial(payload, settings.baudRate);
      } else {
        await sendEscPosViaBluetooth(payload);
      }
      setStatusNotice({
        ok: true,
        text: `Berhasil dikirim ke printer ESC/POS (${settings.mode}).`,
      });
    } catch (err: unknown) {
      setStatusNotice({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : "Gagal mengirim perintah ESC/POS ke printer.",
      });
    } finally {
      setPrinting(false);
    }
  };

  const transportOptions: {
    value: PrinterTransportMode;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    supported: boolean;
  }[] = [
    { value: "BROWSER", label: "Browser", Icon: Globe, supported: true },
    { value: "SERIAL", label: "USB Serial", Icon: Usb, supported: isWebSerialSupported() },
    {
      value: "BLUETOOTH",
      label: "Bluetooth",
      Icon: Bluetooth,
      supported: isWebBluetoothSupported(),
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[#FAF7F0] shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-[#1C2522]/10 bg-white px-5 py-4">
          <div>
            <h3 className="text-base font-extrabold text-[#1C2522]">
              Cetak Struk & Tiket Dapur
            </h3>
            <p className="font-mono text-xs text-[#5C6B66]">{data.transactionNumber}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#5C6B66] hover:bg-stone-100"
            title="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5 border-b border-[#1C2522]/10 bg-white/80 px-5 py-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("RECEIPT")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                mode === "RECEIPT"
                  ? "bg-[#28665A] text-white shadow-2xs"
                  : "border border-[#1C2522]/15 bg-white text-[#5C6B66] hover:text-[#1C2522]"
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              Struk Pelanggan
            </button>
            <button
              type="button"
              onClick={() => setMode("KITCHEN")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                mode === "KITCHEN"
                  ? "bg-[#D98652] text-white shadow-2xs"
                  : "border border-[#1C2522]/15 bg-white text-[#5C6B66] hover:text-[#1C2522]"
              }`}
            >
              <ChefHat className="h-3.5 w-3.5" />
              Tiket Dapur
            </button>
          </div>

          {/* Transport Mode (Browser vs Direct ESC/POS) */}
          <div className="space-y-1">
            <span className="block text-[11px] font-semibold text-[#5C6B66]">
              Metode Koneksi Printer:
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {transportOptions.map(({ value, label, Icon, supported }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setStatusNotice(null);
                    updateSettings({ mode: value });
                  }}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
                    settings.mode === value
                      ? "bg-[#1C2522] text-white"
                      : "border border-[#1C2522]/15 bg-white text-[#5C6B66] hover:text-[#1C2522]"
                  } ${!supported ? "opacity-60" : ""}`}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#5C6B66]">Ukuran Kertas Termal:</span>
            <div className="flex gap-1.5">
              {(["58mm", "80mm"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => updateSettings({ paperWidth: w })}
                  className={`rounded-lg px-3 py-1 text-[11px] font-extrabold transition ${
                    settings.paperWidth === w
                      ? "bg-[#1C2522] text-white"
                      : "border border-[#1C2522]/15 bg-white text-[#5C6B66]"
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          {settings.mode !== "BROWSER" && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#1C2522]">
                <input
                  type="checkbox"
                  checked={settings.openDrawer}
                  onChange={(e) => updateSettings({ openDrawer: e.target.checked })}
                  className="rounded border-slate-300 text-[#28665A] focus:ring-[#28665A]"
                />
                Buka laci kasir (Cash Drawer)
              </label>

              {settings.mode === "SERIAL" && (
                <select
                  aria-label="Baud rate printer"
                  value={settings.baudRate}
                  onChange={(e) =>
                    updateSettings({
                      baudRate: Number(e.target.value) === 115200 ? 115200 : 9600,
                    })
                  }
                  className="rounded-lg border border-[#1C2522]/15 bg-white px-2 py-0.5 text-[11px] font-bold text-[#1C2522]"
                >
                  <option value={9600}>9600 bps</option>
                  <option value={115200}>115200 bps</option>
                </select>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {statusNotice && (
            <div
              className={`mb-3 flex items-start gap-2 rounded-xl border p-2.5 text-xs font-semibold ${
                statusNotice.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {statusNotice.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{statusNotice.text}</span>
            </div>
          )}

          <div
            className={`mx-auto w-full rounded-lg border border-stone-300 bg-white p-3.5 font-mono text-black shadow-sm transition-all ${
              settings.paperWidth === "58mm"
                ? "max-w-[232px] text-[10.5px]"
                : "max-w-[312px] text-xs"
            }`}
          >
            {mode === "KITCHEN" ? (
              <div className="space-y-2.5">
                <div className="text-center">
                  <p className="font-bold tracking-wider">*** TIKET DAPUR ***</p>
                  <p className="text-[10px] text-stone-600">{data.businessName}</p>
                </div>

                <div className="border-2 border-black py-1.5 text-center text-xs font-black sm:text-sm">
                  {orderLabel}
                  {tableSuffix}
                </div>

                <div className="space-y-0.5 border-b border-dashed border-black pb-2 text-[10px]">
                  <p>No: {data.transactionNumber}</p>
                  <p>Waktu: {timeText}</p>
                  {data.cashierName && <p>Kasir: {data.cashierName}</p>}
                </div>

                <div className="space-y-2.5">
                  {data.items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="border-b border-dashed border-black pb-2"
                    >
                      <p className="text-xs font-extrabold sm:text-sm">
                        {item.totalQuantity}× {item.name}
                      </p>
                      {item.variantLines.map((v, vIdx) => (
                        <p key={vIdx} className="pl-2 font-bold">
                          → {v.quantity}× {v.label}
                        </p>
                      ))}
                      {item.notes.length > 0 && (
                        <p className="mt-1 border border-black px-1.5 py-0.5 text-[10px] font-bold">
                          CATATAN: {item.notes.join("; ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <p className="pt-1 text-center text-[10px] text-stone-600">-- SELESAI --</p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="border-b border-dashed border-black pb-2 text-center">
                  <p className="text-xs font-black uppercase sm:text-sm">
                    {data.businessName}
                  </p>
                  {data.businessLocation && (
                    <p className="text-[10px] text-stone-600">{data.businessLocation}</p>
                  )}
                </div>

                <div className="space-y-0.5 border-b border-dashed border-black pb-2 text-[10px]">
                  <p>No: {data.transactionNumber}</p>
                  <p>Tgl: {timeText}</p>
                  <p>
                    Order: {orderLabel}
                    {tableSuffix}
                  </p>
                  {data.cashierName && <p>Kasir: {data.cashierName}</p>}
                </div>

                {data.status === "CANCELLED" && (
                  <div className="border border-black py-1 text-center font-bold">
                    STATUS: DIBATALKAN
                  </div>
                )}

                <div className="space-y-2 border-b border-dashed border-black pb-2">
                  {data.items.map((item, idx) => (
                    <div key={`${item.name}-${idx}`}>
                      <div className="flex justify-between gap-2 font-bold">
                        <span>
                          {item.name} ×{item.totalQuantity}
                        </span>
                        <span className="shrink-0">{formatRp(item.totalSubtotal)}</span>
                      </div>
                      {item.variantLines.map((v, vIdx) => (
                        <p key={vIdx} className="pl-2 text-[10px]">
                          • {v.label} ({v.quantity}×)
                        </p>
                      ))}
                      {item.notes.length > 0 && (
                        <p className="pl-2 text-[10px] italic">
                          Catatan: {item.notes.join("; ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-1 border-b border-dashed border-black pb-2 text-[10px]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatRp(data.subtotal)}</span>
                  </div>
                  {data.discount > 0 && (
                    <div className="flex justify-between">
                      <span>Diskon</span>
                      <span>-{formatRp(data.discount)}</span>
                    </div>
                  )}
                  {data.taxAmount > 0 && (
                    <div className="flex justify-between">
                      <span>{data.taxLabel || "Pajak"}</span>
                      <span>{formatRp(data.taxAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-0.5 text-xs font-black sm:text-sm">
                    <span>TOTAL</span>
                    <span>{formatRp(data.totalAmount)}</span>
                  </div>
                </div>

                <div className="space-y-0.5 border-b border-dashed border-black pb-2 text-[10px]">
                  <div className="flex justify-between">
                    <span>
                      Bayar ({PAYMENT_LABELS[data.paymentMethod] || data.paymentMethod})
                    </span>
                    <span>{formatRp(data.amountReceived)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Kembalian</span>
                    <span>{formatRp(data.changeAmount)}</span>
                  </div>
                </div>

                <p className="pt-1 text-center text-[10px]">
                  Terima kasih atas kunjungan Anda!
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#1C2522]/10 bg-white px-5 py-4">
          <button
            type="button"
            disabled={printing}
            onClick={() => void handleTriggerPrint()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#28665A] py-3 text-xs font-extrabold text-white shadow-sm hover:bg-[#205248] disabled:opacity-50 sm:text-sm"
          >
            <Printer className="h-4 w-4" />
            {printing
              ? "Mengirim ke printer..."
              : `Cetak ${mode === "KITCHEN" ? "Tiket Dapur" : "Struk"} (${settings.paperWidth})`}
          </button>
        </div>
      </div>
    </div>
  );
}
