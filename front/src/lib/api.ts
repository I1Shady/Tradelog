import type { ChecklistItem, Trade, TradeColumnSettings } from "@/types/types";

const API_BASE_URL = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
function getApiUrl() {
  // Production requests use the same-origin /api proxy configured in front/vercel.json.
  // Set VITE_API_URL only for local development or a direct API origin.
  return API_BASE_URL;
}
async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `Request failed: ${response.status}`;
    try { const body = await response.json(); if (body.error || body.message) message = body.error || body.message; } catch { /* use fallback */ }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}
const requestHeaders = { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" };

export async function getTrades(): Promise<Trade[]> {
  return handleResponse(await fetch(`${getApiUrl()}/api/trades`, { credentials: "include" }));
}
export async function getTrade(id: number): Promise<Trade> {
  return handleResponse(await fetch(`${getApiUrl()}/api/trades/${id}`, { credentials: "include" }));
}
export async function deleteTrade(id: number): Promise<{ success: boolean; id: number }> {
  return handleResponse(await fetch(`${getApiUrl()}/api/trades/${id}`, {
    method: "DELETE", credentials: "include", headers: requestHeaders,
  }));
}

export async function updateTrade(id: number, trade: Trade): Promise<Trade> {
  return handleResponse(await fetch(`${getApiUrl()}/api/trades/${id}`, {
    method: "PUT", credentials: "include", headers: requestHeaders, body: JSON.stringify(trade),
  }));
}

export async function updateAccountBalance(initialBalance: number): Promise<{ user: { initialBalance: number } }> {
  return handleResponse(await fetch(`${getApiUrl()}/api/account`, {
    method: "PUT", credentials: "include", headers: requestHeaders,
    body: JSON.stringify({ initialBalance }),
  }));
}

export async function getUserSettings(): Promise<{ checklistItems: ChecklistItem[]; columnSettings: TradeColumnSettings }> {
  return handleResponse(await fetch(`${getApiUrl()}/api/settings`, { credentials: "include" }));
}

export async function updateUserSettings(checklistItems: ChecklistItem[]): Promise<{ checklistItems: ChecklistItem[] }> {
  return handleResponse(await fetch(`${getApiUrl()}/api/settings`, {
    method: "PUT", credentials: "include", headers: requestHeaders,
    body: JSON.stringify({ checklistItems }),
  }));
}

export async function updateTradeColumnSettings(columnSettings: TradeColumnSettings): Promise<{ columnSettings: TradeColumnSettings }> {
  return handleResponse(await fetch(`${getApiUrl()}/api/settings/columns`, {
    method: "PUT", credentials: "include", headers: requestHeaders,
    body: JSON.stringify({ columnSettings }),
  }));
}
