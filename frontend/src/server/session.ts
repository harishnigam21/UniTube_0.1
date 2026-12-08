import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import type { UserInfo } from "@/types";
import { accessCookie, internalBackend, refreshCookie, validAccessToken } from "./authConfig";

export const getAccessToken = cache(async () => {
  const cookieStore = await cookies();
  const token = cookieStore.get(accessCookie)?.value;
  return validAccessToken(token, cookieStore.get(refreshCookie)?.value) ? token : undefined;
});

export const getServerSession = cache(async (): Promise<{ userInfo: UserInfo } | null> => {
  const response = await serverRequest<{ userInfo: UserInfo }>("session");
  return response.data;
});

export async function serverRequest<T>(path: string, allowGuest = false): Promise<{ data: T | null; status: number }> {
  const token = await getAccessToken();
  if (!token && !allowGuest) return { data: null, status: 401 };
  try {
    const result = await fetch(internalBackend + "/" + path, {
      headers: token ? { Authorization: "Bearer " + token } : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    return { data: result.ok ? await result.json() : null, status: result.status };
  } catch {
    return { data: null, status: 503 };
  }
}
