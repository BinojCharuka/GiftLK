import type { CartItem } from "@/types";

export type PendingAuthAction =
  | { type: "wishlist"; productId: string }
  | { type: "follow"; shopId: string }
  | { type: "addToCart"; item: Omit<CartItem, "id"> }
  | { type: "chat"; shopId: string; subject?: string };

export interface StoredPendingAuth {
  returnTo: string;
  action?: PendingAuthAction;
  createdAt: number;
}

const STORAGE_KEY = "giftlk_pending_auth_action";
const MAX_AGE_MS = 30 * 60 * 1000;

export function sanitizeReturnPath(rawPath?: string | null): string {
  if (!rawPath) return "/";
  const trimmed = rawPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return "/";
  }
  try {
    const parsed = new URL(trimmed, "https://giftlk.local");
    if (parsed.origin !== "https://giftlk.local") return "/";
    const cleanPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (
      !cleanPath.startsWith("/") ||
      cleanPath.startsWith("//") ||
      parsed.pathname === "/auth" ||
      parsed.pathname.startsWith("/auth/")
    ) {
      return "/";
    }
    return cleanPath;
  } catch {
    return "/";
  }
}

export function savePendingAuthIntent(intent: {
  returnTo: string;
  action?: PendingAuthAction;
}) {
  if (typeof window === "undefined") return;
  try {
    const payload: StoredPendingAuth = {
      returnTo: sanitizeReturnPath(intent.returnTo),
      action: intent.action,
      createdAt: Date.now(),
    };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function peekPendingAuthIntent(): StoredPendingAuth | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPendingAuth;
    if (Date.now() - (parsed.createdAt || 0) > MAX_AGE_MS) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return {
      ...parsed,
      returnTo: sanitizeReturnPath(parsed.returnTo),
    };
  } catch {
    return null;
  }
}

export function consumePendingAuthIntent(): StoredPendingAuth | null {
  const item = peekPendingAuthIntent();
  if (typeof window !== "undefined") {
    window.sessionStorage.removeItem(STORAGE_KEY);
  }
  return item;
}

export function clearPendingAuthIntent() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(STORAGE_KEY);
}
