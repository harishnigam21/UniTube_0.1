import express, { type RequestHandler } from "express";
import mongoose from "mongoose";
import { createPost, deletePost, getPost, updatePost, getMorePost, getVideoJob, startPostView, recordPostView } from "../controllers/Post.js";
import jwtVerifier, { optionalJwtVerifier } from "../middlewares/jwt/jwtVerifier.js";
import { imageUpload, upload } from "../middlewares/multer/Upload.js";
import { discardUploads } from "../utils/uploadFiles.js";

import { cloudinaryConfig, postTypes } from "./Media.js";
import { HttpError } from "../middlewares/httpError.js";

const legacyUpload = (upload: RequestHandler): RequestHandler => (req, res, next) => {
  if (!req.is("multipart/form-data")) return next();
  if (cloudinaryConfig()) return next(new HttpError(415, "Upload media directly to Cloudinary."));
  return upload(req, res, next);
};

const router = express.Router();
const uploadPost = upload.fields([{ name: "thumbnail", maxCount: 1 }, { name: "videoURL", maxCount: 1 }]);
const uploadThumbnail = imageUpload.single("thumbnail");

router.param("id", (_req, res, next, id: string) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(417).json({ success: false, message: "Invalid product ID format" });
  }
  next();
});

function parseDetails(value: unknown): Record<string, string> | null {
  try {
    const parsed: unknown = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const entries = Object.entries(parsed);
    if (entries.length > 40 || entries.some(([key, text]) =>
      !key.trim() || key.length > 80 || key.startsWith("$") || /[.\0]/.test(key) ||
      ["__proto__", "constructor", "prototype"].includes(key) ||
      typeof text !== "string" || text.length > 500)) return null;
    return Object.fromEntries(entries);
  } catch {
    return null;
  }
}

function validatePostBody(create: boolean): RequestHandler {
  return async (req, res, next) => {
    const body = req.body ?? {};
    const reject = async (message: string, status = 422) => {
      await discardUploads(req);
      return res.status(status).json({ message });
    };

    if (create) {
      const files = Array.isArray(req.files) ? undefined : req.files;
      if (typeof body.channel_id !== "string" || !mongoose.isObjectIdOrHexString(body.channel_id)) return reject("Invalid channel ID.");
      if (typeof body.title !== "string" || body.title.trim().length < 3 || body.title.length > 200) return reject("Enter a title of 3 to 200 characters.");
      if (typeof body.type !== "string" || !postTypes.has(body.type.toLowerCase())) return reject("Invalid post type.");
      if (req.is("multipart/form-data")) {
        if (!files?.thumbnail?.[0] || !files?.videoURL?.[0]) return reject("A thumbnail and video are required.");
      } else if (typeof body.videoURL !== "string" || !body.videoURL ||
        (body.thumbnail !== undefined && (typeof body.thumbnail !== "string" || !body.thumbnail))) {
        return reject("A valid video upload and optional thumbnail are required.");
      }
      if ((files?.thumbnail?.[0]?.size ?? 0) > 5 * 1024 * 1024) return reject("The thumbnail must be at most 5 MB.", 413);
    } else if (!req.file && body.thumbnail === undefined && ["category", "tags", "description", "details"].every((field) => body[field] === undefined)) {
      return reject("No post changes were provided.");
    }

    if (create || body.category !== undefined) {
      if (typeof body.category !== "string" || body.category.trim().length < 2 || body.category.length > 80) return reject("Enter a valid category.");
    }
    if (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 500)) {
      return reject("The description must be at most 500 characters.");
    }
    if (create || body.tags !== undefined) {
      const rawTags: unknown = body.tags;
      if (typeof rawTags !== "string") return reject("Enter between 1 and 30 valid tags.");
      const tags = [...new Set(rawTags.split(",").map((tag) => tag.trim()).filter(Boolean))];
      if (!tags.length || tags.length > 30 || tags.some((tag) => tag.length > 80)) return reject("Enter between 1 and 30 valid tags.");
      req.body.tags = tags;
    }
    if (create || body.details !== undefined) {
      const details = body.details === undefined ? {} : parseDetails(body.details);
      if (!details) return reject("Details must be a valid object of text values.");
      req.body.details = details;
    }
    next();
  };
}

const validateFeed: RequestHandler = (req, res, next) => {
  const { cursor, category, type, q, limit, channel, personalized } = req.query;
  const reject = (message: string) => res.status(400).json({ message });
  if (cursor !== undefined) {
    const [timestamp, id, extra] = typeof cursor === "string" && cursor.length <= 80 ? cursor.split("|") : [];
    if (!timestamp || Number.isNaN(Date.parse(timestamp)) ||
        (id !== undefined && !mongoose.isObjectIdOrHexString(id)) || extra !== undefined) return reject("Invalid cursor.");
  }
  if (channel !== undefined && (typeof channel !== "string" || !mongoose.isObjectIdOrHexString(channel))) return reject("Invalid channel ID.");
  if (limit !== undefined && (typeof limit !== "string" || !/^\d+$/.test(limit) || !Number.isSafeInteger(Number(limit)) || Number(limit) < 1)) {
    return reject("Limit must be a positive integer.");
  }
  if (type !== undefined && (typeof type !== "string" || !(postTypes.has(type) || type === "live" || type === "post"))) return reject("Invalid post type.");
  if (category !== undefined && (typeof category !== "string" || category.length > 80)) return reject("Invalid category.");
  if (personalized !== undefined && personalized !== "1") return reject("Invalid personalization flag.");
  if (q !== undefined && (typeof q !== "string" || q.length > 150)) return reject("Search must be at most 150 characters.");
  next();
};

router.route("/post/:id")
  .get(optionalJwtVerifier, getPost)
  .delete(jwtVerifier, deletePost)
  .patch(jwtVerifier, legacyUpload(uploadThumbnail), validatePostBody(false), updatePost);
router.post("/post/:id/view/start", optionalJwtVerifier, (req, res, next) => {
  const playbackId = req.body?.playbackId;
  if (typeof playbackId !== "string" || !/^[a-f0-9]{32}$/.test(playbackId)) {
    return res.status(400).json({ message: "Invalid playback ID." });
  }
  next();
}, startPostView);

router.post("/post/:id/view", optionalJwtVerifier, (req, res, next) => {
  const ticket = req.body?.ticket;
  if (typeof ticket !== "string" || ticket.length > 1024 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(ticket)) {
    return res.status(400).json({ message: "Invalid playback ticket." });
  }
  next();
}, recordPostView);

router.get("/posts", optionalJwtVerifier, validateFeed, getMorePost);
router.get("/post-jobs/:id", jwtVerifier, getVideoJob);
router.post("/create_post", jwtVerifier, legacyUpload(uploadPost), validatePostBody(true), createPost);

export default router;
