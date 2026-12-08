import { Router } from "express";
import mongoose from "mongoose";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";
import Channel from "../models/Channel.js";
import Post from "../models/Post.js";
import Comment from "../models/Comment.js";
import Like from "../models/PostLike.js";
import Dislike from "../models/PostDislike.js";
import Notification from "../models/Notification.js";

const router = Router();
const dayMs = 86400000;
const days = 14;
const day = { $dateToString: { date: "$createdAt", format: "%Y-%m-%d", timezone: "UTC" } };
type DailyCount = { _id: string; count: number };

router.get("/creator/dashboard", jwtVerifier, async (req, res) => {
  const wanted = req.query.channel;
  if (wanted !== undefined && (typeof wanted !== "string" || !mongoose.isObjectIdOrHexString(wanted))) {
    return res.status(422).json({ message: "Select a valid channel." });
  }
  const owner = new mongoose.Types.ObjectId(req.user.id);
  const channels = await Channel.aggregate<{ _id: mongoose.Types.ObjectId; channelName: string; channelHandler: string; subscribers: number }>([
    { $match: { user_id: owner } },
    { $sort: { channelName: 1, _id: 1 } },
    { $project: { channelName: 1, channelHandler: 1, subscribers: { $size: { $ifNull: ["$subscribers", []] } } } },
  ]);
  const channel = wanted ? channels.find((item) => String(item._id) === wanted.toLowerCase()) : channels[0];
  if (!channel) {
    if (wanted) return res.status(404).json({ message: "Channel not found." });
    return res.json({ channels, overview: null });
  }

  const filter = { channel_id: channel._id };
  const today = Math.floor(Date.now() / dayMs) * dayMs;
  const start = new Date(today - (days - 1) * dayMs);
  const fresh = { createdAt: { $gte: start } };

  function engagementByDay(collection: string) {
    return Post.aggregate<DailyCount>([
      { $match: filter },
      { $lookup: {
        from: collection, localField: "_id", foreignField: "post_id",
        pipeline: [{ $match: fresh }, { $group: { _id: day, count: { $sum: 1 } } }], as: "daily",
      } },
      { $unwind: "$daily" },
      { $group: { _id: "$daily._id", count: { $sum: "$daily.count" } } },
    ]);
  }

  const [summary, likes, dislikes, comments, subscribers, activity] = await Promise.all([
    Post.aggregate<{ views: number; likes: number; dislikes: number; comments: number; posts: number }>([
      { $match: filter },
      { $lookup: { from: Comment.collection.name, localField: "_id", foreignField: "post_id", pipeline: [{ $count: "total" }], as: "comments" } },
      { $group: { _id: null, views: { $sum: "$views" }, likes: { $sum: "$likes" }, dislikes: { $sum: "$dislikes" },
        comments: { $sum: { $ifNull: [{ $arrayElemAt: ["$comments.total", 0] }, 0] } }, posts: { $sum: 1 } } },
      { $project: { _id: 0 } },
    ]),
    engagementByDay(Like.collection.name),
    engagementByDay(Dislike.collection.name),
    engagementByDay(Comment.collection.name),
    Notification.aggregate<DailyCount>([
      { $match: { recipient: owner, ...filter, kind: "subscribe", ...fresh } },
      { $group: { _id: day, count: { $sum: 1 } } },
    ]),
    Notification.find({ recipient: owner, ...filter, kind: { $in: ["subscribe", "like", "dislike", "comment"] } })
      .select("kind title post_id postType createdAt").sort({ createdAt: -1, _id: -1 }).limit(8).lean(),
  ]);

  const series = [subscribers, likes, dislikes, comments].map((items) => new Map(items.map((item) => [item._id, item.count])));
  const daily = Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * dayMs).toISOString().slice(0, 10);
    const [subscribers, likes, dislikes, comments] = series.map((counts) => counts.get(date) ?? 0);
    return { date, subscribers, likes, dislikes, comments };
  });
  res.json({
    channels,
    overview: {
      channel,
      totals: summary[0] ?? { views: 0, likes: 0, dislikes: 0, comments: 0, posts: 0 },
      daily,
      activity,
    },
  });
});

export default router;
