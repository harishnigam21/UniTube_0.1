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
import { BsDot } from "react-icons/bs";
import { formatDateTime, getDaysBetween } from "../../utils/getDate";
import Video from "../repetative/Video";
import useApi from "../../hooks/Api";
import Loading from "../other/Loading";
import Shorts from "../repetative/Shorts";
import { MdCameraAlt } from "react-icons/md";

export default function Channel() {
  const { loading, sendRequest } = useApi();
  const { loading: loadingMore, sendRequest: requestMore } = useApi(); //custom hook, using loading to manage loading between api calls and sendRequest function to make api call
  const { setSidebarToggle, handleNewMessage } = usePageContext(); //taking props that is provided to outlet
  const [fieldSelected, setFieldSelected] = useState<"home" | ChannelTab>("home"); // State that will be used to take key of post type and perform hover animation or any other
  //this field array is used to map the post types
  const postTabs: ChannelTab[] = ["video", "short", "live", "podcast", "playlist"];
  const fieldListed = ["home", ...postTabs] as const;
  //state that manages description toggle
  const [showDescription, setShowDescription] = useState(false);
  const { handler: routeHandler } = useParams<{ handler: string }>();
  const handler = routeHandler.replace(/^%40/i, "@");
  const dispatch = useDispatch();
  const navigate = useNavigate();
  //getting selected channel data from redux store
  const selectedChannel = useSelector((store) => store.channels.selectedItems);
  //Fetch Channel data from backend and successful response data will be stored in redux store at channel slice
  useEffect(() => {
    let active = true;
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
  return loading ? (
    <div className="w-screen h-screen flex justify-center items-center">
      <Loading />
    </div>
  ) : selectedChannel ? (
    <section className="flex flex-col gap-8 p-4 text-text">
      {/* banner */}
      <div className="w-full relative group transition-all">
        {selectedChannel.channelBanner ? (
          <img
            src={mediaUrl(selectedChannel.channelBanner)}
            className="w-full h-30 md:h-50 rounded-xl object-center object-cover"
            alt="channel banner"
          />
        ) : (
          <div className="w-full rounded-xl h-30 md:h-50 channel-banner-placeholder" />
        )}
        <div
          className="absolute bottom-4 right-4 hidden gap-2 flex-nowrap items-center bg-bgprimary rounded-full py-1 px-3 group-hover:flex transition-all cursor-pointer duration-500"
          onClick={toCustomize}
        >
          <MdCameraAlt />
          Edit
        </div>
      </div>
      {/* channel details */}
      <article className="block clear-both space-x-4 ">
        <div className="relative group rounded-full w-25 h-25 sm:w-40 sm:h-40 overflow-hidden float-left flex items-center-safe justify-center-safe">
          {selectedChannel.channelPicture
            ? <img src={mediaUrl(selectedChannel.channelPicture)} className="w-full h-full object-cover aspect-square" alt="" />
            : <span className="channel-banner-placeholder grid place-items-center w-full h-full text-3xl font-bold">{selectedChannel.channelName[0]}</span>}
          <div className="absolute w-full h-full hidden gap-2 flex-nowrap items-center justify-center bg-bgprimary/40 rounded-full py-1 px-3 group-hover:flex group-hover:shadow-[0.1px_0.1px_42px_2px_inset_black] transition-all duration-1000">
            <MdCameraAlt
              className="text-2xl cursor-pointer"
              onClick={toCustomize}
            />
          </div>
        </div>
        <article className="">
          <div className="flex gap-1 text-xl md:text-3xl font-bold font-serif flex-wrap">
            <span>
              {selectedChannel.channelName}
            </span>
          </div>
          <div className="flex flex-wrap text-txlight items-center">
            <span className="flex font-medium text-text whitespace-nowrap basis-full md:basis-0">
              {selectedChannel.channelHandler}
            </span>
            <div className="flex flex-nowrap items-center">
              <BsDot className="mt-1" />
              <span className="font-medium whitespace-nowrap">
                {selectedChannel.subscribers}{" "}
                {selectedChannel.subscribers > 1 ? "subscribers" : "subscriber"}
              </span>
            </div>
            <div className="flex flex-nowrap items-center">
              <BsDot className="mt-1" />
              <span className="font-medium whitespace-nowrap">
                {selectedChannel.totalPosts?.[0]?.count ?? 0}{" "}
                posts
              </span>
            </div>
          </div>
          <div className="text-txlight">
            <span>{selectedChannel.description?.slice(0, 28)}</span>
            <span>
              {showDescription && selectedChannel.description?.slice(28)}
            </span>
            <span
              className="font-medium text-text icon"
              onClick={() => setShowDescription((prev) => !prev)}
            >
              {selectedChannel.description?.length > 28 && !showDescription
                ? "...more"
                : "...show less"}
            </span>
          </div>
          {selectedChannel.isOwner ? (
            <div className="flex flex-col">
              <p className="text-txlight">
                You created this channel{" "}
                <span className="text-text">
                  {getDaysBetween(formatDateTime(selectedChannel.createdAt))}
                </span>
              </p>
            </div>
          ) : (
            <button
              className="py-1 px-3 w-fit my-4 rounded-full text-bgprimary bg-text font-medium grow icon"
              onClick={handleSubscribe}
            >
              {selectedChannel.isSubscribed ? "unSubscribe" : "Subscribe"}
            </button>
          )}
        </article>
      </article>
      {/* channel posts */}
      <article className="flex flex-col gap-4">
        <article className="flex gap-8 overflow-x-auto noscrollbar w-full border-b border-b-border pb-1">
          {fieldListed.map((item, index) => (
            <strong
              key={`channel/posts/fields/${index}`}
              className={`${
                fieldSelected == item
                  ? "text-text border-b border-b-text"
                  : "text-txlight border-none"
              } icon pb-1.5`}
              onClick={() => setFieldSelected(item)}
            >
              {item.charAt(0).toUpperCase() + item.slice(1).toLowerCase()}
            </strong>
          ))}
        </article>
        <article className="relative">
          {fieldSelected == "home" ? (
            <article className="flex flex-col gap-4">
              {postTabs.map((item, index) => (
                <article
                  key={`channel/posts/fields/express/${index}`}
                  className="flex flex-col"
                >
                  {selectedChannel[item] &&
                    selectedChannel[item].posts.length > 0 && (
                      <article className="flex flex-col gap-4">
                        <strong className="text-red-600 text-base md:text-2xl font-bold">
                          {item.toUpperCase()}
                        </strong>
                        <article
                          className={`w-full ${item.toLowerCase() == "short" ? "grid grid-cols-1 min-[360px]:grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4" : "grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4"}`}
                        >
                          {selectedChannel[item].posts.map((inItem) =>
                            item.toLowerCase() == "short" ? (
                              <Shorts
                                key={`channel/posts/fields/inItems/${inItem._id}`}
                                srt={inItem}
                                type={"channel"}
                                handleNewMessage={handleNewMessage}
                              />
                            ) : (
                              <Video
                                key={`channel/posts/fields/inItems/${inItem._id}`}
                                vid={inItem}
                                type={"channel"}
                                handleNewMessage={handleNewMessage}
                              />
                            ),
                          )}
                        </article>
                        <hr className="border border-border" />
                      </article>
                    )}
                </article>
              ))}
              {!selectedChannel.totalPosts?.[0]?.count && (
                <p className="text-center text-red-500 absolute self-center justify-self-center">
                  Nothing to show here
                </p>
              )}
            </article>
          ) : selectedChannel[fieldSelected] &&
            selectedChannel[fieldSelected].posts.length > 0 &&
            selectedChannel._id ? (
            <article className="flex flex-col">
              <article
                className={`w-full ${fieldSelected.toLowerCase() == "short" ? "grid grid-cols-1 min-[360px]:grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-4" : "grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4"}`}
              >
                {selectedChannel[fieldSelected].posts.map((item) =>
                  fieldSelected.toLowerCase() == "short" ? (
                    <Shorts
                      key={`channel/posts/fields/items/inthereSelection/${item._id}`}
                      srt={item}
                      type={"channel"}
                      handleNewMessage={handleNewMessage}
                    />
                  ) : (
                    <Video
                      key={`channel/posts/fields/items/inthereSelection/${item._id}`}
                      vid={item}
                      type={"channel"}
                      handleNewMessage={handleNewMessage}
                    />
                  ),
                )}
              </article>
              {selectedChannel[fieldSelected].nextCursor && (
                <button type="button" className="action-button self-center" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              )}
            </article>
          ) : (
            <p className="text-center text-red-500">Not Found !</p>
          )}
        </article>
      </article>
    </section>
  ) : (
    <p className="text-center text-xl text-red-500 font-bold font-serif md:text-2xl py-8">
      No Channel Found
    </p>
  );
}
//TODO:Channel Update remaining,create-delete-read completed
