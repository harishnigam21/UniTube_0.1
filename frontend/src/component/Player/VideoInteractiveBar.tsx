import useRequireSignIn from "@/hooks/useRequireSignIn";
import type { Notify } from "@/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bookmark, MessageCircle, UserCheck, UserPlus, Share2, ThumbsDown, ThumbsUp } from "lucide-react";
import { brand } from "@/brand";
import { mediaUrl } from "@/config";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import { useAppDispatch } from "@/store/hooks";
import { setChannelSubscription } from "@/store/Slices/userSlice";
import useApi from "@/hooks/Api";
import { millifyNum } from "../../utils/millify";
import SavePost from "@/component/library/SavePost";
import ActionMenu, { type MenuAction } from "@/component/common/ActionMenu";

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
  const requireSignIn = useRequireSignIn();
  const dispatch = useAppDispatch();
  const [reactions, setReactions] = useState({ likes: likes ?? 0, liked: Boolean(isliked), disliked: Boolean(isDisLiked) });
  const [subscription, setSubscription] = useState({ count: subscriber ?? 0, active: Boolean(isSubscribed) });
  const { loading, sendRequest } = useApi();
  const creator = channelName ?? brand.name + " creator";
  const channelHref = channelHandler ? "/channel/" + encodeURIComponent(channelHandler) : null;
  const toolbar = useRef<HTMLDivElement>(null);
  const sizingRow = useRef<HTMLDivElement>(null);
  const [visibleActions, setVisibleActions] = useState(0);
  const [stacked, setStacked] = useState(false);

  useEffect(() => {
    const row = toolbar.current;
    const measure = sizingRow.current;
    if (!row || !measure) return;

    function update() {
      if (!row || !measure) return;
      const widths = Array.from(measure.children, (child) => child.getBoundingClientRect().width);
      const menuWidth = widths.pop() ?? 0;
      const creatorWidth = widths.shift() ?? 0;
      const required = widths.splice(0, 2);
      const gap = parseFloat(getComputedStyle(measure).columnGap) || 0;
      const sectionGap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const actionsWidth = required.reduce((sum, width) => sum + width, 0) + gap;
      const wrap = creatorWidth + sectionGap + actionsWidth + gap + menuWidth > row.clientWidth;
      setStacked(wrap);
      const minWidth = actionsWidth + (wrap ? 0 : creatorWidth + sectionGap);
      const allWidth = widths.reduce((sum, width) => sum + width + gap, minWidth);
      if (allWidth <= row.clientWidth) {
        setVisibleActions(widths.length);
        return;
      }
      let used = minWidth + gap + menuWidth;
      let count = 0;
      for (const width of widths) {
        used += width + gap;
        if (used > row.clientWidth) break;
        count++;
      }
      setVisibleActions(count);
    }

    const observer = new ResizeObserver(update);
    observer.observe(row);
    observer.observe(measure);
    update();
    return () => observer.disconnect();
  }, [onOpenComments]);

  async function react(kind: "like" | "dislike") {
    if (loading || !requireSignIn()) return;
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
    if (!channelid || loading || !requireSignIn()) return;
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
    <div className="watch-toolbar" ref={toolbar} data-stacked={stacked}>
      <div className="watch-creator">
        <span className="avatar"><ImageWithFallback src={channelPicture && mediaUrl(channelPicture)} name={creator} /></span>
        <div className="watch-creator-name">
          {channelHref ? <Link href={channelHref}>{creator}</Link> : <strong>{creator}</strong>}
          <small>{millifyNum(subscription.count)} subscribers</small>
        </div>
      </div>
      <div className="watch-actions">
        <button type="button" className="solid-secondary" aria-label={"Like, " + reactions.likes + " likes"} aria-pressed={reactions.liked} disabled={loading} onClick={() => react("like")}><ThumbsUp size={17} /> {millifyNum(reactions.likes)}</button>
        <button type="button" className="solid-secondary" aria-label="Dislike" aria-pressed={reactions.disliked} disabled={loading} onClick={() => react("dislike")}><ThumbsDown size={17} /></button>
        <SavePost key={postid} postId={postid} renderTrigger={(open) => {
          const actions: Array<MenuAction & { text: string; className: string; showIcon: boolean; pressed?: boolean }> = [
            ...(channelid ? [{
              label: subscription.active ? "Unsubscribe" : "Subscribe",
              text: subscription.active ? "Subscribed" : "Subscribe",
              icon: subscription.active ? <UserCheck size={17} /> : <UserPlus size={17} />,
              showIcon: false,
              className: subscription.active ? "solid-secondary" : "solid-primary",
              onClick: (): void => { void subscribe(); },
              pressed: subscription.active,
            }] : []),
            { label: "Share", text: "Share", icon: <Share2 size={17} />, showIcon: true, className: "solid-secondary", onClick: () => void share() },
            { label: "Save", text: "Save", icon: <Bookmark size={17} />, showIcon: true, className: "solid-secondary", onClick: open },
          ];
          return <>
            {actions.slice(0, visibleActions).map((action) => (
              <button type="button" key={action.label} className={action.className}
                data-watch-subscribe={action.pressed !== undefined || undefined}
                onClick={action.onClick} aria-pressed={action.pressed} disabled={action.pressed !== undefined && loading}>
                {action.showIcon && action.icon} {action.text}
              </button>
            ))}
            {visibleActions < actions.length && <div className="watch-actions-more">
              <ActionMenu label="More video actions" placement="floating" actions={actions.slice(visibleActions)} />
            </div>}
            <div className="watch-toolbar-measure" ref={sizingRow} inert aria-hidden="true">
              <span className="watch-creator-minimum" />
              <span className="solid-secondary"><ThumbsUp size={17} /> {millifyNum(reactions.likes)}</span>
              <span className="solid-secondary"><ThumbsDown size={17} /></span>
              {actions.map((action) => <span key={action.label} className={action.className}>{action.showIcon && action.icon} {action.text}</span>)}
              <span className="watch-action-menu-size" />
            </div>
          </>;
        }} />
      </div>
    </div>
  );
}
