import { createHash, randomUUID } from "node:crypto";
import { Router } from "express";
import mongoose from "mongoose";
import Channel from "../models/Channel.js";
import User from "../models/User.js";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";
import { HttpError } from "../middlewares/httpError.js";

const formats = {
  image: ["jpg", "jpeg", "png", "webp", "avif"],
  video: ["mp4", "webm", "mov", "wav"],
};

const hlsTransform = "sp_hd";
const posterTransform = "c_limit,so_0,w_640";

export const postTypes = new Set(["video", "short", "audio", "news", "podcast", "playlist", "course"]);

function mediaFolder(user: string, field: string, postType?: unknown) {
  const project = process.env.PROJECT_NAME?.trim();
  if (!project || !/^[a-z0-9][a-z0-9 _-]{0,79}$/i.test(project)) {
    throw new HttpError(503, "Configure a valid PROJECT_NAME for media uploads.");
  }

  switch (field) {
    case "videoURL":
    case "thumbnail": {
      const type = typeof postType === "string" ? postType.toLowerCase() : "";
      if (!postTypes.has(type)) throw new HttpError(422, "Invalid post type.");
      return `${project}/post upload/${user}/${type}`;
    }
    case "pic":
      return `${project}/profile/${user}/pic`;
    case "channelPicture":
      return `${project}/channel/${user}/pic`;
    case "channelBanner":
      return `${project}/channel/${user}/banner`;
    default:
      throw new HttpError(422, "Invalid media field.");
  }
}

export function cloudinaryConfig() {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  return cloud && /^[\w-]+$/.test(cloud) && key && secret ? { cloud, key, secret } : null;
}

export async function verifyMedia(value: unknown, user: string, field: string, postType?: unknown) {
  const config = cloudinaryConfig();
  if (!config) throw new HttpError(503, "Media uploads are unavailable.");
  const prefix = mediaFolder(user, field, postType) + "/" + field + "-";
  if (typeof value !== "string" || !value.startsWith(prefix) || !/^[0-9a-f-]{36}$/.test(value.slice(prefix.length))) {
    throw new HttpError(422, "Invalid media upload.");
  }
  const type = field === "videoURL" ? "video" : "image";
  const base = "https://api.cloudinary.com/v1_1/" + config.cloud;
  const authorization = "Basic " + Buffer.from(config.key + ":" + config.secret).toString("base64");
  const resource = new URL(base + "/resources/" + type + "/upload/" + encodeURIComponent(value));
  if (type === "video") resource.searchParams.set("media_metadata", "true");
  const response = await fetch(resource, {
    headers: { authorization },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => { throw new HttpError(503, "Could not reach Cloudinary."); });
  if (response.status === 404) throw new HttpError(422, "Uploaded media was not found.");
  if (!response.ok) throw new HttpError(503, "Could not verify uploaded media.");
  const asset = await response.json();
  const rawDuration = asset.duration ?? asset.media_metadata?.duration;
  const duration = rawDuration === null || rawDuration === undefined || rawDuration === "" ? NaN : Number(rawDuration);
  const limit = (type === "video" ? 512 : 5) * 1024 * 1024;
  if (asset.public_id !== value || !formats[type].includes(asset.format) ||
      !Number.isFinite(asset.bytes) || asset.bytes <= 0 || asset.bytes > limit ||
      (type === "video" && (!Number.isFinite(duration) || duration < 0))) {
    throw new HttpError(422, "Uploaded media does not meet format or size requirements.");
  }
  const baseURL = "https://res.cloudinary.com/" + config.cloud + "/" + type + "/upload/";
  const assetPath = "v" + Number(asset.version) + "/" + value.split("/").map(encodeURIComponent).join("/");
  const hasVideoFrames = type === "video" && asset.width > 0 && asset.height > 0 && asset.format !== "wav";
  return {
    url: baseURL + assetPath + "." + asset.format,
    duration,
    streamURL: hasVideoFrames ? baseURL + hlsTransform + "/" + assetPath + ".m3u8" : undefined,
    posterURL: hasVideoFrames ? baseURL + posterTransform + "/" + assetPath + ".jpg" : undefined,
  };
}

const router = Router();
router.post("/media/sign", jwtVerifier, async (req, res) => {
  const config = cloudinaryConfig();
  if (!config) throw new HttpError(503, "Media uploads are unavailable.");
  const { field, channelId, postType, generateThumbnail, audioOnly } = req.body ?? {};
  if (!["videoURL", "thumbnail", "channelPicture", "channelBanner", "pic"].includes(field)) {
    throw new HttpError(422, "Invalid media field.");
  }
  if (field === "videoURL" || channelId !== undefined) {
    if (!mongoose.isObjectIdOrHexString(channelId) || !await Channel.exists({ _id: channelId, user_id: req.user.id })) {
      throw new HttpError(404, "Channel not found.");
    }
  }
  const type = field === "videoURL" ? "video" : "image";
  const folder = mediaFolder(req.user.id, field, postType);
  res.json(signMediaUpload(config, type, folder, field, generateThumbnail === true, audioOnly === true));
});

export function signMediaUpload(
  config: NonNullable<ReturnType<typeof cloudinaryConfig>>,
  type: keyof typeof formats,
  folder: string,
  field: string,
  generateThumbnail: boolean,
  audioOnly: boolean,
) {
  const eager = type === "video" && !audioOnly
    ? [hlsTransform + "/m3u8", ...(generateThumbnail ? [posterTransform + "/jpg"] : [])].join("|")
    : null;
  const params = {
    allowed_formats: formats[type].join(","),
    asset_folder: folder,
    ...(eager ? { eager, eager_async: "true" } : {}),
    overwrite: "false",
    public_id: folder + "/" + field + "-" + randomUUID(),
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const signedFields = Object.entries(params).map(([key, value]) => key + "=" + value).sort().join("&");
  const signature = createHash("sha256").update(signedFields + config.secret).digest("hex");
  return {
    endpoint: "https://api.cloudinary.com/v1_1/" + config.cloud + "/" + type + "/upload",
    params: { ...params, api_key: config.key, signature },
  };
}

router.patch("/profile/picture", jwtVerifier, async (req, res) => {
  const { url } = await verifyMedia(req.body?.pic, req.user.id, "pic");
  const user = await User.findByIdAndUpdate(req.user.id, { $set: { pic: url } }, { new: true }).select("pic");
  if (!user) throw new HttpError(404, "User not found.");
  res.json({ pic: user.pic });
});

export default router;
