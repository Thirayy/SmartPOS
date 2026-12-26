const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1").replace(/\/+$/, "");
const CSRF_COOKIE_NAME = "smartpos_csrf_token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function getBusinessId(): number | null {
  if (typeof window === "undefined") return null;

  const businessId = Number(window.localStorage.getItem("smartpos_business_id"));
  return Number.isSafeInteger(businessId) && businessId > 0 ? businessId : null;
}

function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;

  const prefix = `${CSRF_COOKIE_NAME}=`;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));

  return match ? decodeURIComponent(match.slice(prefix.length)) : null;
}

function resolveRequestUrl(endpoint: string) {
  const baseUrl = new URL(API_BASE_URL);
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  const endpointUrl = new URL(endpoint, "http://smartpos.local");
  let endpointPath = endpointUrl.pathname;

  if (basePath && (endpointPath === basePath || endpointPath.startsWith(`${basePath}/`))) {
    endpointPath = endpointPath.slice(basePath.length);
  }

  return new URL(
    `${endpointPath.replace(/^\/+/, "")}${endpointUrl.search}${endpointUrl.hash}`,
    `${API_BASE_URL}/`
  );
}

function buildHeaders(options: RequestInit) {
  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const method = (options.method || "GET").toUpperCase();
  if (!SAFE_METHODS.has(method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers.set("X-CSRF-Token", csrfToken);
    }
  }

  return headers;
}

export async function fetchApi(endpoint: string, options: RequestInit = {}) {
  const res = await fetch(resolveRequestUrl(endpoint), {
    ...options,
    credentials: "include",
    headers: buildHeaders(options),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ detail: "Terjadi kesalahan pada server" }));
    throw new Error(errorData.detail || "Gagal melakukan request API");
  }

  return res.json();
}

export async function downloadApiFile(
  endpoint: string,
  fallbackFilename: string
): Promise<void> {
  const res = await fetch(resolveRequestUrl(endpoint), {
    method: "GET",
    credentials: "include",
    headers: buildHeaders({ method: "GET" }),
  });

  if (!res.ok) {
    const errorData = await res
      .json()
      .catch(() => ({ detail: "Gagal mengunduh file laporan" }));
    throw new Error(errorData.detail || "Gagal mengunduh file laporan");
  }

  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export type StreamEvent = Record<string, unknown>;

export async function streamApi(
  endpoint: string,
  options: RequestInit,
  onEvent: (event: StreamEvent) => void
) {
  const res = await fetch(resolveRequestUrl(endpoint), {
    ...options,
    credentials: "include",
    headers: buildHeaders(options),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ detail: "Terjadi kesalahan pada server" }));
    throw new Error(errorData.detail || "Gagal melakukan request API");
  }
  if (!res.body) {
    throw new Error("Browser tidak mendukung respons streaming.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const emitLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      onEvent(JSON.parse(trimmed) as StreamEvent);
    } catch {
      // Abaikan baris yang bukan JSON valid.
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) emitLine(line);
  }

  if (buffer.trim()) emitLine(buffer);
}