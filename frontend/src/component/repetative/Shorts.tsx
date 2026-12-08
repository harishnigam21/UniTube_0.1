import type { Notify } from "@/navigation";
import type { VideoSummary } from "@/types";
import { stillThumbnailUrl } from "@/config";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import PostCardMenu from "@/component/common/PostCardMenu";
import { millifyNum } from "../../utils/millify";
import { Link } from "@/navigation";
import { memo, useState } from "react";
import { useAppDispatch as useDispatch, useAppSelector as useSelector } from "@/store/hooks";
import { MdOutlineDeleteOutline, MdOutlineModeEdit } from "react-icons/md";
import useApi from "../../hooks/Api";
import { deleteSelectedChannelItem } from "../../store/Slices/channelSlice";
import Loading from "../other/Loading";
import UpdatePost from "../post/UpdatePost";
const Short = memo(function Short({ srt, nature, type, handleNewMessage }: { srt: VideoSummary; nature?: string; type?: string; handleNewMessage?: Notify }) {
  const dispatch = useDispatch();
  const [showUpdate, setShowUpdate] = useState(false);
  const { loading, sendRequest } = useApi();
  const selectedChannel = useSelector((store) => store.channels.selectedItems);
  const login = useSelector((store) => store.user.loginStatus);
  const handleDelete = async () => {
    await sendRequest(`post/${srt._id}`, "DELETE").then((result) => {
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
      vid={srt}
    />
  ) : (
    <article
      className={`thumbnail-tint relative group flex flex-col rounded-xl overflow-hidden gap-2 p-2 icon ${nature == "scroll" ? "min-w-40 max-w-40 sm:min-w-50 sm:max-w-50 lg:min-w-60 lg:max-w-60" : "w-full"}  backdrop-blur-[1000px]`}
    >
      <Link to={"/shorts?v=" + encodeURIComponent(srt._id)} className="relative overflow-hidden">
        <ImageWithFallback src={srt.thumbnail && stillThumbnailUrl(srt.thumbnail)} name={srt.title} tint
          className="w-full aspect-[9/14] object-cover rounded-xl" />
        <small className="absolute bottom-2 right-2 bg-black/60 rounded-md text-white py-0.5 px-3 font-medium">
          {srt?.duration || "00:00:00"}
        </small>
      </Link>

      <article className="flex gap-4">
        <div className="flex flex-col">
          <strong className="text-xs sm:text-sm lg:text-base line-clamp-2">
            {srt.title}
          </strong>
          <small className="text-txlight flex gap-2 flex-nowrap items-center whitespace-nowrap">
            <span>{millifyNum(srt.views)} views</span>
          </small>
        </div>
          <div className="ml-auto">
            <PostCardMenu postId={srt._id} postType={srt.type} title={srt.title} actions={login && type === "channel" && selectedChannel?.isOwner ? [
              { label: "Edit", icon: <MdOutlineModeEdit />, onClick: () => setShowUpdate(true) },
              { label: "Delete", icon: <MdOutlineDeleteOutline />, onClick: handleDelete },
            ] : []} />
          </div>
      </article>

      {loading && (
        <div className="card-loading-overlay" role="status" aria-label="Updating short">
          <Loading />
        </div>
      )}
    </article>
  );
});
export default Short;
