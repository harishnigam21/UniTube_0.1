import { unlink } from "node:fs/promises";
import path from "node:path";
import type { Request } from "express";

export async function removeUpload(file: string | null | undefined) {
  if (!file) return;
  const absolute = path.resolve(file);
  if (path.dirname(absolute) !== path.resolve("uploads")) return;
  try {
    await unlink(absolute);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("Could not remove uploaded media.");
  }
}

export function discardUploads(req: Request) {
  const files = req.file ? [req.file] : Object.values(req.files ?? {}).flat();
  return Promise.all(files.map((file) => removeUpload(file.path)));
}
