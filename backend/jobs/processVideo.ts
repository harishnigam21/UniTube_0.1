import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffprobe from "@ffprobe-installer/ffprobe";
import { UnrecoverableError } from "bullmq";
import mongoose from "mongoose";
import Channel from "../models/Channel.js";
import Notification from "../models/Notification.js";
import Post from "../models/Post.js";
import { getNextDate } from "../utils/getDate.js";
import formatDuration from "../utils/getTime.js";
import { removeUpload } from "../utils/uploadFiles.js";
import type { VideoJob } from "./videoQueue.js";

export class InvalidVideo extends UnrecoverableError {}

const probe = promisify(execFile);

export async function processVideo(job: VideoJob, verifiedDuration?: number) {
  if (await Post.exists({ _id: job.postId })) return;
  let duration = verifiedDuration;
  try {
    if (duration === undefined) {
      const { stdout } = await probe(ffprobe.path, [
        "-v", "error",
        "-protocol_whitelist", "file",
        "-format_whitelist", "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,wav",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        job.videoURL,
      ], { timeout: 30_000, maxBuffer: 64 * 1024, windowsHide: true });
      duration = stdout.trim() ? Math.floor(Number(stdout.trim())) : NaN;
    }
    if (!Number.isFinite(duration) || duration < 0) throw new Error("Invalid duration");
  } catch {
    await Promise.all([removeUpload(job.thumbnail), removeUpload(job.videoURL)]);
    throw new InvalidVideo("Unable to read the video duration.");
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (await Post.exists({ _id: job.postId }).session(session)) return;
      const channel = await Channel.findOneAndUpdate({ _id: job.channel_id, user_id: job.user_id }, { $set: { updatedAt: new Date() } }, { session }).select("subscribers channelName").lean();
      if (!channel) throw new InvalidVideo("The destination channel no longer exists.");
      const { postId, ...fields } = job;
      await Post.create([{ ...fields, _id: postId, postedAt: getNextDate(), duration: formatDuration(duration) }], { session });
      const recipients = [...new Set((channel.subscribers ?? []).map(String))].filter((id) => id !== job.user_id);
      if (recipients.length) {
        await Notification.insertMany(recipients.map((recipient) => ({
          recipient, post_id: postId, postType: job.type, title: job.title, channelName: channel.channelName,
        })), { session });
      }
    });
  } catch (error) {
    if (error instanceof InvalidVideo) await Promise.all([removeUpload(job.thumbnail), removeUpload(job.videoURL)]);
    throw error;
  } finally {
    await session.endSession();
  }
}
