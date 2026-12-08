import { createHmac, randomInt } from "node:crypto";
import mongoose from "mongoose";
import EmailCode from "../models/EmailCode.js";
import { requireEnv } from "../config/env.js";

type Purpose = "register" | "reset";
const keyFor = (purpose: Purpose, email: string) => purpose + ":" + email;
const digestFor = (key: string, code: string) =>
  createHmac("sha256", requireEnv("EMAIL_OTP_SECRET")).update(key + ":" + code).digest("hex");

export async function sendEmailCode(purpose: Purpose, email: string) {
  const apiKey = requireEnv("RESEND_API_KEY");
  const from = requireEnv("AUTH_EMAIL_FROM");
  const now = Date.now();
  const key = keyFor(purpose, email);
  const code = String(randomInt(100000, 1000000));
  const digest = digestFor(key, code);
  try {
    await EmailCode.updateOne({ _id: key, nextSendAt: { $lte: new Date(now) } }, {
      $set: { digest, attempts: 0, nextSendAt: new Date(now + 60_000), expiresAt: new Date(now + 600_000) },
    }, { upsert: true });
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) return;
    throw error;
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [email], subject: "Your UniTube verification code",
        text: "Your UniTube code is " + code + ". It expires in 10 minutes. If you didn't request it, ignore this email.",
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Verification email delivery failed.");
  } catch (error) {
    await EmailCode.deleteOne({ _id: key, digest });
    throw error;
  }
}

export async function consumeEmailCode(purpose: Purpose, email: string, value: unknown, session: mongoose.ClientSession) {
  if (typeof value !== "string" || !/^\d{6}$/.test(value)) return false;
  const key = keyFor(purpose, email);
  const filter = { _id: key, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } };
  const digest = digestFor(key, value);
  if (await EmailCode.findOneAndDelete({ ...filter, digest }, { session })) return true;
  await EmailCode.updateOne(filter, { $inc: { attempts: 1 } }, { session });
  return false;
}
