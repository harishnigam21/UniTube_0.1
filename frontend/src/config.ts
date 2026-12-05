export const backendHost = (
  process.env.NEXT_PUBLIC_BACKEND_HOST ??
  "http://localhost:5003"
).replace(/\/$/, "");

export function stillThumbnailUrl(path: string): string {
  const backendUpload = backendHost + "/uploads/";
  const local = path.startsWith(backendUpload) ? "uploads/" + path.slice(backendUpload.length) : path.replace(/^\/+/, "");
  const filename = /^uploads\/([\w-][\w.-]*\.(?:avif|gif|jpe?g|png|webp))$/i.exec(local)?.[1];
  return filename ? "/api/thumbnail/" + encodeURIComponent(filename) : mediaUrl(path);
}

export function mediaUrl(path: string): string {
  return /^https?:\/\//i.test(path) ? path : backendHost + "/" + path.replace(/^\/+/, "");
}
