import { useState } from "react";
import { uploadMedia, type MediaField, type RequestSignature, type UploadOptions } from "@/uploadMedia";

export default function useMediaUpload() {
  const [progress, setProgress] = useState<number | null>(null);

  async function upload<Field extends MediaField>(
    request: RequestSignature,
    files: readonly (readonly [Field, File])[],
    options?: UploadOptions,
  ): Promise<Record<Field, string>> {
    setProgress(0);
    const totalBytes = files.reduce((sum, [, file]) => sum + file.size, 0);
    const uploadedBytes = files.map(() => 0);
    const results = await Promise.allSettled(files.map(async ([field, file], index) => {
      const publicId = await uploadMedia(request, field, file, options, (bytes) => {
        uploadedBytes[index] = bytes;
        const sent = uploadedBytes.reduce((sum, count) => sum + count, 0);
        setProgress(Math.min(99, Math.floor(sent * 100 / totalBytes)));
      });
      return [field, publicId] as const;
    }));
    const assets = results.map((result) => {
      if (result.status === "rejected") throw result.reason;
      return result.value;
    });
    setProgress(100);
    return Object.fromEntries(assets) as Record<Field, string>;
  }

  function clearProgress() {
    setProgress(null);
  }

  return { progress, upload, clearProgress };
}
