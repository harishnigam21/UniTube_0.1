"use client";

import ImageWithFallback from "@/component/common/ImageWithFallback";
import { mediaUrl } from "@/config";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import useApi from "@/hooks/Api";
import { useOutsideClick } from "@/hooks/useOutsideClick";

interface Notification {
  _id: string;
  post_id: string;
  postType: string;
  title: string;
  channelName: string;
  channelPicture?: string;
  publishedAt?: string;
  createdAt?: string;
  readAt: string | null;
}

interface Inbox { items: Notification[]; unread: number }

function playChime(audio: AudioContext | null) {
  if (!audio || audio.state !== "running") return;

  for (const [index, frequency] of [659.25, 880].entries()) {
    const start = audio.currentTime + index * 0.11;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.09, start + 0.018);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + 0.2);
  }
}

export default function NotificationBell({ notify }: { notify: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const { sendRequest, error } = useApi();
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const sequence = useRef(0);
  const seen = useRef<Set<string> | null>(null);
  const pushed = useRef(new Set<string>());
  useOutsideClick({ container: panel, trigger, enabled: open, onOutside: () => setOpen(false) });

  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const result = await sendRequest<Inbox>("notifications", "GET", null, {}, false);
    if (!result.success || request !== sequence.current) return;

    const previous = seen.current;
    const items = result.data.items;
    seen.current = new Set(items.map((item) => item._id));
    const newest = items.find((item) => !item.readAt &&
      (previous ? !previous.has(item._id) : pushed.current.has(item._id)));
    pushed.current.clear();
    setInbox(result.data);
    if (newest) {
      notify(newest.channelName + " published " + newest.title);
      playChime(audio.current);
    }
  }, [notify, sendRequest]);

  useEffect(() => {
    function unlockAudio() {
      if (typeof AudioContext === "undefined") return;
      try {
        audio.current ??= new AudioContext();
        if (audio.current.state !== "running") void audio.current.resume().catch(() => {});
      } catch {
        // The inbox can still receive notifications when browser audio is unavailable.
      }
    }

    document.addEventListener("pointerup", unlockAudio, { capture: true });
    document.addEventListener("keydown", unlockAudio, { capture: true });
    return () => {
      document.removeEventListener("pointerup", unlockAudio, true);
      document.removeEventListener("keydown", unlockAudio, true);
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    void refresh();
    const stream = new EventSource("/api/backend/notifications/events");
    stream.addEventListener("ready", () => { void refresh(); });
    stream.addEventListener("notification", (event: MessageEvent) => {
      const { id }: { id: string } = JSON.parse(event.data);
      pushed.current.add(id);
      void refresh();
    });

    // Reconcile the inbox even if the stream connects after an event or a proxy buffers it.
    const reconcile = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(reconcile, 15000);
    document.addEventListener("visibilitychange", reconcile);
    window.addEventListener("online", reconcile);
    return () => {
      sequence.current++;
      stream.close();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", reconcile);
      window.removeEventListener("online", reconcile);
    };
  }, [refresh]);

  async function markRead(id?: string) {
    const result = await sendRequest("notifications/read", "PATCH", id ? { id } : {}, {}, false);
    if (!result.success) notify(result.error);
    else void refresh();
  }

  const unread = inbox?.unread ?? 0;
  return <div className="notifications" onKeyDown={(event) => {
    if (open && event.key === "Escape") {
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <button ref={trigger} type="button" className="icon-button" aria-label={unread ? "Notifications, " + unread + " unread" : "Notifications"}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => {
        if (!open) void refresh();
        setOpen(!open);
      }}>
      <Bell size={19} />
      {unread > 0 && <span className="notification-count" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
    </button>
    {open && <div className="notifications-panel" id={id} ref={panel}>
      <div className="notifications-heading">
        <h2>Notifications</h2>
        {unread > 0 && <button type="button" onClick={() => void markRead()}>Mark all as read</button>}
      </div>
      {error ? <p role="alert">{error}</p> : !inbox ? <p role="status">Loading notifications</p>
        : !inbox.items.length ? <p>No notifications yet.</p>
        : <ul>{inbox.items.map((item) => {
          const timestamp = item.publishedAt ?? item.createdAt;
          return <li key={item._id}>
            <Link href={(item.postType === "short" ? "/shorts?v=" : "/watch?v=") + encodeURIComponent(item.post_id)}
              data-unread={!item.readAt} onClick={() => {
                setOpen(false);
                if (!item.readAt) void markRead(item._id);
              }}>
              <span className="avatar notification-avatar">
                <ImageWithFallback src={item.channelPicture && mediaUrl(item.channelPicture)} name={item.channelName} />
              </span>
              <div className="notification-details">
                <strong>{item.title}</strong>
                <span>{item.channelName} ? {item.postType === "short" ? "Short" : "New post"}</span>
                {timestamp && <time dateTime={timestamp}>
                  {new Date(timestamp).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                </time>}
                {!item.readAt && <span className="sr-only">Unread</span>}
              </div>
            </Link>
          </li>;
        })}</ul>}
    </div>}
  </div>;
}
