import { VideoCardSkeleton } from "./PageSkeleton";

export const homeFeaturedCount = 3;
export const homeVideoLimit = 9;
export const homeShortLimit = 4;

function HomeShortsSkeleton() {
  return <div className="home-shorts">
    <div className="feed-heading home-shorts-heading" aria-hidden="true"><span className="skeleton-heading skeleton-block" /></div>
    <div className="home-shorts-grid shorts-grid" aria-hidden="true">
      {Array.from({ length: homeShortLimit }, (_, index) => <VideoCardSkeleton key={index} />)}
    </div>
  </div>;
}

export default function HomeFeedSkeleton({ showHeading = true }: { showHeading?: boolean }) {
  return <div className={showHeading ? "video-feed" : undefined} role="status" aria-label="Loading Home">
    <div aria-hidden="true">
      {showHeading && <div className="feed-heading"><div className="skeleton-heading skeleton-block" /></div>}
      <div className="video-grid video-grid-wide home-featured">
        {Array.from({ length: homeFeaturedCount - 1 }, (_, index) => <VideoCardSkeleton key={index} />)}
        <div className="home-wide-only"><VideoCardSkeleton /></div>
      </div>
      <HomeShortsSkeleton />
      <div className="feed-heading"><div className="skeleton-heading skeleton-block" /></div>
      <div className="video-grid video-grid-wide">
        <div className="home-narrow-only"><VideoCardSkeleton /></div>
        {Array.from({ length: homeVideoLimit - homeFeaturedCount }, (_, index) => <VideoCardSkeleton key={index} />)}
      </div>
    </div>
  </div>;
}
