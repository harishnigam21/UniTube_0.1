import { useEffect, useState } from "react";
import { useAppSelector, useAppDispatch } from "@/store/hooks";
import { millifyNum } from "../../utils/millify";
import Comment from "../common/Comment";
import PostComment from "../common/PostComment";
import { setSelectedItemComment } from "../../store/Slices/videoSlice";
import PageSkeleton from "../other/PageSkeleton";
import useApi from "../../hooks/Api";

interface Props {
  postid: string;
  handleNewMessage: (message: string) => void;
  short?: boolean;
}

export default function VideoComment({ postid, handleNewMessage, short }: Props) {
  const { data, error, loading, sendRequest } = useApi();
  const [, setToggleReply] = useState(false);
  const comments = useAppSelector((store) => store.videos.selectedItemComment);
  const dispatch = useAppDispatch();

  useEffect(() => {
    let active = true;
    sendRequest(`comment/${postid}`, "GET", null, {}, !short).then((result) => {
      if (active && result.success) dispatch(setSelectedItemComment({ selectedItemComment: result.data.data }));
    });
    return () => { active = false; };
  }, [postid, dispatch, sendRequest, short]);

  if (error) return <p className="feed-empty" role="alert">{error}</p>;
  if (loading || data === null) {
    if (!short) return <PageSkeleton layout="comments" label="Loading comments" />;
    return <div className="shorts-comments-content">
      <div className="shorts-comment-list"><PageSkeleton layout="comments" label="Loading comments" /></div>
      <div className="shorts-comment-compose" aria-hidden="true">
        <div className="skeleton-comment"><span className="skeleton-block" /><span className="skeleton-block shorts-compose-placeholder" /></div>
      </div>
    </div>;
  }

  const composer = <PostComment
    postid={postid}
    submitText="Comment"
    parent={null}
    setToggleReply={setToggleReply}
    setToggleReplies={setToggleReply}
    handleNewMessage={handleNewMessage}
  />;

  const list = comments.map((comm) => (
    <Comment key={comm._id} comm={comm} postid={postid} handleNewMessage={handleNewMessage} />
  ));
  const count = millifyNum(comments.length) + (comments.length === 1 ? " comment" : " comments");

  if (short) return <div className="shorts-comments-content">
    <div className="shorts-comment-list">
      {comments.length > 0 ? <><p className="shorts-comment-count">{count}</p>{list}</> : <p className="shorts-comment-empty">Be the first to comment.</p>}
    </div>
    <div className="shorts-comment-compose">{composer}</div>
  </div>;

  return <article className="watch-comments">
    <h2 className="section-title">{millifyNum(comments.length)} Comments</h2>
    <article>{composer}</article>
    <article className="watch-comments">{list}</article>
  </article>;
}
