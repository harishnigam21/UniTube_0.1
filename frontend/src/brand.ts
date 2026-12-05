const name = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "UniTube";

export const brand = {
  name,
  description: process.env.NEXT_PUBLIC_APP_DESCRIPTION?.trim() || `Discover videos and creators on ${name}.`,
  logo: process.env.NEXT_PUBLIC_APP_LOGO_URL?.trim() || "",
  icon: process.env.NEXT_PUBLIC_APP_ICON_URL?.trim() || "/favicon.ico",
};

export function returnPath(value: string | null): string {
  if (!value?.startsWith("/") || /^\/[/\\]/.test(value)) return "/";
  const base = "https://app.invalid";
  try {
    const url = new URL(value, base);
    return url.origin === base && !url.pathname.startsWith("//") && !/^\/(?:login|register|msg)(?:\/|$)/.test(url.pathname)
      ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}
