import express, { type RequestHandler } from "express";
import mongoose from "mongoose";
import { createChannel, deleteChannel, getChannel, getChannels, subscriberToggle, updateChannel, validateHandler } from "../controllers/Channel.js";
import jwtVerifier, { optionalJwtVerifier } from "../middlewares/jwt/jwtVerifier.js";
import { imageUpload } from "../middlewares/multer/Upload.js";
import { discardUploads } from "../utils/uploadFiles.js";

import { cloudinaryConfig } from "./Media.js";
import { HttpError } from "../middlewares/httpError.js";

const legacyUpload = (upload: RequestHandler): RequestHandler => (req, res, next) => {
  if (!req.is("multipart/form-data")) return next();
  if (cloudinaryConfig()) return next(new HttpError(415, "Upload media directly to Cloudinary."));
  return upload(req, res, next);
};

const router = express.Router();
const handlePattern = /^@[a-z0-9._-]{3,30}$/;
const uploadPicture = imageUpload.fields([{ name: "channelPicture", maxCount: 1 }]);

router.param("id", (_req, res, next, id: string) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(417).json({ success: false, message: "Invalid product ID format" });
  }
  next();
});
router.param("handler", (_req, res, next, handler: string) => {
  if (!handlePattern.test(handler)) {
    return res.status(422).json({ success: false, message: "Enter a valid channel handle beginning with @." });
  }
  next();
});

function validName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 4 && value.trim().length <= 100;
}

function validImageUrl(value: unknown): boolean {
  if (typeof value !== "string" || value.length > 2048 || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password &&
      /\.(?:png|jpe?g|gif|webp)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

const validateCreate: RequestHandler = async (req, res, next) => {
  const { channelName, channelHandler } = req.body ?? {};
  const files = Array.isArray(req.files) ? undefined : req.files;
  const reject = async (message: string) => {
    await discardUploads(req);
    return res.status(422).json({ message });
  };
  if (!validName(channelName)) return reject("Enter a channel name of 4 to 100 characters.");
  if (typeof channelHandler !== "string" || !handlePattern.test(channelHandler)) return reject("Enter a valid channel handle beginning with @.");
  if (!files?.channelPicture?.[0] && typeof req.body.channelPicture !== "string") return reject("A channel profile picture is required.");
  req.body.channelName = channelName.trim();
  next();
};

const validateUpdate: RequestHandler = (req, res, next) => {
  const { channelName, channelBanner, channelPicture, description } = req.body ?? {};
  const reject = (message: string) => res.status(422).json({ message });
  if (channelName !== undefined && !validName(channelName)) return reject("Enter a channel name of 4 to 100 characters.");
  if ([channelBanner, channelPicture].some((value) => value !== undefined && (cloudinaryConfig() ? typeof value !== "string" : !validImageUrl(value)))) {
    return reject("Channel images require a valid image URL.");
  }
  if (description !== undefined && (typeof description !== "string" || description.length > 1000)) {
    return reject("The description must be at most 1000 characters.");
  }
  if ([channelName, channelBanner, channelPicture, description].every((value) => value === undefined)) {
    return reject("No channel changes were provided.");
  }
  if (typeof channelName === "string") req.body.channelName = channelName.trim();
  next();
};

router.get("/my_channels", jwtVerifier, getChannels);
router.get("/channel/:handler", optionalJwtVerifier, getChannel);
router.post("/create_channel", jwtVerifier, legacyUpload(uploadPicture), validateCreate, createChannel);
router.delete("/delete_channel/:id", jwtVerifier, deleteChannel);
router.patch("/update_channel/:id", jwtVerifier, validateUpdate, updateChannel);
router.patch("/new_subscriber/:id", jwtVerifier, subscriberToggle);
router.get("/validatehandler/:handler", jwtVerifier, validateHandler);

export default router;
