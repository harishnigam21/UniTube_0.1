import { redirect } from "next/navigation";
import Video from "@/component/Player/Video";
import { serverRequest } from "@/server/session";
import { fetchVideoFeed } from "@/server/videoFeed";
import { pageRequestError } from "@/server/pageRequestError";
import type { CommentData, VideoDetail } from "@/types";

export default async function WatchPage({ searchParams }: { searchParams: Promise<{ v?: string | string[] }> }) {
  const { v } = await searchParams;
  if (v === undefined) return <p className="feed-empty">Choose a video to start watching.</p>;
  if (typeof v !== "string" || !/^[a-f0-9]{24}$/i.test(v)) pageRequestError(404, "/watch");
  const comments = serverRequest<{ data: CommentData[] }>("comment/" + v, true).then((response) => response.data?.data ?? null);
  const recommendations = fetchVideoFeed("type=video&limit=6").then((feed) => feed?.data ?? null);
  const post = await serverRequest<{ data: VideoDetail }>("post/" + v, true);
  if (!post.data) pageRequestError(post.status, "/watch?v=" + v);
  if (post.data.data.type === "short") redirect("/shorts?v=" + v);

  return <Video key={v} video={post.data.data}
    comments={comments} recommendations={recommendations} />;
}
