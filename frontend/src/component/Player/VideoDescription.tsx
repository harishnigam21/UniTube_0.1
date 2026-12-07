import RelativeTime from "@/component/common/RelativeTime";
import { useState } from "react";
import { millifyNum } from "../../utils/millify";

export default function VideoDescription({
  views,
  createdAt,
  postedAt,
  description,
  details,
}: {
  views: number;
  createdAt?: string;
  postedAt: string;
  description: string;
  details?: Record<string, string>;
}) {
  const [showMore, setShowMore] = useState(false);

  return (
    <article className="watch-description flex flex-col gap-2 rounded-xl p-3">
      <p className="font-medium flex gap-2">
        <span>{millifyNum(views)} views</span>
        <RelativeTime timestamp={createdAt} fallback={postedAt} />
      </p>
      {/* description */}
      <div>
        {description && <p className="watch-description-text">{description}</p>}

        {showMore &&
          Object.entries(details ?? {}).map(([key, value]) => (
            <p key={key}>
              <strong>{key} - </strong> {String(value)}
            </p>
          ))}

        {Object.keys(details ?? {}).length > 0 && <button
          type="button"
          className="watch-description-toggle"
          aria-expanded={showMore}
          onClick={() => setShowMore(!showMore)}
        >
          {showMore ? "Show less" : "Show more"}
        </button>}
      </div>
    </article>
  );
}
