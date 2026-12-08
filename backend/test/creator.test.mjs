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
  const [owner, channel, outsider] = Array.from({ length: 3 }, () => new mongoose.Types.ObjectId());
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
  const posts = t.mock.method(Post, "aggregate", async ([scope, , stage]) => {
    assert.deepEqual(scope.$match, { channel_id: channel });
    return stage.$group ? [{ views: 10, likes: 0, dislikes: 0, comments: 0, posts: 1 }] : [];
  });
  t.mock.method(Notification, "aggregate", async ([scope]) => {
    assert.deepEqual(scope.$match.recipient, owner);
    assert.deepEqual(scope.$match.channel_id, channel);
    return [];
  });
  t.mock.method(Notification, "find", () => ({
    select() { return this; }, sort() { return this; }, limit() { return this; },
    async lean() { return []; },
  }));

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
});
