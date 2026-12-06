import dotenv from "dotenv";
import mongoose from "mongoose";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, readdir, stat, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backend = fileURLToPath(new URL("../", import.meta.url));
dotenv.config({ path: path.join(backend, ".env"), quiet: true });

const apply = process.argv.includes("--apply");
const root = path.join(backend, "uploads");
const project = process.env.PROJECT_NAME?.trim();
const { DB_STRING: database, CLOUDINARY_CLOUD_NAME: cloud,
  CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;

const mediaTypes = new Map([
  ...["jpg", "jpeg", "png", "gif", "webp", "avif"].map((ext) => [ext, "image"]),
  ...["mp4", "mov", "webm", "wav", "m4a", "mp3"].map((ext) => [ext, "video"]),
]);
const collections = {
  posts: ["thumbnail", "videoURL"],
  channels: ["channelPicture", "channelBanner"],
  users: ["pic"],
};
const port = process.env.PORT || "5003";
const localOrigins = new Set([
  "http://localhost:" + port,
  "http://127.0.0.1:" + port,
  process.env.MIGRATION_SOURCE_ORIGIN,
]);

async function inventory(directory = root) {
  const assets = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      assets.push(...await inventory(filename));
    } else if (entry.isFile()) {
      const format = path.extname(entry.name).slice(1).toLowerCase();
      const type = mediaTypes.get(format);
      if (type) assets.push({ filename, relative: path.relative(root, filename).split(path.sep).join("/"), type });
    }
  }
  return assets;
}

function localUpload(value) {
  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value);
    if (!localOrigins.has(url.origin)) return;
    value = decodeURIComponent(url.pathname);
  }
  return /^\/?uploads\/(.+)$/i.exec(value.replaceAll("\\", "/"))?.[1];
}

function isCloudinaryUrl(url) {
  return typeof url === "string" && url.startsWith("https://res.cloudinary.com/" + cloud + "/");
}

