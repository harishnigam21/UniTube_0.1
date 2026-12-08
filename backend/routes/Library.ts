import { Router } from "express";
import mongoose, { type PipelineStage } from "mongoose";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";
import Post from "../models/Post.js";
import Channel from "../models/Channel.js";
import Like from "../models/PostLike.js";
import LibraryEntry from "../models/LibraryEntry.js";
import Playlist from "../models/Playlist.js";

const router = Router();
const pageSize = 24;
const postFields = {
  title: 1, thumbnail: 1, type: 1, category: 1, tags: 1, views: 1, duration: 1,
  description: 1, details: 1, postedAt: 1, createdAt: 1, channel_id: 1, libraryDate: 1,
} as const;
const joinPost: PipelineStage[] = [
  { $lookup: { from: Post.collection.name, localField: "post_id", foreignField: "_id", as: "post" } },
  { $unwind: "$post" },
  { $replaceWith: { $mergeObjects: ["$post", { libraryDate: "$libraryDate" }] } },
];
const joinChannel: PipelineStage[] = [
  { $project: postFields },
  { $lookup: {
    from: Channel.collection.name, localField: "channel_id", foreignField: "_id",
    pipeline: [{ $project: { channelName: 1, channelHandler: 1, channelPicture: 1 } }], as: "channel_id",
  } },
  { $set: { channel_id: { $arrayElemAt: ["$channel_id", 0] } } },
];
const parseId = (value: string) => new mongoose.Types.ObjectId(value);
const validTitle = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= 100;

router.use("/library", jwtVerifier);
for (const param of ["playlistId", "postId"]) {
  router.param(param, (_req, res, next, id) => {
    if (!mongoose.isObjectIdOrHexString(id)) return res.status(422).json({ message: "Invalid library item." });
    next();
  });
}

router.get("/library/playlists", async (req, res) => {
  const items = await Playlist.aggregate([
    { $match: { user_id: parseId(req.user.id) } },
    { $sort: { updatedAt: -1, _id: -1 } },
    { $project: { title: 1, count: { $size: { $ifNull: ["$posts", []] } } } },
  ]);
  res.json({ items });
});

router.get("/library/options/:postId", async (req, res) => {
  const user_id = parseId(req.user.id);
  const post_id = parseId(String(req.params.postId));
  const [saved, playlists] = await Promise.all([
    LibraryEntry.exists({ user_id, post_id, kind: "watch-later" }),
    Playlist.aggregate([
      { $match: { user_id } },
      { $sort: { updatedAt: -1, _id: -1 } },
      { $project: { title: 1, saved: { $in: [post_id, { $ifNull: ["$posts", []] }] } } },
    ]),
  ]);
  res.json({ watchLater: Boolean(saved), playlists });
});

router.get("/library/:section", async (req, res) => {
  const { section } = req.params;
  const page = req.query.page === undefined ? 1 :
    typeof req.query.page === "string" && /^[1-9]\d*$/.test(req.query.page) ? Number(req.query.page) : NaN;
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) return res.status(422).json({ message: "Invalid page number." });
  const user_id = parseId(req.user.id);
  const pagination: PipelineStage[] = [{ $skip: offset }, { $limit: pageSize + 1 }, ...joinChannel];
  let playlist: { _id: mongoose.Types.ObjectId; title: string } | undefined;
  let rows: unknown[];
  if (section === "videos") {
    rows = await Post.aggregate([{ $match: { user_id } }, { $sort: { createdAt: -1, _id: -1 } }, ...pagination]);
  } else if (section === "playlist") {
    const wanted = req.query.id;
    if (typeof wanted !== "string" || !mongoose.isObjectIdOrHexString(wanted)) return res.status(422).json({ message: "Select a valid playlist." });
    const owned = await Playlist.findOne({ _id: wanted, user_id }).select("title").lean();
    if (!owned) return res.status(404).json({ message: "Playlist not found." });
    playlist = owned;
    rows = await Playlist.aggregate([
      { $match: { _id: owned._id, user_id } },
      { $unwind: { path: "$posts", includeArrayIndex: "position" } },
      { $sort: { position: 1 } }, { $set: { post_id: "$posts" } },
      ...joinPost, ...pagination,
    ]);
  } else if (section === "history" || section === "watch-later" || section === "liked") {
    const history = section === "history";
    const model = section === "liked" ? Like : LibraryEntry;
    rows = await model.aggregate([
      { $match: section === "liked" ? { user_id } : { user_id, kind: section } },
      { $sort: history ? { updatedAt: -1, _id: -1 } : { createdAt: -1, _id: -1 } },
      { $set: { libraryDate: history ? "$updatedAt" : "$createdAt" } },
      ...joinPost, ...pagination,
    ]);
  } else {
    return res.status(404).json({ message: "Library section not found." });
  }
  res.json({ items: rows.slice(0, pageSize), page, hasMore: rows.length > pageSize, playlist });
});

