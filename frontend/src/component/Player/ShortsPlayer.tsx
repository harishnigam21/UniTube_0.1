"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { mediaUrl, stillThumbnailUrl } from "@/config";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import useApi from "@/hooks/Api";
import { useAppSelector } from "@/store/hooks";
import { usePageContext } from "@/navigation";
import type { VideoDetail, VideoFeed, VideoSummary } from "@/types";
import Loading from "../other/Loading";
import VideoInteractiveBar from "./VideoInteractiveBar";
import VideoComment from "./VideoComment";
import VideoPlayer from "./VideoPlayer";
import { millifyNum } from "@/utils/millify";
import ShortsSkeleton, { ShortActionsSkeleton, ShortStageSkeleton } from "./ShortsSkeleton";

interface Clip { id: string; summary?: VideoSummary }
const feedQuery = "posts?type=short&limit=8";

function clipsFrom(feed: VideoFeed | null, initialId: string | null): Clip[] {
  const clips = new Map<string, Clip>();
  if (initialId) clips.set(initialId, { id: initialId });
  for (const summary of feed?.data ?? []) {
    if (summary.type === "short") clips.set(summary._id, { id: summary._id, summary });
  }
  return [...clips.values()];
}

export default function ShortsPlayer({ initialId, initialFeed, initialVideo }: { initialId: string | null; initialFeed: VideoFeed | null; initialVideo: VideoDetail | null }) {
  const signedIn = useAppSelector((state) => state.user.loginStatus);
  const { setSidebarToggle } = usePageContext();
  const { sendRequest } = useApi();
  const [clips, setClips] = useState(() => clipsFrom(initialFeed, initialId));
  const [activeId, setActiveId] = useState(() => initialId ?? clips[0]?.id ?? null);
  const [cursor, setCursor] = useState(initialFeed?.nextCursor ?? null);
  const [loading, setLoading] = useState(!initialFeed);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState("");
  const [moreError, setMoreError] = useState("");
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const viewer = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const getFullscreenTarget = useCallback(() => viewer.current, []);
  const loadingMore = useRef(false);
  const index = clips.findIndex((clip) => clip.id === activeId);

  useEffect(() => {
    setSidebarToggle({ type: "type2", status: false });
  }, [setSidebarToggle]);

  useEffect(() => {
    if (initialFeed || !signedIn) return;
    let current = true;
    sendRequest<VideoFeed>(feedQuery, "GET", null, {}, false).then((result) => {
      if (!current) return;
      if (result.success) {
        const next = clipsFrom(result.data, initialId);
        setClips(next);
        setActiveId(initialId ?? next[0]?.id ?? null);
        setCursor(result.data.nextCursor);
      } else setError(result.error);
      setLoading(false);
    });
    return () => { current = false; };
  }, [initialFeed, initialId, sendRequest, signedIn]);

  useEffect(() => {
    const root = viewport.current;
    if (!root || !clips.length) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.find((entry) => entry.isIntersecting && entry.intersectionRatio >= .65);
      const id = (visible?.target as HTMLElement | undefined)?.dataset.clip;
      if (id) setActiveId(id);
    }, { root, threshold: .65 });
    for (const slide of root.querySelectorAll("[data-clip]")) observer.observe(slide);
    return () => observer.disconnect();
  }, [clips, signedIn]);

  useEffect(() => {
    if (!activeId) return;
    const url = new URL(window.location.href);
    if (url.pathname !== "/shorts" || url.searchParams.get("v") === activeId) return;
    url.searchParams.set("v", activeId);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [activeId]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore.current) return;
    loadingMore.current = true;
    setMoreLoading(true);
    setMoreError("");
    const result = await sendRequest<VideoFeed>(feedQuery + "&cursor=" + encodeURIComponent(cursor), "GET", null, {}, false);
    if (result.success) {
      setClips((previous) => {
        const existing = new Set(previous.map((clip) => clip.id));
        return [...previous, ...clipsFrom(result.data, null).filter((clip) => !existing.has(clip.id))];
      });
      setCursor(result.data.nextCursor === cursor ? null : result.data.nextCursor);
    } else setMoreError(result.error);
    loadingMore.current = false;
    setMoreLoading(false);
  }, [cursor, sendRequest]);

  useEffect(() => {
    if (index >= 0 && index >= clips.length - 2 && cursor && !moreError && !moreLoading) void loadMore();
  }, [clips.length, cursor, index, loadMore, moreError, moreLoading]);

  function move(direction: -1 | 1) {
    const destination = viewport.current?.children[index + direction] as HTMLElement | undefined;
    if (!destination || !viewport.current) return;
    viewport.current.scrollTo({
      top: destination.offsetTop,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  useEffect(() => {
    const container = viewer.current;
    const root = viewport.current;
    if (!container || !root) return;
    function restorePosition() {
      const slide = root.children[index] as HTMLElement | undefined;
      if (slide) root.scrollTo({ top: slide.offsetTop, behavior: "instant" });
      root.focus({ preventScroll: true });
    }
    container.addEventListener("fullscreenchange", restorePosition);
    return () => container.removeEventListener("fullscreenchange", restorePosition);
  }, [index, signedIn]);

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if ((event.target as HTMLElement).closest("dialog, input, textarea, select, [contenteditable]")) return;
    event.preventDefault();
    move(event.key === "ArrowUp" ? -1 : 1);
  }

  return (
    <section className="shorts-page" aria-label="Shorts">
      {!signedIn ? <div className="feed-empty"><h2>Sign in to watch Shorts</h2><Link className="action-button" href={"/login?next=" + encodeURIComponent(initialId ? "/shorts?v=" + initialId : "/shorts")}>Sign in</Link></div>
        : clips.length === 0 ? loading ? <ShortsSkeleton />
        : <div className="feed-empty" role={error ? "alert" : undefined}><h2>{error ? "Shorts couldn’t load" : "No shorts yet"}</h2>{error && <button className="action-button" type="button" onClick={() => window.location.reload()}>Try again</button>}</div>
        : <div className="shorts-viewer" ref={viewer} onKeyDown={handleKeys}>
          <div className="shorts-navigation" role="group" aria-label="Switch shorts">
            <button type="button" className="icon-button" aria-label="Previous short" disabled={index <= 0} onClick={() => move(-1)}><ArrowUp size={20} /></button>
            <button type="button" className="icon-button" aria-label="Next short" disabled={index < 0 || index >= clips.length - 1} onClick={() => move(1)}><ArrowDown size={20} /></button>
          </div>
          <div className="shorts-viewport" ref={viewport} tabIndex={0} aria-label="Shorts player. Use up and down arrows to switch videos.">
            {clips.map((clip) => <article className="shorts-slide" data-clip={clip.id} key={clip.id}>
              <div className="shorts-frame">
                {clip.id === activeId
                  ? <ActiveShort clip={clip} initialVideo={initialVideo?._id === clip.id ? initialVideo : null} muted={muted} setMuted={setMuted} volume={volume} setVolume={setVolume} getFullscreenTarget={getFullscreenTarget} />
                  : <div className="shorts-stage">
                    <ImageWithFallback className="shorts-stage-thumbnail" src={clip.summary?.thumbnail && stillThumbnailUrl(clip.summary.thumbnail)} name={clip.summary?.title} loading="lazy" />
                  </div>}
              </div>
            </article>)}
          </div>
          {moreLoading && <p className="shorts-more" role="status" data-feedback="info"><Loading small /> Loading more shorts…</p>}
          {moreError && <div className="shorts-more"><span role="alert">{moreError}</span><button type="button" className="action-button" onClick={loadMore}>Try again</button></div>}
        </div>}
    </section>
  );
}

function ActiveShort({ clip, initialVideo, muted, setMuted, volume, setVolume, getFullscreenTarget }: {
  clip: Clip;
  initialVideo: VideoDetail | null;
  muted: boolean;
  setMuted: (value: boolean) => void;
  volume: number;
  setVolume: (value: number) => void;
  getFullscreenTarget: () => HTMLDivElement | null;
}) {
  const { handleNewMessage } = usePageContext();
  const { sendRequest } = useApi();
  const [video, setVideo] = useState<VideoDetail | null>(initialVideo);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [showComments, setShowComments] = useState(false);
  const comments = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (initialVideo) return;
    let current = true;
    sendRequest<{ data: VideoDetail }>("post/" + encodeURIComponent(clip.id), "GET", null, {}, false).then((result) => {
      if (!current) return;
      if (result.success) {
        if (result.data.data.type === "short") setVideo(result.data.data);
        else setError("This video is not a short.");
      } else setError(result.error);
    });
    return () => { current = false; };
  }, [attempt, clip.id, initialVideo, sendRequest]);

  useEffect(() => {
    if (showComments && !comments.current?.open) comments.current?.showModal();
  }, [showComments]);

  const thumbnail = video?.thumbnail || clip.summary?.thumbnail;
  const title = video?.title || clip.summary?.title;

  return <>
    <div className="shorts-stage">
      {video ? <VideoPlayer short postId={video._id} url={video.videoURL} streamURL={video.streamURL} poster={thumbnail} title={video.title} initiallyMuted={muted} initialVolume={volume} onVolumeChange={setVolume} onMuteChange={setMuted} getFullscreenTarget={getFullscreenTarget}
        onViewRecorded={(views) => setVideo((current) => current ? { ...current, views } : current)}
        onError={() => { setVideo(null); setError("Could not play this short."); }} />
        : <>
          <ImageWithFallback className="shorts-stage-thumbnail" src={thumbnail && stillThumbnailUrl(thumbnail)} name={title} />
          <div className="shorts-media-state">
            {error ? <div role="alert"><p>{error}</p><button type="button" className="action-button" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Try again</button></div>
              : <span role="status" className="sr-only">Loading short</span>}
          </div>
          {!error && <ShortStageSkeleton />}
        </>}
    </div>
    {title && video && <div className="shorts-caption">
        {video?.channel_id?.channelHandler && <Link href={"/channel/" + encodeURIComponent(video.channel_id.channelHandler)}>
          <ImageWithFallback className="avatar shorts-creator-avatar" src={video.channel_id.channelPicture && mediaUrl(video.channel_id.channelPicture)} name={video.channel_id.channelName || video.channel_id.channelHandler} />
          <span>{video.channel_id.channelName ?? video.channel_id.channelHandler}</span>
        </Link>}
        <h2>{title}</h2>
        <small>{millifyNum(video.views ?? 0)} {video.views === 1 ? "view" : "views"}</small>
    </div>}
    {!video && !error && <ShortActionsSkeleton />}
    {video && <>
        <VideoInteractiveBar
          postid={video._id} channelid={video.channel_id?._id} channelPicture={video.channel_id?.channelPicture}
          channelHandler={video.channel_id?.channelHandler} channelName={video.channel_id?.channelName}
          subscriber={video.channel_id?.subscribers} isSubscribed={video.channel_id?.isSubscribed}
          likes={video.likes} isliked={video.isliked} isDisLiked={video.isDisLiked} handleNewMessage={handleNewMessage}
          onOpenComments={() => setShowComments(true)}
        />
        {showComments && <dialog className="shorts-comments" ref={comments} aria-label="Comments" onClose={() => setShowComments(false)}>
          <header className="shorts-comments-header">
            <h2>Comments</h2>
            <button type="button" autoFocus className="icon-button" aria-label="Close comments" onClick={() => comments.current?.close()}><X size={20} /></button>
          </header>
          <VideoComment postid={video._id} handleNewMessage={handleNewMessage} short />
        </dialog>}
    </>}
  </>;
}
