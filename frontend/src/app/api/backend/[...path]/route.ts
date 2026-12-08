import { getAccessToken } from "@/server/session";
import { internalBackend, sameOrigin } from "@/server/authConfig";

const endpoints = new Set([
  "posts", "post", "create_post", "post-jobs", "library", "settings",
  "comment", "clike", "cdislike", "like", "dislike", "channel", "my_channels",
  "create_channel", "delete_channel", "update_channel", "notifications", "creator", "new_subscriber", "validatehandler", "media", "profile",
]);

type Context = { params: Promise<{ path: string[] }> };

async function forward(request: Request, { params }: Context) {
  const headers = { "Cache-Control": "no-store" };
  if (!sameOrigin(request)) return Response.json({ message: "Origin not allowed." }, { status: 403, headers });
  const { path } = await params;
  if (!endpoints.has(path[0]) || path.some((segment) => !segment || segment === "." || segment === ".." || /[\/\\]/.test(segment))) {
    return Response.json({ message: "API route not found." }, { status: 404, headers });
  }
  const streaming = path.length === 2 && path[0] === "notifications" && path[1] === "events";
  const forwarded = new Headers();
  if (streaming) forwarded.set("Accept", "text/event-stream");
  const contentType = request.headers.get("content-type");
  if (contentType) forwarded.set("Content-Type", contentType);
  const token = await getAccessToken();
  const authorization = request.headers.get("authorization") ?? (token ? "Bearer " + token : null);
  if (authorization) forwarded.set("Authorization", authorization);

  try {
    const options: RequestInit & { duplex?: "half" } = {
      method: request.method,
      headers: forwarded,
      ...(request.body ? { body: request.body, duplex: "half" as const } : {}),
      cache: "no-store",
      redirect: "error",
      signal: streaming ? request.signal : AbortSignal.timeout(contentType?.includes("multipart/form-data") ? 600_000 : 25_000),
    };
    const response = await fetch(internalBackend + "/" + path.map(encodeURIComponent).join("/") + new URL(request.url).search, options);
    if (path[0] === "notifications" && response.status === 404) {
      await response.body?.cancel();
      return Response.json({ code: "NOTIFICATIONS_UNAVAILABLE", message: "Notifications are temporarily unavailable." }, {
        status: 503, headers: { ...headers, "Retry-After": "60" },
      });
    }
    const outgoing = new Headers(headers);
    for (const name of ["content-type", "retry-after", "allow", "x-accel-buffering", "cache-control"]) {
      const value = response.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers: outgoing });
  } catch {
    return Response.json({ message: "Unable to contact the server." }, { status: 503, headers });
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
