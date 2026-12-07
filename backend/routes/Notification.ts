import { Router, type Response } from "express";
import mongoose from "mongoose";
import Channel from "../models/Channel.js";
import Post from "../models/Post.js";
import Notification from "../models/Notification.js";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";

const router = Router();
const clients = new Map<string, Set<Response>>();
let changes: ReturnType<typeof Notification.collection.watch> | undefined;
let streamReady = false;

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
    for (const response of clients.get(String(change.fullDocument.recipient)) ?? []) {
      response.write("event: notification\ndata: " + JSON.stringify({ id: String(change.documentKey._id) }) + "\n\n");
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
    if (!clients.size && changes) stopStream(changes);
  });
  if (streamReady) res.write("event: ready\ndata: {}\n\n");
  else startStream();
});

router.get("/notifications", jwtVerifier, async (req, res) => {
  const filter = { recipient: new mongoose.Types.ObjectId(req.user.id) };
  const [items, unread] = await Promise.all([
    Notification.aggregate([
      { $match: filter },
      { $sort: { createdAt: -1, _id: -1 } },
      { $limit: 30 },
      { $lookup: { from: Post.collection.name, localField: "post_id", foreignField: "_id", as: "post" } },
      { $lookup: { from: Channel.collection.name, localField: "post.channel_id", foreignField: "_id", as: "channel" } },
      { $project: {
        post_id: 1, postType: 1, title: 1, readAt: 1, createdAt: 1,
        channelName: { $ifNull: [{ $arrayElemAt: ["$channel.channelName", 0] }, "$channelName"] },
        channelPicture: { $arrayElemAt: ["$channel.channelPicture", 0] },
        publishedAt: { $ifNull: [{ $arrayElemAt: ["$post.createdAt", 0] }, "$createdAt"] },
      } },
    ]),
    Notification.countDocuments({ ...filter, readAt: null }),
  ]);
  res.json({ items, unread });
});

router.patch("/notifications/read", jwtVerifier, async (req, res) => {
  const { id } = req.body ?? {};
  if (id !== undefined && (typeof id !== "string" || !mongoose.isObjectIdOrHexString(id))) {
    return res.status(422).json({ message: "Invalid notification ID." });
  }
  await Notification.updateMany({
    recipient: req.user.id, readAt: null, ...(id ? { _id: id } : {}),
  }, { $set: { readAt: new Date() } });
  res.json({ success: true });
});

export default router;
