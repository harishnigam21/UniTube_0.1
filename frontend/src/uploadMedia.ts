import type { ApiResult } from "./apiClient";

export type MediaField = "thumbnail" | "videoURL" | "channelPicture" | "channelBanner" | "pic";
type SignedUpload = { endpoint: string; params: Record<string, string> };
export type RequestSignature = (path: string, method: string, body: unknown) => Promise<ApiResult<SignedUpload>>;

export type UploadOptions = {
  channelId?: string;
  postType?: string;
  generateThumbnail?: boolean;
  audioOnly?: boolean;
};

export async function uploadMedia(
  request: RequestSignature,
  field: MediaField,
  file: File,
  options?: UploadOptions,
  onBytes?: (bytes: number) => void,
) {
  const maxSize = (field === "videoURL" ? 512 : 5) * 1024 * 1024;
  if (!file.size || file.size > maxSize) throw new Error("Select a nonempty file within the upload size limit.");

  const signed = await request("media/sign", "POST", { field, ...options });
  if (!signed.success) throw new Error(signed.error);

  const { endpoint, params } = signed.data;
  const chunkSize = 20 * 1024 * 1024;
  const uploadId = params.public_id.split("/").at(-1) ?? params.public_id;
  for (let start = 0; start < file.size; start += chunkSize) {
    const end = Math.min(start + chunkSize, file.size);
    const form = new FormData();
    for (const [key, value] of Object.entries(params)) form.append(key, value);
    form.append("file", file.size <= chunkSize ? file : file.slice(start, end, file.type), file.name);
    const publicId = await new Promise<string | undefined>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const failed = () => reject(new Error("Cloudinary could not upload " + file.name + "."));
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onBytes?.(start + Math.floor((end - start) * event.loaded / event.total));
        }
      };
      xhr.open("POST", endpoint);
      xhr.responseType = "json";
      if (file.size > chunkSize) {
        xhr.setRequestHeader("X-Unique-Upload-Id", uploadId);
        xhr.setRequestHeader("Content-Range", "bytes " + start + "-" + (end - 1) + "/" + file.size);
      }
      xhr.onerror = failed;
      xhr.onabort = failed;
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) return failed();
        resolve(xhr.response?.public_id);
      };
      xhr.send(form);
    });
    if (end === file.size && publicId !== params.public_id) {
      throw new Error("Cloudinary did not confirm the upload.");
    }
    onBytes?.(end);
  }
  return params.public_id;
}
