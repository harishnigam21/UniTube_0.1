import Link from "next/link";
import { Clapperboard } from "lucide-react";
import FeedCard from "@/component/common/FeedCard";
import type { VideoFeed } from "@/types";

export default function HomeShorts({ feed }: { feed: VideoFeed | null }) {
  const clips = feed?.data.filter((video) => video.type === "short") ?? [];
  if (!clips.length) return null;

  return <section className="home-shorts" aria-labelledby="home-shorts-title">
    <div className="feed-heading home-shorts-heading">
      <h2 id="home-shorts-title" className="home-section-title"><Clapperboard aria-hidden="true" />Shorts</h2>
      <Link href="/shorts" className="action-button">View all Shorts</Link>
    </div>
    <div className="home-shorts-grid shorts-grid">
      {clips.map((video) => <FeedCard video={video} key={video._id} />)}
    </div>
  </section>;
}
