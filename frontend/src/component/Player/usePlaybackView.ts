import { useEffect, useEffectEvent, type RefObject } from "react";
import { apiRequest } from "@/apiClient";

const minimumViewMs = 5000;

export default function usePlaybackView(
  mediaRef: RefObject<HTMLVideoElement | null>,
  postId: string,
  onRecorded?: (views: number) => void,
) {
  const notify = useEffectEvent((views: number) => onRecorded?.(views));

  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;

    const endpoint = "post/" + encodeURIComponent(postId) + "/view";
    const playbackId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16).padStart(8, "0")).join("");
    const start = () => apiRequest<{ ticket: string }>(endpoint + "/start", "POST", { playbackId });
    const claim = (ticket: string) => apiRequest<{ views: number }>(endpoint, "POST", { ticket });
    let ticketRequest: ReturnType<typeof start> | undefined;
    let mounted = true;
    let qualified = false;
    let run: { startedAt: number; position: number; lastPosition: number } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function record() {
      let ticket = await ticketRequest;
      if (!ticket?.success) ticket = await start();
      if (!ticket.success) return;

      let result = await claim(ticket.data.ticket);
      if (result.code === "VIEW_TICKET_EXPIRED") {
        ticket = await start();
        if (!ticket.success) return;
        result = await claim(ticket.data.ticket);
      }
      if (result.success === false && result.code === "VIEW_TOO_EARLY") {
        // The server clock may reach five seconds slightly later than playback.
        const retryAfter = Math.min(minimumViewMs, Math.max(0, result.data?.retryAfterMs ?? minimumViewMs));
        await new Promise((resolve) => setTimeout(resolve, retryAfter));
        result = await claim(ticket.data.ticket);
      }
      if (!result.success && result.status >= 500) result = await claim(ticket.data.ticket);
      if (result.success && mounted) notify(result.data.views);
    }

    function reset() {
      clearTimeout(timer);
      run = undefined;
    }

    function evaluate() {
      if (!run || qualified || document.hidden || media.seeking) return;
      const position = media.currentTime;
      if (position < run.lastPosition) {
        reset();
        begin();
        return;
      }
      run.lastPosition = position;
      if (performance.now() - run.startedAt < minimumViewMs ||
          position - run.position < (minimumViewMs / 1000) * media.playbackRate) return;
      qualified = true;
      reset();
      void record();
    }

    function begin() {
      if (qualified || run || document.hidden || media.paused || media.seeking || media.ended ||
          media.playbackRate <= 0 || media.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
      ticketRequest ??= start();
      run = { startedAt: performance.now(), position: media.currentTime, lastPosition: media.currentTime };
      timer = setTimeout(evaluate, minimumViewMs);
    }

    function finish() {
      evaluate();
      reset();
    }

    function restart() {
      reset();
      begin();
    }

    function visibilityChanged() {
      if (document.hidden) reset();
      else begin();
    }

    const events = {
      playing: begin,
      seeked: begin,
      timeupdate: evaluate,
      pause: finish,
      ended: finish,
      waiting: reset,
      seeking: reset,
      emptied: reset,
      error: reset,
      ratechange: restart,
    };

    for (const [event, handler] of Object.entries(events)) media.addEventListener(event, handler);
    document.addEventListener("visibilitychange", visibilityChanged);
    begin();

    return () => {
      mounted = false;
      reset();
      for (const [event, handler] of Object.entries(events)) media.removeEventListener(event, handler);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [mediaRef, postId]);
}
