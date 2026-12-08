import { verifyMedia } from "../routes/Media.js";
import { discardUploads, removeUpload } from "../utils/uploadFiles.js";
import { deletePostRelated } from "../utils/deleteRelated.js";
import type { Request, Response } from "express";
import { InvalidVideo, processVideo } from "../jobs/processVideo.js";
import { videoQueue, videoQueueEnabled, videoJobStatus, type VideoJob } from "../jobs/videoQueue.js";
import { videoTicket } from "../jobs/videoSocket.js";
import Post from "../models/Post.js";
import mongoose from "mongoose";
import Channel from "../models/Channel.js";
import PostLike from "../models/PostLike.js";
import User from "../models/User.js";
import PostView from "../models/PostView.js";
import PostDailyViews from "../models/PostDailyViews.js";
import LibraryEntry from "../models/LibraryEntry.js";
import jwt from "jsonwebtoken";
import { requireEnv } from "../config/env.js";


//This controller  provides the post based on id, which is provided in req.params, aggregation is used to join tables and take out mix fields that will be required.
export const getPost = async (req: Request, res: Response) => {
  const postId = new mongoose.Types.ObjectId(String(req.params.id));
  const userId = req.user ? new mongoose.Types.ObjectId(req.user.id) : null;
  try {
    const result = await Post.aggregate([
      { $match: { _id: postId } },
      {
        $lookup: {
          from: "channels",
          localField: "channel_id",
          foreignField: "_id",
          as: "channel_id",
        },
      },
      { $unwind: "$channel_id" },
      {
        $lookup: {
          from: "users",
          localField: "user_id",
          foreignField: "_id",
          as: "user_id",
        },
      },
      { $unwind: "$user_id" },
      {
        $lookup: {
          from: "likes",
          let: { pId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$post_id", "$$pId"] },
                    { $eq: ["$user_id", userId] },
                  ],
                },
              },
            },
          ],
          as: "likeStatus",
        },
      },
      {
        $lookup: {
          from: "dislikes",
          let: { pId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$post_id", "$$pId"] },
                    { $eq: ["$user_id", userId] },
                  ],
                },
              },
            },
          ],
          as: "dislikeStatus",
        },
      },
      {
        $project: {
          title: 1,
          type: 1,
          category: 1,
          tags: 1,
          videoURL: 1,
          streamURL: 1,
          likes: 1,
          views: 1,
          description: 1,
          details: 1,
          thumbnail: 1,
          postedAt: 1,
          createdAt: 1,
          duration: 1,
          user_id: { firstname: 1, lastname: 1 },
          channel_id: {
            _id: 1,
            channelPicture: 1,
            channelName: 1,
            channelHandler: 1,
            subscribers: { $size: { $ifNull: ["$channel_id.subscribers", []] } },
            isSubscribed: { $in: [userId, { $ifNull: ["$channel_id.subscribers", []] }] },
          },
          isliked: { $gt: [{ $size: "$likeStatus" }, 0] },
          isDisLiked: { $gt: [{ $size: "$dislikeStatus" }, 0] },
        },
      },
    ]);
    const post = result[0];
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }
    console.log("Successfully fetched post");
    return res.status(200).json({
      message: "Successfully fetched post",
      data: post,
    });
  } catch (error) {
    console.error("Error Occurred at getPost controller : ", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

interface FeedRow {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  category?: string;
  tags?: string[];
  channel_id?: { _id: mongoose.Types.ObjectId };
}

async function getVideoInterests(userId: string) {
  const [user, likes] = await Promise.all([
    User.findById(userId).select("subscription").lean().maxTimeMS(1200).exec(),
    PostLike.find({ user_id: userId }).sort({ createdAt: -1 }).limit(20).select("post_id").lean().maxTimeMS(1200).exec(),
  ]);
  const likedIds = likes.map((like) => like.post_id);
  const liked = await Post.find({ _id: { $in: likedIds } }).select("category tags").lean().maxTimeMS(1200).exec();
  return {
    subscribed: new Set(user?.subscription?.map(String)),
    likedIds: new Set(likedIds.map(String)),
    categories: new Set(liked.flatMap((post) => post.category ? [post.category.toLowerCase()] : [])),
    tags: new Set(liked.flatMap((post) => post.tags?.map((tag) => tag.toLowerCase()) ?? [])),
  };
}

function prioritizeFeed(data: FeedRow[], interests: Awaited<ReturnType<typeof getVideoInterests>>) {
  function score(video: FeedRow) {
    if (interests.likedIds.has(String(video._id))) return -1;
    const subscribed = video.channel_id && interests.subscribed.has(String(video.channel_id._id));
    const categoryMatches = video.category && interests.categories.has(video.category.toLowerCase());
    const matchingTags = video.tags?.filter((tag) => interests.tags.has(tag.toLowerCase())).length ?? 0;
    return (subscribed ? 4 : 0) + (categoryMatches ? 2 : 0) + Math.min(matchingTags, 3);
  }

  const picks = data.map((video) => ({ video, score: score(video) }))
    .sort((a, b) => b.score - a.score).slice(0, 3).map(({ video }) => video);
  const picked = new Set(picks);
  return [...picks, ...data.filter((video) => !picked.has(video))];
}

const viewAudience = "post-view";
const minimumViewMs = 5000;

export const startPostView = (req: Request, res: Response) => {
  const ticket = jwt.sign({
    post: String(req.params.id),
    viewer: req.user?.id ?? null,
    playback: req.body.playbackId,
    eligibleAt: Date.now() + minimumViewMs,
  }, requireEnv("ACCESS_TOKEN_KEY"), {
    algorithm: "HS256", audience: viewAudience, expiresIn: "12h",
  });
  res.set("Cache-Control", "no-store").json({ ticket });
};

export const recordPostView = async (req: Request, res: Response) => {
  const postId = String(req.params.id);
  const viewer = req.user;
  const viewerId = viewer?.id ?? null;
  const key = requireEnv("ACCESS_TOKEN_KEY");
  let claim;
  try {
    claim = jwt.verify(req.body.ticket, key, { algorithms: ["HS256"], audience: viewAudience });
  } catch (error) {
    const expired = error instanceof jwt.TokenExpiredError;
    return res.status(400).json({
      code: expired ? "VIEW_TICKET_EXPIRED" : "INVALID_VIEW_TICKET",
      message: expired ? "The playback session expired." : "Invalid playback session.",
    });
  }

  if (typeof claim === "string" || claim.post !== postId || claim.viewer !== viewerId ||
      typeof claim.playback !== "string" || !Number.isSafeInteger(claim.eligibleAt)) {
    return res.status(400).json({ code: "INVALID_VIEW_TICKET", message: "Invalid playback session." });
  }
  const retryAfterMs = claim.eligibleAt - Date.now();
  if (retryAfterMs > 0) {
    return res.status(409).json({ code: "VIEW_TOO_EARLY", message: "Keep watching to count a view.", retryAfterMs });
  }

  const receiptId = [postId, viewerId ?? "guest", claim.playback].join(":");
  const postFilter = { _id: postId, videoURL: { $type: "string" as const, $ne: "" } };
  const day = new Date(Math.floor(Date.now() / 86400000) * 86400000);
  const session = await mongoose.startSession();
  try {
    const views = await session.withTransaction(async () => {
      const receipt = await PostView.updateOne({ _id: receiptId }, {
        $setOnInsert: { post_id: postId, expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000) },
      }, { upsert: true, session });

      if (!receipt.upsertedCount) {
        const post = await Post.findOne(postFilter).select("views").session(session).lean();
        return post ? post.views ?? 0 : null;
      }

      const post = await Post.findOneAndUpdate(postFilter, [
        { $set: { views: { $add: [{ $ifNull: ["$views", 0] }, 1] } } },
      ], { updatePipeline: true, returnDocument: "after", session, timestamps: false })
        .select("views").lean();
      if (post) {
        await PostDailyViews.updateOne({ _id: String(post._id) + ":" + day.toISOString().slice(0, 10) }, {
          $setOnInsert: { post_id: post._id, day }, $inc: { count: 1 },
        }, { upsert: true, session });
        if (viewer && !viewer.historyPaused) {
          await LibraryEntry.updateOne({ user_id: viewer.id, post_id: post._id, kind: "history" },
            { $set: { updatedAt: new Date() } }, { upsert: true, session });
        }
      } else {
        await PostView.deleteOne({ _id: receiptId }, { session });
      }
      return post?.views ?? null;
    });
    if (views === null) return res.status(404).json({ message: "Video not found." });
    return res.json({ views });
  } catch (error) {
    // Competing claims for the same receipt may race on the unique index.
    if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000) throw error;
    const result = await Post.findOne(postFilter).select("views").lean();
    if (!result) return res.status(404).json({ message: "Video not found." });
    return res.json({ views: result.views ?? 0 });
  } finally {
    await session.endSession();
  }
};

