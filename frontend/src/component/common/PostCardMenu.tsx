"use client";

import { useRouter } from "next/navigation";
import { Clock, ListPlus, Share2 } from "lucide-react";
import { apiRequest } from "@/apiClient";
import { usePageContext } from "@/navigation";
import { useAppSelector } from "@/store/hooks";
import SavePost from "@/component/library/SavePost";
import ActionMenu, { type MenuAction } from "./ActionMenu";

export default function PostCardMenu({ postId, postType, title, actions = [], inWatchLater }: {
  postId: string; postType: string; title: string; actions?: MenuAction[]; inWatchLater?: boolean;
}) {
  const router = useRouter();
  const { handleNewMessage } = usePageContext();
  const signedIn = useAppSelector((store) => store.user.loginStatus);
  const id = encodeURIComponent(postId);
  const href = (postType === "short" ? "/shorts?v=" : "/watch?v=") + id;
  const requireLogin = (action: () => void) => {
    if (signedIn) action();
    else router.push("/login?next=" + encodeURIComponent(window.location.pathname + window.location.search));
  };

  async function share() {
    try {
      const url = new URL(href, window.location.origin).href;
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        handleNewMessage("Post link copied.", "success");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) handleNewMessage("Unable to share this post.", "error");
    }
  }

  async function watchLater() {
    const result = await apiRequest("library/watch-later/" + id, "PUT", { saved: true });
    if (result.success) handleNewMessage("Saved to Watch later.", "success");
    else handleNewMessage(result.error, "error");
  }

  return <SavePost postId={postId} renderTrigger={(open) => <ActionMenu
    placement="floating" label={"Actions for " + title} actions={[
      { label: "Share", icon: <Share2 size={17} />, onClick: () => void share() },
      { label: "Add to playlist", icon: <ListPlus size={17} />, onClick: () => requireLogin(open) },
      ...(!inWatchLater ? [{ label: "Add to Watch later", icon: <Clock size={17} />, onClick: () => requireLogin(() => void watchLater()) }] : []),
      ...actions,
    ]} />} />;
}
