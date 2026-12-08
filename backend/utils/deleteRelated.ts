import type { ClientSession, Types } from "mongoose";
import Notification from "../models/Notification.js";
import Comment from "../models/Comment.js";
import CommentLike from "../models/CommentLike.js";
import CommentDislike from "../models/CommentDislike.js";
import PostLike from "../models/PostLike.js";
import PostDislike from "../models/PostDislike.js";
import PostView from "../models/PostView.js";
import PostDailyViews from "../models/PostDailyViews.js";
import LibraryEntry from "../models/LibraryEntry.js";
import Playlist from "../models/Playlist.js";

export async function deleteCommentRecords(ids: Types.ObjectId[], session: ClientSession) {
  if (!ids.length) return;
  const filter = { comment_id: { $in: ids } };
  await CommentLike.deleteMany(filter, { session });
  await CommentDislike.deleteMany(filter, { session });
  await Comment.deleteMany({ _id: { $in: ids } }, { session });
}

export async function deletePostRelated(ids: Types.ObjectId[], session: ClientSession) {
  if (!ids.length) return;
  const filter = { post_id: { $in: ids } };
  const comments = await Comment.find(filter).select("_id").session(session).lean();
  await deleteCommentRecords(comments.map((comment) => comment._id), session);
  await PostLike.deleteMany(filter, { session });
  await PostDislike.deleteMany(filter, { session });
  await PostView.deleteMany(filter, { session });
  await PostDailyViews.deleteMany(filter, { session });
  await LibraryEntry.deleteMany(filter, { session });
  await Playlist.updateMany({ posts: { $in: ids } }, { $pull: { posts: { $in: ids } } }, { session });
  await Notification.deleteMany(filter, { session });
}
