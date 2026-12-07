"use client";

import { Suspense, use, useEffect, useState } from "react";
import { usePageContext } from "@/navigation";
import VideoComment from "./VideoComment";
import VideoDescription from "./VideoDescription";
import VideoInteractiveBar from "./VideoInteractiveBar";
import VideoPlayer from "./VideoPlayer";
import VideoRecommendation from "./VideoRecommendation";
import PageSkeleton from "../other/PageSkeleton";
import type { CommentData, VideoDetail, VideoSummary } from "@/types";

export default function Video({ video: VideoInfo, comments, recommendations }: {
  video: VideoDetail;
  comments: Promise<CommentData[] | null>;
  recommendations: Promise<VideoSummary[] | null>;
}) {
  const { setSidebarToggle, handleNewMessage } = usePageContext();
  const [viewUpdate, setViewUpdate] = useState<{ id: string; views: number } | null>(null);
  const [theater, setTheater] = useState(false);

  //handle sidebar behavior
  useEffect(() => {
    setSidebarToggle((prev) => ({ ...prev, type: "type2", status: false }));
  }, [setSidebarToggle]);

  return (
    <section className="watch-page">
      <article className="watch-layout" data-theater={theater} key={VideoInfo._id}>
        <article className="watch-main">
          <VideoPlayer postId={VideoInfo._id} url={VideoInfo.videoURL} streamURL={VideoInfo.streamURL} durationLabel={VideoInfo.duration} poster={VideoInfo.thumbnail} title={VideoInfo.title}
            theater={theater} onToggleTheater={() => setTheater((current) => !current)}
            onViewRecorded={(views) => setViewUpdate({ id: VideoInfo._id, views })} />
          <h1 className="watch-title">{VideoInfo.title}</h1>
          {/* like, dislike, subscribe and others.... */}
          <VideoInteractiveBar
            postid={VideoInfo._id}
            channelid={VideoInfo.channel_id?._id}
            channelPicture={VideoInfo.channel_id?.channelPicture}
            channelName={VideoInfo.channel_id?.channelName}
            channelHandler={VideoInfo.channel_id?.channelHandler}
            subscriber={VideoInfo.channel_id?.subscribers}
            isSubscribed={VideoInfo.channel_id?.isSubscribed}
            likes={VideoInfo.likes}
            isDisLiked={VideoInfo.isDisLiked}
            isliked={VideoInfo.isliked}
            handleNewMessage={handleNewMessage}
          />
          <VideoDescription
            views={viewUpdate?.id === VideoInfo._id ? viewUpdate.views : VideoInfo.views}
            createdAt={VideoInfo.createdAt}
            postedAt={VideoInfo.postedAt}
            description={VideoInfo.description}
            details={VideoInfo.details}
          />
          <Suspense fallback={<PageSkeleton layout="comments" label="Loading comments" />}>
            <WatchComments postId={VideoInfo._id} comments={comments} />
          </Suspense>
        </article>
        <Suspense fallback={<PageSkeleton layout="recommendations" label="Loading recommendations" />}>
          <WatchRecommendations video={VideoInfo} theater={theater} recommendations={recommendations} />
        </Suspense>
      </article>
    </section>
  );
}


function WatchComments({ postId, comments }: { postId: string; comments: Promise<CommentData[] | null> }) {
  const { handleNewMessage } = usePageContext();
  return <VideoComment postid={postId} initialComments={use(comments)} handleNewMessage={handleNewMessage} />;
}

function WatchRecommendations({ video, theater, recommendations }: {
  video: VideoDetail;
  theater: boolean;
  recommendations: Promise<VideoSummary[] | null>;
}) {
  return <VideoRecommendation id={video._id} tags={video.tags} theater={theater} initialRecommendations={use(recommendations)} />;
}
