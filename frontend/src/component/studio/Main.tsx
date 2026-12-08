"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import RelativeTime from "@/component/common/RelativeTime";
import { creatorEventLabel, creatorEventLink, type CreatorDashboard } from "@/creatorDashboard";
import { usePageContext } from "@/navigation";

const activityMetrics = {
  subscribers: "New subscribers",
  likes: "Likes",
  dislikes: "Dislikes",
  comments: "Comments",
};

const number = new Intl.NumberFormat("en-IN");
const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default function Main({ dashboard }: { dashboard: CreatorDashboard }) {
  const { creatorRevision } = usePageContext();
  const lastRevision = useRef(creatorRevision);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [metric, setMetric] = useState<keyof typeof activityMetrics>("subscribers");
  const { channels, overview } = dashboard;

  useEffect(() => {
    if (creatorRevision === lastRevision.current) return;
    lastRevision.current = creatorRevision;
    startTransition(() => router.refresh());
  }, [creatorRevision, router]);

  if (!overview) return <div className="workspace p-4">
    <h1>Creator Studio</h1>
    <section className="workspace-panel studio-empty">
      <h2>Create a channel to get started</h2>
      <Link href="/channel/create" className="solid-primary">Create channel</Link>
    </section>
  </div>;

  const { channel, totals, daily, activity } = overview;
  const metrics = [
    ["Subscribers", channel.subscribers], ["Views", totals.views], ["Posts", totals.posts],
    ["Likes", totals.likes], ["Dislikes", totals.dislikes], ["Comments", totals.comments],
  ] as const;
  const highest = Math.max(1, ...daily.map((day) => day[metric]));

  return <div className="workspace p-4" aria-busy={pending}>
    <header className="studio-heading">
      <div><h1>Creator Studio</h1><p>{channel.channelName}</p></div>
      <div className="studio-controls">
        {channels.length > 1 && <select aria-label="Channel" value={channel._id} onChange={(event) => {
          const id = event.target.value;
          startTransition(() => router.push("/studio?channel=" + encodeURIComponent(id)));
        }}>
          {channels.map((item) => <option key={item._id} value={item._id}>{item.channelName}</option>)}
        </select>}
        <button type="button" className="solid-secondary" disabled={pending}
          onClick={() => startTransition(() => router.refresh())}>{pending ? "Updating…" : "Refresh"}</button>
        <Link href="/post/create" className="solid-primary">Create post</Link>
      </div>
    </header>
    <dl className="studio-metrics" aria-label="Channel totals">
      {metrics.map(([label, value]) => <div className="workspace-panel" key={label}>
        <dt>{label}</dt><dd>{number.format(value)}</dd>
      </div>)}
    </dl>
    <div className="studio-panels">
      <section className="workspace-panel">
        <div className="studio-heading">
          <div><h2>Activity</h2><p>Last 14 days · UTC</p></div>
          <select aria-label="Activity metric" value={metric} onChange={(event) => setMetric(event.target.value as typeof metric)}>
            {Object.entries(activityMetrics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <ol className="studio-chart" aria-label={activityMetrics[metric] + " per day"}>
          {daily.map((day, index) => {
            const date = dateLabel.format(new Date(day.date));
            const count = day[metric];
            return <li key={day.date} title={date + " · " + number.format(count)}>
              <span className="sr-only">{date}, {number.format(count)}</span>
              <div className="studio-bar-track" aria-hidden="true">
                <div className="studio-bar" style={{ height: count ? `max(3px, ${100 * count / highest}%)` : "0" }} />
              </div>
              <span className="studio-chart-date" aria-hidden="true">
                {index === 0 || index === 4 || index === 8 || index === daily.length - 1 ? date : ""}
              </span>
            </li>;
          })}
        </ol>
        {metric === "subscribers" && <p className="studio-note">Subscriber activity is tracked from the launch of Creator Studio.</p>}
      </section>
      <section className="workspace-panel">
        <h2>Recent activity</h2>
        {activity.length ? <ul className="studio-activity">{activity.map((event) => <li key={event._id}>
          <div>
            <strong>{creatorEventLabel[event.kind]}</strong>
            {event.post_id && <Link href={creatorEventLink(event)}>{event.title}</Link>}
          </div>
          <RelativeTime timestamp={event.createdAt} />
        </li>)}</ul> : <p className="studio-note">No recent activity yet.</p>}
      </section>
    </div>
  </div>;
}
