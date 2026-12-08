import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import Users from "../models/User.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { requireEnv } from "../config/env.js";
import { firebaseProof } from "../config/firebase.js";
import { normalizeStoredPhone } from "../utils/phoneNumber.js";
import { consumeEmailCode, sendEmailCode } from "../utils/emailCode.js";
import { REFRESH_AGE, REFRESH_COOKIE, sessionCookieOptions, sessionHash, signAccessToken, signRefreshToken } from "../config/session.js";

export const userFields = "firstname middlename lastname pic gender dob email channels subscription";
// Used for the same password verification work when an account does not exist.
const dummyPasswordHash = "$2b$12$LQv3c1yqBWVHxkd0LQ4YCOXfw0UjcCpx/rXHSmfWb0oKg1DCDvTDO";

export const LogIn = async (req: Request, res: Response) => {
  res.set("Cache-Control", "no-store");
  const input = req.body.email.trim();
  const email = input.toLowerCase();
  const user = await Users.findOne({ email: { $in: [email, input] } }).select("+password").lean();
  const valid = await bcrypt.compare(req.body.password, user?.password ?? dummyPasswordHash);
  if (!user?.password || !valid) return res.status(401).json({ message: "The email or password is incorrect." });

  return issueSession(user._id, res, user.password);
};

async function issueSession(userId: mongoose.Types.ObjectId, res: Response, passwordHash?: string) {
  const id = String(userId);
  const token = signRefreshToken(id);
  const session = sessionHash(token);
  const filter = passwordHash ? { _id: userId, password: passwordHash } : { _id: userId };
  const updated = await Users.findOneAndUpdate(filter, { $set: { refreshToken: session } }, { new: true })
    .select(userFields)
    .lean();
  if (!updated) return res.status(401).json({ message: "The email or password is incorrect." });

  res.cookie(REFRESH_COOKIE, token, { ...sessionCookieOptions(), maxAge: REFRESH_AGE });
  return res.json({ message: "Signed in successfully.", actk: signAccessToken(id, session), user: updated });
}

const emailAccount = (email: string) => Users.findOne({ email }).collation({ locale: "en", strength: 2 });
const invalidProof = { message: "Verification failed. Check the details and request a new code if needed." };

export const RequestEmailCode = async (req: Request, res: Response) => {
  const { email, purpose, phoneToken } = req.body;
  const address = email.trim().toLowerCase();
  if (purpose === "register") {
    if (!(await firebaseProof(phoneToken, "phone"))?.phone_number) return res.status(422).json(invalidProof);
    await sendEmailCode("register", address);
  } else {
    const user = await emailAccount(address).select("+mobileno").lean();
    if (user && !normalizeStoredPhone(user.mobileno)) await sendEmailCode("reset", address);
  }
  return res.json({ message: "If this address is eligible, a code will be sent." });
};

export const Register = async (req: Request, res: Response) => {
  const { firstname, middlename, lastname, gender, dob, email, mobileno, password, phoneToken, emailCode, googleToken } = req.body;
  const normalizedEmail = email.trim().toLowerCase();
  const phone = normalizeStoredPhone(mobileno);
  if ((await firebaseProof(phoneToken, "phone"))?.phone_number !== phone) return res.status(422).json(invalidProof);
  const google = googleToken ? await firebaseProof(googleToken, "google.com") : null;
  if (googleToken && (!google?.email_verified || google.email?.toLowerCase() !== normalizedEmail)) {
    return res.status(422).json(invalidProof);
  }
  if (await emailAccount(normalizedEmail).select("_id").lean()) return res.status(409).json({ message: "Email ID already exists." });
  const hash = await bcrypt.hash(google ? randomBytes(32).toString("hex") : password, 12);

  try {
    const user = await mongoose.connection.transaction(async (session) => {
      if (!google && !await consumeEmailCode("register", normalizedEmail, emailCode, session)) return null;
      const [created] = await Users.create([{
        firstname, middlename: middlename || "", lastname, gender, dob, email: normalizedEmail,
        mobileno: phone, password: hash, googleUid: google?.uid,
        emailVerifiedAt: new Date(), phoneVerifiedAt: new Date(),
      }], { session });
      return created;
    });
    if (!user) return res.status(422).json(invalidProof);
    if (google) return issueSession(user._id, res);
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
      return res.status(409).json({ message: "An account already exists. Sign in to continue." });
    }
    throw error;
  }
  return res.status(201).json({ message: "Account created." });
};

export const ForgotPassword = async (req: Request, res: Response) => {
  const { email, password, phoneToken, emailCode } = req.body;
  const address = email.trim().toLowerCase();
  const user = await emailAccount(address).select("+mobileno").lean();
  if (!user) return res.status(422).json(invalidProof);
  const phone = normalizeStoredPhone(user.mobileno);
  const update = { $set: { password: await bcrypt.hash(password, 12) }, $unset: { refreshToken: "" } };
  if (phone) {
    const proof = await firebaseProof(phoneToken, "phone");
    if (!proof || proof.phone_number !== phone) return res.status(422).json(invalidProof);
    const result = await Users.updateOne({
      _id: user._id, mobileno: user.mobileno,
      $or: [{ lastPhoneReset: { $exists: false } }, { lastPhoneReset: { $lt: proof.auth_time } }],
    }, { ...update, $set: { ...update.$set, mobileno: phone, lastPhoneReset: proof.auth_time, phoneVerifiedAt: new Date() } });
    if (!result.modifiedCount) return res.status(422).json(invalidProof);
  } else {
    const changed = await mongoose.connection.transaction(async (session) => {
      if (!await consumeEmailCode("reset", address, emailCode, session)) return false;
      const result = await Users.updateOne({ _id: user._id, mobileno: user.mobileno ?? null }, {
        ...update, $set: { ...update.$set, emailVerifiedAt: new Date() },
      }, { session });
      return result.modifiedCount > 0;
    });
    if (!changed) return res.status(422).json(invalidProof);
  }
  res.clearCookie(REFRESH_COOKIE, sessionCookieOptions());
  return res.json({ message: "Password updated. Sign in with your new password." });
};

export const GoogleLogin = async (req: Request, res: Response) => {
  const { googleToken, password } = req.body ?? {};
  const google = await firebaseProof(googleToken, "google.com");
  if (!google?.email_verified || !google.email) return res.status(422).json(invalidProof);
  const linked = await Users.findOne({ googleUid: google.uid }).select("_id").lean();
  if (linked) return issueSession(linked._id, res);
  const user = await emailAccount(google.email.toLowerCase()).select("+password +googleUid").lean();
  if (!user) return res.status(202).json({ action: "complete_profile" });
  if (!password) return res.status(202).json({ action: "link_account" });
  if (typeof password !== "string" || Buffer.byteLength(password) > 1024 || user.googleUid ||
      !user.password || !await bcrypt.compare(password, user.password)) {
    return res.status(401).json({ message: "Unable to link this Google account. Check your UniTube password." });
  }
  const result = await Users.updateOne({ _id: user._id, googleUid: { $exists: false }, password: user.password }, {
    $set: { googleUid: google.uid, emailVerifiedAt: new Date() },
  });
  if (!result.modifiedCount) return res.status(409).json({ message: "Try signing in with Google again." });
  return issueSession(user._id, res);
};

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
