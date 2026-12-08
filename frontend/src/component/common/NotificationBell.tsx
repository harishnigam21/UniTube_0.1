"use client";

import type { Notify } from "@/navigation";
import RelativeTime from "@/component/common/RelativeTime";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import { creatorEventLabel, creatorEventLink, type CreatorEventKind } from "@/creatorDashboard";
import type { ChannelSummary } from "@/types";
import { mediaUrl } from "@/config";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import useApi from "@/hooks/Api";
import { useOutsideClick } from "@/hooks/useOutsideClick";

interface Notification {
  _id: string;
  post_id?: string;
  channel_id?: string;
  postType?: string;
  kind?: "new_post" | CreatorEventKind;
  title: string;
  channelName: string;
  channelPicture?: string;
  publishedAt?: string;
  createdAt?: string;
  readAt: string | null;
}

interface Inbox { items: Notification[]; unread: number; subscriptions?: Array<ChannelSummary & { unread: boolean }> }

function playChime(audio: AudioContext | null) {
  if (!audio || audio.state !== "running") return;

  for (const [index, frequency] of [659.25, 880].entries()) {
    const start = audio.currentTime + index * 0.16;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.22, start + 0.024);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + 0.28);
  }
}

export function useNotificationInbox(accountId: string | undefined, subscriptionIds: string[], notify: Notify) {
  const [creatorRevision, setCreatorRevision] = useState(0);
  const [accountInbox, setInbox] = useState<{ owner: string; data: Inbox } | null>(null);
  const { sendRequest, error } = useApi();
  const audio = useRef<AudioContext | null>(null);
  const sequence = useRef(0);
  const retryAt = useRef(0);
  const seen = useRef<Set<string> | null>(null);
  const pushed = useRef(new Set<string>());

  const refresh = useCallback(async (manual = false) => {
    if (!accountId || (!manual && Date.now() < retryAt.current)) return;
    const request = ++sequence.current;
    const result = await sendRequest<Inbox>("notifications", "GET", null, {}, false);
    if (request !== sequence.current) return;
    if (!result.success) {
      if (result.status === 404 || result.status >= 500) retryAt.current = Date.now() + 60000;
      return;
    }
    retryAt.current = 0;

    const previous = seen.current;
    const items = result.data.items;
    seen.current = new Set(items.map((item) => item._id));
    const arrived = items.filter((item) => previous ? !previous.has(item._id) : pushed.current.has(item._id));
    const newest = arrived.find((item) => !item.readAt);
    if (arrived.some((item) => item.kind && item.kind !== "new_post")) setCreatorRevision((value) => value + 1);
    pushed.current.clear();
    setInbox({ owner: accountId, data: result.data });
    if (newest) {
      notify(newest.kind && newest.kind !== "new_post"
        ? creatorEventLabel[newest.kind] + " · " + newest.title
        : newest.channelName + " published " + newest.title);
      playChime(audio.current);
    }
  }, [accountId, notify, sendRequest]);

  const enableAudio = useCallback(async () => {
    if (typeof AudioContext === "undefined") return null;
    try {
      const context = audio.current ??= new AudioContext();
      if (context.state !== "running") await context.resume();
      return context;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!accountId) return;
    const unlockAudio = () => { void enableAudio(); };

    document.addEventListener("pointerup", unlockAudio, { capture: true });
    document.addEventListener("keydown", unlockAudio, { capture: true });
    return () => {
      document.removeEventListener("pointerup", unlockAudio, true);
      document.removeEventListener("keydown", unlockAudio, true);
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, [accountId, enableAudio]);

  useEffect(() => {
    seen.current = null;
    pushed.current.clear();
    retryAt.current = 0;
    return () => { sequence.current++; };
  }, [accountId]);

  const inboxAvailable = Boolean(accountId && accountInbox?.owner === accountId);
  useEffect(() => {
    if (!accountId) return;
    let stream: EventSource | undefined;

    function connect() {
      stream = new EventSource("/api/backend/notifications/events");
      stream.addEventListener("ready", () => { void refresh(); });
      stream.addEventListener("creator-update", () => setCreatorRevision((value) => value + 1));
      stream.addEventListener("notification", (event: MessageEvent) => {
        const { id }: { id: string } = JSON.parse(event.data);
        pushed.current.add(id);
        void refresh();
      });
    }

    function reconnectIfNeeded() {
      if (document.visibilityState !== "visible") return;
      if (!stream) void refresh();
      else if (stream.readyState === EventSource.CLOSED) connect();
    }

    if (inboxAvailable) connect();
    document.addEventListener("visibilitychange", reconnectIfNeeded);
    window.addEventListener("online", reconnectIfNeeded);
    return () => {
      stream?.close();
      document.removeEventListener("visibilitychange", reconnectIfNeeded);
      window.removeEventListener("online", reconnectIfNeeded);
    };
  }, [accountId, inboxAvailable, refresh]);

  useEffect(() => { void refresh(); }, [refresh, subscriptionIds]);

  async function markRead(selection: { id?: string; channelId?: string } = {}) {
    const result = await sendRequest("notifications/read", "PATCH", selection, {}, false);
    if (!result.success) notify(result.error, "error");
    else void refresh();
  }

  return { inbox: accountInbox?.owner === accountId ? accountInbox?.data ?? null : null, refresh, markRead, error, creatorRevision };
}

export default function NotificationBell({ inbox, refresh, markRead, error }: ReturnType<typeof useNotificationInbox>) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useOutsideClick({ container: panel, trigger, enabled: open, onOutside: () => setOpen(false) });

  const unread = inbox?.unread ?? 0;
  return <div className="notifications" onKeyDown={(event) => {
    if (open && event.key === "Escape") {
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <button ref={trigger} type="button" className="icon-button" aria-label={unread ? "Notifications, " + unread + " unread" : "Notifications"}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => {
        if (!open) void refresh(true);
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
      {error ? <p role="alert">{error}</p> : !inbox ? <p role="status" data-feedback="info">Loading notifications</p>
        : !inbox.items.length ? <p data-feedback="info">No notifications yet.</p>
        : <ul>{inbox.items.map((item) => {
          const activity = item.kind && item.kind !== "new_post" ? creatorEventLabel[item.kind] : null;
          return <li key={item._id}>
            <Link href={creatorEventLink(item)}
              data-unread={!item.readAt} onClick={() => {
                setOpen(false);
                if (!item.readAt) void markRead({ id: item._id });
              }}>
              <span className="avatar notification-avatar">
                <ImageWithFallback src={item.channelPicture && mediaUrl(item.channelPicture)} name={item.channelName} />
              </span>
              <div className="notification-details">
                <strong>{item.title}</strong>
                <span>{item.channelName} · {activity ?? (item.postType === "short" ? "Short" : "New post")}</span>
                <RelativeTime timestamp={item.publishedAt} fallback={item.createdAt} />
                {!item.readAt && <span className="sr-only">Unread</span>}
              </div>
            </Link>
          </li>;
        })}</ul>}
    </div>}
  </div>;
}
