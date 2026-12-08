import { Captions, Maximize, Minimize, Pause, Play, RectangleHorizontal, RotateCcw, Settings, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { mediaUrl, stillThumbnailUrl } from "@/config";
import Loading from "../other/Loading";
import ImageWithFallback from "../common/ImageWithFallback";
import { ShortStageSkeleton } from "./ShortsSkeleton";
import usePlaybackView from "./usePlaybackView";
import { useOutsideClick } from "@/hooks/useOutsideClick";
import useHlsPlayback from "./useHlsPlayback";

interface Props {
  postId: string;
  url: string;
  streamURL?: string;
  durationLabel?: string;
  onViewRecorded?: (views: number) => void;
  poster?: string;
  title: string;
  short?: boolean;
  initiallyMuted?: boolean;
  initialVolume?: number;
  onVolumeChange?: (volume: number) => void;
  onMuteChange?: (muted: boolean) => void;
  onError?: () => void;
  getFullscreenTarget?: () => HTMLElement | null;
  theater?: boolean;
  onToggleTheater?: () => void;
}

type FullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitExitFullscreen?: () => void };
type LockableOrientation = ScreenOrientation & { lock?: (orientation: "landscape") => Promise<void> };
const playbackSpeeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function formatTime(time: number) {
  const seconds = Math.floor(time);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const minutesText = hours ? hours + ":" + String(minutes).padStart(2, "0") : String(minutes);
  return minutesText + ":" + String(seconds % 60).padStart(2, "0");
}

function captionTracks(media: HTMLVideoElement) {
  return Array.from(media.textTracks).filter((track) => track.kind === "captions" || track.kind === "subtitles");
}

