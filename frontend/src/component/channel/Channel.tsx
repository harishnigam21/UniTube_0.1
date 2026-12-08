"use client";

import { mediaUrl } from "@/config";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import type { ChannelDetail, ChannelTab, VideoFeed } from "@/types";
import { useEffect } from "react";
import { useState } from "react";
import { useAppSelector as useSelector, useAppDispatch as useDispatch } from "@/store/hooks";
import { useNavigate, usePageContext } from "@/navigation";
import {
  appendChannelPosts,
  setSelectedChannel,
  updateSelectedChannelSubscribe,
} from "../../store/Slices/channelSlice";
import { setChannelSubscription } from "@/store/Slices/userSlice";
import Video from "../repetative/Video";
import useApi from "../../hooks/Api";
import Loading from "../other/Loading";
import Shorts from "../repetative/Shorts";

export default function Channel({ initialChannel }: { initialChannel: ChannelDetail }) {
  const { loading, sendRequest } = useApi();
  const { loading: loadingMore, sendRequest: requestMore } = useApi(); //custom hook, using loading to manage loading between api calls and sendRequest function to make api call
  const { setSidebarToggle, handleNewMessage } = usePageContext(); //taking props that is provided to outlet
  const [fieldSelected, setFieldSelected] = useState<"home" | ChannelTab>("home"); // State that will be used to take key of post type and perform hover animation or any other
  //this field array is used to map the post types
  const postTabs: ChannelTab[] = ["video", "short", "live", "podcast", "playlist"];
  const fieldListed = ["home", ...postTabs] as const;
  //state that manages description toggle
  const [showDescription, setShowDescription] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [hydrated, setHydrated] = useState(false);
  const storedChannel = useSelector((store) => store.channels.selectedItems);
  const selectedChannel = hydrated && storedChannel?._id === initialChannel._id ? storedChannel : initialChannel;
  useEffect(() => {
    dispatch(setSelectedChannel({ items: initialChannel }));
    setHydrated(true);
  }, [dispatch, initialChannel]);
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
          dispatch(setChannelSubscription({ id, active: result.data.status }));
          handleNewMessage(data?.message, "success");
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
      handleNewMessage(result.error, "error");
    }
  }
  const toCustomize = () => {
    if (selectedChannel) navigate("/studio/customization?channel=" + encodeURIComponent(selectedChannel._id));
  };
  const tabs = fieldSelected === "home" ? postTabs.filter((tab) => selectedChannel[tab]?.posts.length) : [fieldSelected];
  const description = selectedChannel.description ?? "";

  return (
    <section className="workspace channel-workspace">
      <header className="channel-profile">
        <div className="channel-profile-cover">
          <ImageWithFallback src={selectedChannel.channelBanner && mediaUrl(selectedChannel.channelBanner)} name={selectedChannel.channelName} />
        </div>
        <div className="channel-profile-body">
          <div className="avatar channel-profile-avatar">
            <ImageWithFallback src={selectedChannel.channelPicture && mediaUrl(selectedChannel.channelPicture)} name={selectedChannel.channelName} />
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
