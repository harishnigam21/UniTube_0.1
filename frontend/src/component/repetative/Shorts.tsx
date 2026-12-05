import type { VideoSummary } from "@/types";
import { backendHost } from "@/config";
import { HiDotsVertical } from "react-icons/hi";
import { millifyNum } from "../../utils/millify";
import { Link } from "@/navigation";
import { memo, useState } from "react";
import { useAppDispatch as useDispatch, useAppSelector as useSelector } from "@/store/hooks";
import { MdOutlineDeleteOutline, MdOutlineModeEdit } from "react-icons/md";
import useApi from "../../hooks/Api";
import { deleteSelectedChannelItem } from "../../store/Slices/channelSlice";
import Loading from "../other/Loading";
import UpdatePost from "../post/UpdatePost";
const Short = memo(function Short({ srt, nature, type, handleNewMessage }: { srt: VideoSummary; nature?: string; type?: string; handleNewMessage?: (message: string) => void }) {
  const dispatch = useDispatch();
  const [showUpdate, setShowUpdate] = useState(false);
  const { loading, sendRequest } = useApi();
  let selectedChannel;
  selectedChannel = useSelector((store) => store.channels.selectedItems);
  const [showOption, setShowOption] = useState(false);
  const login = useSelector((store) => store.user.loginStatus);
  const handleDelete = async () => {
    await sendRequest(`post/${srt._id}`, "DELETE").then((result) => {
      const data = result?.data;
      if (result && result.success) {
        dispatch(
          deleteSelectedChannelItem({ id: data.data.id, type: data.data.type }),
        );
        setShowOption(false);
        handleNewMessage?.(data?.message);
      }
    });
  };
  return showUpdate ? (
    <UpdatePost
      setShowUpdate={setShowUpdate}
      setShowOption={setShowOption}
      handleNewMessage={handleNewMessage}
      vid={srt}
    />
  ) : (
    <article
      className={`relative group flex flex-col rounded-xl overflow-hidden gap-2 p-2 icon ${nature == "scroll" ? "min-w-40 max-w-40 sm:min-w-50 sm:max-w-50 lg:min-w-60 lg:max-w-60" : "w-full"}  backdrop-blur-[1000px]`}
    >
      <Link to={`/watch?v=${srt._id}`} className="relative overflow-hidden">
        <img
          src={`${backendHost}/${srt.thumbnail}`}
          alt={`thumbnail for short`}
          className="w-full h-full object-cover rounded-xl"
        />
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
        <div className="relative icon grow flex justify-end">
          <HiDotsVertical
            className="text-xl"
            onClick={() => setShowOption((prev) => !prev)}
          />
          {showOption &&
            login &&
            type == "channel" &&
            selectedChannel &&
            selectedChannel.isOwner && (
              <div
                className="absolute flex flex-col bottom-0 right-6 bg-bgprimary text-text rounded-md border w-fit overflow-hidden z-50"
                onMouseLeave={() => setShowOption(false)}
              >
                <div
                  className="py-2 px-4 flex flex-nowrap items-center gap-2 icon"
                  onClick={() => setShowUpdate(true)}
                >
                  <div className="icon flex items-center">
                    <MdOutlineModeEdit className="text-xl" />
                  </div>
                  <span>Edit</span>
                </div>
                <p className="border-txlight/10 border-b w-full scale-x-200"></p>
                <div
                  className="py-2 px-4 flex flex-nowrap items-center gap-2 icon"
                  onClick={handleDelete}
                >
                  <div className="icon flex items-center">
                    <MdOutlineDeleteOutline className="text-xl" />
                  </div>
                  <span>Delete</span>
                </div>
              </div>
            )}
        </div>
      </article>

      <div className="absolute rounded-xl inset-0 overflow-hidden  w-full h-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 -z-1 text-2xl">
        <img
          src={`${backendHost}/${srt.thumbnail}`}
          alt="backdrop"
          className="w-full h-full blur-[200px]"
        />
      </div>
      {loading && (
        <div className="absolute bg-bgprimary/80 w-full h-full flex items-center justify-self-center">
          <Loading />
        </div>
      )}
    </article>
  );
});
export default Short;
