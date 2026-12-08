import { createHash } from "node:crypto";
import { backendHost } from "@/config";

export const internalBackend = (process.env.BACKEND_INTERNAL_URL || backendHost).replace(/\/$/, "");
export const accessCookie = "unitube_access";
export const refreshCookie = "jwt";

function configuredFrontendOrigin() {
  const value = process.env.FRONTEND_ORIGIN?.trim();
  if (!value) return undefined;
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("FRONTEND_ORIGIN must be a single HTTP or HTTPS origin.");
  }
  return url;
}

function accessClaims(token: string | undefined) {
  try {
    const payload = JSON.parse(Buffer.from(token?.split(".")[1] ?? "", "base64url").toString());
    return typeof payload?.session === "string" && Number.isSafeInteger(payload.exp)
      ? { session: payload.session as string, expiry: payload.exp as number } : null;
  } catch {
    return null;
  }
}

export function validAccessToken(token: string | undefined, refresh: string | undefined) {
  const claims = accessClaims(token);
  return Boolean(refresh && claims && claims.expiry > Date.now() / 1000 &&
    claims.session === createHash("sha256").update(refresh).digest("hex"));
}

export function accessCookieOptions(request: Request, token?: string) {
  return {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: (configuredFrontendOrigin() ?? new URL(request.url)).protocol === "https:",
    maxAge: token ? Math.max(0, (accessClaims(token)?.expiry ?? 0) - Math.floor(Date.now() / 1000)) : 0,
  };
}

export function sameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if (site && site !== "same-origin" && site !== "none") return false;
  if (!origin) return true;

  // A reverse proxy may terminate TLS or rewrite the upstream host.
  const frontend = configuredFrontendOrigin();
  if (frontend) return origin === frontend.origin;
  const url = new URL(request.url);
  if (origin === url.origin) return true;
  // Next.js can canonicalize the request URL host independently of the browser origin.
  const host = request.headers.get("host");
  return site === "same-origin" && Boolean(host) && origin === url.protocol + "//" + host;
}
