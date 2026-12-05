"use client";

import Link from "next/link";
import { brand } from "@/brand";
import { mediaUrl, stillThumbnailUrl } from "@/config";
import type { VideoSummary } from "@/types";
import { thumbnailTintProps } from "@/utils/thumbnailTint";
import { getDaysBetween } from "@/utils/getDate";
import { millifyNum } from "@/utils/millify";

export default function FeedCard({ video }: { video: VideoSummary }) {
  const channel = video.channel_id;
  return <article className="feed-card thumbnail-tint">
    <Link href={(video.type === "short" ? "/shorts?v=" : "/watch?v=") + encodeURIComponent(video._id)} className="feed-card-link">
      <div className="feed-thumbnail">
        {video.thumbnail && <img src={stillThumbnailUrl(video.thumbnail)} alt="" loading="lazy" {...thumbnailTintProps} />}
        {video.duration && <span className="duration">{video.duration}</span>}
      </div>
      <div className="feed-card-details">
        <span className="avatar">{channel?.channelPicture ? <img src={mediaUrl(channel.channelPicture)} alt="" loading="lazy" /> : channel?.channelName?.[0] ?? "U"}</span>
        <div><h2>{video.title}</h2><p>{channel?.channelName ?? brand.name + " creator"}</p><p>{millifyNum(video.views ?? 0)} views <span aria-hidden="true">·</span> <span suppressHydrationWarning>{getDaysBetween(video.postedAt)}</span></p></div>
      </div>
    </Link>
  </article>;
}
