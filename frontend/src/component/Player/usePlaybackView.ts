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
    async function start() {
      const result = await apiRequest<{ ticket: string; eligibleInMs?: number }>(endpoint + "/start", "POST", { playbackId });
      return result.success ? { ticket: result.data.ticket, claimAfter: performance.now() + (result.data.eligibleInMs ?? minimumViewMs) } : null;
    }
    const claim = (ticket: string) => apiRequest<{ views: number }>(endpoint, "POST", { ticket });
    let ticketRequest: ReturnType<typeof start> | undefined;
    let mounted = true;
    let qualified = false;
    let run: { startedAt: number; position: number; lastPosition: number } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function record() {
      async function submit(ticket: NonNullable<Awaited<ReturnType<typeof start>>>) {
        const wait = ticket.claimAfter - performance.now();
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, Math.ceil(wait)));
        return claim(ticket.ticket);
      }

      let ticket = await ticketRequest ?? await start();
      if (!ticket) return;
      let result = await submit(ticket);
      if (result.code === "VIEW_TICKET_EXPIRED") {
        ticket = await start();
        if (!ticket) return;
        result = await submit(ticket);
      }
      if (result.success === false && result.code === "VIEW_TOO_EARLY") {
        // The server clock may reach five seconds slightly later than playback.
        const retryAfter = Math.min(minimumViewMs, Math.max(0, result.data?.retryAfterMs ?? minimumViewMs));
        await new Promise((resolve) => setTimeout(resolve, retryAfter));
        result = await claim(ticket.ticket);
      }
      if (!result.success && result.status >= 500) result = await claim(ticket.ticket);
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
