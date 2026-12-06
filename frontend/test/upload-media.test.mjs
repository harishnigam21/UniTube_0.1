import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

test("chunked upload reports cumulative file bytes and verifies the final response", async (t) => {
  const source = await readFile(new URL("../src/uploadMedia.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const { uploadMedia } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
  const mb = 1024 * 1024;
  const publicId = "UniTube/post upload/user/video/video-123";
  const ranges = [];
  const progress = [];

  class UploadRequest {
    upload = {};
    open() {}
    setRequestHeader(key, value) {
      if (key === "Content-Range") ranges.push(value);
    }
    send(form) {
      const total = form.get("file").size;
      this.upload.onprogress({ lengthComputable: true, total, loaded: total / 2 });
      this.status = 200;
      this.response = ranges.length === 2 ? { public_id: publicId } : { done: false };
      this.onload();
    }
  }
  Object.defineProperty(globalThis, "XMLHttpRequest", { configurable: true, value: UploadRequest });
  t.after(() => { delete globalThis.XMLHttpRequest; });

  const sign = async () => ({ success: true, data: { endpoint: "https://example.test", params: { public_id: publicId } } });
  const file = new File([new Uint8Array(21 * mb)], "video.mp4", { type: "video/mp4" });
  assert.equal(await uploadMedia(sign, "videoURL", file, {}, (bytes) => progress.push(bytes)), publicId);
  assert.deepEqual(ranges, [
    `bytes 0-${20 * mb - 1}/${21 * mb}`,
    `bytes ${20 * mb}-${21 * mb - 1}/${21 * mb}`,
  ]);
  assert.deepEqual(progress, [10 * mb, 20 * mb, 20.5 * mb, 21 * mb]);
});
