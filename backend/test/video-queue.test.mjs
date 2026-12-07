import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { Worker } from "bullmq";
import Redis from "ioredis";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { WebSocket } from "ws";

test("Redis video upload publishes once and delivers an authenticated update", {
  skip: !process.env.REDIS_TEST_URL,
  timeout: 30_000,
}, async (t) => {
  process.env.REDIS_URL = process.env.REDIS_TEST_URL;
  process.env.PROJECT_NAME = "UniTube-test-" + process.pid;
  process.env.ACCESS_TOKEN_KEY = "queue-test-key";
  await mkdir("uploads", { recursive: true });
  const [{ default: app }, { default: User }, { default: Channel }, { default: Post },
    { attachVideoSocket }, queueModule, { processVideo }, { discardUploads }] = await Promise.all([
    import("../dist/app.js"), import("../dist/models/User.js"), import("../dist/models/Channel.js"),
    import("../dist/models/Post.js"), import("../dist/jobs/videoSocket.js"), import("../dist/jobs/videoQueue.js"),
    import("../dist/jobs/processVideo.js"), import("../dist/utils/uploadFiles.js"),
  ]);
  const { videoQueue, videoQueueName, redisPrefix, redisConnection } = queueModule;
  const id = new mongoose.Types.ObjectId().toString();
  const signedToken = jwt.sign({ id, session: "session" }, process.env.ACCESS_TOKEN_KEY, { expiresIn: "10m" });
  t.mock.method(User, "findById", () => ({
    select() { return this; },
    lean: async () => ({ _id: id, email: "fixture@example.com", firstname: "Test", lastname: "User", refreshToken: "session" }),
  }));
  t.mock.method(Channel, "exists", async () => ({ _id: id }));
  t.mock.method(Channel, "findOneAndUpdate", () => ({ select() { return this; }, async lean() { return { subscribers: [], channelName: "Test" }; } }));
  t.mock.method(mongoose, "startSession", async () => ({
    withTransaction: async (operation) => operation(),
    endSession: async () => {},
  }));
  const recorded = [];
  t.mock.method(Post, "exists", ({ _id }) => {
    const result = Promise.resolve(recorded.some((post) => post._id === _id));
    result.session = () => result;
    return result;
  });
  t.mock.method(Post, "create", async (rows) => {
    recorded.push(...rows);
    return rows;
  });

  const server = app.listen(0, "127.0.0.1");
  const queue = videoQueue();
  const origin = "http://localhost:3000";
  attachVideoSocket(server);
  let worker, socket, job;
  t.after(async () => {
    socket?.terminate();
    await worker?.close();
    if (job) {
      await discardUploads({ files: [{ path: job.data.videoURL }, { path: job.data.thumbnail }] });
    }
    await queue.obliterate({ force: true });
    await queue.close();
    await new Promise((done) => server.close(done));
  });
  await once(server, "listening");
  await queue.waitUntilReady();
  const base = "http://127.0.0.1:" + server.address().port;

  const wav = Buffer.alloc(44 + 16000);
  wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(16000, 40);

  const form = new FormData();
  for (const [key, value] of Object.entries({ channel_id: id, title: "Test upload", type: "video", category: "Test", tags: "test", details: "{}" })) {
    form.set(key, value);
  }
  form.set("thumbnail", new Blob(["test image"], { type: "image/png" }), "thumbnail.png");
  form.set("videoURL", new Blob([wav], { type: "audio/wav" }), "video.wav");
  const headers = { Authorization: "Bearer " + signedToken };
  const upload = await fetch(base + "/create_post", { method: "POST", headers, body: form });
  assert.equal(upload.status, 202);
  const { jobId, ticket } = await upload.json();
  job = await queue.getJob(jobId);
  assert.equal(await job.getState(), "waiting");

  const redis = new Redis(process.env.REDIS_TEST_URL);
  t.after(() => redis.disconnect());
  const keys = await redis.keys(redisPrefix + "*");
  assert.ok(keys.includes(redisPrefix + ":" + videoQueueName + ":wait"));
  assert.ok(keys.includes(redisPrefix + ":" + videoQueueName + ":events"));
  assert.deepEqual(await redis.keys("bull:" + videoQueueName + ":*"), []);

  socket = new WebSocket(base.replace("http:", "ws:") + "/ws/video-jobs", { origin });
  let queued, completed;
  const initial = new Promise((done) => { queued = done; });
  const terminal = new Promise((done) => { completed = done; });
  socket.on("message", (message) => {
    const { state } = JSON.parse(message);
    if (state === "queued") queued();
    if (state === "failed" || state === "completed") completed(state);
  });
  await once(socket, "open");
  socket.send(ticket);
  await initial;

  worker = new Worker(videoQueueName, async (item) => {
    await processVideo(item.data);
    await processVideo(item.data);
  }, { prefix: redisPrefix, connection: redisConnection(true) });
  assert.equal(await terminal, "completed");
  assert.equal(recorded.length, 1);
  const status = await fetch(base + "/post-jobs/" + jobId, { headers });
  assert.deepEqual(await status.json(), { state: "completed" });
});
