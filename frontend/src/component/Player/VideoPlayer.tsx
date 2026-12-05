import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { mediaUrl, stillThumbnailUrl } from "@/config";
import { ShortStageSkeleton } from "./ShortsSkeleton";
import usePlaybackView from "./usePlaybackView";

interface Props {
  postId: string;
  url: string;
  onViewRecorded?: (views: number) => void;
  poster?: string;
  short?: boolean;
  initiallyMuted?: boolean;
  onMuteChange?: (muted: boolean) => void;
  onError?: () => void;
  getFullscreenTarget?: () => HTMLElement | null;
}

function formatTime(time: number) {
  const seconds = Math.floor(time);
  const minutes = Math.floor(seconds / 60);
  return minutes + ":" + String(seconds % 60).padStart(2, "0");
}

export default function VideoPlayer({ postId, url, poster, short, initiallyMuted = false, onMuteChange, onError, onViewRecorded, getFullscreenTarget }: Props) {
  const player = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(initiallyMuted);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [videoRatio, setVideoRatio] = useState(9 / 16);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  usePlaybackView(video, postId, onViewRecorded);

  useEffect(() => {
    const target = getFullscreenTarget?.() ?? player.current;
    setCanFullscreen(Boolean(document.fullscreenEnabled && target?.requestFullscreen));
    const update = () => setFullscreen(document.fullscreenElement === target);
    update();
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, [getFullscreenTarget]);

  async function togglePlayback() {
    const media = video.current;
    if (!media) return;
    if (!media.paused) media.pause();
    else {
      try { await media.play(); }
      catch { setPlaying(false); }
    }
  }

  async function toggleFullscreen() {
    try {
      if (fullscreen) await document.exitFullscreen();
      else await (getFullscreenTarget?.() ?? player.current)?.requestFullscreen?.();
    } catch {
      setFullscreen(false);
    }
  }

  return (
    <div ref={player} className={short ? "media-player media-player-short" : "media-player watch-player aspect-video"}
      style={short ? { "--short-video-ratio": videoRatio } as CSSProperties : undefined}>
      <video ref={video} src={mediaUrl(url)} poster={poster ? stillThumbnailUrl(poster) : undefined}
        muted={muted} loop={short} autoPlay={short} playsInline preload={short ? "auto" : "metadata"}
        disablePictureInPicture disableRemotePlayback onContextMenu={(event) => event.preventDefault()}
        onClick={togglePlayback} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onCanPlay={() => setReady(true)}
        onLoadedMetadata={(event) => {
          const { videoWidth, videoHeight } = event.currentTarget;
          if (short && videoWidth && videoHeight) setVideoRatio(videoWidth / videoHeight);
        }}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          setDuration(Number.isFinite(value) ? value : 0);
        }}
        onError={onError}
      />
      {short && !ready && <><ShortStageSkeleton /><span role="status" className="sr-only">Loading video</span></>}
      <div className="media-controls">
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={togglePlayback}>
          {playing ? <Pause size={19} /> : <Play size={19} />}
        </button>
        <button type="button" aria-label={muted ? "Unmute" : "Mute"} onClick={() => {
          setMuted(!muted);
          onMuteChange?.(!muted);
        }}>
          {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        </button>
        {!short && <span className="media-time">{formatTime(time)} / {formatTime(duration)}</span>}
        {canFullscreen && <button type="button" className="media-fullscreen" aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={toggleFullscreen}>
          {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
        </button>}
      </div>
      {short ? <div className="shorts-playback-line" aria-hidden="true">
        <span style={{ transform: "scaleX(" + (duration ? Math.min(time / duration, 1) : 0) + ")" }} />
      </div> : <input className="media-progress" type="range" aria-label="Playback position" min={0} max={duration || 1}
        step="any" value={Math.min(time, duration)} disabled={!duration} onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          if (video.current) video.current.currentTime = value;
          setTime(value);
        }}
      />}
    </div>
  );
}
