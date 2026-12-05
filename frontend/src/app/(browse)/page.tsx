import Home from "@/Home";
import { getServerSession, internalBackend } from "@/server/session";
import type { VideoFeed } from "@/types";

type FeedParams = Record<string, string | string[] | undefined>;

async function fetchInitialFeed(filterKey: string): Promise<VideoFeed | null> {
  const session = await getServerSession();
  if (!session) return null;
  try {
    const response = await fetch(internalBackend + "/posts?" + filterKey, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      redirect: "error",
      headers: { Authorization: "Bearer " + session.acTk },
    });
    if (!response.ok) return null;
    return await response.json() as VideoFeed;
  } catch {
    return null;
  }
}

export default async function FeedPage({ searchParams }: { searchParams: Promise<FeedParams> }) {
  const params = await searchParams;
  const category = typeof params.category === "string" ? params.category : null;
  const type = typeof params.type === "string" ? params.type : null;
  const query = typeof params.q === "string" ? params.q : null;
  const filter = new URLSearchParams({ limit: "9", type: type || "video" });
  if (category) filter.set("category", category);
  if (query) filter.set("q", query);
  const filterKey = filter.toString();
  const initialFeed = await fetchInitialFeed(filterKey);
  return <Home key={filterKey} filterKey={filterKey} initialFeed={initialFeed} category={category} type={type} query={query} />;
}
