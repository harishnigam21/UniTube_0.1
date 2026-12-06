import Link from "next/link";
import PageSkeleton, { VideoCardSkeleton } from "../other/PageSkeleton";
import FeedCard from "../common/FeedCard";
import { useEffect, useState } from "react";
import { stillThumbnailUrl } from "@/config";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import useApi from "@/hooks/Api";
import { selectRecommendations } from "@/store/Selectors/videoSelectors";
import { useAppSelector } from "@/store/hooks";
import type { VideoFeed, VideoSummary } from "@/types";

export default function VideoRecommendation({ id, tags, theater, initialRecommendations }: { id: string; tags?: string[]; theater?: boolean; initialRecommendations: VideoSummary[] | null }) {
  const recommendations = useAppSelector((state) => selectRecommendations(state, tags, id));
  const [fallback, setFallback] = useState<VideoSummary[]>([]);
  const { data, error, sendRequest } = useApi();
  const hasRecommendations = recommendations.length > 0;

  useEffect(() => {
    if (hasRecommendations || initialRecommendations) return;
    let active = true;
    sendRequest<VideoFeed>("posts?type=video&limit=6", "GET", null, {}, false).then((result) => {
      if (active && result.success) setFallback(result.data.data);
    });
    return () => { active = false; };
  }, [hasRecommendations, initialRecommendations, sendRequest]);

  const items = hasRecommendations ? recommendations : (initialRecommendations ?? fallback).filter((video) => video._id !== id);
  if (!hasRecommendations && initialRecommendations === null && data === null && !error) {
    return <aside className="watch-recommendations" aria-label="Recommended videos">
      <h2>Up next</h2>
      {theater ? <div className="video-grid video-grid-wide" role="status" aria-label="Loading recommendations">
        {Array.from({ length: 6 }, (_, index) => <VideoCardSkeleton key={index} />)}
      </div> : <PageSkeleton layout="recommendations" label="Loading recommendations" />}
    </aside>;
  }
  if (!items.length) return null;

  return <aside className="watch-recommendations" aria-label="Recommended videos">
    <h2>Up next</h2>
    {theater ? <div className="video-grid video-grid-wide">
      {items.map((video) => <FeedCard video={video} key={video._id} />)}
    </div> : items.map((video) => <Link className="thumbnail-tint" key={video._id} href={"/watch?v=" + encodeURIComponent(video._id)}>
      <div className="feed-thumbnail">
        <ImageWithFallback src={video.thumbnail && stillThumbnailUrl(video.thumbnail)} name={video.title} loading="lazy" tint />
        {video.duration && <span className="duration">{video.duration}</span>}
      </div>
      <div><strong>{video.title}</strong><p>{video.channel_id?.channelName}</p></div>
    </Link>)}
  </aside>;
}
