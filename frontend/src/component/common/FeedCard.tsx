"use client";

import Link from "next/link";
import { brand } from "@/brand";
import { mediaUrl, stillThumbnailUrl } from "@/config";
import type { VideoSummary } from "@/types";
import ImageWithFallback from "./ImageWithFallback";
import RelativeTime from "@/component/common/RelativeTime";
import { millifyNum } from "@/utils/millify";
import PostCardMenu from "./PostCardMenu";
import type { MenuAction } from "./ActionMenu";

export default function FeedCard({ video, actions, inWatchLater }: { video: VideoSummary; actions?: MenuAction[]; inWatchLater?: boolean }) {
  const channel = video.channel_id;
  const creator = channel?.channelName ?? brand.name + " creator";
  const href = (video.type === "short" ? "/shorts?v=" : "/watch?v=") + encodeURIComponent(video._id);
  return (
    <article className="feed-card thumbnail-tint" data-post-type={video.type}>
      <Link href={href} className="feed-card-link" tabIndex={-1} aria-hidden="true">
        <div className="feed-thumbnail">
          <ImageWithFallback src={video.thumbnail && stillThumbnailUrl(video.thumbnail)} name={video.title} loading="lazy" tint />
          {video.duration && <span className="duration">{video.duration}</span>}
        </div>
      </Link>
      <div className="feed-card-byline">
        <Link href={href} className="feed-card-details">
          <span className="avatar">
            <ImageWithFallback src={channel?.channelPicture && mediaUrl(channel.channelPicture)} name={creator} loading="lazy" />
          </span>
          <div className="feed-card-text">
            <h2>{video.title}</h2>
            <p className="feed-card-creator">{creator}</p>
            <p className="feed-card-stats">
              <span>{millifyNum(video.views ?? 0)} views</span>
              <RelativeTime timestamp={video.createdAt} fallback={video.postedAt} />
            </p>
          </div>
        </Link>
        <PostCardMenu postId={video._id} postType={video.type} title={video.title} actions={actions} inWatchLater={inWatchLater} />
      </div>
    </article>
  );
}
