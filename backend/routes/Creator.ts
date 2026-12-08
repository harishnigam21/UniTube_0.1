import { Router } from "express";
import mongoose from "mongoose";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";
import Channel from "../models/Channel.js";
import Post from "../models/Post.js";
import Comment from "../models/Comment.js";
import Like from "../models/PostLike.js";
import Dislike from "../models/PostDislike.js";
import PostDailyViews from "../models/PostDailyViews.js";
import Notification, { creatorActivityKinds } from "../models/Notification.js";
import { postTypes } from "./Media.js";

const router = Router();
const dayMs = 86400000;
const days = 14;
const day = { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "UTC" } };
type DailyCount = { _id: string; count: number };
type PostOption = { _id: mongoose.Types.ObjectId; title: string; type: string };

function parseDay(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}

router.get("/creator/dashboard", jwtVerifier, async (req, res) => {
  const { channel: wanted, post, type, from, to, activityPage } = req.query;
  const page = typeof activityPage === "string" && /^[1-9]\d*$/.test(activityPage) ? Number(activityPage) : NaN;
  const expandedActivity = activityPage !== undefined;
  const pageSize = expandedActivity ? 10 : 5;
  const offset = expandedActivity ? (page - 1) * pageSize : 0;
  if (!Number.isSafeInteger(offset)) return res.status(422).json({ message: "Select a valid activity page." });
  if ([wanted, post].some((value) => value !== undefined &&
      (typeof value !== "string" || !mongoose.isObjectIdOrHexString(value)))) {
    return res.status(422).json({ message: "Select a valid channel and post." });
  }
  if (type !== undefined && (typeof type !== "string" || !postTypes.has(type))) {
    return res.status(422).json({ message: "Select a valid post type." });
  }
  const today = Math.floor(Date.now() / dayMs) * dayMs;
  const customRange = from !== undefined || to !== undefined;
  const first = customRange ? parseDay(from) : today - (days - 1) * dayMs;
  const last = customRange ? parseDay(to) : today;
  const length = (last - first) / dayMs + 1;
  if (!Number.isFinite(length) || length < 1 || length > 90 || last > today) {
    return res.status(422).json({ message: "Select a date range of up to 90 days ending today or earlier." });
  }
  const owner = new mongoose.Types.ObjectId(req.user.id);
  const channels = await Channel.aggregate<{ _id: mongoose.Types.ObjectId; channelName: string; channelHandler: string; subscribers: number }>([
    { $match: { user_id: owner } },
    { $sort: { channelName: 1, _id: 1 } },
    { $project: { channelName: 1, channelHandler: 1, subscribers: { $size: { $ifNull: ["$subscribers", []] } } } },
  ]);
  const channel = typeof wanted === "string" ? channels.find((item) => String(item._id) === wanted.toLowerCase()) : channels[0];
  if (!channel) {
    if (wanted) return res.status(404).json({ message: "Channel not found." });
    return res.json({ channels, overview: null });
  }

  const channelFilter = { channel_id: channel._id };
  const options = await Post.find(channelFilter).select("title type").sort({ createdAt: -1, _id: -1 }).lean<PostOption[]>();
  const selected = typeof post === "string" ? options.find((item) => String(item._id) === post.toLowerCase()) : undefined;
  if (post && (!selected || (type && selected.type !== type))) {
    return res.status(404).json({ message: "Post not found for these filters." });
  }
  const postFilter = {
    ...channelFilter,
    ...(selected ? { _id: selected._id } : {}),
    ...(typeof type === "string" ? { type } : {}),
  };
  const activityFilter = {
    recipient: owner, ...channelFilter,
    ...(selected ? { post_id: selected._id } : {}),
    ...(typeof type === "string" ? { postType: type } : {}),
  };
  const fresh = { createdAt: { $gte: new Date(first), $lt: new Date(last + dayMs) } };

  function engagementByDay(collection: string) {
    return Post.aggregate<DailyCount>([
      { $match: postFilter },
      { $lookup: {
        from: collection, localField: "_id", foreignField: "post_id",
        pipeline: [{ $match: fresh }, { $group: { _id: day, count: { $sum: 1 } } }], as: "daily",
      } },
      { $unwind: "$daily" },
      { $group: { _id: "$daily._id", count: { $sum: "$daily.count" } } },
    ]);
  }

  function subscriptionsByDay(kind: "subscribe" | "unsubscribe") {
    if (post || type) return [];
    return Notification.aggregate<DailyCount>([
      { $match: { recipient: owner, ...channelFilter, kind, ...fresh } },
      { $group: { _id: day, count: { $sum: 1 } } },
    ]);
  }

  const [summary, views, likes, dislikes, comments, subscribers, unsubscribes, activity] = await Promise.all([
    Post.aggregate<{ views: number; likes: number; dislikes: number; comments: number; posts: number }>([
      { $match: postFilter },
      { $lookup: { from: Comment.collection.name, localField: "_id", foreignField: "post_id", pipeline: [{ $count: "total" }], as: "comments" } },
      { $group: { _id: null, views: { $sum: "$views" }, likes: { $sum: "$likes" }, dislikes: { $sum: "$dislikes" },
        comments: { $sum: { $ifNull: [{ $arrayElemAt: ["$comments.total", 0] }, 0] } }, posts: { $sum: 1 } } },
      { $project: { _id: 0 } },
    ]),
    Post.aggregate<DailyCount>([
      { $match: postFilter },
      { $lookup: {
        from: PostDailyViews.collection.name, localField: "_id", foreignField: "post_id",
        pipeline: [{ $match: { day: fresh.createdAt } }], as: "daily",
      } },
      { $unwind: "$daily" },
      { $group: {
        _id: { $dateToString: { date: "$daily.day", format: "%Y-%m-%d", timezone: "UTC" } },
        count: { $sum: "$daily.count" },
      } },
    ]),
    engagementByDay(Like.collection.name),
    engagementByDay(Dislike.collection.name),
    engagementByDay(Comment.collection.name),
    subscriptionsByDay("subscribe"),
    subscriptionsByDay("unsubscribe"),
    Notification.find({ ...activityFilter, ...fresh, kind: { $in: creatorActivityKinds } })
      .select("kind title post_id postType createdAt").sort({ createdAt: -1, _id: -1 })
      .skip(offset).limit(pageSize + Number(expandedActivity)).lean(),
  ]);

  const series = [views, subscribers, unsubscribes, likes, dislikes, comments].map((items) => new Map(items.map((item) => [item._id, item.count])));
  const daily = Array.from({ length }, (_, index) => {
    const date = new Date(first + index * dayMs).toISOString().slice(0, 10);
    const [views, subscribers, unsubscribes, likes, dislikes, comments] = series.map((counts) => counts.get(date) ?? 0);
    return { date, views, subscribers, unsubscribes, likes, dislikes, comments };
  });
  res.json({
    channels,
    overview: {
      channel,
      posts: options,
      filters: { post: selected ? String(selected._id) : "", type: type ?? "", customRange },
      totals: summary[0] ?? { views: 0, likes: 0, dislikes: 0, comments: 0, posts: 0 },
      daily,
      activity: activity.slice(0, pageSize),
      activityPage: expandedActivity ? page : 1,
      moreActivity: expandedActivity && activity.length > pageSize,
    },
  });
});

export default router;