async function existingUploads() {
  const existing = new Map();
  const authorization = "Basic " + Buffer.from(key + ":" + secret).toString("base64");
  for (const type of new Set(mediaTypes.values())) {
    const url = new URL("https://api.cloudinary.com/v1_1/" + cloud + "/resources/" + type + "/upload");
    url.searchParams.set("prefix", project + "/uploads/");
    url.searchParams.set("max_results", "500");
    do {
      const response = await fetch(url, { headers: { authorization }, signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error("Cloudinary inventory returned HTTP " + response.status);
      const page = await response.json();
      for (const asset of page.resources) {
        if (isCloudinaryUrl(asset.secure_url)) existing.set(type + ":" + asset.public_id, asset.secure_url);
      }
      if (!page.next_cursor) break;
      url.searchParams.set("next_cursor", page.next_cursor);
    } while (true);
  }
  return existing;
}

async function upload({ filename, relative, type }, existing) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  const folder = path.posix.dirname(project + "/uploads/" + relative);
  const stem = path.parse(filename).name.replace(/[^a-z0-9_-]+/gi, "-");
  const publicId = folder + "/" + stem + "-" + hash.digest("hex").slice(0, 20);
  const existingUrl = existing.get(type + ":" + publicId);
  if (existingUrl) return existingUrl;
  const { size } = await stat(filename);
  const chunkSize = 5_500_000;
  const uploadId = randomUUID();
  const params = {
    asset_folder: folder,
    overwrite: "false",
    public_id: publicId,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const signature = createHash("sha256")
    .update(Object.entries(params).map(([name, value]) => name + "=" + value).join("&") + secret)
    .digest("hex");
  let result;
  const file = await open(filename, "r");
  try {
    for (let start = 0; start < size; start += chunkSize) {
      const end = Math.min(start + chunkSize, size);
      const bytes = Buffer.alloc(end - start);
      const { bytesRead } = await file.read({ buffer: bytes, position: start });
      if (bytesRead !== bytes.length) throw new Error("Local file changed during migration");
      const body = new FormData();
      for (const [name, value] of Object.entries({ ...params, api_key: key, signature })) body.set(name, value);
      body.set("file", new Blob([bytes]), path.basename(filename));
      const headers = size > chunkSize ? {
        "Connection": "close",
        "X-Unique-Upload-Id": uploadId,
        "Content-Range": "bytes " + start + "-" + (end - 1) + "/" + size,
      } : { "Connection": "close" };
      for (let attempt = 1; ; attempt++) {
        try {
          const response = await fetch("https://api.cloudinary.com/v1_1/" + cloud + "/" + type + "/upload", {
            method: "POST", headers, body, signal: AbortSignal.timeout(180_000),
          });
          if (response.ok) {
            result = await response.json();
            break;
          }
          const error = new Error("Cloudinary returned HTTP " + response.status);
          error.retryable = response.status === 429 || response.status >= 500;
          await response.body?.cancel();
          throw error;
        } catch (error) {
          if (attempt >= 5 || (error.retryable === false)) {
            throw new Error("bytes " + start + "-" + (end - 1) + ": " + error.message + (error.cause?.code ? " (" + error.cause.code + ")" : ""));
          }
          await delay(attempt * 1500);
        }
      }
      if (result.existing) break;
    }
  } finally {
    await file.close();
  }
  if (result?.public_id !== publicId || !isCloudinaryUrl(result.secure_url)) {
    throw new Error("Cloudinary did not confirm the expected asset");
  }
  return result.secure_url;
}

async function migrate() {
  if (!project || !/^[a-z0-9][a-z0-9 _-]{0,79}$/i.test(project) || !database ||
      (apply && (!cloud || !/^[\w-]+$/.test(cloud) || !key || !secret))) {
    throw new Error("Check PROJECT_NAME, DB_STRING, and the Cloudinary settings in backend/.env");
  }

  const assets = await inventory();
  const byPath = new Map(assets.map((asset) => [asset.relative, asset]));
  console.log(assets.length + " media files found under uploads; Cloudinary folder: " + project + "/uploads");
  try {
    await mongoose.connect(database, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 });
  } catch (error) {
    throw new Error("Could not connect to MongoDB (" + (error.cause?.code ?? error.name) + ")");
  }

  const edits = [];
  const missing = new Set();
  for (const [name, fields] of Object.entries(collections)) {
    const collection = mongoose.connection.collection(name);
    const projection = Object.fromEntries(fields.map((field) => [field, 1]));
    const filter = { $or: fields.map((field) => ({ [field]: { $type: "string" } })) };
    for await (const row of collection.find(filter, { projection })) {
      const original = {};
      const paths = {};
      for (const field of fields) {
        if (typeof row[field] !== "string") continue;
        const relative = localUpload(row[field]);
        if (!relative) continue;
        if (!byPath.has(relative)) {
          missing.add(relative);
          continue;
        }
        original[field] = row[field];
        paths[field] = relative;
      }
      if (Object.keys(paths).length) edits.push({ collection: name, id: row._id, original, paths });
    }
  }
  const references = edits.reduce((sum, edit) => sum + Object.keys(edit.paths).length, 0);
  console.log(references + " local URLs across " + edits.length + " documents; " + missing.size + " missing or unsupported files.");
  for (const relative of missing) console.log("Missing or unsupported: " + relative);
  if (!apply) return;

  const existing = await existingUploads();
  const urls = new Map();
  for (const asset of assets) {
    try {
      urls.set(asset.relative, await upload(asset, existing));
    } catch (error) {
      throw new Error("Cannot upload " + asset.relative + ": " + error.message);
    }
    console.log("Uploaded or already present " + urls.size + "/" + assets.length);
  }

  const plan = edits.map(({ paths, ...edit }) => ({
    ...edit,
    replacement: Object.fromEntries(Object.entries(paths).map(([field, relative]) => [field, urls.get(relative)])),
  }));
  const manifest = path.join(root, ".cloudinary-migration-" + randomUUID() + ".json");
  await writeFile(manifest, JSON.stringify({
    assets: Object.fromEntries(urls),
    edits: plan,
  }, null, 2), { flag: "wx" });
  console.log("Saved original URLs and replacements to " + path.basename(manifest));

  let updated = 0;
  for (const { collection, id, original, replacement } of plan) {
    const result = await mongoose.connection.collection(collection).updateOne(
      { _id: id, ...original }, { $set: replacement },
    );
    updated += result.modifiedCount;
  }
  console.log("Updated " + updated + "/" + plan.length + " documents. Local files are still in uploads.");
  if (updated !== plan.length || missing.size) process.exitCode = 1;
}

try {
  await migrate();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
