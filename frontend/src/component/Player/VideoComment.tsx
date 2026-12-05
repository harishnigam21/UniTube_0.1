/* eslint-disable no-unused-vars */
import { useEffect, useState } from "react";
import { useAppSelector as useSelector, useAppDispatch as useDispatch } from "@/store/hooks";
import { millifyNum } from "../../utils/millify";
import Comment from "../common/Comment";
import PostComment from "../common/PostComment";
import { setSelectedItemComment } from "../../store/Slices/videoSlice";
import PageSkeleton from "../other/PageSkeleton";
import useApi from "../../hooks/Api";

export default function VideoComment({ postid, handleNewMessage }: { postid: string; handleNewMessage: (message: string) => void }) {
  const { data, error, loading, sendRequest } = useApi();
  const [toggleReply, setToggleReply] = useState(false);
  const comments = useSelector((store) => store.videos.selectedItemComment); //getting comment from store, where comments are assigned on page load using useEffect
  const dispatch = useDispatch();
  //sending request to get comment of this post, on successful response comment is added to redux store.
  useEffect(() => {
    sendRequest(`comment/${postid}`, "GET").then((result) => {
      const data = result?.data;
      if (result && result.success) {
        dispatch(setSelectedItemComment({ selectedItemComment: data.data }));
      }
    });
  }, [postid, dispatch, sendRequest]);
  //All comment are mapped with Comment component and to post used postcomment component
  if (error) return <p className="feed-empty" role="alert">{error}</p>;
  return loading || data === null ? (
    <PageSkeleton layout="comments" label="Loading comments" />
  ) : (
    <article className="flex flex-col gap-8">
      <div className="flex gap-4">
        <h2 className="section-title">
          {millifyNum(comments.length)} Comments
        </h2>
      </div>
      {/* Post Comment */}
      <article>
        <PostComment
          size={12}
          submitText={"Comment"}
          parent={null}
          setToggleReply={setToggleReply}
          setToggleReplies={setToggleReply}
          handleNewMessage={handleNewMessage}
        />
      </article>
      {/* other comments */}
      <article className="flex flex-col gap-8">
        {comments.map((comm) => (
          <Comment
            key={`toplevel/comment/${comm._id}`}
            comm={comm}
            postid={postid}
            handleNewMessage={handleNewMessage}
          />
        ))}
      </article>
    </article>
  );
}
