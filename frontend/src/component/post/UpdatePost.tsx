import Loading from "../other/Loading";
import StillImagePreview from "../other/StillImagePreview";
import ImageWithFallback from "../common/ImageWithFallback";
import { stillThumbnailUrl } from "@/config";
import type { VideoSummary } from "@/types";
import { useEffect, useState } from "react";
import { IoCloudUpload, IoEnterSharp } from "react-icons/io5";
import { MdDelete } from "react-icons/md";
import { ImCross } from "react-icons/im";
import { usePageContext } from "@/navigation";
import useApi from "../../hooks/Api";
import { useAppDispatch as useDispatch } from "@/store/hooks";
import { updateSelectedChannelItem } from "../../store/Slices/channelSlice";
export default function UpdatePost({
  setShowUpdate,
  vid,
  setShowOption,
  handleNewMessage,
}: {
  setShowUpdate: (value: boolean) => void;
  vid: VideoSummary;
  setShowOption: (value: boolean) => void;
  handleNewMessage?: (message: string) => void;
}) {
  const dispatch = useDispatch();
  const { setSidebarToggle } = usePageContext();
  const { loading, sendRequest } = useApi();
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
  //switch sidebar nature
  useEffect(() => {
    setSidebarToggle((prev) => ({ ...prev, type: "type2", status: false }));
  }, [setSidebarToggle]);
  //sending request to update post, only after validation completed
  // only sending field which are changed****
  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    // Only proceed if validateData returns TRUE
    if (!validateData()) {
      return; // Stop the function here
    }
    console.log("validation completed..");
    const data = new FormData();
    fields.forEach((field) => {
      const currentValue = postInfo[field];
      const originalValue = vid[field];
      const isChanged =
        field === "details" || field === "tags"
          ? JSON.stringify(currentValue) !== JSON.stringify(originalValue)
          : currentValue !== originalValue;
      if (isChanged) {
        // Special handling for specific types
        if (field === "details") {
          data.append(field, JSON.stringify(currentValue));
        } else if (field === "tags" && Array.isArray(currentValue)) {
          // If your backend expects a comma-separated string from FormData
          data.append(field, currentValue.join(","));
        } else {
          data.append(field, currentValue instanceof File ? currentValue : String(currentValue ?? ""));
        }
      }
    });
    await sendRequest(`post/${vid._id}`, "PATCH", data)
      .then((result) => {
        const data = result?.data;
        showInfoFunc(result.success ? "green" : "red", data?.message ?? result.error);
        if (result && result.success) {
          setShowUpdate(false);
          dispatch(updateSelectedChannelItem({ data: data.data }));
          setShowOption(false);
          handleNewMessage?.(data?.message);
        }
      });
  };

  return (
    <section className="edit-post-overlay" role="dialog" aria-modal="true" aria-labelledby="edit-post-heading">
      <form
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
                className="bg-bgprimary ml-4 z-2 w-fit self-start after:ml-1"
              >
                Category
              </label>
              <input
                type="text"
                name="category"
                id="category"
                value={postInfo.category}
                className="border border-border rounded-md p-2 -mt-3 w-full"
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
                className="bg-bgprimary ml-4 z-2 w-fit self-start after:ml-1"
              >
                Tag
              </label>
              <div className="relative flex items-center w-full">
                <input
                  type="text"
                  name="tags"
                  id="tags"
                  value={tag}
                  className="border border-border rounded-md p-2 -mt-3 w-full"
                  placeholder="..."
                  onChange={(e) => setTag(e.target.value)}
                />
                <div
                  className="absolute right-2 icon self-center mb-2.5"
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
                  <IoEnterSharp className="text-3xl text-blue-500" />
                </div>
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
                className="bg-bgprimary ml-4 z-2 w-fit self-start after:ml-1"
              >
                Details
              </p>
              <div className="w-full rounded-md pt-3 border border-border -mt-3 flex flex-nowrap">
                <input
                  type="text"
                  name="detailkey"
                  id="detailkey"
                  value={detail.key}
                  className="border border-border rounded-md p-2 w-full h-fit -mt-3"
                  placeholder="key"
                  onChange={(e) =>
                    setDetail((prev) => ({ ...prev, key: e.target.value }))
                  }
                />
                <strong className="align-middle -translate-y-1 scale-y-200">
                  :
                </strong>
                <input
                  type="text"
                  name="detailvalue"
                  id="detailvalue"
                  value={detail.value}
                  className="border border-border rounded-md p-2 w-full h-fit -mt-3"
                  placeholder="value"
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
              className="relative border border-border w-full h-full min-h-50 rounded-md overflow-hidden bg-bgprimary"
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
            <div className="absolute bg-bgprimary border border-border min-w-fit p-2 rounded-xl overflow-hidden">
              <label
                htmlFor="postThumbnail"
                id="postThumbnailLabel"
                className="bg-bgprimary ml-4 z-2 w-min self-start after:ml-1 flex items-center icon"
              >
                Thumbnail
                <div className="flex items-center px-2">
                  <IoCloudUpload className="text-4xl mt-1" />
                </div>
              </label>
              <input
                className="hidden"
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
            className="bg-bgprimary ml-4 z-2 w-fit self-start after:ml-1"
          >
            Post Description
          </label>
          <textarea
            name="pdescription"
            id="pdescription"
            value={postInfo.description}
            className="border border-border rounded-md p-2 -mt-3 w-full"
            placeholder="...."
            onChange={(e) =>
              setPostInfo((prev) => ({ ...prev, description: e.target.value }))
            }
          />
        </article>
        {/*backend information handler */}
        {showInfo.status && (
          <p className={`text-center font-bold text-${showInfo.color}-500`}>
            {showInfo.message}
          </p>
        )}
        {/* submit& cancel button */}
        <div className="flex self-center gap-4">
          <button
            className="solid-secondary"
            onClick={() => {
              setShowUpdate(false);
              setShowOption(false);
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="solid-primary"
          >
            <p>Update</p>
            {loading && (
              <Loading small />
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
