import useRequireSignIn from "@/hooks/useRequireSignIn";
import type { Notify } from "@/navigation";
import type { CommentData } from "@/types";
import { useRef, useState } from "react";
import RelativeTime from "@/component/common/RelativeTime";
import { FaChevronDown } from "react-icons/fa";
import PostComment from "./PostComment";
import { useAppDispatch as useDispatch } from "@/store/hooks";
import ActionMenu from "./ActionMenu";
import { MdOutlineDeleteOutline, MdOutlineModeEdit } from "react-icons/md";
import { FiFlag } from "react-icons/fi";
import {
  deleteItemComment,
  updateItemComment,
} from "../../store/Slices/videoSlice";
import { BiSolidDislike, BiSolidLike } from "react-icons/bi";
import { millifyNum } from "../../utils/millify";
import useApi from "../../hooks/Api";
export default function Comment({ comm, postid, handleNewMessage }: { comm: CommentData; postid: string; handleNewMessage: Notify }) {
  const requireSignIn = useRequireSignIn();
  const { sendRequest } = useApi();
  const dispatch = useDispatch();
  //ref for like and dislike
  const likeRef = useRef<HTMLSpanElement>(null);
  const dislikeRef = useRef<HTMLSpanElement>(null);
  //state that manages reply toggle
  const [toggleReply, setToggleReply] = useState(false);
  //state that manage toggle for replies of their children comments
  const [toggleReplies, setToggleReplies] = useState(false);
  //State that manage update section when user tries to update comment
  const [showUpdateSection, setShowUpdateSection] = useState(false);
  //state to keep track of updated text while updating
  const [updateCommentTxt, setUpdateCommentTxt] = useState(comm.commentText);
  const [like, setLike] = useState(comm && comm.likes ? comm.likes : 0);
  //send request to update comment by sending comment id, on successful update redux slice will also update
  const handleEdit = async () => {
    if (updateCommentTxt.length > 1) {
      await sendRequest(`comment/${comm._id}`, "PATCH", {
        txt: updateCommentTxt,
      }).then((result) => {
        const data = result?.data;
        if (result && result.success) {
          dispatch(
            updateItemComment({
              commentId: comm._id,
              updatedText: data.txt,
            }),
          );
          handleNewMessage(data?.message, "success");
          setShowUpdateSection(false);
        }
      });
    } //TODO:handle if input field is empty
  };
  //send request to delete comment by sending comment id, on successful update redux slice will also update
  const handleDelete = async () => {
    await sendRequest(`comment/${comm._id}`, "DELETE").then((result) => {
      const data = result?.data;
      if (result && result.success) {
        dispatch(deleteItemComment({ commentIdToDelete: comm._id }));
        handleNewMessage(data?.message || "Deleted Comment", "success");
      }
    });
  };
  const handleReport = () => { requireSignIn(); }; //TODO:Complete it later, currently not necessary
  //send request to update comment like by sending comment id, on successful update redux slice will also update
  const handleLike = async () => {
    if (!requireSignIn()) return;
    await sendRequest(`clike/${comm._id}`, "PATCH").then((result) => {
      const data = result?.data;
      if (result && result.success) {
        if (!data.status) {
          likeRef.current.style.color = "white";
          likeRef.current.style.transform = "scale(0.5)";
          setTimeout(() => {
            likeRef.current.style.transform = "scale(1)";
          }, 200);
        }
        if (data.status) {
          dislikeRef.current.style.color = "white";
          likeRef.current.style.color = "blue";
          likeRef.current.style.transform = "scale(2)";
          setTimeout(() => {
            likeRef.current.style.transform = "scale(1)";
          }, 200);
        }
        setLike(data.likes);
        handleNewMessage(data?.message, "success");
      }
    });
  };
  //send request to update comment dislike by sending comment id, on successful update redux slice will also update
  const handleDisLike = async () => {
    if (!requireSignIn()) return;
    await sendRequest(`cdislike/${comm._id}`, "PATCH").then((result) => {
      const data = result?.data;
      if (result && result.success) {
        if (!data.status) {
          dislikeRef.current.style.color = "white";
          dislikeRef.current.style.transform = "scale(0.5)";
          setTimeout(() => {
            dislikeRef.current.style.transform = "scale(1)";
          }, 200);
        }
        if (data.status) {
          likeRef.current.style.color = "white";
          dislikeRef.current.style.color = "red";
          dislikeRef.current.style.transform = "scale(2)";
          setTimeout(() => {
            dislikeRef.current.style.transform = "scale(1)";
          }, 200);
        }
        setLike(data.likes);
        handleNewMessage(data.message, "success");
      } else {
        handleNewMessage(result.error, "error");
      }
    });
  };
  return (
    <article className="flex gap-4 w-full">
      <div className="flex w-6 h-6 aspect-square items-center justify-center rounded-full border p-1 text-fit text-[10px] border-txlight">
        <span>{comm.user_id.firstname[0]?.toUpperCase()}</span>
        <span>{comm.user_id.lastname[0]?.toUpperCase()}</span>
      </div>
      <div className="flex flex-col gap-2 w-full">
        <div className="flex gap-4 justify-between w-full items-center">
          <div className="flex gap-2 items-center">
            <span className="font-medium">
              {comm.isOwner ? "You" : [comm.user_id.firstname, comm.user_id.lastname].filter(Boolean).join(" ")}
            </span>
            <span className="text-txlight"><RelativeTime timestamp={comm.createdAt} fallback={comm.postedAt} /></span>
          </div>
          <ActionMenu label="Comment actions" placement="below" actions={comm.isOwner ? [
            { label: "Edit", icon: <MdOutlineModeEdit />, onClick: () => setShowUpdateSection(true) },
            { label: "Delete", icon: <MdOutlineDeleteOutline />, onClick: handleDelete },
          ] : [
            { label: "Report", icon: <FiFlag />, onClick: handleReport },
          ]} />
        </div>
        <p className="comment-text">{comm.commentText}</p>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div className="icon flex gap-2 items-center" onClick={handleLike}>
            <span ref={likeRef}><BiSolidLike
              className={`text-base transition-all ${
                comm.isLiked && "text-blue-600"
              }`}
            /></span>
            <small>{millifyNum(like)}</small>
          </div>
          <div
            className="icon flex gap-2 items-center icon"
            onClick={handleDisLike}
          >
            <span ref={dislikeRef}><BiSolidDislike
              className={`text-base transition-all ${
                comm.isDisliked && "text-red-600"
              }`}
            /></span>
          </div>
          <small
            className="font-medium icon"
            onClick={() => { if (requireSignIn()) setToggleReply((prev) => !prev); }}
          >
            Reply
          </small>
          {toggleReply && (
            <div className=" w-full basis-full">
              <PostComment
                postid={postid}
                compact
                submitText={"Reply"}
                parent={comm._id}
                setToggleReply={setToggleReply}
                setToggleReplies={setToggleReplies}
                handleNewMessage={handleNewMessage}
              />
            </div>
          )}
        </div>
        {comm.replies && comm.replies.length > 0 && (
          <article className="flex flex-col gap-4">
            <div
              className="icon flex items-center gap-2"
              onClick={() => {
                setToggleReplies((prev) => !prev);
              }}
            >
              <p>{comm.replies.length} replies </p>
              <div className="mt-1">
                <FaChevronDown
                  className={`${
                    toggleReplies ? "-rotate-90" : "rotate-0"
                  } transition-all`}
                />
              </div>
            </div>
            {toggleReplies && (
              <article className="flex flex-col gap-8">
                {comm.replies.map((item) => (
                  <Comment
                    key={`subcomment/of/${item._id}`}
                    comm={item} postid={postid}
                    handleNewMessage={handleNewMessage}
                  />
                ))}
              </article>
            )}
          </article>
        )}
      </div>

      {/* update comment section */}
      {showUpdateSection && (
        <div className="absolute top-0 left-0 z-2 w-full h-full bg-bgprimary opacity-80 flex flex-col gap-4 items-center justify-center p-8">
          <input
            className="w-full sm:w-3/4 md:1/2 border border-white rounded-md p-2 text-center bg-black text-white font-medium"
            type="text"
            name="updatecomment"
            id="updatecomment"
            value={updateCommentTxt}
            onChange={(e) => setUpdateCommentTxt(e.target.value)}
          />
          <div className="flex gap-2 justify-end items-center">
            <button
              className="py-1 px-3 rounded-md border border-txlight icon"
              onClick={() => setShowUpdateSection(false)}
            >
              Cancel
            </button>
            <button
              disabled={updateCommentTxt.length > 1 ? false : true}
              className="py-1 px-3 rounded-md border border-txlight icon"
              onClick={handleEdit}
            >
              Update
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
