import { apiFetch, ApiRequestError } from "@/lib/api/client";
import {
  clearTokens,
  getRefreshToken,
  setTokens,
} from "@/lib/auth/session";
import { assertApiUrl } from "@/lib/config";
import type { AuthResponse, PublicUser } from "@/lib/types";

export async function login(email: string, password: string) {
  const data = await apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
    auth: false,
  });
  await setTokens(data.accessToken, data.refreshToken);
  return data;
}

export async function logout() {
  try {
    await apiFetch("/auth/logout", { method: "POST", auth: false });
  } finally {
    await clearTokens();
  }
}

export async function refreshSession() {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) {
    throw new ApiRequestError(401, "Refresh token missing");
  }
  const base = assertApiUrl();
  const res = await fetch(`${base}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  const data = (await res.json().catch(() => ({}))) as AuthResponse & {
    error?: string;
  };
  if (!res.ok || !data.accessToken) {
    await clearTokens();
    throw new ApiRequestError(
      res.status,
      data.error || "Failed to refresh session",
    );
  }
  await setTokens(data.accessToken, data.refreshToken);
  return data;
}

export async function getMe() {
  return apiFetch<{ user: PublicUser & Record<string, unknown> }>("/auth/me");
}
