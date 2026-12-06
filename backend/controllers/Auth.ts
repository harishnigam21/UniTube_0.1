import type { Request, Response } from "express";
import Users from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { requireEnv } from "../config/env.js";
import { REFRESH_AGE, REFRESH_COOKIE, sessionCookieOptions, sessionHash, signAccessToken, signRefreshToken } from "../config/session.js";

const userFields = "firstname middlename lastname pic gender dob email channels subscription";
// Used for the same password verification work when an account does not exist.
const dummyPasswordHash = "$2b$12$LQv3c1yqBWVHxkd0LQ4YCOXfw0UjcCpx/rXHSmfWb0oKg1DCDvTDO";

export const LogIn = async (req: Request, res: Response) => {
  res.set("Cache-Control", "no-store");
  const input = req.body.email.trim();
  const email = input.toLowerCase();
  const user = await Users.findOne({ email: { $in: [email, input] } }).select("+password").lean();
  const valid = await bcrypt.compare(req.body.password, user?.password ?? dummyPasswordHash);
  if (!user || !valid) return res.status(401).json({ message: "The email or password is incorrect." });

  const id = String(user._id);
  const token = signRefreshToken(id);
  const session = sessionHash(token);
  const updated = await Users.findByIdAndUpdate(user._id, { $set: { refreshToken: session } }, { new: true })
    .select(userFields)
    .lean();
  if (!updated) return res.status(401).json({ message: "The email or password is incorrect." });

  res.cookie(REFRESH_COOKIE, token, { ...sessionCookieOptions(), maxAge: REFRESH_AGE });
  return res.json({ message: "Signed in successfully.", actk: signAccessToken(id, session), user: updated });
};

export const Register = async (req: Request, res: Response) => {
  const { firstname, middlename, lastname, gender, dob, email, mobileno, password } = req.body;
  const normalizedEmail = email.trim().toLowerCase();
  if (await Users.exists({ email: normalizedEmail })) return res.status(409).json({ message: "Email ID already exists." });

  try {
    await Users.create({
      firstname, middlename: middlename || "", lastname, gender, dob, email: normalizedEmail, mobileno,
      password: await bcrypt.hash(password, 12),
    });
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000 && error.keyPattern?.email) {
      return res.status(409).json({ message: "Email ID already exists." });
    }
    throw error;
  }
  return res.status(201).json({ message: "Account created." });
};

export const ForgotPassword = (_req: Request, res: Response) =>
  res.status(501).json({ message: "Password reset is currently unavailable." });

export const getSession = async (req: Request, res: Response) => {
  const userInfo = await Users.findById(req.user.id).select(userFields).lean();
  if (!userInfo) return res.status(401).json({ code: "SESSION_EXPIRED", message: "Sign in to continue." });
  return res.json({ userInfo });
};

export const handleRefresh = async (req: Request, res: Response) => {
  res.set("Cache-Control", "no-store");
  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  const endSession = () => {
    res.clearCookie(REFRESH_COOKIE, sessionCookieOptions());
    return res.status(401).json({ code: "SESSION_EXPIRED", message: "Sign in to continue." });
  };
  if (typeof token !== "string" || !token) {
    return res.status(401).json({ code: "SESSION_EXPIRED", message: "Sign in to continue." });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, requireEnv("REFRESH_TOKEN_KEY"), { algorithms: ["HS256"] });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return endSession();
    throw error;
  }
  if (typeof decoded === "string" || !mongoose.isObjectIdOrHexString(decoded.id)) return endSession();

  const session = sessionHash(token);
  const user = await Users.findOne({ _id: decoded.id, refreshToken: { $in: [session, token] } }).select(userFields).lean();
  if (!user) return endSession();
  return res.json({ acTk: signAccessToken(String(user._id), session), userInfo: user });
};

export const logOut = async (req: Request, res: Response) => {
  res.set("Cache-Control", "no-store");
  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  if (typeof token === "string" && token) {
    await Users.updateOne({ refreshToken: { $in: [sessionHash(token), token] } }, { $unset: { refreshToken: "" } });
  }
  res.clearCookie(REFRESH_COOKIE, sessionCookieOptions());
  return res.json({ status: true });
};