export const getMorePost = async (req: Request, res: Response) => {
  const { cursor, category, type, q, limit, channel, personalized } = req.query;
  const [timestamp, cursorId] = typeof cursor === "string" ? cursor.split("|") : [];
  const cursorDate = timestamp ? new Date(timestamp) : null;

  const pageSize = Math.max(1, Math.min(typeof limit === "string" ? parseInt(limit, 10) || 5 : 5, 10));
  const keyword = typeof q === "string" ? q.trim().slice(0, 150) : "";
  const search = keyword ? new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
  const filters: Record<string, unknown>[] = [];
  if (cursorDate) {
    filters.push(cursorId ? { $or: [
      { createdAt: { $lt: cursorDate } },
      { createdAt: cursorDate, _id: { $lt: new mongoose.Types.ObjectId(cursorId) } },
    ] } : { createdAt: { $lte: cursorDate } });
  }
  if (search) filters.push({ $or: [{ title: search }, { tags: search }] });

  const match = {
    ...(filters.length && { $and: filters }),
    ...(typeof channel === "string" && { channel_id: new mongoose.Types.ObjectId(channel) }),
    ...(typeof category === "string" && category !== "All" && { category }),
    ...(typeof type === "string" ? { type } : channel ? {} : { type: { $ne: "short" } }),
  };

  const useInterests = personalized === "1" && type === "video" && !cursor && !channel && !search && (!category || category === "All");
  const [rows, categories, interests] = await Promise.all([
    Post.aggregate<FeedRow>([
      { $match: match },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: pageSize + 1 },
      { $lookup: { from: "channels", localField: "channel_id", foreignField: "_id", as: "channel_id" } },
      { $unwind: { path: "$channel_id", preserveNullAndEmptyArrays: true } },
      { $lookup: { from: "users", localField: "user_id", foreignField: "_id", as: "user_id" } },
      { $unwind: { path: "$user_id", preserveNullAndEmptyArrays: true } },
      { $project: {
        title: 1, thumbnail: 1, category: 1, type: 1, views: 1, postedAt: 1,
        duration: 1, createdAt: 1, tags: 1,
        ...(typeof channel === "string" && { description: 1, details: 1 }),
        "channel_id._id": 1, "channel_id.channelPicture": 1, "channel_id.channelName": 1,
        "user_id.firstname": 1, "user_id.lastname": 1,
      } },
    ]).option({ maxTimeMS: 5000 }),
    channel ? Promise.resolve([]) : Post.distinct("category").maxTimeMS(5000).exec(),
    useInterests && req.user ? getVideoInterests(req.user.id).catch(() => null) : null,
  ]);

  const data = rows.slice(0, pageSize);
  const last = data.at(-1);
  return res.json({
    message: "Successfully fetched Post",
    data: interests ? prioritizeFeed(data, interests) : data,
    nextCursor: rows.length > pageSize && last ? last.createdAt.toISOString() + "|" + last._id : null,
    categories: categories.filter(Boolean).sort(),
  });
};

