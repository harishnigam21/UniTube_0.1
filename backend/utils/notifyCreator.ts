import type { ClientSession, Types } from "mongoose";
import Channel from "../models/Channel.js";
import Notification, { isCreatorRemoval, type CreatorRemovalKind } from "../models/Notification.js";

type PostDetails = {
  _id: Types.ObjectId;
  channel_id: Types.ObjectId;
  title: string;
  type: string;
};

export async function notifyCreator(
  kind: "like" | "dislike" | "comment" | Exclude<CreatorRemovalKind, "unsubscribe">,
  actor: string,
  post: PostDetails,
  session: ClientSession,
) {
  const channel = await Channel.findById(post.channel_id).select("user_id channelName").session(session).lean();
  if (!channel || (!isCreatorRemoval(kind) && String(channel.user_id) === actor)) return;
  await Notification.create([{
    kind, recipient: channel.user_id, channel_id: post.channel_id, post_id: post._id,
    title: post.title, postType: post.type, channelName: channel.channelName,
  }], { session });
}
