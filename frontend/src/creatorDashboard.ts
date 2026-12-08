export type CreatorEventKind = "subscribe" | "like" | "dislike" | "comment" |
  "unsubscribe" | "like_removed" | "dislike_removed" | "comment_deleted";

export const creatorEventLabel: Record<CreatorEventKind, string> = {
  subscribe: "New subscriber",
  like: "New like",
  dislike: "New dislike",
  comment: "New comment",
  unsubscribe: "Unsubscribed",
  like_removed: "Like removed",
  dislike_removed: "Dislike removed",
  comment_deleted: "Comment deleted",
};

export function creatorEventLink(event: { post_id?: string; postType?: string; channel_id?: string }) {
  if (event.post_id) return (event.postType === "short" ? "/shorts?v=" : "/watch?v=") + encodeURIComponent(event.post_id);
  return "/studio" + (event.channel_id ? "?channel=" + encodeURIComponent(event.channel_id) : "");
}

export interface CreatorChannel {
  _id: string;
  channelName: string;
  channelHandler: string;
  subscribers: number;
}

export interface CreatorActivity {
  _id: string;
  kind: CreatorEventKind;
  title: string;
  post_id?: string;
  postType?: string;
  createdAt: string;
}

export interface CreatorDashboard {
  channels: CreatorChannel[];
  overview: {
    channel: CreatorChannel;
    posts: Array<{ _id: string; title: string; type: string }>;
    filters: { post: string; type: string; customRange: boolean };
    totals: Record<"views" | "likes" | "dislikes" | "comments" | "posts", number>;
    daily: Array<Record<"views" | "subscribers" | "unsubscribes" | "likes" | "dislikes" | "comments", number> & { date: string }>;
    activity: CreatorActivity[];
    activityPage: number;
    moreActivity: boolean;
  } | null;
}
