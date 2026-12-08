import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../dist/app.js";
import Channel from "../dist/models/Channel.js";
import Notification from "../dist/models/Notification.js";
import Post from "../dist/models/Post.js";
import PostDailyViews from "../dist/models/PostDailyViews.js";
import PostView from "../dist/models/PostView.js";
import LibraryEntry from "../dist/models/LibraryEntry.js";
import User from "../dist/models/User.js";

test("creator dashboard scopes data to owned channels and fills missing days", async (t) => {
  process.env.ACCESS_TOKEN_KEY = "creator-dashboard-test";
  const [owner, channel, outsider, video] = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
  const headers = {
    Authorization: "Bearer " + jwt.sign({ id: String(owner), session: "creator-session" }, process.env.ACCESS_TOKEN_KEY),
  };
  t.mock.method(User, "findById", () => ({
    select() { return this; },
    async lean() { return { email: "creator@example.com", refreshToken: "creator-session" }; },
  }));
  t.mock.method(Channel, "aggregate", async ([scope]) => {
    assert.deepEqual(scope.$match, { user_id: owner });
    return [{ _id: channel, channelName: "Demo", subscribers: 7 }];
  });
  t.mock.method(Post, "find", (scope) => {
    assert.deepEqual(scope, { channel_id: channel });
    return {
      select() { return this; }, sort() { return this; },
      async lean() { return [{ _id: video, type: "video", title: "Demo video" }]; },
    };
  });
  const posts = t.mock.method(Post, "aggregate", async ([scope, lookup, stage]) => {
    assert.deepEqual(scope.$match.channel_id, channel);
    if (lookup.$lookup.from === PostDailyViews.collection.name) {
      const [range] = lookup.$lookup.pipeline;
      assert.ok(range.$match.day.$gte < range.$match.day.$lt);
      return [{ _id: "2025-02-02", count: 4 }];
    }
    return stage.$group ? [{ views: 10, likes: 0, dislikes: 0, comments: 0, posts: 1 }] : [];
  });
  t.mock.method(Notification, "aggregate", async ([scope]) => {
    assert.deepEqual(scope.$match.recipient, owner);
    assert.deepEqual(scope.$match.channel_id, channel);
    return [];
  });
  const activities = t.mock.method(Notification, "find", () => {
    let offset = 0;
    let size = 0;
    return {
      select() { return this; }, sort() { return this; },
      skip(value) { offset = value; return this; }, limit(value) { size = value; return this; },
      async lean() {
        return Array.from({ length: Math.max(0, Math.min(size, 12 - offset)) }, (_, index) => ({ _id: String(offset + index) }));
      },
    };
  });

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const endpoint = "http://127.0.0.1:" + server.address().port + "/creator/dashboard";
  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal((await fetch(endpoint + "?channel=" + outsider, { headers })).status, 404);
  assert.equal(posts.mock.callCount(), 0);

  const response = await fetch(endpoint + "?channel=" + channel, { headers });
  assert.equal(response.status, 200);
  const { overview } = await response.json();
  assert.equal(overview.channel.subscribers, 7);
  assert.equal(overview.totals.views, 10);
  assert.equal(overview.daily.length, 14);
  assert.equal(overview.daily.at(-1).subscribers, 0);
  assert.equal(overview.activity.length, 5);
  const firstPage = await fetch(endpoint + "?activityPage=1", { headers });
  const firstActivity = (await firstPage.json()).overview;
  assert.equal(firstActivity.activity.length, 10);
  assert.equal(firstActivity.moreActivity, true);
  const secondPage = await fetch(endpoint + "?activityPage=2", { headers });
  const secondActivity = (await secondPage.json()).overview;
  assert.equal(secondActivity.activityPage, 2);
  assert.deepEqual(secondActivity.activity.map((item) => item._id), ["10", "11"]);
  assert.equal(secondActivity.moreActivity, false);
  assert.equal((await fetch(endpoint + "?activityPage=0", { headers })).status, 422);

  assert.equal((await fetch(endpoint + "?post=" + outsider, { headers })).status, 404);
  assert.equal((await fetch(endpoint + "?from=2025-02-30&to=2025-03-03", { headers })).status, 422);
  assert.equal((await fetch(endpoint + "?from=2025-01-01&to=2025-04-01", { headers })).status, 422);
  const filtered = await fetch(endpoint + "?type=video&post=" + video + "&from=2025-02-01&to=2025-02-03", { headers });
  assert.equal(filtered.status, 200);
  const data = (await filtered.json()).overview;
  assert.deepEqual(data.daily.map((item) => item.date), ["2025-02-01", "2025-02-02", "2025-02-03"]);
  assert.deepEqual(data.daily.map((item) => item.views), [0, 4, 0]);
  assert.equal(data.filters.post, String(video));
  assert.equal(data.filters.type, "video");
  assert.deepEqual(posts.mock.calls.at(-1).arguments[0][0].$match, { channel_id: channel, _id: video, type: "video" });
  const activityFilter = activities.mock.calls.at(-1).arguments[0];
  assert.deepEqual(activityFilter.post_id, video);
  assert.equal(activityFilter.postType, "video");
  assert.deepEqual(activityFilter.createdAt, { $gte: new Date("2025-02-01"), $lt: new Date("2025-02-04") });
  assert.ok(activityFilter.kind.$in.includes("comment_deleted"));
});

