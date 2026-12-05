import { mediaUrl } from "@/config";
/* eslint-disable no-unused-vars */
import { useState, type Dispatch, type SetStateAction } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BsEmojiLaughing } from "react-icons/bs";
import { useAppDispatch as useDispatch, useAppSelector as useSelector } from "@/store/hooks";
import { addItemComment } from "../../store/Slices/videoSlice";
import useApi from "../../hooks/Api";
export default function PostComment({
  compact = false,
  submitText,
  parent,
  setToggleReply,
  setToggleReplies,
  handleNewMessage,
}: {
  compact?: boolean;
  submitText: string;
  parent: string | null;
  setToggleReply: Dispatch<SetStateAction<boolean>>;
  setToggleReplies: Dispatch<SetStateAction<boolean>>;
  handleNewMessage: (message: string) => void;
}) {
  const { loading, sendRequest } = useApi();
  const postid = useSelector((store) => store.videos.selectedItem?._id);
  const user = useSelector((store) => store.user.userInfo);
  const dispatch = useDispatch();
  const [showBtn, setShowBtn] = useState(false);
  const [commentIpt, setCommentIpt] = useState("");
  //send request to add comment on successful response, redux videoSlice is also updated with new comment
  const handleCommentPost = async () => {
    const text = commentIpt.trim();
    if (!loading && postid && text) {
      await sendRequest(`comment/${postid}`, "POST", {
        parent_id: parent,
        commentText: text,
      }).then((result) => {
        const data = result?.data;
        if (result && result.success) {
          dispatch(addItemComment({ newComment: data.data }));
          setToggleReply(false);
          setToggleReplies(true);
          setCommentIpt("");
          setShowBtn(false);
          handleNewMessage(data?.message);
        }
      });
    } //TODO:handle for field with 0 length
  };
  //sub component of comment component which is mapped when user tries to add comment, having input field of type text to get comment and some button for interaction.
  //TODO : emoji section will be handle later not necessary now
  return (
    <article className="comment-composer">
      <div
        className="avatar comment-composer-avatar" data-compact={compact}
      >
        {user.pic ? (
          <img
            src={mediaUrl(user.pic)}
            alt=""
          />
        ) : (
          <>
            <span>{user.firstname?.[0]?.toUpperCase()}</span>
            <span>{user.lastname?.[0]?.toUpperCase()}</span>
          </>
        )}
      </div>
      <article className="comment-composer-input">
        <input
          type="text"
          name="comment"
          value={commentIpt}
          aria-label="Add a comment"
          placeholder="Add a comment…"
          className="w-full grow py-1 px-2 outline-none border-b border-border"
          onFocus={() => {
            setShowBtn(true);
          }}
          onChange={(e) => setCommentIpt(e.target.value)}
        />
        <AnimatePresence>
          {showBtn && (
            <motion.div
              initial={{ opacity: 0, y: "-50%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "-50%" }}
              transition={{ duration: 0.2, ease: "easeIn" }}
              className="flex justify-between items-center px-2"
            >
              {/* //TODO: Add Emoji feature here */}
              <div className="icon fex items-center">
                <BsEmojiLaughing className="text-2xl" />
              </div>
              <div className="flex gap-4">
                <button
                  className="icon"
                  onClick={() => {
                    setShowBtn(false);
                    setToggleReply(false);
                  }}
                >
                  Cancel
                </button>
                <button
                  disabled={loading || !commentIpt.trim()}
                  className="py-2 px-4 rounded-full bg-border icon"
                  onClick={handleCommentPost}
                >
                  {submitText}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </article>
    </article>
  );
}
