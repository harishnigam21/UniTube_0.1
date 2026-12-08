import assert from "node:assert/strict";
import { EventEmitter, on, once } from "node:events";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../dist/app.js";
import Channel from "../dist/models/Channel.js";
import Notification from "../dist/models/Notification.js";
import Post from "../dist/models/Post.js";
import User from "../dist/models/User.js";
import { processVideo } from "../dist/jobs/processVideo.js";

test("publishing notifies each subscriber once and sends live events only to the recipient", { timeout: 10000 }, async (t) => {
  process.env.ACCESS_TOKEN_KEY = "notification-test";
  const [owner, subscriber, outsider, channel, post] = Array.from({ length: 5 }, () => new mongoose.Types.ObjectId());
  const auth = (id) => ({ Authorization: "Bearer " + jwt.sign({ id: String(id), session: "test-session" }, process.env.ACCESS_TOKEN_KEY) });
  t.mock.method(User, "findById", () => ({
    select() { return this; },
    async lean() { return { email: "fixture@example.com", refreshToken: "test-session" }; },
  }));
  t.mock.method(Channel, "findOneAndUpdate", () => ({
    select() { return this; },
    async lean() { return { channelName: "Demo", subscribers: [subscriber, subscriber, owner] }; },
  }));

  const events = new EventEmitter();
  const closeStream = new AbortController();
  let startCursor;
  const ready = new Promise((resolve) => { startCursor = resolve; });
  const stream = {
    tryNext: () => ready,
    async close() { closeStream.abort(); },
    async *[Symbol.asyncIterator]() {
      try {
        for await (const [event] of on(events, "change", { signal: closeStream.signal })) yield event;
      } catch (error) {
        if (error.name !== "AbortError") throw error;
      }
    },
  };
  t.mock.method(Notification.collection, "watch", () => stream);
  const viewEvents = new EventEmitter();
  const closeViews = new AbortController();
  t.mock.method(Post.collection, "watch", ([stage], options) => {
    assert.deepEqual(stage.$match["updateDescription.updatedFields.views"], { $exists: true });
    assert.equal(options.fullDocument, "updateLookup");
    return {
      async close() { closeViews.abort(); },
      async *[Symbol.asyncIterator]() {
        try {
          for await (const [event] of on(viewEvents, "change", { signal: closeViews.signal })) yield event;
        } catch (error) {
          if (error.name !== "AbortError") throw error;
        }
      },
    };
  });
  const session = { withTransaction: async (work) => work(), endSession: async () => {} };
  t.mock.method(mongoose, "startSession", async () => session);
  let published = false;
  t.mock.method(Post, "exists", () => {
    const result = Promise.resolve(published);
    return Object.assign(result, { session: () => result });
  });
  t.mock.method(Post, "create", async () => { published = true; });
  const insert = t.mock.method(Notification, "insertMany", async (items, options) => {
    assert.equal(options.session, session);
    assert.equal(items.length, 1);
    assert.equal(items[0].recipient, String(subscriber));
    assert.equal(items[0].post_id, String(post));
    events.emit("change", {
      operationType: "insert",
      documentKey: { _id: post },
      fullDocument: { recipient: subscriber },
    });
  });

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/notifications/events";
  const cancel = new AbortController();
  t.after(async () => {
    cancel.abort();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  assert.equal((await fetch(url)).status, 401);
  const [target, other] = await Promise.all([subscriber, outsider].map(async (id) => {
    const response = await fetch(url, { headers: auth(id), signal: cancel.signal });
    assert.match(response.headers.get("content-type"), /^text\/event-stream/);
    const reader = response.body.getReader();
    assert.match(Buffer.from((await reader.read()).value).toString(), /retry:/);
    return reader;
  }));

  startCursor(null);
  for (const reader of [target, other]) {
    assert.match(Buffer.from((await reader.read()).value).toString(), /event: ready/);
  }

  const job = {
    postId: String(post), user_id: String(owner), channel_id: String(channel),
    title: "New video", type: "video", category: "demo", tags: ["demo"],
    thumbnail: "poster.jpg", videoURL: "clip.mp4", details: {},
  };
  await processVideo(job, 10);
  await processVideo(job, 10);
  assert.equal(insert.mock.callCount(), 1);
  assert.match(Buffer.from((await target.read()).value).toString(), new RegExp(String(post)));

  events.emit("change", {
    operationType: "insert", documentKey: { _id: outsider }, fullDocument: { recipient: outsider },
  });
  const event = Buffer.from((await other.read()).value).toString();
  assert.match(event, new RegExp(String(outsider)));
  assert.doesNotMatch(event, new RegExp(String(post)));

  for (const kind of ["like_removed", "dislike_removed", "unsubscribe", "comment_deleted"]) {
    events.emit("change", {
      operationType: "insert", documentKey: { _id: post }, fullDocument: { recipient: subscriber, kind },
    });
    const update = Buffer.from((await target.read()).value).toString();
    assert.match(update, /event: creator-update/);
    assert.doesNotMatch(update, /event: notification/);
  }
  for (let index = 0; index < 3; index++) {
    viewEvents.emit("change", { operationType: "update", fullDocument: { user_id: subscriber } });
  }
  const viewUpdate = Buffer.from((await target.read()).value).toString();
  assert.equal([...viewUpdate.matchAll(/event: creator-update/g)].length, 1);
  assert.doesNotMatch(viewUpdate, /event: notification/);
});
