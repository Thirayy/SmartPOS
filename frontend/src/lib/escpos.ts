import { formatDateTime } from "@/lib/datetime";
import type { PrintableTicketData } from "@/components/pos/PrintTicketModal";

export type PrinterTransportMode = "BROWSER" | "SERIAL" | "BLUETOOTH";
export type ThermalPaperWidth = "58mm" | "80mm";

export interface PrinterSettings {
  mode: PrinterTransportMode;
  paperWidth: ThermalPaperWidth;
  baudRate: 9600 | 115200;
  openDrawer: boolean;
  autoPrintReceipt: boolean;
}

const PRINTER_SETTINGS_KEY = "smartpos_printer_settings_v1";

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  mode: "BROWSER",
  paperWidth: "58mm",
  baudRate: 9600,
  openDrawer: false,
  autoPrintReceipt: false,
};

export function loadPrinterSettings(): PrinterSettings {
  if (typeof window === "undefined") return DEFAULT_PRINTER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(PRINTER_SETTINGS_KEY);
    if (!raw) return DEFAULT_PRINTER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PrinterSettings>;
    return {
      mode:
        parsed.mode === "SERIAL" || parsed.mode === "BLUETOOTH"
          ? parsed.mode
          : "BROWSER",
      paperWidth: parsed.paperWidth === "80mm" ? "80mm" : "58mm",
      baudRate: parsed.baudRate === 115200 ? 115200 : 9600,
      openDrawer: Boolean(parsed.openDrawer),
      autoPrintReceipt: Boolean(parsed.autoPrintReceipt),
    };
  } catch {
    return DEFAULT_PRINTER_SETTINGS;
  }
}

