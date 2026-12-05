import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAppSelector as useSelector, useAppDispatch as useDispatch } from "@/store/hooks";
import { useNavigate, usePageContext } from "@/navigation";
import VideoComment from "./VideoComment";
import VideoDescription from "./VideoDescription";
import VideoInteractiveBar from "./VideoInteractiveBar";
import VideoPlayer from "./VideoPlayer";
import VideoRecommendation from "./VideoRecommendation";
import { setSelectedItem } from "../../store/Slices/videoSlice";
import useApi from "../../hooks/Api";
import PageSkeleton from "../other/PageSkeleton";
export default function Video() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { error, loading, sendRequest } = useApi();
  const { setSidebarToggle, handleNewMessage } = usePageContext();
  const VideoInfo = useSelector((store) => store.videos.selectedItem);
  const searchParams = useSearchParams();
  const [viewUpdate, setViewUpdate] = useState<{ id: string; views: number } | null>(null);
  const [theater, setTheater] = useState(false);
  const videoId = searchParams.get("v"); //getting video id from url

  //send request to get detailed information about video, on successful response this video info will be stored redux store.
  useEffect(() => {
    if (!videoId) return;
    let active = true;
    sendRequest(`post/${encodeURIComponent(videoId)}`, "GET").then((result) => {
      const data = result?.data;
      if (active && result.success) {
        if (data.data.type === "short") {
          navigate("/shorts?v=" + encodeURIComponent(videoId), { replace: true });
          return;
        }
        dispatch(
          setSelectedItem({
            selectedItem: data.data,
          }),
        );
      }
    });
    return () => { active = false; dispatch(setSelectedItem({ selectedItem: null })); };
  }, [dispatch, navigate, videoId, sendRequest]);

  //handle sidebar behavior
  useEffect(() => {
    setSidebarToggle((prev) => ({ ...prev, type: "type2", status: false }));
  }, [setSidebarToggle]);

  if (!videoId) return <p className="feed-empty">Choose a video to start watching.</p>;

  if (error) return <p className="feed-empty" role="alert">{error}</p>;
  return (loading || !VideoInfo || VideoInfo._id !== videoId) ? (
    <PageSkeleton layout="watch" label="Loading video" />
  ) : (
    <section className="watch-page">
      <article className="watch-layout" data-theater={theater} key={VideoInfo._id}>
        <article className="watch-main">
          <VideoPlayer postId={VideoInfo._id} url={VideoInfo.videoURL} poster={VideoInfo.thumbnail} title={VideoInfo.title}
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
            postedAt={VideoInfo.postedAt}
            description={VideoInfo.description}
            details={VideoInfo.details}
          />
          {/* comments */}
          {VideoInfo._id && (
            <VideoComment
              postid={VideoInfo._id}
              handleNewMessage={handleNewMessage}
            />
          )}
          {/* TODO:Check later that why this component API calls first then its parent API*/}
        </article>
        <VideoRecommendation
          tags={VideoInfo.tags}
          theater={theater}
          id={VideoInfo._id}
        />
      </article>
    </section>
  );
}
