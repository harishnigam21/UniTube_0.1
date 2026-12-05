import type { RequestHandler } from "express";
import { discardUploads } from "../../utils/uploadFiles.js";
import { parseDetails, parseTags } from "./postValidation.js";

const postUpdateValidation: RequestHandler = async (req, res, next) => {
  const { category, tags, description, details } = req.body ?? {};
  const reject = async (message: string) => {
    await discardUploads(req);
    return res.status(422).json({ message });
  };
  if (category !== undefined && (typeof category !== "string" || category.trim().length < 2 || category.length > 80)) {
    return reject("Enter a valid category.");
  }
  if (description !== undefined && (typeof description !== "string" || description.length > 500)) {
    return reject("The description must be at most 500 characters.");
  }
  if (tags !== undefined) {
    const parsed = parseTags(tags);
    if (!parsed) return reject("Enter between 1 and 30 valid tags.");
    req.body.tags = parsed;
  }
  if (details !== undefined) {
    const parsed = parseDetails(details);
    if (!parsed) return reject("Details must be a valid object of text values.");
    req.body.details = parsed;
  }
  next();
};
export default postUpdateValidation;
