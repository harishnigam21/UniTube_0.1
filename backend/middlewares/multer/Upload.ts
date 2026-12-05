import { randomUUID } from "node:crypto";
import multer from "multer";
import { HttpError } from "../httpError.js";

const images: Record<string, string> = {
  "image/jpeg": ".jpg", "image/jpg": ".jpg", "image/png": ".png",
  "image/webp": ".webp", "image/avif": ".avif",
};
const videos: Record<string, string> = {
  "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov", "video/mov": ".mov",
  "video/wav": ".wav", "audio/wav": ".wav",
};

function fileExtension(file: Express.Multer.File) {
  const allowed = file.fieldname === "videoURL" ? videos : images;
  return Object.hasOwn(allowed, file.mimetype) ? allowed[file.mimetype] : undefined;
}

const storage = multer.diskStorage({
  destination: "uploads/",
  filename: (_req, file, cb) => cb(null, file.fieldname + "-" + randomUUID() + fileExtension(file)),
});

const maxVideoBytes = 512 * 1024 * 1024;
const uploadOptions: multer.Options = {
  storage,
  limits: { fileSize: maxVideoBytes, files: 2, fields: 16, fieldSize: 32 * 1024, parts: 18 },
  fileFilter: (_req, file, cb) => {
    if (!fileExtension(file)) return cb(new HttpError(415, "Unsupported media format for " + file.fieldname + "."));
    cb(null, true);
  },
};

export const upload = multer(uploadOptions);
export const imageUpload = multer({
  ...uploadOptions,
  limits: { ...uploadOptions.limits, fileSize: 5 * 1024 * 1024, files: 1 },
});
