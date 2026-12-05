import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { backendHost } from "@/config";
import type { UserInfo } from "@/types";

export const internalBackend = (process.env.BACKEND_INTERNAL_URL || backendHost).replace(/\/$/, "");

export const getServerSession = cache(async (): Promise<{ acTk: string; userInfo: UserInfo } | null> => {
  const token = (await cookies()).get("jwt")?.value;
  if (!token) return null;
  try {
    const result = await fetch(internalBackend + "/refresh", {
      headers: { Cookie: "jwt=" + encodeURIComponent(token) },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!result.ok) return null;
    const session = await result.json();
    if (typeof session.acTk !== "string" || !session.acTk || typeof session.userInfo?._id !== "string") return null;
    return session;
  } catch {
    return null;
  }
});
