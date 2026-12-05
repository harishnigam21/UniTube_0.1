export function ShortStageSkeleton() {
  return <div className="shorts-stage-skeleton" aria-hidden="true">
    <div className="shorts-skeleton-controls"><span className="skeleton-block" /><span className="skeleton-block" /></div>
    <div className="shorts-skeleton-caption"><span className="skeleton-block" /><div className="skeleton-lines"><span className="skeleton-bar" /><span className="skeleton-bar" /></div></div>
  </div>;
}

export function ShortActionsSkeleton() {
  return <div className="shorts-actions shorts-actions-skeleton" aria-hidden="true">
    {Array.from({ length: 5 }, (_, index) => <span key={index}><i className="skeleton-block" /><i className="skeleton-bar" /></span>)}
  </div>;
}

export default function ShortsSkeleton() {
  return <div className="shorts-viewport" role="status" aria-label="Loading Shorts">
    <div className="shorts-slide"><div className="shorts-frame">
      <div className="shorts-stage"><ShortStageSkeleton /></div>
      <ShortActionsSkeleton />
    </div></div>
  </div>;
}
