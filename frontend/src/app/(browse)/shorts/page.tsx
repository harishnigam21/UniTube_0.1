import { Suspense } from "react";
import ShortsPlayer from "@/component/Player/ShortsPlayer";
import ShortsLoading from "./loading";
import { fetchVideoFeed } from "@/server/videoFeed";

async function Queue({ searchParams }: { searchParams: Promise<{ v?: string | string[] }> }) {
  const { v } = await searchParams;
  const initialId = typeof v === "string" && /^[a-f0-9]{24}$/i.test(v) ? v : null;
  const feed = await fetchVideoFeed("type=short&limit=8");
  return <ShortsPlayer key={initialId ?? "latest"} initialId={initialId} initialFeed={feed} />;
}

export default function ShortsPage({ searchParams }: { searchParams: Promise<{ v?: string | string[] }> }) {
  return <Suspense fallback={<ShortsLoading />}><Queue searchParams={searchParams} /></Suspense>;
}
