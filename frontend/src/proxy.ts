import { NextResponse, type NextRequest } from "next/server";
import { accessCookie, accessCookieOptions, validAccessToken, internalBackend, refreshCookie, sameOrigin } from "@/server/authConfig";

type Renewal = { token: string } | { rejected: boolean };
const renewals = new Map<string, Promise<Renewal>>();

function renew(refresh: string) {
  const pending = renewals.get(refresh);
  if (pending) return pending;

  const renewal = fetch(internalBackend + "/refresh", {
    headers: { Cookie: refreshCookie + "=" + encodeURIComponent(refresh) },
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  }).then(async (response): Promise<Renewal> => {
    if (!response.ok) return { rejected: response.status === 401 || response.status === 403 };
    const { acTk } = await response.json();
    return typeof acTk === "string" && validAccessToken(acTk, refresh)
      ? { token: acTk }
      : { rejected: false };
  }).catch((): Renewal => ({ rejected: false })).finally(() => { renewals.delete(refresh); });
  renewals.set(refresh, renewal);
  return renewal;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const api = path.startsWith("/api/");
  if (api && !sameOrigin(request)) return NextResponse.json({ message: "Origin not allowed." }, { status: 403 });
  const refresh = request.cookies.get(refreshCookie)?.value;
  const existing = request.cookies.get(accessCookie)?.value;
  if (!refresh || validAccessToken(existing, refresh)) return NextResponse.next();

  const result = await renew(refresh);
  if ("token" in result) {
    request.cookies.set(accessCookie, result.token);
    const response = NextResponse.next({ request: { headers: request.headers } });
    response.cookies.set(accessCookie, result.token, accessCookieOptions(request, result.token));
    return response;
  }

  if (result.rejected) {
    request.cookies.delete(refreshCookie);
    request.cookies.delete(accessCookie);
    const response = NextResponse.next({ request: { headers: request.headers } });
    response.cookies.set(refreshCookie, "", accessCookieOptions(request));
    response.cookies.set(accessCookie, "", accessCookieOptions(request));
    return response;
  }
  if (api) return NextResponse.json({ message: "Unable to renew the session." }, { status: 503 });
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api/|_next/|favicon.ico|robots.txt|sitemap.xml|[^/]+\\.[a-zA-Z0-9]+$).*)",
    "/api/backend/:path*",
    "/api/auth/refresh",
  ],
};
