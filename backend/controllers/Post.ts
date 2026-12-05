import { discardUploads, removeUpload } from "../utils/uploadFiles.js";
import { deletePostRelated } from "../utils/deleteRelated.js";
import type { Request, Response } from "express";
import { getVideoDurationInSeconds } from "get-video-duration";
import Post from "../models/Post.js";
import mongoose from "mongoose";
import Channel from "../models/Channel.js";
import { getNextDate } from "../utils/getDate.js";
import formatDuration from "../utils/getTime.js";
import fs from "fs";
//TODO: Add views functionality and video public, private property, for this you have to update model and then in controller

//This controller  provides the post based on id, which is provided in req.params, aggregation is used to join tables and take out mix fields that will be required.
export const getPost = async (req: Request, res: Response) => {
  const postId = new mongoose.Types.ObjectId(String(req.params.id));
  const userId = new mongoose.Types.ObjectId(req.user.id);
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
          likes: 1,
          views: 1,
          description: 1,
          details: 1,
          thumbnail: 1,
          postedAt: 1,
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

export const getMorePost = async (req: Request, res: Response) => {
  const { cursor, category, type, q, limit, channel } = req.query;
  const [timestamp, cursorId, extra] = typeof cursor === "string" ? cursor.split("|") : [];
  const cursorDate = timestamp ? new Date(timestamp) : null;
  if (cursor !== undefined && (!cursorDate || Number.isNaN(cursorDate.getTime()) ||
    (cursorId !== undefined && !mongoose.isObjectIdOrHexString(cursorId)) || extra !== undefined)) {
    return res.status(400).json({ message: "Invalid cursor." });
  }
  if (channel !== undefined && (typeof channel !== "string" || !mongoose.isObjectIdOrHexString(channel))) {
    return res.status(400).json({ message: "Invalid channel ID." });
  }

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

  const [rows, categories] = await Promise.all([
    Post.aggregate<{ _id: mongoose.Types.ObjectId; createdAt: Date }>([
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
  ]);

  const data = rows.slice(0, pageSize);
  const last = data.at(-1);
  return res.json({
    message: "Successfully fetched Post",
    data,
    nextCursor: rows.length > pageSize && last ? last.createdAt.toISOString() + "|" + last._id : null,
    categories: categories.filter(Boolean).sort(),
  });
};

export const createPost = async (req: Request, res: Response) => {
  const { channel_id, title, type, category, tags, description, details } =
    req.body;
  const files = Array.isArray(req.files) ? undefined : req.files;
  const thumbnail = files?.thumbnail
    ? files.thumbnail[0].path.replace(/\\/g, "/")
    : null;
  const videoURL = files?.videoURL
    ? files.videoURL[0].path.replace(/\\/g, "/")
    : null;
  const removeUploads = () => Promise.allSettled(
    [thumbnail, videoURL].filter((file): file is string => Boolean(file)).map((file) => fs.promises.unlink(file)),
  );
  if (!thumbnail || !videoURL) {
    await removeUploads();
    return res.status(422).json({ message: "Thumbnail and video are required" });
  }
  try {
    const channel = await Channel.findOne({
      _id: channel_id,
      user_id: req.user.id,
    });
    if (!channel) {
      await removeUploads();
      console.warn(
        `${req.user.id} is trying to create post on unknown channel`,
      );
      return res.status(404).json({ message: "Channel not Found" });
    }
    let durationInSeconds;
    try {
      durationInSeconds = Math.floor(await getVideoDurationInSeconds(videoURL));
    } catch {
      await removeUploads();
      console.warn("Unable to fetch video duration");
      return res.status(400).json({
        message: "Unable to fetch video duration",
      });
    }
    await Post.create({
      user_id: req.user.id,
      channel_id,
      title: title.trim(),
      type: type.toLowerCase(),
      category: category.trim().toLowerCase(),
      tags,
      thumbnail,
      videoURL,
      postedAt: getNextDate(),
      duration: formatDuration(durationInSeconds),
      description,
      details,
    });
    console.log(`${req.user.email} created new post`);
    return res.status(201).json({
      message: "Successfully created new post",
    });
  } catch (error) {
    await removeUploads();
    console.error("Error from createPost controller : ", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
export const updatePost = async (req: Request, res: Response) => {
  const input = req.body ?? {};
  const changes: Record<string, unknown> = {};
  for (const field of ["description", "details", "category", "tags"]) {
    if (input[field] !== undefined) changes[field] = input[field];
  }
  if (typeof changes.category === "string") changes.category = changes.category.trim().toLowerCase();
  if (req.file) changes.thumbnail = req.file.path.replace(/\\/g, "/");
  if (!Object.keys(changes).length) return res.status(422).json({ message: "No post changes were provided." });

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
  if (req.file && previous.thumbnail !== changes.thumbnail) await removeUpload(previous.thumbnail);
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
