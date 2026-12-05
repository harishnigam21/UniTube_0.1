import type { Server } from "node:http";
import jwt from "jsonwebtoken";
import { QueueEvents } from "bullmq";
import { WebSocket, WebSocketServer } from "ws";
import { whitelist } from "../config/whitelist.js";
import { requireEnv } from "../config/env.js";
import { redisConnection, redisPrefix, videoQueueName, videoJobStatus } from "./videoQueue.js";

export function videoTicket(id: string, owner: string) {
  return jwt.sign({ job: id, owner }, requireEnv("ACCESS_TOKEN_KEY"), { algorithm: "HS256", audience: "video-job", expiresIn: "15m" });
}

export function attachVideoSocket(server: Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  const events = new QueueEvents(videoQueueName, { connection: redisConnection(true), prefix: redisPrefix });
  events.on("error", (error) => console.error("Video events:", error.message));
  const subscriptions = new Map<string, Set<WebSocket>>();

  function notify(jobId: string, state: string) {
    for (const ws of subscriptions.get(jobId) ?? []) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ state }));
    }
  }
  events.on("active", ({ jobId }) => notify(jobId, "processing"));
  events.on("completed", ({ jobId }) => notify(jobId, "completed"));
  events.on("failed", ({ jobId }) => notify(jobId, "failed"));

  server.on("upgrade", (req, socket, head) => {
    if (req.url !== "/ws/video-jobs" || !req.headers.origin || !whitelist.includes(req.headers.origin)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });

  wss.on("connection", (ws) => {
    const timer = setTimeout(() => ws.close(1008), 5000);
    let subscription: string | undefined;
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearTimeout(timer);
      if (!subscription) return;
      const listeners = subscriptions.get(subscription);
      listeners?.delete(ws);
      if (!listeners?.size) subscriptions.delete(subscription);
    });
    ws.once("message", async (message) => {
      try {
        const decoded = jwt.verify(message.toString(), requireEnv("ACCESS_TOKEN_KEY"), {
          algorithms: ["HS256"], audience: "video-job",
        });
        if (typeof decoded === "string" || typeof decoded.job !== "string" || typeof decoded.owner !== "string") return ws.close(1008);
        const id = decoded.job;
        const listeners = subscriptions.get(id) ?? new Set<WebSocket>();
        subscription = id;
        subscriptions.set(id, listeners);
        listeners.add(ws);
        const status = await videoJobStatus(id);
        if (!status || status.owner !== decoded.owner) return ws.close(1008);
        clearTimeout(timer);
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ state: status.state }));
      } catch {
        ws.close(1008);
      }
    });
  });
  server.once("close", () => {
    for (const ws of wss.clients) ws.terminate();
    wss.close();
    void events.close().catch(() => undefined);
  });
}
