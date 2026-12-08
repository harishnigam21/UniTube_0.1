import express, { type RequestHandler } from "express";
import mongoose from "mongoose";
import { deleteComment, getComment, postComment, updateComment } from "../controllers/Comment.js";
import jwtVerifier, { optionalJwtVerifier } from "../middlewares/jwt/jwtVerifier.js";

const router = express.Router();
router.param("id", (_req, res, next, id: string) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(417).json({ success: false, message: "Invalid product ID format" });
  }
  next();
});

function validateText(field: "commentText" | "txt"): RequestHandler {
  return (req, res, next) => {
    const value = req.body?.[field];
    if (typeof value !== "string" || !value.trim() || value.trim().length > 1000) {
      return res.status(422).json({ success: false, message: "Enter a comment of 1 to 1000 characters." });
    }
    if (field === "commentText" && req.body.parent_id != null &&
        (typeof req.body.parent_id !== "string" || !mongoose.isObjectIdOrHexString(req.body.parent_id))) {
      return res.status(422).json({ success: false, message: "Invalid parent comment ID." });
    }
    req.body[field] = value.trim();
    next();
  };
}

router.route("/comment/:id")
  .get(optionalJwtVerifier, getComment)
  .post(jwtVerifier, validateText("commentText"), postComment)
  .patch(jwtVerifier, validateText("txt"), updateComment)
  .delete(jwtVerifier, deleteComment);

export default router;
