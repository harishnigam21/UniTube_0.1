import { Suspense } from "react";
import Home from "@/Home";
import PageSkeleton from "@/component/other/PageSkeleton";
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
  return (
    <Suspense key={filterKey} fallback={<PageSkeleton label="Loading videos" shorts={type === "short"} />}>
      <FeedContent filterKey={filterKey} category={category} type={type} query={query} />
    </Suspense>
  );
}

async function FeedContent({ filterKey, category, type, query }: {
  filterKey: string;
  category: string | null;
  type: string | null;
  query: string | null;
}) {
  const initialFeed = await fetchInitialFeed(filterKey);
  return <Home filterKey={filterKey} initialFeed={initialFeed} category={category} type={type} query={query} />;
}