test("counted views increment the UTC daily total once per playback", async (t) => {
  process.env.ACCESS_TOKEN_KEY = "creator-view-test";
  const [viewer, post] = Array.from({ length: 2 }, () => String(new mongoose.Types.ObjectId()));
  const headers = {
    Authorization: "Bearer " + jwt.sign({ id: viewer, session: "views-session" }, process.env.ACCESS_TOKEN_KEY),
    "Content-Type": "application/json",
  };
  const query = (value) => ({
    select() { return this; }, session() { return this; }, async lean() { return value; },
  });
  let historyPaused = false;
  t.mock.method(User, "findById", () => query({ email: "viewer@example.com", refreshToken: "views-session", historyPaused }));
  const session = { withTransaction: (work) => work(), async endSession() {} };
  t.mock.method(mongoose, "startSession", async () => session);
  const receipts = new Set();
  t.mock.method(PostView, "updateOne", async ({ _id }) => {
    const upsertedCount = receipts.has(_id) ? 0 : 1;
    receipts.add(_id);
    return { upsertedCount };
  });
  t.mock.method(Post, "findOneAndUpdate", () => query({ _id: post, views: 7 }));
  t.mock.method(Post, "findOne", () => query({ views: 7 }));
  const recordHistory = t.mock.method(LibraryEntry, "updateOne", async (filter, update, options) => {
    assert.deepEqual(filter, { user_id: viewer, post_id: post, kind: "history" });
    assert.ok(update.$set.updatedAt instanceof Date);
    assert.deepEqual(options, { session, upsert: true });
  });
  const updateDaily = t.mock.method(PostDailyViews, "updateOne", async (filter, update, options) => {
    const { day, post_id } = update.$setOnInsert;
    assert.equal(post_id, post);
    assert.equal(day.toISOString().slice(11), "00:00:00.000Z");
    assert.equal(filter._id, post + ":" + day.toISOString().slice(0, 10));
    assert.deepEqual(update.$inc, { count: 1 });
    assert.deepEqual(options, { session, upsert: true });
  });
  const ticket = jwt.sign({ post, viewer, playback: "a".repeat(32), eligibleAt: Date.now() - 1 },
    process.env.ACCESS_TOKEN_KEY, { audience: "post-view" });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const endpoint = "http://127.0.0.1:" + server.address().port + "/post/" + post + "/view";
  for (let index = 0; index < 2; index++) {
    const response = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ ticket }) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { views: 7 });
  }
  assert.equal(updateDaily.mock.callCount(), 1);
  historyPaused = true;
  const nextTicket = jwt.sign({ post, viewer, playback: "b".repeat(32), eligibleAt: Date.now() - 1 },
    process.env.ACCESS_TOKEN_KEY, { audience: "post-view" });
  assert.equal((await fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ ticket: nextTicket }) })).status, 200);
  assert.equal(updateDaily.mock.callCount(), 2);
  assert.equal(recordHistory.mock.callCount(), 1);

  const guestHeaders = { "Content-Type": "application/json" };
  const playbackId = "c".repeat(32);
  const start = await fetch(endpoint + "/start", {
    method: "POST", headers: guestHeaders, body: JSON.stringify({ playbackId }),
  });
  assert.equal(start.status, 200);
  const { ticket: guestTicket } = await start.json();
  const { eligibleAt } = jwt.verify(guestTicket, process.env.ACCESS_TOKEN_KEY, { audience: "post-view" });
  const submitGuestTicket = (requestHeaders = guestHeaders) => fetch(endpoint, {
    method: "POST", headers: requestHeaders, body: JSON.stringify({ ticket: guestTicket }),
  });

  const serverClock = t.mock.method(Date, "now", () => eligibleAt - 1);
  const early = await submitGuestTicket();
  assert.equal(early.status, 409);
  assert.equal((await early.json()).code, "VIEW_TOO_EARLY");
  serverClock.mock.mockImplementation(() => eligibleAt);

  const crossAccount = await submitGuestTicket(headers);
  assert.equal(crossAccount.status, 400);
  for (let index = 0; index < 2; index++) {
    const response = await submitGuestTicket();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { views: 7 });
  }
  assert.ok(receipts.has(post + ":guest:" + playbackId));
  assert.equal(updateDaily.mock.callCount(), 3);
  assert.equal(recordHistory.mock.callCount(), 1);
});
