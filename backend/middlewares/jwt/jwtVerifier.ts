import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../../models/User.js";
import { requireEnv } from "../../config/env.js";
import { sessionHash } from "../../config/session.js";

const jwtVerifier: RequestHandler = async (req, res, next) => {
  const header = req.get("Authorization");
  if (!header) return res.status(401).json({ code: "AUTH_REQUIRED", message: "Sign in to continue." });
  const token = /^Bearer (\S+)$/i.exec(header)?.[1];
  if (!token) return res.status(401).json({ code: "INVALID_ACCESS_TOKEN", message: "Invalid access token." });
  try {
    const decoded = jwt.verify(token, requireEnv("ACCESS_TOKEN_KEY"), { algorithms: ["HS256"] });
    if (typeof decoded === "string" || typeof decoded.id !== "string" || !mongoose.isObjectIdOrHexString(decoded.id)) {
      return res.status(401).json({ code: "INVALID_ACCESS_TOKEN", message: "Invalid access token." });
    }
    // Older tokens are upgraded through the existing refresh session.
    if (typeof decoded.session !== "string") {
      return res.status(401).json({ code: "TOKEN_EXPIRED", message: "Renew your session." });
    }
    const user = await User.findById(decoded.id).select("email firstname lastname historyPaused +refreshToken").lean();
    const session = user?.refreshToken;
    if (!user || !session || (session !== decoded.session && sessionHash(session) !== decoded.session)) {
      return res.status(401).json({ code: "SESSION_EXPIRED", message: "Sign in to continue." });
    }
    req.user = { id: decoded.id, email: user.email, firstname: user.firstname, lastname: user.lastname, historyPaused: user.historyPaused };
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ code: "TOKEN_EXPIRED", message: "Access token expired." });
    }
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({ code: "INVALID_ACCESS_TOKEN", message: "Invalid access token." });
    }
    next(error);
  }
};
export const optionalJwtVerifier: RequestHandler = (req, res, next) => {
  if (!req.get("Authorization")) return next();
  return jwtVerifier(req, res, next);
};

export default jwtVerifier;
