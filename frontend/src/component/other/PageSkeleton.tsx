import Loading from "./Loading";

type Layout = "feed" | "watch" | "channels" | "channel" | "upload" | "channel-form" | "comments" | "recommendations" | "account";

function Lines() {
  return <div className="skeleton-lines"><span className="skeleton-bar" /><span className="skeleton-bar" /></div>;
}

export function VideoCardSkeleton() {
  return <div className="skeleton-video-card">
    <div className="feed-thumbnail skeleton-block" />
    <Lines />
  </div>;
}

function Cards({ channels = false, shorts = false }: { channels?: boolean; shorts?: boolean }) {
  return (
    <div className={channels ? "channel-card-grid" : shorts ? "video-grid shorts-grid" : "video-grid"}>
      {Array.from({ length: channels ? 3 : 6 }, (_, index) => channels
        ? <div className="skeleton-channel-card workspace-panel" key={index}><div className="skeleton-cover skeleton-block" /><Lines /></div>
        : <VideoCardSkeleton key={index} />)}
    </div>
  );
}

function Rows({ recommendations = false }: { recommendations?: boolean }) {
  return <div className="skeleton-rows">{Array.from({ length: 3 }, (_, index) => (
    <div className={recommendations ? "skeleton-recommendation" : "skeleton-comment"} key={index}>
      <div className="skeleton-block" /><Lines />
    </div>
  ))}</div>;
}

function Fields() {
  return <div className="skeleton-fields">{Array.from({ length: 4 }, (_, index) => (
    <div className="skeleton-field" key={index}><span className="skeleton-bar" /><div className="skeleton-block" /></div>
  ))}</div>;
}

export default function PageSkeleton({ layout = "feed", label = "Loading", shorts = false, showHeading = true }: {
  layout?: Layout; label?: string; shorts?: boolean; showHeading?: boolean;
}) {
  const compact = layout === "comments" || layout === "recommendations";
  return (
    <div className={compact ? "loading-layout loading-layout-compact" : "loading-layout"} data-loading-layout={layout} role="status" aria-label={label}>
      <div className="loading-label"><Loading small={compact} /><span>{label}…</span></div>
      <div className="skeleton-content" aria-hidden="true">
        {layout === "feed" && <>{showHeading && <div className="skeleton-heading skeleton-block" />}<Cards shorts={shorts} /></>}
        {layout === "channels" && <>{showHeading && <div className="skeleton-heading skeleton-block" />}<Cards channels /></>}
        {layout === "channel" && <><div className="channel-profile"><div className="channel-profile-cover skeleton-block" /><div className="channel-profile-body skeleton-comment"><div className="skeleton-block" /><Lines /></div></div><Cards /></>}
        {layout === "watch" && <div className="watch-layout">
          <div className="watch-main"><div className="feed-thumbnail skeleton-block" /><div className="skeleton-heading skeleton-block" /><Lines /><Rows /></div>
          <div className="watch-recommendations"><Rows recommendations /></div>
        </div>}
        {layout === "upload" && <><div className="skeleton-heading skeleton-block" /><div className="upload-layout">
          <div className="workspace-panel"><Fields /></div>
          <div className="workspace-panel skeleton-media"><div className="upload-preview skeleton-block" /><div className="upload-preview skeleton-block" /></div>
        </div></>}
        {layout === "channel-form" && <div className="workspace create-channel-workspace"><div className="skeleton-heading skeleton-block" /><div className="workspace-panel"><Fields /></div></div>}
        {layout === "comments" && <Rows />}
        {layout === "recommendations" && <Rows recommendations />}
        {layout === "account" && <div className="account-page skeleton-account"><div className="account-card"><div><div className="skeleton-heading skeleton-block" /><Lines /></div><Fields /></div></div>}
      </div>
    </div>
  );
}
