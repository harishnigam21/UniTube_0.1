import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../dist/app.js";
import Channel from "../dist/models/Channel.js";
import Notification from "../dist/models/Notification.js";
import Post from "../dist/models/Post.js";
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
  const posts = t.mock.method(Post, "aggregate", async ([scope, , stage]) => {
    assert.deepEqual(scope.$match.channel_id, channel);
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
  assert.equal(data.filters.post, String(video));
  assert.equal(data.filters.type, "video");
  assert.deepEqual(posts.mock.calls.at(-1).arguments[0][0].$match, { channel_id: channel, _id: video, type: "video" });
  const activityFilter = activities.mock.calls.at(-1).arguments[0];
  assert.deepEqual(activityFilter.post_id, video);
  assert.equal(activityFilter.postType, "video");
  assert.deepEqual(activityFilter.createdAt, { $gte: new Date("2025-02-01"), $lt: new Date("2025-02-04") });
  assert.ok(activityFilter.kind.$in.includes("comment_deleted"));
});
