import type { Notify } from "@/navigation";
import useMediaUpload from "@/hooks/useMediaUpload";
import UploadProgress from "@/component/common/UploadProgress";
import Loading from "../other/Loading";
import StillImagePreview from "../other/StillImagePreview";
import ImageWithFallback from "../common/ImageWithFallback";
import { stillThumbnailUrl } from "@/config";
import type { VideoSummary } from "@/types";
import { useEffect, useRef, useState } from "react";
import { IoCloudUpload, IoEnterSharp } from "react-icons/io5";
import { MdDelete } from "react-icons/md";
import { ImCross } from "react-icons/im";
import { usePageContext } from "@/navigation";
import useApi from "../../hooks/Api";
import { useOutsideClick } from "@/hooks/useOutsideClick";
import { useAppDispatch as useDispatch } from "@/store/hooks";
import { updateSelectedChannelItem } from "../../store/Slices/channelSlice";
export default function UpdatePost({
  setShowUpdate,
  vid,
  handleNewMessage,
}: {
  setShowUpdate: (value: boolean) => void;
  vid: VideoSummary;
  handleNewMessage?: Notify;
}) {
  const dispatch = useDispatch();
  const { setSidebarToggle } = usePageContext();
  const { loading: apiLoading, sendRequest } = useApi();
  const { progress, upload, clearProgress } = useMediaUpload();
  const [uploading, setUploading] = useState(false);
  const loading = apiLoading || uploading;
  const formRef = useRef<HTMLFormElement>(null);
  const closeEditor = () => setShowUpdate(false);
  useOutsideClick({ container: formRef, enabled: !loading, onOutside: closeEditor });
  const [showInfo, setShowInfo] = useState({
    status: false,
    message: "",
    color: "white",
  });
  //for field states
  const [postInfo, setPostInfo] = useState({
    category: vid.category,
    tags: Array.isArray(vid.tags) ? vid.tags : [],
    thumbnail: vid.thumbnail as string | File,
    description: vid.description ?? "",
    details:
      typeof vid.details === "object" &&
      vid.details !== null &&
      !Array.isArray(vid.details)
        ? vid.details
        : {},
  });
  //for initial preview
  const [preview, setPreview] = useState({
    thumbnail: vid.thumbnail as string | File,
  });
  const [tag, setTag] = useState("");
  const [detail, setDetail] = useState({ key: "", value: "" });
  //show message to user
  const showInfoFunc = (color: string, message: string) => {
    setShowInfo({ status: true, message, color });
    setTimeout(() => {
      setShowInfo({ status: false, message: "", color: "" });
    }, 4000);
  };
  const fields = ["category", "tags", "thumbnail", "description", "details"] as const;

  // form field validation
  const validateData = () => {
    // 1. Identify "dirty" fields (fields that changed from original 'vid')
    const changedFields = fields.filter((key) => {
      if (key === "details" || key === "tags") {
        return JSON.stringify(postInfo[key]) !== JSON.stringify(vid[key]);
      }
      return postInfo[key] !== vid[key];
    });

    // 2. Handle the "No Changes" scenario
    if (changedFields.length === 0) {
      showInfoFunc("red", "No changes detected to update.");
      return false;
    }

    // 3. Validate changed fields
    for (const field of changedFields) {
      if (field === "category" && !postInfo.category?.trim()) {
        showInfoFunc("red", "Please select a valid category.");
        return false;
      }

      if (field === "tags") {
        const tagArray = postInfo.tags;
        if (tagArray.length === 0) {
          showInfoFunc("red", "At least one tag is required.");
          return false;
        }
      }

      if (field === "thumbnail" && postInfo.thumbnail instanceof File) {
        if (postInfo.thumbnail.size > 5 * 1024 * 1024) {
          showInfoFunc("red", "Thumbnail must be under 5MB.");
          return false;
        }
      }
    }

    return true; // Passed validation
  };
  useEffect(() => { formRef.current?.focus({ preventScroll: true }); }, []);
  //switch sidebar nature
  useEffect(() => {
    setSidebarToggle((prev) => ({ ...prev, type: "type2", status: false }));
  }, [setSidebarToggle]);
  //sending request to update post, only after validation completed
  // only sending field which are changed****
  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (loading || !validateData()) return;
    setUploading(true);
    try {
      const data: Record<string, unknown> = {};
      for (const field of fields) {
        const value = postInfo[field];
        if (JSON.stringify(value) === JSON.stringify(vid[field])) continue;
        if (field === "thumbnail") {
          if (value instanceof File) {
            const { thumbnail } = await upload(sendRequest, [["thumbnail", value]], { postType: vid.type });
            data.thumbnail = thumbnail;
          }
        } else {
          data[field] = Array.isArray(value) ? value.join(",") : value;
        }
      }
      const result = await sendRequest(`post/${vid._id}`, "PATCH", data);
      if (!result.success) {
        showInfoFunc("red", result.error);
        return;
      }
      setShowUpdate(false);
      dispatch(updateSelectedChannelItem({ data: result.data.data }));
      handleNewMessage?.(result.data.message, "success");
    } catch (error) {
      showInfoFunc("red", error instanceof Error ? error.message : "Upload failed.");
    } finally {
      clearProgress();
      setUploading(false);
    }
  };

  return (
    <section className="edit-post-overlay" role="dialog" aria-modal="true" aria-labelledby="edit-post-heading">
      <form
        ref={formRef}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !loading) closeEditor();
        }}
        onSubmit={handleSubmit}
        className="workspace-panel edit-post-form"
      >
        <header className="page-heading"><h1 id="edit-post-heading">Edit post</h1></header>
        {/* 1st row category,tag,details,thumbnail*/}
        <article className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* row category,tag,details */}
          <article className="flex flex-col gap-2">
            {/* category */}
            <article className="whitespace-nowrap flex flex-col items-center w-full">
              <label
                htmlFor="category"
                id="categoryLabel"
                className="edit-post-label"
              >
                Category
              </label>
              <input
                type="text"
                name="category"
                id="category"
                value={postInfo.category}
                className="edit-post-field"
                placeholder=""
                onChange={(e) =>
                  setPostInfo((prev) => ({
                    ...prev,
                    category: e.target.value,
                  }))
                }
              />
            </article>
            {/* Tags */}
            <article className="whitespace-nowrap flex flex-col items-center w-full">
              <label
                htmlFor="tags"
                id="tagsLabel"
                className="edit-post-label"
              >
                Tag
              </label>
              <div className="relative flex items-center w-full">
                <input
                  type="text"
                  name="tags"
                  id="tags"
                  value={tag}
                  className="edit-post-field"
                  placeholder="..."
                  onChange={(e) => setTag(e.target.value)}
                />
                <button
                  type="button"
                  aria-label="Add tag"
                  className="absolute right-2 icon self-center"
                  onClick={() => {
                    if (tag.length > 2 && !postInfo.tags.includes(tag)) {
                      setPostInfo((prev) => ({
                        ...prev,
                        tags: [...prev.tags, tag],
                      }));
                      setTag("");
                    } else {
                      showInfoFunc(
                        "red",
                        "Duplicate or Invalid tag, require minimum 3 character",
                      );
                    }
                  }}
                >
                  <IoEnterSharp className="text-xl" aria-hidden="true" />
                </button>
              </div>
              <div className="flex gap-2 flex-wrap pt-2 w-full">
                {postInfo.tags &&
                  postInfo.tags.length > 0 &&
                  postInfo.tags.map((tg, index) => (
                    <span
                      key={`post/create/listed/tags/${index}`}
                      className="flex gap-2 items-center justify-center border rounded-md border-border py-1 px-2 grow"
                    >
                      <span>{tg}</span>
                      <div
                        className="flex items-center icon"
                        onClick={() =>
                          setPostInfo((prev) => ({
                            ...prev,
                            tags: prev.tags.filter(
                              (item) => item.toLowerCase() != tg.toLowerCase(),
                            ),
                          }))
                        }
                      >
                        <ImCross className="text-sm text-red-500 mt-1" />
                      </div>
                    </span>
                  ))}
              </div>
            </article>
            {/* Details */}
            <article className="whitespace-nowrap flex flex-col items-center w-full">
              <p
                id="detailLabel"
                className="edit-post-label"
              >
                Details
              </p>
              <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <input
                  type="text"
                  name="detailkey"
                  id="detailkey"
                  value={detail.key}
                  className="edit-post-field"
                  aria-label="Detail key"
                  placeholder="Key"
                  onChange={(e) =>
                    setDetail((prev) => ({ ...prev, key: e.target.value }))
                  }
                />
                <strong className="text-txlight">
                  :
                </strong>
                <input
                  type="text"
                  name="detailvalue"
                  id="detailvalue"
                  value={detail.value}
                  className="edit-post-field"
                  aria-label="Detail value"
                  placeholder="Value"
                  onChange={(e) =>
                    setDetail((prev) => ({ ...prev, value: e.target.value }))
                  }
                />
              </div>
              <button
                className="justify-self-start self-start border border-border rounded-md py-0.5 px-2 mt-2 bg-[#2b7fff] text-black font-medium icon"
                onClick={(e) => {
                  e.preventDefault();
                  const key = detail.key;
                  const value = detail.value;
                  const isDuplicate = postInfo.details[key];
                  if (key.length > 1 && value.length > 1 && !isDuplicate) {
                    setPostInfo((prev) => ({
                      ...prev,
                      details: { ...prev.details, [key]: value },
                    }));
                    setDetail({ key: "", value: "" });
                  } else {
                    showInfoFunc(
                      "red",
                      "No Duplicates and Both requires as (key,value) pair",
                    );
                  }
                }}
              >
                Add
              </button>
              {Object.entries(postInfo.details as Record<string, string>).map(
                ([keyName, valueName], index) => (
                  <div
                    key={`post/create/listed/details/${keyName}`}
                    className="self-start mt-2 flex flex-wrap gap-3 items-center"
                  >
                    <span>{index + 1} :</span>
                    <span>{keyName} </span>
                    <span>- </span>
                    <span>{valueName} </span>
                    <div className="flex items-center icon">
                      <MdDelete
                        className="text-red-500 mt-1"
                        onClick={() => {
                          setPostInfo((prev) => {
                            const newDetails = { ...prev.details };
                            delete newDetails[keyName];
                            return {
                              ...prev,
                              details: newDetails,
                            };
                          });
                        }}
                      />
                    </div>
                  </div>
                ),
              )}
            </article>
          </article>
          {/* thumbnail */}
          <article className="relative flex gap-2 items-center justify-center">
            <div
              className="edit-post-thumbnail relative w-full h-full min-h-50 overflow-hidden"
            >
              {typeof preview.thumbnail !== "string" ? <StillImagePreview file={preview.thumbnail} name={vid.title} />
                : <ImageWithFallback src={preview.thumbnail && stillThumbnailUrl(preview.thumbnail)} name={vid.title} className="still-image-preview" alt="Thumbnail preview" />}
              <ImCross
                className="icon absolute top-1 right-1 text-2xl text-red-500"
                onClick={() => {
                  setPostInfo((prev) => ({
                    ...prev,
                    thumbnail: vid.thumbnail as string | File,
                  }));
                  setPreview((prev) => ({ ...prev, thumbnail: vid.thumbnail }));
                }}
              />
            </div>
            <div className="edit-post-thumbnail-picker absolute min-w-fit overflow-hidden">
              <label
                htmlFor="postThumbnail"
                id="postThumbnailLabel"
                className="flex items-center gap-2 px-3 py-2 cursor-pointer"
              >
                Thumbnail
                <IoCloudUpload className="text-xl" aria-hidden="true" />
              </label>
              <input
                className="sr-only"
                type="file"
                name="postThumbnail"
                id="postThumbnail"
                accept="image/png, image/jpeg, image/webp,image/jpg,image/avif"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) {
                    setPostInfo((prev) => ({
                      ...prev,
                      thumbnail: file,
                    }));
                    setPreview({
                      thumbnail: file,
                    });
                  }
                }}
              />
            </div>
          </article>
        </article>
        {/* 2nd Row Description */}
        <article className="whitespace-nowrap flex flex-col items-center w-full">
          <label
            htmlFor="pdescription"
            id="pdescriptionLabel"
            className="edit-post-label"
          >
            Post Description
          </label>
          <textarea
            name="pdescription"
            id="pdescription"
            value={postInfo.description}
            className="edit-post-field"
            placeholder="...."
            onChange={(e) =>
              setPostInfo((prev) => ({ ...prev, description: e.target.value }))
            }
          />
        </article>
        {/*backend information handler */}
        {showInfo.status && (
          <p className="form-error" role="alert">
            {showInfo.message}
          </p>
        )}
        <UploadProgress percent={progress} label="Thumbnail" completionLabel="Saving post" />
        <div className="flex self-center gap-4">
          <button
            type="button"
            className="solid-secondary"
            disabled={loading}
            onClick={closeEditor}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="solid-primary"
          >
            {progress !== null && progress < 100 ? "Uploading" : loading ? "Saving" : "Update post"}
            {loading && (
              <Loading small />
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
