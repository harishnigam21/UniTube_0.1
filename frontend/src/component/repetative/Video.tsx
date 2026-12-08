import type { Notify } from "@/navigation";
import type { VideoSummary } from "@/types";
import { mediaUrl, stillThumbnailUrl } from "@/config";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import PostCardMenu from "@/component/common/PostCardMenu";
import RelativeTime from "@/component/common/RelativeTime";
import { millifyNum } from "../../utils/millify";
import { Link } from "@/navigation";
import { memo, useState } from "react";
import { useAppDispatch as useDispatch, useAppSelector as useSelector } from "@/store/hooks";
import { MdOutlineDeleteOutline, MdOutlineModeEdit } from "react-icons/md";
import useApi from "../../hooks/Api";
import { deleteSelectedChannelItem } from "../../store/Slices/channelSlice";
import Loading from "../other/Loading";
import UpdatePost from "../post/UpdatePost";
const Video = memo(function Video({ vid, type, handleNewMessage }: { vid: VideoSummary; type?: string; handleNewMessage?: Notify }) {
  const dispatch = useDispatch();
  const [showUpdate, setShowUpdate] = useState(false);
  const { loading, sendRequest } = useApi();
  const selectedChannel = useSelector((store) => store.channels.selectedItems);
  const login = useSelector((store) => store.user.loginStatus);
  const handleDelete = async () => {
    await sendRequest(`post/${vid._id}`, "DELETE").then((result) => {
      const data = result?.data;
      if (result && result.success) {
        dispatch(
          deleteSelectedChannelItem({ id: data.data.id, type: data.data.type }),
        );
        handleNewMessage?.(data?.message, "success");
      }
    });
  };
  return showUpdate ? (
    <UpdatePost
      setShowUpdate={setShowUpdate}
      handleNewMessage={handleNewMessage}
      vid={vid}
    />
  ) : (
    <article
      className="thumbnail-tint relative group flex flex-col gap-2 p-2 rounded-xl text-text icon backdrop-blur-2xl w-full"
    >
      <Link to={`/watch?v=${vid._id}`} className="relative overflow-hidden">
        <ImageWithFallback src={vid.thumbnail && stillThumbnailUrl(vid.thumbnail)} name={vid.title} tint
          className="w-full rounded-xl object-cover object-center aspect-video" />
        <small className="absolute bottom-2 right-2 bg-black/60 rounded-md text-white py-0.5 px-3 font-medium">
          {vid.duration}
        </small>
      </Link>

      <article className="flex gap-4">
        {type == "home" && (
          <span className="avatar size-8"><ImageWithFallback
            src={vid.channel_id?.channelPicture && mediaUrl(vid.channel_id.channelPicture)}
            name={vid.channel_id?.channelName} /></span>
        )}
        <div className="flex flex-col">
          <strong className="text-xs sm:text-sm lg:text-base line-clamp-2">
            {vid.title}
          </strong>
          <small className="text-txlight">{vid.channel_id?.channelName}</small>
          <small className="text-txlight flex gap-2 flex-nowrap items-center whitespace-nowrap">
            <span>{millifyNum(vid.views)} views</span>
            <span>.</span> {/** //TODO : align it center **/}
            <RelativeTime timestamp={vid.createdAt} fallback={vid.postedAt} />
          </small>
        </div>
          <div className="ml-auto">
            <PostCardMenu postId={vid._id} postType={vid.type} title={vid.title} actions={login && type === "channel" && selectedChannel?.isOwner ? [
              { label: "Edit", icon: <MdOutlineModeEdit />, onClick: () => setShowUpdate(true) },
              { label: "Delete", icon: <MdOutlineDeleteOutline />, onClick: handleDelete },
            ] : []} />
          </div>
      </article>

      {loading && (
        <div className="card-loading-overlay" role="status" aria-label="Updating video">
          <Loading />
        </div>
      )}
    </article>
  );
});
export default Video;
