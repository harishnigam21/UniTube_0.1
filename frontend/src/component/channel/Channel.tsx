import { mediaUrl } from "@/config";
import type { ChannelDetail, ChannelTab, VideoFeed } from "@/types";
import { useEffect } from "react";
import { useState } from "react";
import { useAppSelector as useSelector, useAppDispatch as useDispatch } from "@/store/hooks";
import { useParams } from "next/navigation";
import { useNavigate, usePageContext } from "@/navigation";
import {
  appendChannelPosts,
  setSelectedChannel,
  updateSelectedChannelSubscribe,
} from "../../store/Slices/channelSlice";
import Video from "../repetative/Video";
import useApi from "../../hooks/Api";
import Loading from "../other/Loading";
import PageSkeleton from "../other/PageSkeleton";
import Shorts from "../repetative/Shorts";

export default function Channel() {
  const { error, loading, sendRequest } = useApi();
  const { loading: loadingMore, sendRequest: requestMore } = useApi(); //custom hook, using loading to manage loading between api calls and sendRequest function to make api call
  const { setSidebarToggle, handleNewMessage } = usePageContext(); //taking props that is provided to outlet
  const [fieldSelected, setFieldSelected] = useState<"home" | ChannelTab>("home"); // State that will be used to take key of post type and perform hover animation or any other
  //this field array is used to map the post types
  const postTabs: ChannelTab[] = ["video", "short", "live", "podcast", "playlist"];
  const fieldListed = ["home", ...postTabs] as const;
  //state that manages description toggle
  const [showDescription, setShowDescription] = useState(false);
  const [brokenPicture, setBrokenPicture] = useState(false);
  const { handler: routeHandler } = useParams<{ handler: string }>();
  const handler = routeHandler.replace(/^%40/i, "@");
  const dispatch = useDispatch();
  const navigate = useNavigate();
  //getting selected channel data from redux store
  const selectedChannel = useSelector((store) => store.channels.selectedItems);
  //Fetch Channel data from backend and successful response data will be stored in redux store at channel slice
  useEffect(() => {
    let active = true;
    setFieldSelected("home");
    setShowDescription(false);
    setBrokenPicture(false);
    dispatch(setSelectedChannel({ items: null }));
    sendRequest<{ data: ChannelDetail }>(`channel/${encodeURIComponent(handler)}`, "GET").then((result) => {
      if (active && result.success) {
        dispatch(setSelectedChannel({ items: result.data.data }));
      }
    });
    return () => { active = false; };
  }, [dispatch, handler, sendRequest]);
  //Handle sidebar nature
  useEffect(() => {
    setSidebarToggle((prev) => ({ ...prev, type: "type2", status: false }));
  }, [setSidebarToggle]);
  //Send Request of subscribe, on successful response data will be updated at redux store also
  const handleSubscribe = async () => {
    if (!selectedChannel || loading) return;
    const id = selectedChannel._id;
    await sendRequest<{ subscriber: number; status: boolean; message: string }>(`new_subscriber/${id}`, "PATCH").then(
      (result) => {
        const data = result?.data;
        if (result && result.success) {
          dispatch(updateSelectedChannelSubscribe({ id, count: result.data.subscriber, status: result.data.status }));
          handleNewMessage(data?.message);
        }
      },
    );
  };
  async function loadMore() {
    if (!selectedChannel || fieldSelected === "home" || loadingMore) return;
    const tab = fieldSelected;
    const cursor = selectedChannel[tab]?.nextCursor;
    if (!cursor) return;
    const query = new URLSearchParams({
      channel: selectedChannel._id,
      type: tab === "communityPost" ? "post" : tab,
      cursor,
    });
    const result = await requestMore<VideoFeed>("posts?" + query, "GET", null, {}, false);
    if (result.success) {
      dispatch(appendChannelPosts({ id: selectedChannel._id, tab, expectedCursor: cursor, posts: result.data.data, nextCursor: result.data.nextCursor }));
    } else {
      handleNewMessage(result.error);
    }
  }
  const toCustomize = () => {
    navigate("/studio/customization");
  };
  if (error && !selectedChannel) return <p className="feed-empty" role="alert">{error}</p>;
  if (!selectedChannel || selectedChannel.channelHandler !== handler) return <PageSkeleton layout="channel" label="Loading channel" />;

  const tabs = fieldSelected === "home" ? postTabs.filter((tab) => selectedChannel[tab]?.posts.length) : [fieldSelected];
  const description = selectedChannel.description ?? "";

  return (
    <section className="workspace channel-workspace">
      <header className="channel-profile">
        <div className="channel-profile-cover">
          {selectedChannel.channelBanner && <img src={mediaUrl(selectedChannel.channelBanner)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
        </div>
        <div className="channel-profile-body">
          <div className="avatar channel-profile-avatar">
            {selectedChannel.channelPicture && !brokenPicture
              ? <img src={mediaUrl(selectedChannel.channelPicture)} alt="" onError={() => setBrokenPicture(true)} />
              : selectedChannel.channelName[0]?.toUpperCase()}
          </div>
          <div className="channel-profile-copy">
            <h1>{selectedChannel.channelName}</h1>
            <div className="channel-card-counts"><strong>{selectedChannel.channelHandler}</strong><span>{selectedChannel.subscribers} {selectedChannel.subscribers === 1 ? "subscriber" : "subscribers"}</span><span>{selectedChannel.totalPosts?.[0]?.count ?? 0} posts</span></div>
            {description && <p className="channel-profile-description">
              {showDescription || description.length <= 140 ? description : description.slice(0, 140) + "…"}
              {description.length > 140 && <button type="button" aria-expanded={showDescription} onClick={() => setShowDescription(!showDescription)}>{showDescription ? "Show less" : "Read more"}</button>}
            </p>}
          </div>
          {selectedChannel.isOwner
            ? <button type="button" className="solid-secondary" onClick={toCustomize}>Customize channel</button>
            : <button type="button" className={selectedChannel.isSubscribed ? "solid-secondary" : "solid-primary"} aria-pressed={selectedChannel.isSubscribed} disabled={loading} onClick={handleSubscribe}>{selectedChannel.isSubscribed ? "Subscribed" : "Subscribe"}</button>}
        </div>
      </header>

      <nav className="channel-tabs" aria-label="Channel sections">
        {fieldListed.map((tab) => <button key={tab} type="button" aria-pressed={fieldSelected === tab} onClick={() => setFieldSelected(tab)}>{tab === "video" ? "Videos" : tab === "short" ? "Shorts" : tab.charAt(0).toUpperCase() + tab.slice(1)}</button>)}
      </nav>

      {!tabs.length && <div className="feed-empty"><h2>No posts yet</h2></div>}
      {tabs.map((tab) => {
        const group = selectedChannel[tab];
        if (!group?.posts.length) return <div key={tab} className="feed-empty"><h2>No posts in this section</h2></div>;
        return <section className="channel-content" key={tab}>
          {fieldSelected === "home" && <h2>{tab === "video" ? "Videos" : tab === "short" ? "Shorts" : tab.charAt(0).toUpperCase() + tab.slice(1)}</h2>}
          <div className={tab === "short" ? "video-grid shorts-grid" : "video-grid"}>
            {group.posts.map((post) => tab === "short"
              ? <Shorts key={post._id} srt={post} type="channel" handleNewMessage={handleNewMessage} />
              : <Video key={post._id} vid={post} type="channel" handleNewMessage={handleNewMessage} />)}
          </div>
          {fieldSelected !== "home" && group.nextCursor && <button type="button" className="solid-secondary channel-load-more" onClick={loadMore} disabled={loadingMore}>{loadingMore && <Loading small />}{loadingMore ? "Loading…" : "Load more"}</button>}
        </section>;
      })}
    </section>
  );
}
