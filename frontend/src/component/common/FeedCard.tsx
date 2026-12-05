"use client";

import Link from "next/link";
import { brand } from "@/brand";
import { mediaUrl, stillThumbnailUrl } from "@/config";
import type { VideoSummary } from "@/types";
import ImageWithFallback from "./ImageWithFallback";
import { getDaysBetween } from "@/utils/getDate";
import { millifyNum } from "@/utils/millify";

export default function FeedCard({ video }: { video: VideoSummary }) {
  const channel = video.channel_id;
  const creator = channel?.channelName ?? brand.name + " creator";
  return (
    <article className="feed-card thumbnail-tint">
      <Link
        href={
          (video.type === "short" ? "/shorts?v=" : "/watch?v=") +
          encodeURIComponent(video._id)
        }
        className="feed-card-link"
      >
        <div className="feed-thumbnail">
          <ImageWithFallback src={video.thumbnail && stillThumbnailUrl(video.thumbnail)} name={video.title} loading="lazy" tint />
          {video.duration && <span className="duration">{video.duration}</span>}
        </div>
        <div className="feed-card-details">
          <span className="avatar">
            <ImageWithFallback src={channel?.channelPicture && mediaUrl(channel.channelPicture)} name={creator} loading="lazy" />
          </span>
          <div>
            <h2>{video.title}</h2>
            <p>{creator}</p>
            <p>
              {millifyNum(video.views ?? 0)} views{" "}
              <span aria-hidden="true">·</span>{" "}
              <span suppressHydrationWarning>
                {getDaysBetween(video.postedAt)}
              </span>
            </p>
          </div>
        </div>
      </Link>
    </article>
  );
}