export function savePrinterSettings(settings: PrinterSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRINTER_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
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

function sanitizeAscii(text: string): string {
  return text
    .replace(/×/g, "x")
    .replace(/→/g, "->")
    .replace(/•/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/[^\x20-\x7E]/g, "");
}

function formatRpAscii(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

function padColumns(left: string, right: string, width: number): string {
  const cleanLeft = sanitizeAscii(left);
  const cleanRight = sanitizeAscii(right);
  if (cleanLeft.length + cleanRight.length + 1 <= width) {
    const spaces = width - cleanLeft.length - cleanRight.length;
    return `${cleanLeft}${" ".repeat(spaces)}${cleanRight}`;
  }
  const maxLeft = Math.max(4, width - cleanRight.length - 1);
  const trimmedLeft =
    cleanLeft.length > maxLeft
      ? `${cleanLeft.slice(0, Math.max(1, maxLeft - 1))}.`
      : cleanLeft;
  const spaces = Math.max(1, width - trimmedLeft.length - cleanRight.length);
  return `${trimmedLeft}${" ".repeat(spaces)}${cleanRight}`;
}

function wrapText(text: string, width: number): string[] {
  const clean = sanitizeAscii(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word.slice(0, width);
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word.slice(0, width);
    }
  }
  if (current) lines.push(current);
  return lines;
}

class EscPosBuffer {
  private bytes: number[] = [];

  raw(...values: number[]): this {
    this.bytes.push(...values);
    return this;
  }

  init(): this {
    return this.raw(0x1b, 0x40);
  }

  align(mode: "LEFT" | "CENTER" | "RIGHT"): this {
    const code = mode === "CENTER" ? 1 : mode === "RIGHT" ? 2 : 0;
    return this.raw(0x1b, 0x61, code);
  }

  bold(enabled: boolean): this {
    return this.raw(0x1b, 0x45, enabled ? 1 : 0);
  }

  size(scale: "NORMAL" | "DOUBLE_HEIGHT" | "DOUBLE"): this {
    const code = scale === "DOUBLE" ? 0x11 : scale === "DOUBLE_HEIGHT" ? 0x01 : 0x00;
    return this.raw(0x1d, 0x21, code);
  }

  line(text = ""): this {
    const clean = sanitizeAscii(text);
    for (let i = 0; i < clean.length; i++) {
      this.bytes.push(clean.charCodeAt(i));
    }
    this.bytes.push(0x0a);
    return this;
  }

  hr(width: number, char = "-"): this {
    return this.line(char.repeat(width));
  }

  feed(lines = 3): this {
    return this.raw(0x1b, 0x64, Math.max(1, Math.min(10, lines)));
  }

  cut(): this {
    return this.raw(0x1d, 0x56, 0x42, 0x00);
  }

  openCashDrawer(): this {
    return this.raw(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

export function buildEscPosPayload(
  data: PrintableTicketData,
  mode: "RECEIPT" | "KITCHEN",
  paperWidth: ThermalPaperWidth,
  openDrawer = false
): Uint8Array {
  const cols = paperWidth === "80mm" ? 48 : 32;
  const orderLabel = ORDER_LABELS[data.orderType] || data.orderType || "DINE-IN";
  const tableSuffix = data.tableNumber ? ` - MEJA ${data.tableNumber}` : "";
  const timeText = data.createdAt
    ? formatDateTime(data.createdAt)
    : formatDateTime(new Date().toISOString());

  const buf = new EscPosBuffer().init();

  if (mode === "KITCHEN") {
    buf
      .align("CENTER")
      .bold(true)
      .line("*** TIKET DAPUR ***")
      .bold(false)
      .line(data.businessName)
      .hr(cols, "=")
      .size("DOUBLE_HEIGHT")
      .bold(true)
      .line(`${orderLabel}${tableSuffix}`)
      .size("NORMAL")
      .bold(false)
      .hr(cols, "=")
      .align("LEFT")
      .line(`No   : ${data.transactionNumber}`)
      .line(`Waktu: ${timeText}`);

    if (data.cashierName) {
      buf.line(`Kasir: ${data.cashierName}`);
    }
    buf.hr(cols, "-");

    for (const item of data.items) {
      buf.bold(true).size("DOUBLE_HEIGHT");
      for (const wrapped of wrapText(`${item.totalQuantity}x ${item.name}`, cols)) {
        buf.line(wrapped);
      }
      buf.size("NORMAL");
      for (const v of item.variantLines) {
        for (const wrapped of wrapText(`  -> ${v.quantity}x ${v.label}`, cols)) {
          buf.line(wrapped);
        }
      }
      buf.bold(false);
      if (item.notes.length > 0) {
        for (const wrapped of wrapText(`  [CATATAN: ${item.notes.join("; ")}]`, cols)) {
          buf.line(wrapped);
        }
      }
      buf.hr(cols, "-");
    }

    buf.align("CENTER").line("-- SELESAI --").feed(3).cut();
    return buf.toUint8Array();
  }

  // RECEIPT MODE
  buf.align("CENTER").bold(true).size("DOUBLE_HEIGHT").line(data.businessName.toUpperCase());
  buf.size("NORMAL").bold(false);
  if (data.businessLocation) {
    for (const locLine of wrapText(data.businessLocation, cols)) {
      buf.line(locLine);
    }
  }
  buf
    .hr(cols, "-")
    .align("LEFT")
    .line(`No   : ${data.transactionNumber}`)
    .line(`Tgl  : ${timeText}`)
    .line(`Order: ${orderLabel}${tableSuffix}`);

  if (data.cashierName) {
    buf.line(`Kasir: ${data.cashierName}`);
  }
  if (data.status === "CANCELLED") {
    buf.align("CENTER").bold(true).line("[ STATUS: DIBATALKAN ]").bold(false).align("LEFT");
  }

  buf.hr(cols, "-");

  for (const item of data.items) {
    buf.bold(true);
    buf.line(padColumns(`${item.name} x${item.totalQuantity}`, formatRpAscii(item.totalSubtotal), cols));
    buf.bold(false);
    for (const v of item.variantLines) {
      for (const wrapped of wrapText(`  - ${v.label} (${v.quantity}x)`, cols)) {
        buf.line(wrapped);
      }
    }
    if (item.notes.length > 0) {
      for (const wrapped of wrapText(`  Catatan: ${item.notes.join("; ")}`, cols)) {
        buf.line(wrapped);
      }
    }
  }

  buf.hr(cols, "-");
  buf.line(padColumns("Subtotal", formatRpAscii(data.subtotal), cols));
  if (data.discount > 0) {
    buf.line(padColumns("Diskon", `-${formatRpAscii(data.discount)}`, cols));
  }
  if (data.taxAmount > 0) {
    buf.line(padColumns(data.taxLabel || "Pajak", formatRpAscii(data.taxAmount), cols));
  }
  buf.bold(true).size("DOUBLE_HEIGHT");
  buf.line(padColumns("TOTAL", formatRpAscii(data.totalAmount), cols));
  buf.size("NORMAL").bold(false);
  buf.hr(cols, "-");
  buf.line(
    padColumns(
      `Bayar (${PAYMENT_LABELS[data.paymentMethod] || data.paymentMethod})`,
      formatRpAscii(data.amountReceived),
      cols
    )
  );
  buf.bold(true).line(padColumns("Kembalian", formatRpAscii(data.changeAmount), cols)).bold(false);
  buf.hr(cols, "-");
  buf.align("CENTER").line("Terima kasih atas kunjungan Anda!");
  if (openDrawer) {
    buf.openCashDrawer();
  }
  buf.feed(3).cut();
  return buf.toUint8Array();
}

interface SerialPortLike {
  readable: unknown;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
}

interface BluetoothCharacteristicLike {
  properties: { write?: boolean; writeWithoutResponse?: boolean };
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
  writeValue(value: BufferSource): Promise<void>;
}

interface BluetoothServiceLike {
  getCharacteristics(): Promise<BluetoothCharacteristicLike[]>;
}

interface BluetoothGattServerLike {
  connected: boolean;
  connect(): Promise<BluetoothGattServerLike>;
  getPrimaryService(uuid: string): Promise<BluetoothServiceLike>;
}

interface BluetoothDeviceLike {
  gatt?: BluetoothGattServerLike;
}

let cachedSerialPort: SerialPortLike | null = null;
let cachedBleChar: BluetoothCharacteristicLike | null = null;

const BLE_PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

export async function sendEscPosViaSerial(
  payload: Uint8Array,
  baudRate: 9600 | 115200 = 9600
): Promise<void> {
  if (!isWebSerialSupported()) {
    throw new Error("Browser ini belum mendukung Web Serial API. Gunakan Chrome atau Edge desktop.");
  }

  const serialApi = (
    navigator as unknown as {
      serial: {
        getPorts(): Promise<SerialPortLike[]>;
        requestPort(): Promise<SerialPortLike>;
      };
    }
  ).serial;

  let port = cachedSerialPort;
  if (!port) {
    const existingPorts = await serialApi.getPorts();
    port = existingPorts[0] || (await serialApi.requestPort());
    cachedSerialPort = port;
  }

  if (!port.writable) {
    try {
      await port.open({ baudRate });
    } catch (err) {
      cachedSerialPort = null;
      throw err;
    }
  }

  if (!port.writable) {
    throw new Error("Port serial printer tidak siap ditulis.");
  }

  const writer = port.writable.getWriter();
  try {
    await writer.write(payload);
  } finally {
    writer.releaseLock();
  }
}

export async function sendEscPosViaBluetooth(payload: Uint8Array): Promise<void> {
  if (!isWebBluetoothSupported()) {
    throw new Error("Browser ini belum mendukung Web Bluetooth API. Gunakan Chrome di Android/Desktop.");
  }

  if (!cachedBleChar) {
    const btApi = (
      navigator as unknown as {
        bluetooth: {
          requestDevice(opts: {
            acceptAllDevices: boolean;
            optionalServices: string[];
          }): Promise<BluetoothDeviceLike>;
        };
      }
    ).bluetooth;

    const device = await btApi.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_PRINTER_SERVICES,
    });

    if (!device.gatt) {
      throw new Error("Perangkat Bluetooth tidak memiliki layanan GATT.");
    }

    const server = device.gatt.connected
      ? device.gatt
      : await device.gatt.connect();

    let foundChar: BluetoothCharacteristicLike | null = null;
    for (const serviceUuid of BLE_PRINTER_SERVICES) {
      try {
        const service = await server.getPrimaryService(serviceUuid);
        const chars = await service.getCharacteristics();
        const writable = chars.find(
          (c) => c.properties.writeWithoutResponse || c.properties.write
        );
        if (writable) {
          foundChar = writable;
          break;
        }
      } catch {
        // Try next candidate printer service UUID
      }
    }

    if (!foundChar) {
      throw new Error(
        "Karakteristik printer ESC/POS tidak ditemukan pada perangkat Bluetooth yang dipilih."
      );
    }
    cachedBleChar = foundChar;
  }

  const CHUNK_SIZE = 100;
  for (let offset = 0; offset < payload.length; offset += CHUNK_SIZE) {
    const chunk = payload.slice(offset, offset + CHUNK_SIZE);
    try {
      if (
        cachedBleChar.properties.writeWithoutResponse &&
        cachedBleChar.writeValueWithoutResponse
      ) {
        await cachedBleChar.writeValueWithoutResponse(chunk);
      } else {
        await cachedBleChar.writeValue(chunk);
      }
    } catch (err) {
      cachedBleChar = null;
      throw err;
    }
  }
}

export function resetPrinterConnections(): void {
  cachedSerialPort = null;
  cachedBleChar = null;
}
