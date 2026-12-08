"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import RelativeTime from "@/component/common/RelativeTime";
import { creatorEventLabel, creatorEventLink, type CreatorDashboard } from "@/creatorDashboard";
import { usePageContext } from "@/navigation";

const activityMetrics = {
  views: "Views",
  subscribers: "New subscribers",
  unsubscribes: "Unsubscribes",
  likes: "Likes",
  dislikes: "Dislikes",
  comments: "Comments",
};

const number = new Intl.NumberFormat("en-IN");
const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
type StudioSection = "graph" | "activity" | null;

function StudioFilters({ overview, pending, section, navigate }: {
  overview: NonNullable<CreatorDashboard["overview"]>;
  pending: boolean;
  section: StudioSection;
  navigate: (url: string) => void;
}) {
  const { channel, posts, filters, daily } = overview;
  const [type, setType] = useState(filters.type);
  const [post, setPost] = useState(filters.post);
  const [error, setError] = useState("");
  const first = daily[0].date;
  const last = daily[daily.length - 1].date;
  const today = new Date().toISOString().slice(0, 10);
  const types = [...new Set(posts.map((item) => item.type))].sort();
  const baseParams = new URLSearchParams({ channel: channel._id });
  if (section) baseParams.set("section", section);
  const base = "/studio?" + baseParams.toString();

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const from = String(data.get("from"));
    const to = String(data.get("to"));
    if (from > to || Date.parse(to) - Date.parse(from) >= 90 * 86400000) {
      setError("Choose a date range of up to 90 days.");
      return;
    }
    setError("");
    const params = new URLSearchParams(baseParams);
    if (type) params.set("type", type);
    if (post) params.set("post", post);
    if (filters.customRange || from !== first || to !== last) {
      params.set("from", from);
      params.set("to", to);
    }
    navigate("/studio?" + params.toString());
  }

  return <form className="workspace-panel studio-filters" onSubmit={apply} aria-label="Dashboard filters">
    <label>Post type<select value={type} onChange={(event) => {
      const next = event.target.value;
      setType(next);
      if (next && posts.find((item) => item._id === post)?.type !== next) setPost("");
    }}>
      <option value="">All types</option>
      {types.map((item) => <option key={item} value={item}>{item}</option>)}
    </select></label>
    <label>Post<select value={post} onChange={(event) => setPost(event.target.value)}>
      <option value="">All posts</option>
      {posts.filter((item) => !type || item.type === type).map((item) =>
        <option key={item._id} value={item._id}>{item.title}</option>)}
    </select></label>
    <label>From<input type="date" name="from" defaultValue={first} max={today} required /></label>
    <label>To<input type="date" name="to" defaultValue={last} max={today} required /></label>
    <div className="studio-filter-actions">
      <button className="solid-primary" disabled={pending}>Apply filters</button>
      <button className="solid-secondary" type="button" disabled={pending} onClick={(event) => {
        event.currentTarget.form?.reset();
        setType("");
        setPost("");
        setError("");
        navigate(base);
      }}>Reset</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export default function Main({ dashboard, section }: { dashboard: CreatorDashboard; section: StudioSection }) {
  const { creatorRevision } = usePageContext();
  const lastRevision = useRef(creatorRevision);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [metric, setMetric] = useState<keyof typeof activityMetrics>("views");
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

  const { channel, totals, daily, activity, filters, activityPage, moreActivity } = overview;
  const postScoped = Boolean(filters.post || filters.type);
  const subscriptionMetric = metric === "subscribers" || metric === "unsubscribes";
  const chartMetric = postScoped && subscriptionMetric ? "views" : metric;
  const metrics = [
    ["Subscribers", channel.subscribers], ["Views", totals.views], ["Posts", totals.posts],
    ["Likes", totals.likes], ["Dislikes", totals.dislikes], ["Comments", totals.comments],
  ] as const;
  const highest = Math.max(1, ...daily.map((day) => day[chartMetric]));
  const dateStep = Math.max(1, Math.ceil(daily.length / 4));

  function sectionLink(next: StudioSection, page = 1) {
    const params = new URLSearchParams({ channel: channel._id });
    if (filters.type) params.set("type", filters.type);
    if (filters.post) params.set("post", filters.post);
    if (filters.customRange) {
      params.set("from", daily[0].date);
      params.set("to", daily[daily.length - 1].date);
    }
    if (next) params.set("section", next);
    if (next === "activity" && page > 1) params.set("activityPage", String(page));
    return "/studio?" + params.toString();
  }

  return <div className="workspace p-4" aria-busy={pending}>
    <header className="studio-heading">
      <div><h1>Creator Studio</h1><p>{channel.channelName}</p></div>
      <div className="studio-controls">
        {channels.length > 1 && <select aria-label="Channel" value={channel._id} onChange={(event) => {
          const params = new URLSearchParams({ channel: event.target.value });
          if (section) params.set("section", section);
          startTransition(() => router.push("/studio?" + params.toString()));
        }}>
          {channels.map((item) => <option key={item._id} value={item._id}>{item.channelName}</option>)}
        </select>}
        <button type="button" className="solid-secondary" disabled={pending}
          onClick={() => startTransition(() => router.refresh())}>{pending ? "Updating…" : "Refresh"}</button>
        {section ? <Link href={sectionLink(null)} className="solid-secondary">Back to dashboard</Link>
          : <Link href="/post/create" className="solid-primary">Create post</Link>}
      </div>
    </header>
    <StudioFilters key={JSON.stringify([channel._id, filters, daily[0].date, daily[daily.length - 1].date])}
      overview={overview} pending={pending} section={section} navigate={(url) => startTransition(() => router.push(url))} />
    {!section && <div>
    <p className="studio-note">Current totals · Date filters apply to activity. Subscribers are counted across the channel.</p>
    <dl className="studio-metrics" aria-label="Current totals">
      {metrics.map(([label, value]) => <div className="workspace-panel" key={label}>
        <dt>{label}</dt><dd>{number.format(value)}</dd>
      </div>)}
    </dl>
    </div>}
    <div className={section ? "studio-panels studio-panels-expanded" : "studio-panels"}>
      {section !== "activity" && <section className="workspace-panel">
        <div className="studio-heading">
          <div><h2>Activity</h2><p>{daily[0].date} to {daily[daily.length - 1].date} · UTC</p></div>
          <div className="studio-controls">
          <select aria-label="Activity metric" value={chartMetric} onChange={(event) => setMetric(event.target.value as typeof metric)}>
            {Object.entries(activityMetrics).filter(([key]) => !postScoped || (key !== "subscribers" && key !== "unsubscribes"))
              .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          {!section && <Link className="solid-secondary" href={sectionLink("graph")}>Expand graph</Link>}
          </div>
        </div>
        <div className="studio-chart-scroll">
        <ol className="studio-chart" style={{ gridTemplateColumns: `repeat(${daily.length}, minmax(${daily.length > 21 ? "10px" : "0"}, 1fr))` }}
          aria-label={activityMetrics[chartMetric] + " per day"}>
          {daily.map((day, index) => {
            const date = dateLabel.format(new Date(day.date));
            const count = day[chartMetric];
            return <li key={day.date} title={date + " · " + number.format(count)}>
              <span className="sr-only">{date}, {number.format(count)}</span>
              <div className="studio-bar-track" aria-hidden="true">
                <div className="studio-bar" style={{ height: count ? `max(3px, ${100 * count / highest}%)` : "0" }} />
              </div>
              <span className="studio-chart-date" aria-hidden="true">
                {index === daily.length - 1 || (index % dateStep === 0 && daily.length - 1 - index >= dateStep / 2) ? date : ""}
              </span>
            </li>;
          })}
        </ol>
        </div>
        {chartMetric === "views" && <p className="studio-note">
          {number.format(daily.reduce((total, day) => total + day.views, 0))} tracked views in this range. Daily history starts when view analytics was enabled.
        </p>}
        {chartMetric === "subscribers" && <p className="studio-note">Subscriber activity is tracked from the launch of Creator Studio.</p>}
        {chartMetric === "unsubscribes" && <p className="studio-note">Unsubscribes are tracked from when live removal activity was enabled.</p>}
      </section>}
      {section !== "graph" && <section className="workspace-panel">
        <div className="studio-heading">
          <h2>Recent activity</h2>
          {!section && <Link className="solid-secondary" href={sectionLink("activity")}>Expand recent activity</Link>}
        </div>
        {activity.length ? <ul className="studio-activity">{activity.map((event) => <li key={event._id}>
          <div>
            <strong>{creatorEventLabel[event.kind]}</strong>
            {event.post_id && <Link href={creatorEventLink(event)}>{event.title}</Link>}
          </div>
          <RelativeTime timestamp={event.createdAt} />
        </li>)}</ul> : <p className="studio-note">No recent activity yet.</p>}
        {section === "activity" && <nav className="studio-pagination" aria-label="Recent activity pages">
          {activityPage > 1 && <Link className="solid-secondary" href={sectionLink("activity", activityPage - 1)}>Previous</Link>}
          <span>Page {activityPage}</span>
          {moreActivity && <Link className="solid-secondary" href={sectionLink("activity", activityPage + 1)}>Next</Link>}
        </nav>}
      </section>}
    </div>
  </div>;
}
