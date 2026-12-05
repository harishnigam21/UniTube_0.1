import express from "express";
import mongoose from "mongoose";
import { commentLike, commentDislike } from "../controllers/CommentInteraction.js";
import jwtVerifier from "../middlewares/jwt/jwtVerifier.js";

const router = express.Router();
router.param("id", (_req, res, next, id: string) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(417).json({ success: false, message: "Invalid product ID format" });
  }
  next();
});

router.patch("/clike/:id", jwtVerifier, commentLike);
router.patch("/cdislike/:id", jwtVerifier, commentDislike);

export default router;
