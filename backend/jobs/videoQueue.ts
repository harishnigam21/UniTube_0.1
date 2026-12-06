import { Queue, type ConnectionOptions } from "bullmq";

export interface VideoJob {
  postId: string;
  user_id: string;
  channel_id: string;
  title: string;
  type: string;
  category: string;
  tags: string[];
  thumbnail: string;
  videoURL: string;
  streamURL?: string;
  description?: string;
  details: Record<string, string>;
}

export const videoQueueName = "video-processing";
export const videoQueueEnabled = Boolean(process.env.REDIS_URL);
export const redisPrefix = process.env.PROJECT_NAME?.trim() || "UniTube";

export function redisConnection(worker = false): ConnectionOptions {
  const url = new URL(process.env.REDIS_URL || "redis://localhost:6379");
  if (url.protocol !== "redis:" && url.protocol !== "rediss:") throw new Error("REDIS_URL must use redis:// or rediss://");
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
    ...(url.protocol === "rediss:" && { tls: { servername: url.hostname } }),
    maxRetriesPerRequest: worker ? null : 1,
    enableOfflineQueue: worker,
    connectTimeout: 4000,
  };
}

let queue: Queue<VideoJob> | undefined;
export function videoQueue() {
  if (!queue) {
    queue = new Queue<VideoJob>(videoQueueName, { prefix: redisPrefix, connection: redisConnection() });
    queue.on("error", (error) => console.error("Video queue:", error.message));
  }
  return queue;
}

export async function videoJobStatus(id: string) {
  const job = await videoQueue().getJob(id);
  if (!job) return null;
  const state = await job.getState();
  return {
    owner: job.data.user_id,
    state: state === "completed" ? "completed" : state === "failed" ? "failed" : state === "active" ? "processing" : "queued",
  };
}
