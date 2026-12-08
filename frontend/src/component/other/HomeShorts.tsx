"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, Clapperboard } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import FeedCard from "@/component/common/FeedCard";
import type { VideoFeed } from "@/types";

export default function HomeShorts({ feed }: { feed: VideoFeed | null }) {
  const clips = feed?.data.filter((video) => video.type === "short") ?? [];
  const track = useRef<HTMLDivElement>(null);
  const id = useId();
  const [edges, setEdges] = useState({ previous: false, next: false });

  function updateEdges() {
    const element = track.current;
    if (!element) return;
    const previous = element.scrollLeft > 2;
    const next = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
    setEdges((current) => current.previous === previous && current.next === next ? current : { previous, next });
  }

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(element);
    updateEdges();
    return () => observer.disconnect();
  }, [clips.length]);

  function move(direction: -1 | 1) {
    const element = track.current;
    if (!element) return;
    const [first, second] = element.children;
    const step = first instanceof HTMLElement && second instanceof HTMLElement
      ? second.offsetLeft - first.offsetLeft : element.clientWidth;
    element.scrollBy({ left: direction * step });
  }
  if (!clips.length) return null;

  return <section className="home-shorts" aria-labelledby="home-shorts-title">
    <div className="feed-heading home-shorts-heading">
      <h2 id="home-shorts-title" className="home-section-title"><Clapperboard aria-hidden="true" />Shorts</h2>
      <div className="home-shorts-actions">
        {(edges.previous || edges.next) && <div className="home-shorts-arrows" role="group" aria-label="Scroll Shorts">
          <button type="button" className="icon-button" aria-label="Previous Shorts" aria-controls={id} disabled={!edges.previous} onClick={() => move(-1)}>
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label="Next Shorts" aria-controls={id} disabled={!edges.next} onClick={() => move(1)}>
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </div>}
        <Link href="/shorts" className="action-button">View all Shorts</Link>
      </div>
    </div>
    <div id={id} ref={track} className="home-shorts-grid shorts-grid" onScroll={updateEdges}>
      {clips.map((video) => <FeedCard video={video} key={video._id} />)}
    </div>
  </section>;
}
