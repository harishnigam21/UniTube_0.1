export type ApiResult<T> =
  | { success: true; data: T; status: number; error?: undefined; code?: undefined }
  | { success: false; data: { message?: string; error?: string; code?: string; retryAfterMs?: number } | null; status: number; error: string; code?: string };

async function request<T>(path: string, options: RequestInit): Promise<ApiResult<T>> {
  try {
    const authRoute = ["login", "logout", "refresh", "google_login", "register", "forgot_password", "email_code"].includes(path);
    const response = await fetch(authRoute ? "/api/auth/" + path : "/api/backend/" + path, {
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

let reconnect: Promise<ApiResult<unknown>> | undefined;

export async function apiRequest<T>(path: string, method = "GET", body: unknown = null, customHeaders: HeadersInit = {}): Promise<ApiResult<T>> {
  const headers = new Headers(customHeaders);
  const payload = body instanceof FormData ? body : body == null ? null : JSON.stringify(body);
  if (typeof payload === "string" && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const options = { method, headers, body: payload };
  const response = await request<T>(path, options);
  if (method !== "GET" || response.success || response.code !== "TOKEN_EXPIRED" || headers.has("Authorization") || path === "refresh") return response;

  // The access cookie may expire between the proxy and backend checks.
  reconnect ??= request("refresh", { method: "GET", cache: "no-store" }).finally(() => { reconnect = undefined; });
  const session = await reconnect;
  if (session.success === false) return session;
  return request<T>(path, options);
}
