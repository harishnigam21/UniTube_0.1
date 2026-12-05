import "dotenv/config";
import { Worker } from "bullmq";
import mongoose from "mongoose";
import connectDB from "./DB/DBConnection.js";
import { processVideo } from "./jobs/processVideo.js";
import { redisConnection, redisPrefix, videoQueueEnabled, videoQueueName, type VideoJob } from "./jobs/videoQueue.js";

if (!videoQueueEnabled) throw new Error("Set REDIS_URL before starting the video worker.");
await connectDB();
if (mongoose.connection.readyState !== 1) throw new Error("MongoDB is unavailable.");
const worker = new Worker<VideoJob>(videoQueueName, (job) => processVideo(job.data), {
  prefix: redisPrefix,
  connection: redisConnection(true),
  concurrency: 2,
});
worker.on("error", (error) => console.error("Video worker:", error.message));
worker.on("failed", (job, error) => console.error("Video job failed", job?.id, error.name));
console.log("Video worker listening on", redisPrefix + ":" + videoQueueName);
async function shutdown() {
  await worker.close();
  await mongoose.disconnect();
}
process.once("SIGTERM", () => void shutdown());
process.once("SIGINT", () => void shutdown());
