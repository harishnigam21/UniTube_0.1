import "server-only";
import { getServerSession, internalBackend } from "./session";
import type { VideoFeed } from "@/types";

export async function fetchVideoFeed(filter: string): Promise<VideoFeed | null> {
  const session = await getServerSession();
  if (!session) return null;
  try {
    const response = await fetch(internalBackend + "/posts?" + filter, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { Authorization: "Bearer " + session.acTk },
    });
    return response.ok ? await response.json() as VideoFeed : null;
  } catch {
    return null;
  }
}
