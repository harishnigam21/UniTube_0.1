import { useEffect, useRef, useState, type RefObject } from "react";
import type Hls from "hls.js";

type Quality = { index: number; height: number };

export default function useHlsPlayback(
  video: RefObject<HTMLVideoElement | null>,
  streamURL: string | undefined,
  originalURL: string,
  autoplay: boolean,
) {
  const engine = useRef<Hls | null>(null);
  const initializing = useRef(Boolean(streamURL));
  const queuedPlay = useRef(false);
  const startLoading = useRef<(() => void) | null>(null);
  const loadStarted = useRef(false);
  const requestedQuality = useRef(-1);
  const fallback = useRef<(() => boolean) | null>(null);
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [quality, setQuality] = useState(-1);
  const [activeHeight, setActiveHeight] = useState<number>();

  useEffect(() => {
    const media = video.current;
    if (!media || !streamURL) return;

    let active = true;
    let usingStream = true;
    let resume: (() => void) | undefined;

    function sourceAttached() {
      initializing.current = false;
      if (queuedPlay.current) {
        queuedPlay.current = false;
        startLoading.current?.();
        void media?.play().catch(() => {});
      }
    }

    fallback.current = () => {
      if (!active || !usingStream) return false;
      usingStream = false;
      const position = media.currentTime;
      const shouldPlay = queuedPlay.current || !media.paused;
      queuedPlay.current = false;
      engine.current?.destroy();
      engine.current = null;
      startLoading.current = null;
      setQualities([]);
      setQuality(-1);
      setActiveHeight(undefined);

      if (position > 0) {
        resume = () => {
          if (Number.isFinite(media.duration)) {
            media.currentTime = Math.min(position, media.duration);
          }
        };
        media.addEventListener("loadedmetadata", resume, { once: true });
      }
      media.src = originalURL;
      sourceAttached();
      if (shouldPlay) void media.play().catch(() => {});
      return true;
    };

    void import("hls.js").then(({ default: HlsPlayer }) => {
      if (!active || !usingStream) return;
      if (!HlsPlayer.isSupported()) {
        if (media.canPlayType("application/vnd.apple.mpegurl")) {
          media.src = streamURL;
          sourceAttached();
        } else {
          fallback.current?.();
        }
        return;
      }

      const hls = new HlsPlayer({
        capLevelToPlayerSize: true,
        autoStartLoad: autoplay,
        ...(!autoplay && { maxMaxBufferLength: 30 }),
      });
      engine.current = hls;
      loadStarted.current = autoplay;
      startLoading.current = () => {
        if (loadStarted.current) return;
        loadStarted.current = true;
        if (requestedQuality.current >= 0) {
          hls.startLevel = requestedQuality.current;
          hls.loadLevel = requestedQuality.current;
        }
        hls.startLoad();
      };
      hls.on(HlsPlayer.Events.MEDIA_ATTACHED, () => hls.loadSource(streamURL));
      hls.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
        setQualities(hls.levels.flatMap((level, index) =>
          level.height > 0 ? [{ index, height: level.height }] : [],
        ).sort((a, b) => b.height - a.height));
        sourceAttached();
      });
      hls.on(HlsPlayer.Events.LEVEL_SWITCHED, (_event, data) => {
        setActiveHeight(hls.levels[data.level]?.height);
      });
      hls.on(HlsPlayer.Events.ERROR, (_event, error) => {
        if (error.fatal) fallback.current?.();
      });
      hls.attachMedia(media);
    }).catch(() => {
      if (!active || !usingStream) return;
      if (media.canPlayType("application/vnd.apple.mpegurl")) {
        media.src = streamURL;
        sourceAttached();
      } else {
        fallback.current?.();
      }
    });

    return () => {
      active = false;
      fallback.current = null;
      startLoading.current = null;
      loadStarted.current = false;
      requestedQuality.current = -1;
      queuedPlay.current = false;
      initializing.current = Boolean(streamURL);
      if (resume) media.removeEventListener("loadedmetadata", resume);
      engine.current?.destroy();
      engine.current = null;
      media.removeAttribute("src");
    };
  }, [video, streamURL, originalURL, autoplay]);

  function deferPlay() {
    if (!initializing.current) {
      startLoading.current?.();
      return false;
    }
    queuedPlay.current = true;
    return true;
  }

  function changeQuality(index: number) {
    if (!engine.current) return;
    requestedQuality.current = index;
    if (loadStarted.current) engine.current.currentLevel = index;
    setQuality(index);
  }

  return { qualities, quality, activeHeight, changeQuality, deferPlay, fallBackToOriginal: () => fallback.current?.() ?? false };
}
