import express from "express";
import mongoose from "mongoose";
import { postLike, postDislike } from "../controllers/PostInteraction.js";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";

const router = express.Router();
router.param("id", (_req, res, next, id: string) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(417).json({ success: false, message: "Invalid product ID format" });
  }
  next();
});

router.patch("/like/:id", jwtVerifier, postLike);
router.patch("/dislike/:id", jwtVerifier, postDislike);

export default router;
