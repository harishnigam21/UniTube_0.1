import { backendHost } from "./config";
import type { UserInfo } from "./types";

export type ApiResult<T> =
  | { success: true; data: T; status: number; error?: undefined; code?: undefined }
  | { success: false; data: { message?: string; error?: string; code?: string; retryAfterMs?: number } | null; status: number; error: string; code?: string };

interface Session { acTk: string; userInfo: UserInfo }
const authEndpoints = new Set(["login", "register", "refresh", "logout", "forgot_password"]);
let refreshInFlight: { token: string | null; promise: Promise<ApiResult<Session>> } | undefined;
let lastRenewal: { previous: string | null; current: string } | undefined;

function accessToken(): string | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("acTk") ?? "null");
    return typeof stored === "string" && stored ? stored : null;
  } catch {
    return null;
  }
}

function tokenUser(token: string | null): string | undefined {
  try {
    const payload = token?.split(".")[1];
    if (!payload) return undefined;
    const decoded = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof decoded.id === "string" ? decoded.id : undefined;
  } catch {
    return undefined;
  }
}

function sessionEnded(): ApiResult<never> {
  return { success: false, data: null, status: 401, code: "SESSION_EXPIRED", error: "Sign in to continue." };
}

async function request<T>(path: string, options: RequestInit): Promise<ApiResult<T>> {
  try {
    const authRoute = path === "login" || path === "logout" || path === "refresh";
    const response = await fetch(authRoute ? "/api/auth/" + path : backendHost + "/" + path, {
      ...options,
      credentials: "include",
      signal: AbortSignal.timeout(options.body instanceof FormData ? 600_000 : 30_000),
    });
    const data = await response.json().catch((): null => null);
    if (!response.ok) {
      return { success: false, data, status: response.status, code: data?.code, error: data?.message || data?.error || "Request failed." };
    }
    if (data === null && response.status !== 204) {
      return { success: false, data: null, status: 502, error: "The server returned an unreadable response." };
    }
    return { success: true, data, status: response.status };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return { success: false, data: null, status: 504, error: "The request timed out. Check whether it completed before trying again." };
    }
    return { success: false, data: null, status: 503, error: "Unable to contact the server." };
  }
}

function renewSession(token: string | null): Promise<ApiResult<Session>> {
  if (refreshInFlight?.token === token) return refreshInFlight.promise;

  const promise = request<Session>("refresh", { method: "GET", cache: "no-store" }).then((result): ApiResult<Session> => {
    if (accessToken() !== token) return sessionEnded();
    if (!result.success) {
      if (result.status === 401 || result.status === 403) {
        localStorage.removeItem("acTk");
        return sessionEnded();
      }
      return result;
    }
    if (typeof result.data.acTk !== "string" || !result.data.acTk) {
      return { success: false, data: null, status: 502, error: "Invalid session response." } as const;
    }
    const previousUser = tokenUser(token);
    if (previousUser && tokenUser(result.data.acTk) !== previousUser) {
      localStorage.removeItem("acTk");
      return sessionEnded();
    }
    localStorage.setItem("acTk", JSON.stringify(result.data.acTk));
    lastRenewal = { previous: token, current: result.data.acTk };
    return result;
  }).finally(() => {
    if (refreshInFlight?.promise === promise) refreshInFlight = undefined;
  });
  refreshInFlight = { token, promise };
  return promise;
}

export async function apiRequest<T>(path: string, method = "GET", body: unknown = null, customHeaders: HeadersInit = {}, allowMissingTokenRefresh = true): Promise<ApiResult<T>> {
  const endpoint = path.split("?")[0];
  const token = accessToken();
  if (endpoint === "refresh" && method === "GET") return renewSession(token) as Promise<ApiResult<T>>;
  const headers = new Headers(customHeaders);
  const managedAuth = !headers.has("Authorization") && !authEndpoints.has(endpoint);
  if (managedAuth && token) headers.set("Authorization", "Bearer " + token);
  const payload = body instanceof FormData ? body : body == null ? null : JSON.stringify(body);
  if (typeof payload === "string" && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const options = { method, headers, body: payload };
  const response = await request<T>(path, options);
  if (response.success || !managedAuth) return response;
  if (response.code === "SESSION_EXPIRED" || response.code === "INVALID_ACCESS_TOKEN") {
    if (accessToken() === token) localStorage.removeItem("acTk");
    return response;
  }
  if (response.code !== "TOKEN_EXPIRED" && response.status !== 421 &&
      !(response.code === "AUTH_REQUIRED" && !token && allowMissingTokenRefresh)) return response;

  // These responses come from auth middleware, before the handler can write anything.
  let replacement = accessToken();
  if (replacement === token) {
    const renewed = await renewSession(token);
    if (renewed.success === false) return renewed;
    replacement = renewed.data.acTk;
  } else if (lastRenewal?.previous !== token || lastRenewal?.current !== replacement) {
    return sessionEnded();
  }
  if (!replacement || accessToken() !== replacement) return sessionEnded();
  headers.set("Authorization", "Bearer " + replacement);
  return request<T>(path, options);
}
