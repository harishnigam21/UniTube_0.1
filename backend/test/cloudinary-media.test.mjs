import assert from "node:assert/strict";
import test from "node:test";
import { signMediaUpload, verifyMedia } from "../dist/routes/Media.js";

test("Cloudinary verification uses trusted metadata and rejects foreign or oversized assets", async (t) => {
  process.env.CLOUDINARY_CLOUD_NAME = "unitube-test";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "test-secret";
  process.env.PROJECT_NAME = "UniTube Test";
  const owner = "507f1f77bcf86cd799439011";
  const publicId = "UniTube Test/post upload/" + owner + "/video/videoURL-01234567-abcd-4000-8000-0123456789ab";
  let bytes = 30_000;
  let format = "mp4";
  const provider = t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url.hostname, "api.cloudinary.com");
    assert.equal(url.searchParams.get("media_metadata"), "true");
    assert.equal(decodeURIComponent(url.pathname), "/v1_1/unitube-test/resources/video/upload/" + publicId);
    return Response.json({
      public_id: publicId, version: 123, format, bytes, width: 1280, height: 720,
      media_metadata: { duration: "13.7" },
    });
  });

  const path = publicId.split("/").map(encodeURIComponent).join("/");
  const videoBase = "https://res.cloudinary.com/unitube-test/video/upload/";
  assert.deepEqual(await verifyMedia(publicId, owner, "videoURL", "video"), {
    url: videoBase + "v123/" + path + ".mp4",
    streamURL: videoBase + "sp_hd/v123/" + path + ".m3u8",
    posterURL: videoBase + "c_limit,so_0,w_640/v123/" + path + ".jpg",
    duration: 13.7,
  });
  await assert.rejects(verifyMedia(publicId, "another-user", "videoURL", "video"), { status: 422 });
  await assert.rejects(verifyMedia(publicId, owner, "thumbnail", "video"), { status: 422 });
  await assert.rejects(verifyMedia(publicId, owner, "videoURL", "short"), { status: 422 });
  assert.equal(provider.mock.callCount(), 1);
  format = "wav";
  const audio = await verifyMedia(publicId, owner, "videoURL", "video");
  assert.equal(audio.streamURL, undefined);
  assert.equal(audio.posterURL, undefined);
  bytes = 513 * 1024 * 1024;
  await assert.rejects(verifyMedia(publicId, owner, "videoURL", "video"), { status: 422 });
});


test("video upload signing requests HLS and requests a poster only when needed", () => {
  const config = { cloud: "fixture", key: "fixture-key", secret: "fixture-secret" };
  const poster = signMediaUpload(config, "video", "Project/post upload/user/video", "videoURL", true, false);
  assert.equal(poster.params.eager, "sp_hd/m3u8|c_limit,so_0,w_640/jpg");
  assert.equal(poster.params.eager_async, "true");

  const custom = signMediaUpload(config, "video", "Project/post upload/user/video", "videoURL", false, false);
  assert.equal(custom.params.eager, "sp_hd/m3u8");

  const audio = signMediaUpload(config, "video", "Project/post upload/user/audio", "videoURL", false, true);
  const image = signMediaUpload(config, "image", "Project/post upload/user/video", "thumbnail", false, false);
  for (const { params } of [audio, image]) {
    assert.equal(params.eager, undefined);
    assert.equal(params.eager_async, undefined);
  }
});
