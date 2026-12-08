export interface VideoChannel {
  _id?: string;
  channelName: string;
  channelPicture?: string;
  channelHandler?: string;
  subscribers?: number;
  isSubscribed?: boolean;
}

export interface VideoSummary {
  _id: string;
  title: string;
  thumbnail: string;
  type: string;
  category: string;
  views: number;
  postedAt: string;
  createdAt?: string;
  duration: string;
  tags?: string[];
  details?: Record<string, string>;
  description?: string;
  libraryDate?: string;
  channel_id?: VideoChannel | null;
}

export interface VideoFeed {
  data: VideoSummary[];
  categories: string[];
  nextCursor: string | null;
}

export interface CommentData {
  _id: string;
  parent_id?: string | null;
  commentText: string;
  postedAt: string;
  createdAt?: string;
  likes?: number;
  isLiked?: boolean;
  isDisliked?: boolean;
  isOwner?: boolean;
  user_id: { firstname: string; lastname: string };
  replies?: CommentData[];
}

export interface ChannelSummary {
  _id: string;
  channelName: string;
  channelHandler: string;
  channelPicture?: string;
  channelBanner?: string;
  subscribers?: number;
  posts?: number;
  description?: string;
}

export type ChannelTab = "video" | "short" | "live" | "podcast" | "playlist" | "communityPost";

export type ChannelDetail = Omit<ChannelSummary, "posts"> & {
  description?: string;
  createdAt: string;
  isOwner: boolean;
  isSubscribed: boolean;
  subscribers: number;
  totalPosts: { count: number }[];
  posts: VideoSummary[];
  user?: { firstname?: string; middlename?: string; lastname?: string };
} & Partial<Record<ChannelTab, { posts: VideoSummary[]; nextCursor?: string | null }>>;

export interface VideoDetail extends VideoSummary {
  videoURL: string;
  streamURL?: string;
  description: string;
  likes: number;
  isliked: boolean;
  isDisLiked: boolean;
}

export interface UserInfo {
  _id: string;
  firstname: string;
  lastname: string;
  middlename?: string;
  gender?: string;
  dob?: string;
  email?: string;
  channels: string[];
  subscription: string[];
  pic?: string;
}