export const createPost = async (req: Request, res: Response) => {
  const { channel_id, title, type, category, tags, description, details } = req.body;
  const files = Array.isArray(req.files) ? undefined : req.files;
  let thumbnail = files?.thumbnail?.[0]?.path.replace(/\\/g, "/");
  let videoURL = files?.videoURL?.[0]?.path.replace(/\\/g, "/");
  try {
    if (!await Channel.exists({ _id: channel_id, user_id: req.user.id })) {
      await discardUploads(req);
      return res.status(404).json({ message: "Channel not found." });
    }
  } catch (error) {
    await discardUploads(req);
    throw error;
  }

  let duration: number | undefined;
  let streamURL: string | undefined;
  if (!videoURL) {
    const [image, video] = await Promise.all([
      req.body.thumbnail === undefined ? null : verifyMedia(req.body.thumbnail, req.user.id, "thumbnail", type),
      verifyMedia(req.body.videoURL, req.user.id, "videoURL", type),
    ]);
    thumbnail = image?.url ?? video.posterURL;
    streamURL = video.streamURL;
    videoURL = video.url;
    duration = Math.floor(video.duration);
  }

  if (!thumbnail) {
    await discardUploads(req);
    return res.status(422).json({ message: "Audio-only uploads need a thumbnail image." });
  }

  const postId = new mongoose.Types.ObjectId().toHexString();
  const data: VideoJob = {
    postId, user_id: req.user.id, channel_id, title: title.trim(), type: type.toLowerCase(),
    category: category.trim().toLowerCase(), tags, thumbnail, videoURL, streamURL, description, details,
  };
  if (duration !== undefined || !videoQueueEnabled) {
    try {
      await processVideo(data, duration);
      return res.status(201).json({
        message: streamURL ? "Video published. Streaming qualities are being prepared." : "Video published.",
        postId,
      });
    } catch (error) {
      if (error instanceof InvalidVideo) return res.status(422).json({ message: error.message });
      throw error;
    }
  }

  const ticket = videoTicket(postId, req.user.id);
  try {
    await videoQueue().add("publish", data, {
      jobId: postId,
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: { age: 86400, count: 5000 },
      removeOnFail: { age: 604800, count: 5000 },
    });
    return res.status(202).json({ message: "Upload received. Processing video.", jobId: postId, ticket });
  } catch (error) {
    // Redis may have accepted the job before a connection error. Retain its input for recovery.
    console.error("Video enqueue failed:", error instanceof Error ? error.name : "UnknownError");
    return res.status(503).json({ message: "Could not confirm processing. Check your channel before uploading again." });
  }
};

