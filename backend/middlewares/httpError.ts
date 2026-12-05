import type { ErrorRequestHandler } from "express";
import multer from "multer";
import mongoose from "mongoose";

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export const httpErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message: error.message });
  }
  if (error.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid JSON body." });
  if (error.type === "entity.too.large") return res.status(413).json({ message: "Request body is too large." });
  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    return res.status(422).json({ message: "Invalid request data." });
  }
  if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
    return res.status(409).json({ message: "This record already exists." });
  }
  console.error("Unhandled API error:", error instanceof Error ? error.name : "UnknownError");
  return res.status(500).json({ message: "Internal server error." });
};
