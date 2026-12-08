import mongoose from "mongoose";

export const creatorRemovalKinds = ["unsubscribe", "like_removed", "dislike_removed", "comment_deleted"] as const;
export const creatorActivityKinds = ["subscribe", "like", "dislike", "comment", ...creatorRemovalKinds] as const;
export type CreatorRemovalKind = typeof creatorRemovalKinds[number];
const removalKindSet = new Set<string>(creatorRemovalKinds);
export const isCreatorRemoval = (kind?: string) => kind !== undefined && removalKindSet.has(kind);

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, required: true },
  post_id: { type: mongoose.Schema.Types.ObjectId },
  channel_id: { type: mongoose.Schema.Types.ObjectId },
  kind: { type: String, enum: ["new_post", ...creatorActivityKinds], default: "new_post", required: true },
  postType: { type: String },
  title: { type: String, required: true },
  channelName: { type: String, required: true },
  readAt: { type: Date, default: null },
}, { timestamps: true });
notificationSchema.index({ recipient: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipient: 1, readAt: 1 });
notificationSchema.index({ post_id: 1 });
notificationSchema.index({ recipient: 1, channel_id: 1, kind: 1, createdAt: -1 });

export default mongoose.model("notification", notificationSchema);
