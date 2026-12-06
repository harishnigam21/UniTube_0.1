import sharp from "sharp";
import { internalBackend } from "@/server/authConfig";

const maxBytes = 8 * 1024 * 1024;
const imageFile = /^[\w-][\w.-]*\.(?:avif|gif|jpe?g|png|webp)$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (file.length > 180 || !imageFile.test(file)) return new Response(null, { status: 404 });

  try {
    const upstream = await fetch(internalBackend + "/uploads/" + encodeURIComponent(file), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok || !upstream.body || !upstream.headers.get("content-type")?.startsWith("image/")) {
      return new Response(null, { status: 404 });
    }
    if (Number(upstream.headers.get("content-length")) > maxBytes) {
      await upstream.body.cancel();
      return new Response(null, { status: 413 });
    }
    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      chunks.push(value);
    }

    const still = await sharp(Buffer.concat(chunks, size), {
      page: 0, pages: 1, animated: false, limitInputPixels: 24_000_000,
    }).autoOrient().resize({ width: 960, height: 960, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90 }).toBuffer();
    return new Response(new Uint8Array(still), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
