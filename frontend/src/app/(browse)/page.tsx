import { Suspense } from "react";
import Home from "@/Home";
import HomeShorts from "@/component/other/HomeShorts";
import HomeFeedSkeleton, { homeShortLimit, homeVideoLimit } from "@/component/other/HomeFeedSkeleton";
import PageSkeleton from "@/component/other/PageSkeleton";
import { fetchVideoFeed } from "@/server/videoFeed";

type FeedParams = Record<string, string | string[] | undefined>;

export default async function FeedPage({ searchParams }: { searchParams: Promise<FeedParams> }) {
  const params = await searchParams;
  const category = typeof params.category === "string" ? params.category : null;
  const type = typeof params.type === "string" ? params.type : null;
  const query = typeof params.q === "string" ? params.q : null;
  const mixedFeed = !type && !query && (!category || category === "All");
  const filter = new URLSearchParams({ limit: String(homeVideoLimit), type: type || "video" });
  if (category) filter.set("category", category);
  if (query) filter.set("q", query);
  if (mixedFeed) filter.set("personalized", "1");
  const filterKey = filter.toString();
  return (
    <Suspense key={filterKey} fallback={mixedFeed ? <HomeFeedSkeleton /> : <PageSkeleton label="Loading videos" shorts={type === "short"} />}>
      <FeedContent filterKey={filterKey} category={category} type={type} query={query} mixedFeed={mixedFeed} />
    </Suspense>
  );
}

async function FeedContent({ filterKey, category, type, query, mixedFeed }: {
  filterKey: string;
  category: string | null;
  type: string | null;
  query: string | null;
  mixedFeed: boolean;
}) {
  const [initialFeed, shortsFeed] = await Promise.all([
    fetchVideoFeed(filterKey),
    mixedFeed ? fetchVideoFeed("type=short&limit=" + homeShortLimit) : null,
  ]);
  const shortsShelf = mixedFeed ? <HomeShorts feed={shortsFeed} /> : undefined;
  return <Home filterKey={filterKey} initialFeed={initialFeed} category={category} type={type} query={query} shortsShelf={shortsShelf} mixedFeed={mixedFeed} />;
}
