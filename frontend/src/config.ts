export const backendHost = (
  process.env.NEXT_PUBLIC_BACKEND_HOST ??
  "http://localhost:5003"
).replace(/\/$/, "");

export function mediaUrl(path: string): string {
  return /^https?:\/\//i.test(path) ? path : backendHost + "/" + path.replace(/^\/+/, "");
}
