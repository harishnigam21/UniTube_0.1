"use client";

import Link from "next/link";
import { brand } from "@/brand";
import { Clapperboard, Film, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mediaUrl } from "./config";
import useApi from "./hooks/Api";
import { usePageContext } from "./navigation";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import { setCategories, setItems } from "./store/Slices/videoSlice";
import type { VideoFeed, VideoSummary } from "./types";
import { getDaysBetween } from "./utils/getDate";
import { millifyNum } from "./utils/millify";

interface HomeProps {
  filterKey: string;
  initialFeed: VideoFeed | null;
  category: string | null;
  type: string | null;
  query: string | null;
}

export default function Home({ filterKey, initialFeed, category, type, query }: HomeProps) {
  const { sendRequest } = useApi();
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector((state) => state.user.loginStatus);
  const { setSidebarToggle, setShowCategory } = usePageContext();
  const requestGeneration = useRef(0);
  const [cursor, setCursor] = useState<string | null>(initialFeed?.nextCursor ?? null);
  const [items, setVideos] = useState<VideoSummary[]>(initialFeed?.data ?? []);
  const [state, setState] = useState<"loading" | "ready" | "error" | "guest">(initialFeed ? "ready" : "loading");
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreError, setMoreError] = useState(false);

  useEffect(() => {
    setSidebarToggle({ status: true, type: "type1" });
    setShowCategory(true);
    return () => setShowCategory(false);
  }, [setSidebarToggle, setShowCategory]);

  useEffect(() => {
    if (initialFeed) {
      dispatch(setItems({ posts: initialFeed.data }));
      dispatch(setCategories({ categories: initialFeed.categories }));
      return;
    }
    if (!signedIn) { setState("guest"); return; }
    let active = true;
    requestGeneration.current += 1;
    setMoreLoading(false);
    setVideos([]);
    setCursor(null);
    setMoreError(false);
    setState("loading");
    sendRequest<VideoFeed>("posts?" + filterKey, "GET", null, {}, false).then((result) => {
      if (!active) return;
      if (!result.success) {
        setState([401, 403, 421].includes(result.status) && !signedIn ? "guest" : "error");
        return;
      }
      setVideos(result.data.data);
      setCursor(result.data.nextCursor);
      dispatch(setItems({ posts: result.data.data }));
      dispatch(setCategories({ categories: result.data.categories }));
      setState("ready");
    });
    return () => { active = false; };
  }, [dispatch, filterKey, initialFeed, sendRequest, signedIn]);

  async function loadMore() {
    if (!cursor || moreLoading) return;
    const generation = requestGeneration.current;
    setMoreLoading(true);
    setMoreError(false);
    const next = new URLSearchParams(filterKey);
    next.set("cursor", cursor);
    const result = await sendRequest<VideoFeed>("posts?" + next, "GET", null, {}, false);
    if (requestGeneration.current !== generation) return;
    setMoreLoading(false);
    if (!result.success) {
      setMoreError(true);
      return;
    }
    const existing = new Set(items.map((video) => video._id));
    const videos = [...items, ...result.data.data.filter((video) => !existing.has(video._id))];
    setVideos(videos);
    setCursor(result.data.nextCursor);
    dispatch(setItems({ posts: videos }));
  }

  const title = query ? `Results for “${query}”` : type === "short" ? "Shorts" : type === "podcast" ? "Podcasts" : category && category !== "All" ? category : "Latest videos";
  return (
    <section className="video-feed" aria-label={title}>
      <div className="feed-heading"><h1>{title}</h1></div>
      {state === "loading" ? <div className="video-grid" role="status" aria-label="Loading videos">{Array.from({ length: 6 }, (_, index) => <div className="video-skeleton" key={index}><div /><span /><span /></div>)}</div>
        : state === "guest" ? <div className="feed-empty"><Film size={38} /><h2>Sign in to watch and explore</h2><Link className="action-button" href="/login">Sign in</Link></div>
        : state === "error" ? <div className="feed-empty" role="alert"><Film size={38} /><h2>Videos couldn’t load</h2><button className="action-button" onClick={() => window.location.reload()}>Try again</button></div>
        : items.length === 0 ? <div className="feed-empty"><Clapperboard size={38} /><h2>{query ? "No matching videos" : "No videos here yet"}</h2>{query ? <Link href="/" className="action-button">Browse all videos</Link> : signedIn && <Link href="/post/create" className="action-button">Create a post</Link>}</div>
        : <>
          <div className={type === "short" ? "video-grid shorts-grid" : "video-grid"}>
            {items.map((video) => <FeedCard key={video._id} video={video} />)}
          </div>
          {cursor && <div className="feed-pagination">
            <button type="button" className="action-button" disabled={moreLoading} onClick={loadMore}>{moreLoading ? "Loading…" : "Load more"}</button>
            {moreError && <p role="alert">Couldn’t load more videos. Try again.</p>}
          </div>}
        </>}
    </section>
  );
}

function FeedCard({ video }: { video: VideoSummary }) {
  const channel = video.channel_id;
  return <article className="feed-card">
    <Link href={"/watch?v=" + encodeURIComponent(video._id)} className="feed-card-link">
      <div className="feed-thumbnail">
        {video.thumbnail && <img src={mediaUrl(video.thumbnail)} alt="" loading="lazy" />}
        <span className="thumbnail-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span>
        {video.duration && <span className="duration">{video.duration}</span>}
      </div>
      <div className="feed-card-details">
        <span className="avatar">{channel?.channelPicture ? <img src={mediaUrl(channel.channelPicture)} alt="" loading="lazy" /> : channel?.channelName?.[0] ?? "U"}</span>
        <div><h2>{video.title}</h2><p>{channel?.channelName ?? brand.name + " creator"}</p><p>{millifyNum(video.views ?? 0)} views <span aria-hidden="true">·</span> <span suppressHydrationWarning>{getDaysBetween(video.postedAt)}</span></p></div>
      </div>
    </Link>
  </article>;
}
