import useRequireSignIn from "@/hooks/useRequireSignIn";
import type { Notify } from "@/navigation";
import { mediaUrl } from "@/config";
import ImageWithFallback from "./ImageWithFallback";
import { useId, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BsEmojiLaughing } from "react-icons/bs";
import { useAppDispatch as useDispatch, useAppSelector as useSelector } from "@/store/hooks";
import { addItemComment } from "../../store/Slices/videoSlice";
import useApi from "../../hooks/Api";
import { useOutsideClick } from "@/hooks/useOutsideClick";

const commentLimit = 1000;
const emojis = [
  ["😀", "Grinning face"], ["😂", "Face with tears of joy"], ["😍", "Heart eyes"], ["😎", "Sunglasses"],
  ["🥳", "Party face"], ["🤔", "Thinking face"], ["😮", "Surprised face"], ["😢", "Crying face"],
  ["👍", "Thumbs up"], ["👏", "Clapping hands"], ["🙌", "Raised hands"], ["🙏", "Folded hands"],
  ["❤️", "Red heart"], ["🔥", "Fire"], ["🎉", "Party popper"], ["💯", "Hundred points"],
];
export default function PostComment({
  postid,
  compact = false,
  submitText,
  parent,
  setToggleReply,
  setToggleReplies,
  handleNewMessage,
}: {
  postid: string;
  compact?: boolean;
  submitText: string;
  parent: string | null;
  setToggleReply: Dispatch<SetStateAction<boolean>>;
  setToggleReplies: Dispatch<SetStateAction<boolean>>;
  handleNewMessage: Notify;
}) {
  const requireSignIn = useRequireSignIn();
  const { loading, sendRequest } = useApi();
  const signedIn = useSelector((store) => store.user.loginStatus);
  const user = useSelector((store) => store.user.userInfo);
  const dispatch = useDispatch();
  const [showBtn, setShowBtn] = useState(false);
  const [commentIpt, setCommentIpt] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const emojiButton = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const pickerId = useId();
  useOutsideClick({ container: picker, trigger: emojiButton, enabled: emojiOpen, onOutside: () => setEmojiOpen(false) });

  function insertEmoji(emoji: string) {
    const field = input.current;
    if (!field) return;
    const start = field.selectionStart ?? commentIpt.length;
    const end = field.selectionEnd ?? start;
    const next = commentIpt.slice(0, start) + emoji + commentIpt.slice(end);
    if (next.length > commentLimit) {
      handleNewMessage("Comments can be up to 1000 characters.", "warning");
      return;
    }
    setCommentIpt(next);
    setEmojiOpen(false);
    field.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (document.activeElement === field) field.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }
  //send request to add comment on successful response, redux videoSlice is also updated with new comment
  const handleCommentPost = async () => {
    const text = commentIpt.trim();
    if (!loading && postid && text && requireSignIn()) {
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
          setEmojiOpen(false);
          handleNewMessage(data?.message, "success");
        }
      });
    }
  };
  if (!signedIn) return (
    <button type="button" className="solid-secondary" onClick={requireSignIn}>Sign in to comment</button>
  );

  return (
    <article className="comment-composer">
      <div
        className="avatar comment-composer-avatar" data-compact={compact}
      >
        <ImageWithFallback src={user.pic && mediaUrl(user.pic)} name={user.firstname || user.lastname} />
      </div>
      <article className="comment-composer-input" onKeyDown={(event) => {
        if (!emojiOpen || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        setEmojiOpen(false);
        emojiButton.current?.focus();
      }}>
        <input
          ref={input}
          type="text"
          name="comment"
          value={commentIpt}
          maxLength={commentLimit}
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
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: "easeIn" }}
              className="comment-composer-controls"
            >
              <div className="comment-composer-actions">
                <button ref={emojiButton} type="button" className="icon-button comment-emoji-toggle"
                  aria-label="Add emoji" aria-expanded={emojiOpen} aria-controls={emojiOpen ? pickerId : undefined}
                  onClick={() => setEmojiOpen((open) => !open)}>
                  <BsEmojiLaughing className="text-2xl" aria-hidden="true" />
                </button>
                <div className="comment-composer-submit">
                  <button
                    type="button"
                    className="icon"
                    onClick={() => {
                      setShowBtn(false);
                      setEmojiOpen(false);
                      setToggleReply(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={loading || !commentIpt.trim()}
                    className="py-2 px-4 rounded-full bg-border icon"
                    onClick={handleCommentPost}
                  >
                    {submitText}
                  </button>
                </div>
              </div>
              {emojiOpen && <div ref={picker} id={pickerId} className="comment-emoji-picker" role="group" aria-label="Choose an emoji">
                {emojis.map(([emoji, label]) => <button key={emoji} type="button" aria-label={label} title={label}
                  onClick={() => insertEmoji(emoji)}>{emoji}</button>)}
              </div>}
            </motion.div>
          )}
        </AnimatePresence>
      </article>
    </article>
  );
}