export const getVideoJob = async (req: Request, res: Response) => {
  if (!videoQueueEnabled) return res.status(404).json({ message: "Video job not found." });
  const status = await videoJobStatus(String(req.params.id));
  if (!status || status.owner !== req.user.id) return res.status(404).json({ message: "Video job not found." });
  return res.json({ state: status.state });
};
export const updatePost = async (req: Request, res: Response) => {
  const input = req.body ?? {};
  const changes: Record<string, unknown> = {};
  for (const field of ["description", "details", "category", "tags"]) {
    if (input[field] !== undefined) changes[field] = input[field];
  }
  if (typeof changes.category === "string") changes.category = changes.category.trim().toLowerCase();
  if (req.file) changes.thumbnail = req.file.path.replace(/\\/g, "/");

  if (input.thumbnail !== undefined) {
    const post = await Post.findOne({ _id: req.params.id, user_id: req.user.id }).select("type").lean();
    if (!post) return res.status(404).json({ message: "Post not found or unauthorized." });
    changes.thumbnail = (await verifyMedia(input.thumbnail, req.user.id, "thumbnail", post.type)).url;
  }

  let previous;
  try {
    previous = await Post.findOneAndUpdate(
      { _id: req.params.id, user_id: req.user.id },
      { $set: changes },
      { runValidators: true },
    ).select("thumbnail category title views postedAt duration channel_id _id tags details description type").lean();
  } catch (error) {
    await discardUploads(req);
    throw error;
  }
  if (!previous) {
    await discardUploads(req);
    return res.status(404).json({ message: "Post not found or unauthorized." });
  }
  if (changes.thumbnail && previous.thumbnail !== changes.thumbnail) await removeUpload(previous.thumbnail);
  return res.json({
    success: true,
    message: "Post updated.",
    data: { ...previous, ...changes },
  });
};

export const deletePost = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  try {
    const post = await session.withTransaction(async () => {
      const removed = await Post.findOneAndDelete({ _id: req.params.id, user_id: req.user.id }, { session });
      if (removed) await deletePostRelated([removed._id], session);
      return removed;
    });
    if (!post) return res.status(404).json({ message: "Post no longer exists." });
    await Promise.all([removeUpload(post.thumbnail), removeUpload(post.videoURL)]);
    return res.json({ message: "Post deleted.", data: { id: post._id, type: post.type } });
  } finally {
    await session.endSession();
  }
};
