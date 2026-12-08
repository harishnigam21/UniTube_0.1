export default function Loading() {
  return <div className="workspace" role="status" aria-label="Loading Creator Studio">
    <div className="skeleton-heading skeleton-block" />
    <div className="studio-metrics" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => <div className="workspace-panel" key={index}>
        <div className="skeleton-lines"><span className="skeleton-bar" /><span className="skeleton-bar" /></div>
      </div>)}
    </div>
    <div className="studio-panels" aria-hidden="true">
      <div className="skeleton-block studio-loading-panel" />
      <div className="skeleton-block studio-loading-panel" />
    </div>
  </div>;
}
