import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import app from "../dist/app.js";
import Users from "../dist/models/User.js";
import Post from "../dist/models/Post.js";
import { sessionHash } from "../dist/config/session.js";

const id = "507f1f77bcf86cd799439011";
const accessKey = "test-access-key";
const refreshKey = "test-refresh-key";
const auth = (token) => ({ Authorization: "Bearer " + token });

test("session renewal, revoked access, and protected route coverage", async (t) => {
  process.env.ACCESS_TOKEN_KEY = accessKey;
  process.env.REFRESH_TOKEN_KEY = refreshKey;
  const password = "Testing!123";
  const passwordHash = await bcrypt.hash(password, 4);
  let refreshToken;
  const profile = { _id: id, email: "tester@example.com", firstname: "Test", lastname: "User" };
  const query = (resolve) => ({ select() { return this; }, async lean() { return resolve(); } });

  t.mock.method(Users, "findOne", (filter) => query(() =>
    filter.email ? { ...profile, password: passwordHash }
      : filter._id === id && filter.refreshToken.$in.includes(refreshToken) ? profile : null));
  t.mock.method(Users, "findByIdAndUpdate", (_id, update) => query(() => {
    refreshToken = update.$set.refreshToken;
    return profile;
  }));
  t.mock.method(Users, "findById", () => query(() => ({ ...profile, refreshToken })));
  t.mock.method(Users, "updateOne", async (filter) => {
    if (filter.refreshToken.$in.includes(refreshToken)) refreshToken = undefined;
  });

  const listener = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => listener.once("listening", resolve));
  t.after(() => listener.close());
  const base = "http://127.0.0.1:" + listener.address().port;
  const request = (path, options) => fetch(base + path, options);

  t.mock.method(Users, "exists", async () => null);
  t.mock.method(Users, "create", async (payload) => {
    assert.equal(payload.email, "new@example.com");
    assert.equal(payload.mobileno, "9123456789");
    assert.notEqual(payload.password, password);
    assert.equal(await bcrypt.compare(password, payload.password), true);
    return { ...payload, _id: id };
  });
  const registration = await request("/register", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ firstname: "New", lastname: "User", gender: "other", dob: "01-01-1995",
      email: "NEW@example.com", mobileno: "9123456789", password, cnfPassword: password }),
  });
  assert.equal(registration.status, 201);

  const login = await request("/login", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: profile.email, password }) });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  assert.match(login.headers.get("set-cookie"), /HttpOnly/);
  const signedIn = await login.json();
  assert.equal(signedIn.user.password, undefined);
  assert.equal(signedIn.user.refreshToken, undefined);
  assert.equal(refreshToken, sessionHash(cookie.split("=")[1]));

  const expired = jwt.sign({ id, session: refreshToken }, accessKey, { expiresIn: -1 });
  const protectedRoutes = [
    ["GET", "/posts"], ["GET", "/post/" + id], ["DELETE", "/post/" + id], ["PATCH", "/post/" + id],
    ["POST", "/create_post"], ["GET", "/post-jobs/" + id], ["GET", "/my_channels"], ["GET", "/channel/@demo"],
    ["POST", "/create_channel"], ["DELETE", "/delete_channel/" + id], ["PATCH", "/update_channel/" + id],
    ["PATCH", "/new_subscriber/" + id], ["GET", "/validatehandler/@demo"],
    ["GET", "/comment/" + id], ["POST", "/comment/" + id], ["PATCH", "/comment/" + id], ["DELETE", "/comment/" + id],
    ["PATCH", "/like/" + id], ["PATCH", "/dislike/" + id], ["PATCH", "/clike/" + id], ["PATCH", "/cdislike/" + id],
  ];
  for (const [method, path] of protectedRoutes) {
    const response = await request(path, { method, headers: auth(expired) });
    assert.equal(response.status, 401, method + " " + path);
    assert.equal((await response.json()).code, "TOKEN_EXPIRED", method + " " + path);
  }

  const renewal = await request("/refresh", { headers: { Cookie: cookie } });
  assert.equal(renewal.status, 200);
  assert.equal(renewal.headers.get("cache-control"), "no-store");
  const renewed = await renewal.json();
  assert.equal(renewed.userInfo.refreshToken, undefined);
  assert.equal(jwt.verify(renewed.acTk, accessKey).session, refreshToken);

  const madeAt = new Date("2026-01-01T00:00:00Z");
  const rows = [1, 2].map((number) => ({ _id: String(number).padStart(24, "0"), createdAt: madeAt, title: "Sample " + number }));
  t.mock.method(Post, "aggregate", (pipeline) => {
    assert.ok(pipeline[0].$match, "match must be the first stage");
    assert.equal(pipeline[0].$match.type, "video");
    assert.equal(pipeline[2].$limit, 2);
    return { option: async () => rows };
  });
  t.mock.method(Post, "distinct", () => ({
    maxTimeMS() { return this; },
    async exec() { return ["Travel"]; },
  }));
  const feed = await request("/posts?type=video&limit=1", { headers: auth(renewed.acTk) });
  assert.equal(feed.status, 200);
  const page = await feed.json();
  assert.equal(page.data.length, 1);
  assert.equal(page.nextCursor, madeAt.toISOString() + "|" + rows[0]._id);
  assert.deepEqual(page.categories, ["Travel"]);
  assert.equal((await request("/posts?cursor=invalid", { headers: auth(renewed.acTk) })).status, 400);

  const authorization = auth(renewed.acTk);
  assert.equal((await request("/posts?limit=2&limit=3", { headers: authorization })).status, 400);
  assert.equal((await request("/posts?channel=broken", { headers: authorization })).status, 400);
  assert.equal((await request("/channel/@bad!", { headers: authorization })).status, 422);
  assert.equal((await request("/like/bad", { method: "PATCH", headers: authorization })).status, 417);

  const json = (body) => ({ method: "PATCH", headers: { ...authorization, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  assert.equal((await request("/comment/" + id, json({ txt: "   " }))).status, 422);
  assert.equal((await request("/comment/" + id, json({ txt: "a".repeat(1001) }))).status, 422);
  assert.equal((await request("/post/" + id, json({ details: { "bad.key": "text" } }))).status, 422);
  assert.equal((await request("/post/" + id, json({}))).status, 422);
  assert.equal((await request("/update_channel/" + id, json({ channelPicture: "https://user:secret@example.com/image.png" }))).status, 422);

  const logout = await request("/logout", { method: "POST", headers: { Cookie: cookie } });
  assert.equal(logout.status, 200);
  assert.equal((await request("/refresh", { headers: { Cookie: cookie } })).status, 401);
  const rejected = await request("/posts", { headers: auth(renewed.acTk) });
  assert.equal((await rejected.json()).code, "SESSION_EXPIRED");
  assert.equal((await request("/forgot_password", { method: "POST" })).status, 501);

  const malformed = await request("/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).message, "Invalid JSON body.");
  assert.equal((await request("/", { headers: { Origin: "https://unexpected.invalid" } })).status, 403);
});