router.delete("/library/history", async (req, res) => {
  await LibraryEntry.deleteMany({ user_id: req.user.id, kind: "history" });
  res.json({ success: true });
});
router.delete("/library/history/:postId", async (req, res) => {
  await LibraryEntry.deleteOne({ user_id: req.user.id, kind: "history", post_id: req.params.postId });
  res.json({ success: true });
});
router.put("/library/watch-later/:postId", async (req, res) => {
  const { saved } = req.body ?? {};
  if (typeof saved !== "boolean") return res.status(422).json({ message: "Choose whether to save the post." });
  const filter = { user_id: req.user.id, kind: "watch-later", post_id: req.params.postId };
  if (saved) {
    if (!await Post.exists({ _id: req.params.postId })) return res.status(404).json({ message: "Post not found." });
    try {
      await LibraryEntry.updateOne(filter, { $setOnInsert: filter }, { upsert: true, timestamps: { updatedAt: false } });
    } catch (error) {
      if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000) throw error;
    }
  } else await LibraryEntry.deleteOne(filter);
  res.json({ saved });
});

router.post("/library/playlists", async (req, res) => {
  const { title } = req.body ?? {};
  if (!validTitle(title)) return res.status(422).json({ message: "Enter a playlist title of up to 100 characters." });
  const playlist = await Playlist.create({ user_id: req.user.id, title: title.trim() });
  res.status(201).json({ _id: playlist._id, title: playlist.title, count: 0 });
});
router.patch("/library/playlists/:playlistId", async (req, res) => {
  const { title } = req.body ?? {};
  if (!validTitle(title)) return res.status(422).json({ message: "Enter a playlist title of up to 100 characters." });
  const result = await Playlist.updateOne({ _id: req.params.playlistId, user_id: req.user.id }, { $set: { title: title.trim() } });
  if (!result.matchedCount) return res.status(404).json({ message: "Playlist not found." });
  res.json({ success: true });
});
router.delete("/library/playlists/:playlistId", async (req, res) => {
  const result = await Playlist.deleteOne({ _id: req.params.playlistId, user_id: req.user.id });
  if (!result.deletedCount) return res.status(404).json({ message: "Playlist not found." });
  res.json({ success: true });
});
router.put("/library/playlists/:playlistId/posts/:postId", async (req, res) => {
  const { saved } = req.body ?? {};
  if (typeof saved !== "boolean") return res.status(422).json({ message: "Choose whether to save the post." });
  if (saved && !await Post.exists({ _id: req.params.postId })) return res.status(404).json({ message: "Post not found." });
  const result = await Playlist.updateOne({ _id: req.params.playlistId, user_id: req.user.id },
    saved ? { $addToSet: { posts: req.params.postId } } : { $pull: { posts: req.params.postId } });
  if (!result.matchedCount) return res.status(404).json({ message: "Playlist not found." });
  res.json({ saved });
});

export default router;
