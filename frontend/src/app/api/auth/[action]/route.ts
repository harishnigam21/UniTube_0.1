import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { accessCookie, accessCookieOptions, internalBackend, refreshCookie, sameOrigin } from "@/server/authConfig";
import { getAccessToken } from "@/server/session";

type Context = { params: Promise<{ action: string }> };

async function forward(request: Request, { params }: Context) {
  const { action } = await params;
  const takesBody = ["login", "google_login", "register", "forgot_password", "email_code"].includes(action);
  const expected = action === "refresh" ? "GET" : takesBody || action === "logout" ? "POST" : null;
  const headers = { "Cache-Control": "no-store" };
  if (!expected) return Response.json({ message: "Unknown auth action." }, { status: 404, headers });
  if (request.method !== expected) {
    return Response.json({ message: "Method not allowed." }, { status: 405, headers: { ...headers, Allow: expected } });
  }
  if (!sameOrigin(request)) return Response.json({ message: "Origin not allowed." }, { status: 403, headers });

  const forwarded = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType && takesBody) forwarded.set("Content-Type", contentType);
  if (action === "logout") {
    const refresh = (await cookies()).get(refreshCookie)?.value;
    if (refresh) forwarded.set("Cookie", refreshCookie + "=" + encodeURIComponent(refresh));
  }
  if (action === "refresh") {
    const access = await getAccessToken();
    if (!access) return Response.json({ code: "SESSION_EXPIRED", message: "Sign in to continue." }, { status: 401, headers });
    forwarded.set("Authorization", "Bearer " + access);
  }

  try {
    const options: RequestInit & { duplex?: "half" } = {
      method: expected,
      headers: forwarded,
      ...(takesBody && request.body ? { body: request.body, duplex: "half" as const } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    };
    const upstream = await fetch(internalBackend + "/" + (action === "refresh" ? "session" : action), options);
    if (["login", "google_login", "register"].includes(action) && upstream.status === 200) {
      const { actk, ...profile } = await upstream.json();
      if (typeof actk !== "string" || !accessCookieOptions(request, actk).maxAge) {
        return Response.json({ message: "Invalid session response." }, { status: 502, headers });
      }
      const response = NextResponse.json(profile, { status: upstream.status, headers });
      response.cookies.set(accessCookie, actk, accessCookieOptions(request, actk));
      for (const cookie of upstream.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
      return response;
    }
    const outgoing = new Headers(headers);
    const type = upstream.headers.get("content-type");
    if (type) outgoing.set("Content-Type", type);
    const response = new NextResponse(upstream.body, { status: upstream.status, headers: outgoing });
    if ((action === "logout" || action === "forgot_password") && upstream.ok) response.cookies.set(accessCookie, "", accessCookieOptions(request));
    for (const cookie of upstream.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
    return response;
  } catch {
    return Response.json({ message: "Unable to contact the account service." }, { status: 503, headers });
  }
}

export const GET = forward;
export const POST = forward;