export default function VideoPlayer({
  postId, url, streamURL, durationLabel, poster, title, short, initiallyMuted = false, initialVolume = 1, onVolumeChange, onMuteChange, onError,
  onViewRecorded, getFullscreenTarget, theater, onToggleTheater,
}: Props) {
  const player = useRef<HTMLDivElement>(null);
  const video = useRef<FullscreenVideo>(null);
  const volumeGroup = useRef<HTMLDivElement>(null);
  const volumeButton = useRef<HTMLButtonElement>(null);
  const settingsPanel = useRef<HTMLDivElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const orientationLock = useRef<ScreenOrientation | null>(null);
  const volumeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const volumeId = useId();
  const settingsId = useId();
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const lastVolume = useRef(initialVolume || 1);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const activityTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [showPoster, setShowPoster] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [failed, setFailed] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [muted, setMuted] = useState(initiallyMuted);
  const [volume, setVolume] = useState(initialVolume);
  const [speed, setSpeed] = useState(1);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [buffered, setBuffered] = useState<{ start: number; end: number }[]>([]);
  const [videoRatio, setVideoRatio] = useState(9 / 16);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [hasCaptions, setHasCaptions] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  usePlaybackView(video, postId, onViewRecorded);
  const originalURL = mediaUrl(url);
  const { qualities, quality, activeHeight, changeQuality, deferPlay, fallBackToOriginal } =
    useHlsPlayback(video, streamURL, originalURL, Boolean(short));

  useEffect(() => {
    const media = video.current;
    const target = getFullscreenTarget?.() ?? player.current;
    function releaseOrientation() {
      orientationLock.current?.unlock();
      orientationLock.current = null;
    }
    const update = () => {
      const active = document.fullscreenElement === target;
      setFullscreen(active);
      if (!active) releaseOrientation();
    };
    const startNative = () => setFullscreen(true);
    const endNative = () => setFullscreen(false);
    function updateCaptions() {
      if (short || !media) return;
      const tracks = captionTracks(media);
      setHasCaptions(tracks.length > 0);
      setCaptionsOn(tracks.some((track) => track.mode === "showing"));
    }

    setCanFullscreen(Boolean((document.fullscreenEnabled && target?.requestFullscreen) || media?.webkitEnterFullscreen));
    update();
    updateCaptions();
    document.addEventListener("fullscreenchange", update);
    media?.addEventListener("webkitbeginfullscreen", startNative);
    media?.addEventListener("webkitendfullscreen", endNative);
    const tracks = media?.textTracks;
    tracks?.addEventListener("addtrack", updateCaptions);
    tracks?.addEventListener("removetrack", updateCaptions);
    tracks?.addEventListener("change", updateCaptions);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      media?.removeEventListener("webkitbeginfullscreen", startNative);
      media?.removeEventListener("webkitendfullscreen", endNative);
      tracks?.removeEventListener("addtrack", updateCaptions);
      tracks?.removeEventListener("removetrack", updateCaptions);
      tracks?.removeEventListener("change", updateCaptions);
      releaseOrientation();
      clearTimeout(clickTimer.current);
      clearTimeout(activityTimer.current);
    };
  }, [getFullscreenTarget, short]);

  useEffect(() => {
    if (video.current && video.current.volume !== initialVolume) video.current.volume = initialVolume;
  }, [initialVolume]);

  function closeVolume(restoreFocus = false) {
    clearTimeout(volumeTimer.current);
    setVolumeOpen(false);
    if (restoreFocus) volumeButton.current?.focus();
  }

  function hideVolumeAfter(delay = 3000) {
    clearTimeout(volumeTimer.current);
    volumeTimer.current = setTimeout(() => {
      closeVolume(document.activeElement?.id === volumeId);
    }, delay);
  }

  useOutsideClick({ container: volumeGroup, enabled: Boolean(short && volumeOpen), onOutside: () => closeVolume() });
  useOutsideClick({ container: settingsPanel, trigger: settingsButton, enabled: settingsOpen, onOutside: () => setSettingsOpen(false) });
  useEffect(() => () => clearTimeout(volumeTimer.current), []);
  useEffect(() => {
    if (settingsOpen) settingsPanel.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [settingsOpen]);

  function showControls() {
    if (short) return;
    clearTimeout(activityTimer.current);
    setControlsVisible(true);
    activityTimer.current = setTimeout(() => setControlsVisible(false), 2600);
  }

  async function togglePlayback() {
    const media = video.current;
    if (!media) return;
    if (deferPlay()) {
      setBuffering(true);
      return;
    }
    if (!media.paused) {
      media.pause();
      return;
    }
    if (media.error) {
      setFailed(false);
      media.load();
    }
    try { await media.play(); }
    catch { setPlaying(false); setBuffering(false); }
  }

  async function toggleFullscreen() {
    if (!canFullscreen) return;
    setSettingsOpen(false);
    closeVolume();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (fullscreen) video.current?.webkitExitFullscreen?.();
      else {
        const target = getFullscreenTarget?.() ?? player.current;
        if (document.fullscreenEnabled && target?.requestFullscreen) {
          await target.requestFullscreen();
          const orientation = screen.orientation as LockableOrientation | undefined;
          if (!short && window.matchMedia("(any-pointer: coarse)").matches &&
              document.fullscreenElement === target && orientation?.lock) {
            try {
              await orientation.lock("landscape");
              if (document.fullscreenElement === target) orientationLock.current = orientation;
              else orientation.unlock();
            } catch {
              // Fullscreen remains usable when the browser declines the orientation lock.
            }
          }
        } else {
          video.current?.webkitEnterFullscreen?.();
        }
      }
    } catch {
      setFullscreen(false);
    }
  }

  function changeVolume(value: number) {
    const media = video.current;
    if (!media) return;
    const next = Math.min(1, Math.max(0, value));
    media.volume = next;
    media.muted = next === 0;
  }

  function toggleMute() {
    const media = video.current;
    if (!media) return;
    if (media.volume === 0) changeVolume(lastVolume.current);
    else media.muted = !media.muted;
  }

  function updateVolume(media: HTMLVideoElement) {
    if (media.volume > 0) lastVolume.current = media.volume;
    setVolume(media.volume);
    setMuted(media.muted);
    onMuteChange?.(media.muted);
    onVolumeChange?.(media.volume);
  }

  function seek(position: number) {
    const media = video.current;
    if (!media || !Number.isFinite(media.duration) || media.duration <= 0) return;
    const target = Math.max(0, Math.min(position, media.duration));
    media.currentTime = target;
    setTime(target);
  }

  function updateBuffered(media: HTMLVideoElement) {
    if (short) return;
    setBuffered(Array.from({ length: media.buffered.length }, (_, index) => ({
      start: media.buffered.start(index), end: media.buffered.end(index),
    })));
  }

  function changeSpeed(rate: number) {
    if (video.current) video.current.playbackRate = rate;
  }

  function toggleCaptions() {
    if (!video.current || !hasCaptions) return;
    const tracks = captionTracks(video.current);
    const showing = tracks.some((track) => track.mode === "showing");
    tracks.forEach((track, index) => { track.mode = index === 0 && !showing ? "showing" : "disabled"; });
    setCaptionsOn(!showing);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (settingsOpen && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setSettingsOpen(false);
      settingsButton.current?.focus();
      return;
    }
    const media = video.current;
    if (short || !media || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, select, textarea, [contenteditable], .media-settings-panel")) return;

    const key = event.key.toLowerCase();
    if (key === " " && target.closest("button, a")) return;

    switch (key) {
      case " ":
      case "k":
        if (!event.repeat) void togglePlayback();
        break;
      case "arrowup":
      case "arrowdown":
        changeVolume((media.muted ? 0 : media.volume) + (key === "arrowup" ? .05 : -.05));
        break;
      case "arrowleft":
      case "arrowright":
      case "j":
      case "l":
        seek(media.currentTime + ({ arrowleft: -5, arrowright: 5, j: -10, l: 10 }[key]));
        break;
      case "home":
      case "end":
        seek(key === "home" ? 0 : media.duration);
        break;
      case "m":
        if (!event.repeat) toggleMute();
        break;
      case "f":
        if (!event.repeat) void toggleFullscreen();
        break;
      case "t":
        if (!event.repeat) onToggleTheater?.();
        break;
      case "c":
        if (!event.repeat) toggleCaptions();
        break;
      case "<":
      case ">":
        changeSpeed(playbackSpeeds[Math.max(0, Math.min(playbackSpeeds.length - 1, playbackSpeeds.indexOf(speed) + (key === ">" ? 1 : -1)))]);
        break;
      default:
        if (!/^[0-9]$/.test(key)) return;
        seek(media.duration * Number(key) / 10);
    }
    event.preventDefault();
    showControls();
  }

  function handleVideoClick(event: MouseEvent<HTMLVideoElement>) {
    if (short) { void togglePlayback(); return; }
    player.current?.focus({ preventScroll: true });
    showControls();
    if (canFullscreen && event.detail > 0 && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      clearTimeout(clickTimer.current);
      if (event.detail === 1) clickTimer.current = setTimeout(togglePlayback, 230);
    } else void togglePlayback();
  }

  const playText = playing ? "Pause" : video.current?.ended ? "Replay" : "Play";
  const fullscreenText = fullscreen ? "Exit fullscreen" : "Fullscreen";
  const volumeText = muted || volume === 0 ? "Unmute" : "Mute";
  const qualityOptions = <>
    <option value={-1}>{activeHeight ? "Auto (" + activeHeight + "p)" : "Auto"}</option>
    {qualities.map(({ index, height }) => <option key={index} value={index}>{height}p</option>)}
  </>;
  const speedOptions = playbackSpeeds.map((rate) => <option key={rate} value={rate}>{rate}×</option>);

  return (
    <div ref={player} className={short ? "media-player media-player-short" : "media-player watch-player aspect-video"}
      style={short ? { "--short-video-ratio": videoRatio } as CSSProperties : undefined}
      tabIndex={short ? undefined : 0} role={short ? undefined : "group"} aria-label={short ? undefined : "Video player"}
      data-controls={controlsVisible || !playing || buffering || settingsOpen} onKeyDown={handleKeyDown}
      onPointerMove={short ? undefined : showControls} onPointerDown={short ? undefined : showControls}>
      <video ref={video} src={streamURL ? undefined : originalURL}
        muted={muted} loop={short} autoPlay={short} playsInline preload={short ? "auto" : streamURL ? "none" : "metadata"}
        controlsList="nodownload" disablePictureInPicture disableRemotePlayback onContextMenu={(event) => event.preventDefault()}
        onClick={handleVideoClick}
        onDoubleClick={short ? undefined : () => { clearTimeout(clickTimer.current); void toggleFullscreen(); }}
        onPlay={() => { setPlaying(true); showControls(); }}
        onPlaying={() => { setPlaying(true); setBuffering(false); setShowPoster(false); }}
        onPause={() => { setPlaying(false); setBuffering(false); }}
        onEnded={() => { setPlaying(false); setBuffering(false); }}
        onWaiting={(event) => setBuffering(!event.currentTarget.paused)}
        onCanPlay={() => { setReady(true); setBuffering(false); }}
        onSeeked={() => { setBuffering(false); setShowPoster(false); }}
        onLoadedMetadata={(event) => {
          const { videoWidth, videoHeight } = event.currentTarget;
          if (short && videoWidth && videoHeight) setVideoRatio(videoWidth / videoHeight);
        }}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => {
          const media = event.currentTarget;
          setDuration(Number.isFinite(media.duration) ? media.duration : 0);
          updateBuffered(media);
        }}
        onProgress={(event) => updateBuffered(event.currentTarget)}
        onRateChange={(event) => setSpeed(event.currentTarget.playbackRate)}
        onVolumeChange={(event) => updateVolume(event.currentTarget)}
        onError={() => {
          if (fallBackToOriginal()) return;
          setPlaying(false);
          setBuffering(false);
          setFailed(true);
          onError?.();
        }}
      />
      {showPoster && <ImageWithFallback className="media-poster" src={poster && stillThumbnailUrl(poster)} name={title} />}
      {short && !ready && <><ShortStageSkeleton /><span role="status" className="sr-only">Loading video</span></>}
      {!short && (buffering
        ? <div className="watch-player-status" role="status" data-feedback="info" aria-label="Buffering video"><Loading /></div>
        : failed ? <div className="watch-player-status" role="alert">Video couldn’t play. Press Play to try again.</div>
        : !playing && <div className="watch-player-center" aria-hidden="true">
          {playText === "Replay" ? <RotateCcw size={26} /> : <Play size={26} fill="currentColor" />}
        </div>)}
      {!short && <div className="media-timeline">
        <div className="media-track" aria-hidden="true">
          {!!duration && buffered.map(({ start, end }) => <span className="media-buffered" key={start}
            style={{ left: (start / duration) * 100 + "%", width: ((end - start) / duration) * 100 + "%" }} />)}
          <span className="media-played" style={{ width: duration ? Math.min(time / duration, 1) * 100 + "%" : "0%" }} />
        </div>
        <input type="range" aria-label="Playback position" aria-valuetext={formatTime(time) + " of " + formatTime(duration)}
          min={0} max={duration || 1} step="any" value={Math.min(time, duration)} disabled={!duration}
          onChange={(event) => seek(event.currentTarget.valueAsNumber)} />
      </div>}
      {settingsOpen && <div ref={settingsPanel} id={settingsId} className="media-settings-panel" role="group" aria-label="Playback settings">
        <header>
          <strong>Playback settings</strong>
          <button type="button" aria-label="Close playback settings" onClick={() => {
            setSettingsOpen(false);
            settingsButton.current?.focus();
          }}><X size={18} /></button>
        </header>
        <label className="media-settings-volume">Volume
          <input type="range" min={0} max={1} step={.05} value={muted ? 0 : volume}
            aria-valuetext={Math.round((muted ? 0 : volume) * 100) + "%"}
            onChange={(event) => changeVolume(event.currentTarget.valueAsNumber)} />
        </label>
        <label>Speed
          <select value={speed} onChange={(event) => changeSpeed(Number(event.currentTarget.value))}>{speedOptions}</select>
        </label>
        <label>Quality
          <select value={qualities.length ? quality : -1} disabled={!qualities.length}
            onChange={(event) => changeQuality(Number(event.currentTarget.value))}>
            {qualities.length ? qualityOptions : <option value={-1}>Default</option>}
          </select>
        </label>
      </div>}
      <div className="media-controls">
        <button type="button" aria-label={playText} title={short ? playText : playText + " (K)"} onClick={togglePlayback}>
          {playing ? <Pause size={20} /> : playText === "Replay" ? <RotateCcw size={20} /> : <Play size={20} />}
        </button>
        <div ref={volumeGroup} className="media-volume" onKeyDown={(event) => {
          if (short && volumeOpen && event.key === "Escape") {
            event.stopPropagation();
            closeVolume(true);
          }
        }}>
          <button ref={volumeButton} type="button" aria-label={short ? "Volume settings" : volumeText}
            title={short ? "Volume settings" : volumeText + " (M)"} aria-expanded={short ? volumeOpen : undefined}
            aria-controls={short && volumeOpen ? volumeId : undefined} onClick={() => {
              if (!short) { toggleMute(); return; }
              if (volumeOpen) closeVolume();
              else {
                setVolumeOpen(true);
                hideVolumeAfter();
              }
            }}>
            {volumeText === "Unmute" ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
          {(!short || volumeOpen) && <input id={volumeId} className="media-volume-slider" type="range" min={0} max={1} step={.05}
            aria-label="Volume" aria-valuetext={Math.round((muted ? 0 : volume) * 100) + "%"}
            value={muted ? 0 : volume} onChange={(event) => changeVolume(event.currentTarget.valueAsNumber)}
            onPointerDown={short ? () => clearTimeout(volumeTimer.current) : undefined}
            onPointerUp={short ? () => hideVolumeAfter(1200) : undefined}
            onPointerCancel={short ? () => hideVolumeAfter() : undefined}
            onKeyUp={short ? () => hideVolumeAfter() : undefined} />}
        </div>
        {!short && <>
          <span className="media-time">{formatTime(time)} / {duration ? formatTime(duration) : durationLabel?.replace(/^00:(?=\d{2}:)/, "") || "0:00"}</span>
          <div className="media-options">
            {hasCaptions && <button type="button" aria-label="Captions" aria-pressed={captionsOn} title="Captions (C)" onClick={toggleCaptions}><Captions size={20} /></button>}
            {qualities.length > 0 && (
              <select className="media-speed media-desktop-option" aria-label="Video quality" title="Video quality" value={quality}
                onChange={(event) => changeQuality(Number(event.currentTarget.value))}>
                {qualityOptions}
              </select>
            )}
            <select className="media-speed media-desktop-option" aria-label="Playback speed" title="Playback speed" value={speed} onChange={(event) => changeSpeed(Number(event.currentTarget.value))}>
              {speedOptions}
            </select>
            {onToggleTheater && <button type="button" className="media-theater" aria-label="Theater mode" aria-pressed={theater}
              title="Theater mode (T)" onClick={onToggleTheater}><RectangleHorizontal size={20} /></button>}
          </div>
        </>}
        <button ref={settingsButton} type="button" className="media-settings-toggle" aria-label="Playback settings"
          aria-expanded={settingsOpen} aria-controls={settingsOpen ? settingsId : undefined} onClick={() => {
            closeVolume();
            setSettingsOpen((current) => !current);
          }}><Settings size={20} /></button>
        {canFullscreen && <button type="button" className="media-fullscreen" aria-label={fullscreenText}
          title={short ? fullscreenText : fullscreenText + " (F)"} onClick={toggleFullscreen}>
          {fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
        </button>}
      </div>
      {short && <div className="shorts-playback-line" aria-hidden="true">
        <span style={{ transform: "scaleX(" + (duration ? Math.min(time / duration, 1) : 0) + ")" }} />
      </div>}
    </div>
  );
}
