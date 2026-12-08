import { Router, type Response } from "express";
import mongoose from "mongoose";
import Channel from "../models/Channel.js";
import User from "../models/User.js";
import Post from "../models/Post.js";
import Notification, { creatorRemovalKinds, isCreatorRemoval } from "../models/Notification.js";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";

const router = Router();
const clients = new Map<string, Set<Response>>();
let changes: ReturnType<typeof Notification.collection.watch> | undefined;
let streamReady = false;
let viewChanges: ReturnType<typeof Post.collection.watch> | undefined;
const viewOwners = new Set<string>();
let viewFlush: ReturnType<typeof setTimeout> | undefined;

function startViewStream() {
  if (viewChanges) return;
  const stream = Post.collection.watch([{
    $match: { operationType: "update", "updateDescription.updatedFields.views": { $exists: true } },
  }], { fullDocument: "updateLookup", maxAwaitTimeMS: 1000 });
  viewChanges = stream;
  void (async () => {
    try {
      for await (const change of stream) {
        if (viewChanges !== stream) break;
        if (change.operationType !== "update" || !change.fullDocument) continue;
        const owner = String(change.fullDocument.user_id);
        if (!clients.has(owner)) continue;
        viewOwners.add(owner);
        viewFlush ??= setTimeout(() => {
          viewFlush = undefined;
          for (const id of viewOwners) {
            for (const response of clients.get(id) ?? []) response.write("event: creator-update\ndata: {}\n\n");
          }
          viewOwners.clear();
        }, 1500);
      }
    } catch {
      if (viewChanges === stream) console.warn("Creator view stream interrupted.");
    } finally {
      if (viewChanges === stream) viewChanges = undefined;
      await stream.close().catch(() => undefined);
    }
  })();
}

function stopStream(stream: NonNullable<typeof changes>) {
  if (changes !== stream) return;
  changes = undefined;
  streamReady = false;
  void stream.close().catch(() => undefined);
}

function startStream() {
  if (changes) return;
  const stream = Notification.collection.watch([{ $match: { operationType: "insert" } }], { maxAwaitTimeMS: 1000 });
  changes = stream;

  function deliver(change: Awaited<ReturnType<typeof stream.tryNext>>) {
    if (change?.operationType !== "insert") return;
    const event = isCreatorRemoval(change.fullDocument.kind) ? "creator-update" : "notification";
    for (const response of clients.get(String(change.fullDocument.recipient)) ?? []) {
      response.write("event: " + event + "\ndata: " + JSON.stringify({ id: String(change.documentKey._id) }) + "\n\n");
    }
  }

  void (async () => {
    try {
      // Open the Mongo cursor before clients reconcile their inboxes.
      const first = await stream.tryNext();
      if (changes !== stream) return;
      streamReady = true;
      for (const listeners of clients.values()) {
        for (const response of listeners) response.write("event: ready\ndata: {}\n\n");
      }
      deliver(first);
      for await (const change of stream) {
        if (changes !== stream) break;
        deliver(change);
      }
    } catch {
      if (changes === stream) console.warn("Notification stream interrupted.");
    } finally {
      if (changes === stream) {
        stopStream(stream);
        for (const listeners of clients.values()) for (const response of listeners) response.end();
      }
    }
  })();
}

router.get("/notifications/events", jwtVerifier, (req, res) => {
  const listeners = clients.get(req.user.id) ?? new Set<Response>();
  clients.set(req.user.id, listeners);
  listeners.add(res);
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 4000\n\n");
  const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 15000);
  const renewal = setTimeout(() => res.end(), 120000);
  res.once("close", () => {
    clearInterval(heartbeat);
    clearTimeout(renewal);
    listeners.delete(res);
    if (!listeners.size) clients.delete(req.user.id);
    if (!clients.size) {
      if (changes) stopStream(changes);
      const views = viewChanges;
      viewChanges = undefined;
      void views?.close().catch(() => undefined);
      clearTimeout(viewFlush);
      viewFlush = undefined;
      viewOwners.clear();
    }
  });
  if (streamReady) res.write("event: ready\ndata: {}\n\n");
  else startStream();
  startViewStream();
});

