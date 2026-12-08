import { Suspense } from "react";
import ShortsPlayer from "@/component/Player/ShortsPlayer";
import ShortsLoading from "./loading";
import { fetchVideoFeed } from "@/server/videoFeed";
import { serverRequest } from "@/server/session";
import type { VideoDetail } from "@/types";

async function Queue({ searchParams }: { searchParams: Promise<{ v?: string | string[] }> }) {
  const { v } = await searchParams;
  const initialId = typeof v === "string" && /^[a-f0-9]{24}$/i.test(v) ? v : null;
  const feedRequest = fetchVideoFeed("type=short&limit=8");
  const explicitPost = initialId ? serverRequest<{ data: VideoDetail }>("post/" + initialId, true) : null;
  const feed = await feedRequest;
  const firstId = initialId ?? feed?.data.find((post) => post.type === "short")?._id;
  const post = explicitPost ? await explicitPost
    : firstId ? await serverRequest<{ data: VideoDetail }>("post/" + firstId, true) : null;
  const initialVideo = post?.data?.data.type === "short" ? post.data.data : null;
  return <ShortsPlayer key={initialId ?? "latest"} initialId={initialId} initialFeed={feed} initialVideo={initialVideo} />;
}

export default function ShortsPage({ searchParams }: { searchParams: Promise<{ v?: string | string[] }> }) {
  return <Suspense fallback={<ShortsLoading />}><Queue searchParams={searchParams} /></Suspense>;
}
