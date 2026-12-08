import type { Notify } from "@/navigation";
import Link from "next/link";
import { useState } from "react";
import { MessageCircle, UserCheck, UserPlus, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { brand } from "@/brand";
import { mediaUrl } from "@/config";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import { useAppDispatch } from "@/store/hooks";
import { setChannelSubscription } from "@/store/Slices/userSlice";
import useApi from "@/hooks/Api";
import { millifyNum } from "../../utils/millify";
import SavePost from "@/component/library/SavePost";

interface Props {
  channelid?: string;
  postid: string;
  channelPicture?: string;
  channelHandler?: string;
  channelName?: string;
  subscriber?: number;
  isSubscribed?: boolean;
  likes: number;
  isliked: boolean;
  isDisLiked: boolean;
  onOpenComments?: () => void;
  handleNewMessage: Notify;
}

export default function VideoInteractiveBar({ channelid, postid, channelPicture, channelHandler, channelName, subscriber, isSubscribed, likes, isliked, isDisLiked, handleNewMessage, onOpenComments }: Props) {
  const dispatch = useAppDispatch();
  const [reactions, setReactions] = useState({ likes: likes ?? 0, liked: Boolean(isliked), disliked: Boolean(isDisLiked) });
  const [subscription, setSubscription] = useState({ count: subscriber ?? 0, active: Boolean(isSubscribed) });
  const { loading, sendRequest } = useApi();
  const creator = channelName ?? brand.name + " creator";
  const channelHref = channelHandler ? "/channel/" + encodeURIComponent(channelHandler) : null;

  async function react(kind: "like" | "dislike") {
    if (loading) return;
    const result = await sendRequest<{ likes: number; status: boolean }>(kind + "/" + postid, "PATCH", null, {}, false);
    if (!result.success) { handleNewMessage(result.error, "error"); return; }
    const { likes: count, status } = result.data;
    setReactions((previous) => ({
      likes: count ?? previous.likes,
      liked: kind === "like" ? status : previous.liked && !status,
      disliked: kind === "dislike" ? status : previous.disliked && !status,
    }));
  }

  async function subscribe() {
    if (!channelid || loading) return;
    const result = await sendRequest<{ subscriber: number; status: boolean }>("new_subscriber/" + channelid, "PATCH", null, {}, false);
    if (result.success) {
      setSubscription({ count: result.data.subscriber, active: result.data.status });
      dispatch(setChannelSubscription({ id: channelid, active: result.data.status }));
    } else handleNewMessage(result.error, "error");
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ url: window.location.href });
      else {
        await navigator.clipboard.writeText(window.location.href);
        handleNewMessage("Video link copied.", "success");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) handleNewMessage("Unable to share this video.", "error");
    }
  }

  if (onOpenComments) return (
    <div className="shorts-actions" role="group" aria-label="Short actions">
      <button type="button" aria-label={"Like, " + reactions.likes + " likes"} aria-pressed={reactions.liked} disabled={loading} onClick={() => react("like")}><ThumbsUp size={19} /><span>{millifyNum(reactions.likes)}</span></button>
      <button type="button" aria-pressed={reactions.disliked} disabled={loading} onClick={() => react("dislike")}><ThumbsDown size={19} /><span>Dislike</span></button>
      {channelid && <button type="button" aria-pressed={subscription.active} disabled={loading} onClick={subscribe}>{subscription.active ? <UserCheck size={19} /> : <UserPlus size={19} />}<span>{subscription.active ? "Subscribed" : "Subscribe"}</span></button>}
      <button type="button" onClick={onOpenComments}><MessageCircle size={19} /><span>Comments</span></button>
      <button type="button" onClick={share}><Share2 size={19} /><span>Share</span></button>
      <SavePost key={postid} postId={postid} short />
    </div>
  );

  return (
    <div className="watch-toolbar">
      <div className="watch-creator">
        <span className="avatar"><ImageWithFallback src={channelPicture && mediaUrl(channelPicture)} name={creator} /></span>
        <div className="watch-creator-name">
          {channelHref ? <Link href={channelHref}>{creator}</Link> : <strong>{creator}</strong>}
          <small>{millifyNum(subscription.count)} subscribers</small>
        </div>
        {channelid && <button type="button" className={subscription.active ? "solid-secondary" : "solid-primary"} onClick={subscribe} aria-pressed={subscription.active} disabled={loading}>{subscription.active ? "Subscribed" : "Subscribe"}</button>}
      </div>
      <div className="watch-actions">
        <button type="button" className="solid-secondary" aria-label={"Like, " + reactions.likes + " likes"} aria-pressed={reactions.liked} disabled={loading} onClick={() => react("like")}><ThumbsUp size={17} /> {millifyNum(reactions.likes)}</button>
        <button type="button" className="solid-secondary" aria-label="Dislike" aria-pressed={reactions.disliked} disabled={loading} onClick={() => react("dislike")}><ThumbsDown size={17} /></button>
        <button type="button" className="solid-secondary" onClick={share}><Share2 size={17} /> Share</button>
        <SavePost key={postid} postId={postid} />
      </div>
    </div>
  );
}