router.get("/notifications", jwtVerifier, async (req, res) => {
  const filter = { recipient: new mongoose.Types.ObjectId(req.user.id) };
  const inboxFilter = { ...filter, kind: { $nin: creatorRemovalKinds } };
  const [items, unreadGroups, unread, user] = await Promise.all([
    Notification.aggregate([
      { $match: inboxFilter },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: 30 },
      { $lookup: { from: Post.collection.name, localField: "post_id", foreignField: "_id", as: "post" } },
      { $set: { channel_id: { $ifNull: ["$channel_id", { $arrayElemAt: ["$post.channel_id", 0] }] } } },
      { $lookup: { from: Channel.collection.name, localField: "channel_id", foreignField: "_id", as: "channel" } },
      { $project: {
        post_id: 1, channel_id: 1, kind: 1, postType: 1, title: 1, readAt: 1, createdAt: 1,
        channelName: { $ifNull: [{ $arrayElemAt: ["$channel.channelName", 0] }, "$channelName"] },
        channelPicture: { $arrayElemAt: ["$channel.channelPicture", 0] },
        publishedAt: { $cond: [
          { $eq: [{ $ifNull: ["$kind", "new_post"] }, "new_post"] },
          { $ifNull: [{ $arrayElemAt: ["$post.createdAt", 0] }, "$createdAt"] },
          "$createdAt",
        ] },
      } },
    ]),
    Notification.aggregate<{ _id: mongoose.Types.ObjectId | null; count: number }>([
      { $match: { ...filter, readAt: null, kind: { $in: ["new_post", null] } } },
      { $group: { _id: "$post_id", count: { $sum: 1 } } },
      { $lookup: { from: Post.collection.name, localField: "_id", foreignField: "_id", as: "post" } },
      { $group: { _id: { $ifNull: [{ $arrayElemAt: ["$post.channel_id", 0] }, null] }, count: { $sum: "$count" } } },
    ]),
    Notification.countDocuments({ ...inboxFilter, readAt: null }),
    User.findById(req.user.id).select("subscription").lean(),
  ]);
  const subscriptions = await Channel.find({ _id: { $in: user?.subscription ?? [] } })
    .select("channelName channelHandler channelPicture").sort({ channelName: 1, _id: 1 }).lean();
  const unreadChannels = new Set(unreadGroups.filter((group) => group._id).map((group) => String(group._id)));
  res.json({
    items,
    unread,
    subscriptions: subscriptions.map((channel) => ({ ...channel, unread: unreadChannels.has(String(channel._id)) })),
  });
});

router.patch("/notifications/read", jwtVerifier, async (req, res) => {
  const { id, channelId } = req.body ?? {};
  if ([id, channelId].some((value) => value !== undefined &&
    (typeof value !== "string" || !mongoose.isObjectIdOrHexString(value))) || (id && channelId)) {
    return res.status(422).json({ message: "Invalid notification selection." });
  }
  const filter = { recipient: new mongoose.Types.ObjectId(req.user.id), readAt: null };
  let ids: mongoose.Types.ObjectId[] | undefined;
  if (channelId) {
    const rows = await Notification.aggregate<{ _id: mongoose.Types.ObjectId }>([
      { $match: { ...filter, kind: { $in: ["new_post", null] } } },
      { $lookup: { from: Post.collection.name, localField: "post_id", foreignField: "_id", as: "post" } },
      { $match: { "post.channel_id": new mongoose.Types.ObjectId(channelId) } },
      { $project: { _id: 1 } },
    ]);
    ids = rows.map((row) => row._id);
  }
  await Notification.updateMany({
    ...filter, kind: { $nin: creatorRemovalKinds }, ...(id ? { _id: id } : ids ? { _id: { $in: ids } } : {}),
  }, { $set: { readAt: new Date() } });
  res.json({ success: true });
});

export default router;
