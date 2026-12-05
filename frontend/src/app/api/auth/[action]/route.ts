import { cookies } from "next/headers";
import { internalBackend } from "@/server/session";

type Context = { params: Promise<{ action: string }> };

async function forward(request: Request, { params }: Context) {
  const { action } = await params;
  const expected = action === "refresh" ? "GET" : action === "login" || action === "logout" ? "POST" : null;
  const headers = { "Cache-Control": "no-store" };
  if (!expected) return Response.json({ message: "Unknown auth action." }, { status: 404, headers });
  if (request.method !== expected) {
    return Response.json({ message: "Method not allowed." }, { status: 405, headers: { ...headers, Allow: expected } });
  }
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if ((site && site !== "same-origin" && site !== "none") || (!site && origin && origin !== new URL(request.url).origin)) {
    return Response.json({ message: "Origin not allowed." }, { status: 403, headers });
  }

  const token = (await cookies()).get("jwt")?.value;
  const forwarded = new Headers();
  if (token && action !== "login") forwarded.set("Cookie", "jwt=" + encodeURIComponent(token));
  const contentType = request.headers.get("content-type");
  if (contentType && action === "login") forwarded.set("Content-Type", contentType);
  try {
    const options: RequestInit & { duplex?: "half" } = {
      method: expected,
      headers: forwarded,
      ...(action === "login" && request.body ? { body: request.body, duplex: "half" as const } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    };
    const upstream = await fetch(internalBackend + "/" + action, options);
    const outgoing = new Headers(headers);
    const type = upstream.headers.get("content-type");
    if (type) outgoing.set("Content-Type", type);
    for (const cookie of upstream.headers.getSetCookie()) outgoing.append("Set-Cookie", cookie);
    return new Response(upstream.body, { status: upstream.status, headers: outgoing });
  } catch {
    return Response.json({ message: "Unable to contact the account service." }, { status: 503, headers });
  }
}

export const GET = forward;
export const POST = forward;
