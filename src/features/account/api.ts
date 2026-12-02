import { getAccessToken } from "@/lib/auth";
import { parseAccount } from "./model";

export class AccountSessionError extends Error {
  constructor() { super("Your session has expired. Please sign in again."); }
}

async function requestAccount(
  signal: AbortSignal,
  update?: { name: string } | { phone: string },
) {
  const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!base) throw new Error("Account information is unavailable. Please try again later.");

  const token = await getAccessToken();
  if (!token) throw new AccountSessionError();

  const response = await fetch(`${base}/api/tenant/account`, {
    method: update === undefined ? "GET" : "PATCH",
    body: update === undefined ? undefined : JSON.stringify(update),
    headers: { ...(update === undefined ? {} : {"Content-Type": "application/json"}), Authorization: `Bearer ${token}`, Accept: "application/json" }, signal,
    cache: "no-store",
  });

  if (response.status === 401) throw new AccountSessionError();
  if (response.status === 403) throw new Error("Your account cannot access tenant information. Please contact your owner.");
  if (update !== undefined && !response.ok) throw new Error("Couldn’t save your account details. Please try again.");
  if (!response.ok) throw new Error("We couldn’t load your account. Please try again.");
  return response;
}

export async function fetchAccount(signal: AbortSignal) {
  const response = await requestAccount(signal);
  try { return parseAccount(await response.json()); }
  catch { throw new Error("We received incomplete account information. Please try again later."); }
}

export async function saveProfileName(name: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await requestAccount(controller.signal, { name });
    const profile = await response.json();
    if (profile?.name !== name) throw new Error("Couldn’t confirm the saved display name. Please retry.");
    return name;
  } finally {
    clearTimeout(timeout);
  }
}

export async function saveProfilePhone(phone: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await requestAccount(controller.signal, { phone });
    const result = await response.json();
    // The server normalises the number (e.g. +63 to 09), so keep what it saved.
    if (typeof result?.phone !== "string" || !result.phone) {
      throw new Error("Couldn’t confirm the saved phone number. Please retry.");
    }
    return result.phone as string;
  } finally {
    clearTimeout(timeout);
  }
}
