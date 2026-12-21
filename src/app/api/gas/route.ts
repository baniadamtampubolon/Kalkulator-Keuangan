import { NextRequest } from "next/server";

export const maxDuration = 60;
const GAS_FETCH_TIMEOUT_MS = 55_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = GAS_FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const DEFAULT_GAS_API_URL =
  "https://script.google.com/macros/s/AKfycbyHhSy4j0a3W0doKZ5JB_579IqkC5Cqjux7nuemnlbWUnTnVCKWGqlpcLXCYhrB6DuXcQ/exec";

function resolveGasUrl(customUrl?: string | null): string {
  if (customUrl && typeof customUrl === "string" && customUrl.trim().startsWith("https://script.google.com")) {
    return customUrl.trim();
  }
  return process.env.NEXT_PUBLIC_GAS_API_URL || DEFAULT_GAS_API_URL;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const customUrl = searchParams.get("gasUrl");
    const targetGasUrl = resolveGasUrl(customUrl);

    // Build the query string to forward to Google Apps Script
    const forwardedParams = new URLSearchParams();
    searchParams.forEach((value, key) => {
      if (key !== "gasUrl") {
        forwardedParams.set(key, value);
      }
    });

    const queryString = forwardedParams.toString();
    const finalUrl = queryString
      ? (targetGasUrl.includes("?") ? `${targetGasUrl}&${queryString}` : `${targetGasUrl}?${queryString}`)
      : targetGasUrl;

    const res = await fetchWithTimeout(finalUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      redirect: "follow",
      cache: "no-store",
    });

    if (!res.ok) {
      return Response.json(
        { status: "error", message: `Google Apps Script returned HTTP ${res.status}: ${res.statusText}` },
        {
          status: res.status,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
          },
        }
      );
    }

    const text = await res.text();
    try {
      const data = JSON.parse(text);
      return Response.json(data, {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "Pragma": "no-cache",
        },
      });
    } catch {
      return Response.json(
        {
          status: "error",
          message: "Google Apps Script returned invalid JSON (possibly HTML error or permission issue).",
          raw: text.slice(0, 500),
        },
        {
          status: 502,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
          },
        }
      );
    }
  } catch (error: unknown) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    const errMsg = isAbort
      ? "Permintaan ke Google Apps Script melebihi batas waktu (55 detik). Silakan coba lagi."
      : `Proxy Server Error: ${error instanceof Error ? error.message : String(error)}`;
    return Response.json(
      { status: "error", message: errMsg },
      { status: isAbort ? 504 : 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const customUrl = body.customUrl;
    const targetGasUrl = resolveGasUrl(customUrl);

    // Remove customUrl helper field before sending to GAS if present
    const payload = { ...body };
    delete payload.customUrl;

    const res = await fetchWithTimeout(targetGasUrl, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(payload),
      redirect: "follow",
      cache: "no-store",
    });

    if (!res.ok) {
      return Response.json(
        { status: "error", message: `Google Apps Script returned HTTP ${res.status}: ${res.statusText}` },
        {
          status: res.status,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
          },
        }
      );
    }

    const text = await res.text();
    try {
      const data = JSON.parse(text);
      return Response.json(data, {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "Pragma": "no-cache",
        },
      });
    } catch {
      return Response.json(
        {
          status: "error",
          message: "Google Apps Script returned invalid JSON (possibly HTML error or permission issue).",
          raw: text.slice(0, 500),
        },
        {
          status: 502,
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
          },
        }
      );
    }
  } catch (error: unknown) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    const errMsg = isAbort
      ? "Penyimpanan ke Google Apps Script melebihi batas waktu (55 detik). Periksa koneksi atau coba kirim ulang."
      : `Proxy Server Error: ${error instanceof Error ? error.message : String(error)}`;
    return Response.json(
      { status: "error", message: errMsg },
      { status: isAbort ? 504 : 500 }
    );
  }
}
