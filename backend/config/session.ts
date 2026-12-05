import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { requireEnv } from "./env.js";

export const REFRESH_COOKIE = "jwt";
export const REFRESH_AGE = 7 * 24 * 60 * 60 * 1000;

export function sessionCookieOptions(): CookieOptions {
  const crossSite = process.env.AUTH_COOKIE_SAME_SITE === "none";
  return {
    httpOnly: true,
    secure: crossSite || process.env.NODE_ENV === "production",
    sameSite: crossSite ? "none" : "lax",
    path: "/",
  };
}

export function sessionHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function signRefreshToken(id: string) {
  return jwt.sign({ id }, requireEnv("REFRESH_TOKEN_KEY"), { algorithm: "HS256", expiresIn: "7d", jwtid: randomUUID() });
}

export function signAccessToken(id: string, session: string) {
  return jwt.sign({ id, session }, requireEnv("ACCESS_TOKEN_KEY"), { algorithm: "HS256", expiresIn: "15m", jwtid: randomUUID() });
}
