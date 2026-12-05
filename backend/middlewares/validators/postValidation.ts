import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { discardUploads } from "../../utils/uploadFiles.js";

const allowedTypes = ["video", "short", "audio", "news", "podcast", "playlist", "course"];

export function parseDetails(value: unknown): Record<string, string> | null {
  try {
    const parsed: unknown = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const entries = Object.entries(parsed);
    if (entries.length > 40 || entries.some(([key, text]) =>
      !key || key.length > 80 || key.startsWith("$") || key.includes(".") ||
      ["__proto__", "constructor", "prototype"].includes(key) ||
      typeof text !== "string" || text.length > 500)) return null;
    return Object.fromEntries(entries);
  } catch {
    return null;
  }
}

export function parseTags(value: unknown): string[] | null {
  if (typeof value !== "string") return null;
  const tags = [...new Set(value.split(",").map((tag) => tag.trim()).filter(Boolean))];
  return tags.length && tags.length <= 30 && tags.every((tag) => tag.length <= 80) ? tags : null;
}

const postValidation: RequestHandler = async (req, res, next) => {
  const { channel_id, title, type, category, tags, description, details } = req.body ?? {};
  const files = Array.isArray(req.files) ? undefined : req.files;
  const reject = async (message: string, status = 422) => {
    await discardUploads(req);
    return res.status(status).json({ message });
  };

  if (!mongoose.isObjectIdOrHexString(channel_id)) return reject("Invalid channel ID.");
  if (typeof title !== "string" || title.trim().length < 3 || title.length > 200) return reject("Enter a title of 3 to 200 characters.");
  if (typeof type !== "string" || !allowedTypes.includes(type.toLowerCase())) return reject("Invalid post type.");
  if (typeof category !== "string" || category.trim().length < 2 || category.length > 80) return reject("Enter a valid category.");
  const cleanedTags = parseTags(tags);
  if (!cleanedTags) return reject("Enter between 1 and 30 valid tags.");
  if (!files?.thumbnail?.[0] || !files?.videoURL?.[0]) return reject("A thumbnail and video are required.");
  if (files.thumbnail[0].size > 5 * 1024 * 1024) return reject("The thumbnail must be at most 5 MB.", 413);
  if (description !== undefined && (typeof description !== "string" || description.length > 500)) return reject("The description must be at most 500 characters.");
  const cleanedDetails = details === undefined ? {} : parseDetails(details);
  if (!cleanedDetails) return reject("Details must be a valid object of text values.");
  req.body.tags = cleanedTags;
  req.body.details = cleanedDetails;
  next();
};
export default postValidation;
