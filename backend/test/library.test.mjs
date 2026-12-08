import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../dist/app.js";
import User from "../dist/models/User.js";
import Post from "../dist/models/Post.js";
import LibraryEntry from "../dist/models/LibraryEntry.js";
import Playlist from "../dist/models/Playlist.js";

test("library reads and mutations are scoped to the signed-in account", async (t) => {
  process.env.ACCESS_TOKEN_KEY = "library-test";
  const [owner, post, playlist] = Array.from({ length: 3 }, () => String(new mongoose.Types.ObjectId()));
  const headers = {
    Authorization: "Bearer " + jwt.sign({ id: owner, session: "library-session" }, process.env.ACCESS_TOKEN_KEY),
    "Content-Type": "application/json",
  };
  t.mock.method(User, "findById", () => ({
    select() { return this; },
    async lean() { return { email: "library@example.com", refreshToken: "library-session" }; },
  }));
  const history = t.mock.method(LibraryEntry, "aggregate", async (pipeline) => {
    assert.equal(String(pipeline[0].$match.user_id), owner);
    assert.equal(pipeline[0].$match.kind, "history");
    assert.equal(pipeline.find((stage) => "$skip" in stage).$skip, 24);
    return [{ _id: post }];
  });
  t.mock.method(Post, "exists", async (filter) => filter._id === post);
  const saved = t.mock.method(LibraryEntry, "updateOne", async (filter, _update, options) => {
    assert.deepEqual(filter, { user_id: owner, post_id: post, kind: "watch-later" });
    assert.equal(options.upsert, true);
  });
  const updatePlaylist = t.mock.method(Playlist, "updateOne", async (filter, update) => {
    assert.deepEqual(filter, { _id: playlist, user_id: owner });
    assert.deepEqual(update, { $addToSet: { posts: post } });
    return { matchedCount: 0 };
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = "http://127.0.0.1:" + server.address().port + "/library/";
  assert.equal((await fetch(url + "history")).status, 401);
  assert.equal(history.mock.callCount(), 0);
  const page = await fetch(url + "history?page=2", { headers });
  assert.deepEqual(await page.json(), { items: [{ _id: post }], page: 2, hasMore: false });
  const save = { method: "PUT", headers, body: JSON.stringify({ saved: true }) };
  assert.equal((await fetch(url + "watch-later/" + post, save)).status, 200);
  assert.equal(saved.mock.callCount(), 1);
  assert.equal((await fetch(url + "playlists/" + playlist + "/posts/" + post, save)).status, 404);
  assert.equal(updatePlaylist.mock.callCount(), 1);
});
