import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { backendHost } from "@/config";
import type { ChannelSummary } from "@/types";
import { IoCloudUpload, IoEnterSharp } from "react-icons/io5";
import { MdDelete } from "react-icons/md";

import { ImCross } from "react-icons/im";

import dummyUploadAsset from "../../assets/images/dummy_upload.jpg";
const dummyUpload = dummyUploadAsset.src;
import { useNavigate, usePageContext } from "@/navigation";
import useApi from "../../hooks/Api";
import Loading from "../other/Loading";
import { useAppSelector as useSelector } from "@/store/hooks";
export default function CreatePost() {
  const { setSidebarToggle, handleNewMessage } = usePageContext();
  const { loading, sendRequest } = useApi(); //custom hook, using loading to manage loading between api calls and sendRequest function to make api call
  const navigate = useNavigate();
  //store message to show user
  const [showInfo, setShowInfo] = useState({
    status: false,
    message: "",
    color: "white",
  });
  // & this function reflect the message to user
  const showInfoFunc = (color: string, message: string) => {
    setShowInfo({ status: true, message, color });
    setTimeout(() => {
      setShowInfo({ status: false, message: "", color: "" });
    }, 4000);
  };
  //state to store channel handler, will be fetch
  const signedIn = useSelector((store) => store.user.loginStatus);
  const [channel, setChannels] = useState<ChannelSummary[] | null>(null);
  const [channelError, setChannelError] = useState(false);
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    sendRequest<{ data: ChannelSummary[] }>("my_channels", "GET").then((result) => {
      if (!active) return;
      if (result.success) setChannels(result.data.data);
      else setChannelError(true);
    });
    return () => { active = false; };
  }, [sendRequest, signedIn]);
  //Form fields
  const [postInfo, setPostInfo] = useState({

    channel_id: null,
    title: "",
    type: "",
    category: "",
    tags: [],
    thumbnail: "" as string | File,
    videoURL: "" as string | File,
    description: "",
    details: {} as Record<string, string>,
  });
  const [tag, setTag] = useState("");
  const [detail, setDetail] = useState({ key: "", value: "" });
  //allowed typres
  const typeAllowed = [
    "video",
    "short",
    "playlist",
    "course",
    "podcast",
  ];
  //default handler

  //to preview thumbnail and videoURL
  const [preview, setPreview] = useState({
    thumbnail: dummyUpload,
    video: dummyUpload,
  });
  useEffect(() => {
    const url = preview.thumbnail;
    return () => { if (url.startsWith("blob:")) URL.revokeObjectURL(url); };
  }, [preview.thumbnail]);

  useEffect(() => {
    const url = preview.video.split("#")[0];
    return () => { if (url.startsWith("blob:")) URL.revokeObjectURL(url); };
  }, [preview.video]);

  //form field validation
  const validateData = () => {
    // Title
    if (!postInfo.title || postInfo.title.trim().length < 4) {
      showInfoFunc("red", "Post Title must be at least 4 characters");
      return false;
    }
    // Category
    if (!postInfo.category || postInfo.category.trim().length < 3) {
      showInfoFunc("red", "Post Category must be at least 3 characters");
      return false;
    }
    //type
    if (!typeAllowed.includes(postInfo.type)) {
      showInfoFunc("red", "Not valid type");
      return false;
    }
    //  File Validation (Checking objects, not URLs)
    if (!postInfo.thumbnail || !(postInfo.thumbnail instanceof File)) {
      showInfoFunc("red", "Please select a valid thumbnail file");
      return false;
    }
    if (!postInfo.videoURL || !(postInfo.videoURL instanceof File)) {
      showInfoFunc("red", "Please select a valid Video file");
      return false;
    }
    //  Description
    if (postInfo.description && postInfo.description.length > 500) {
      showInfoFunc("red", "Description too long");
      return false;
    }
    // tags
    if (!postInfo.tags || postInfo.tags.length == 0) {
      showInfoFunc("red", "Atleast one tag required");
      return false;
    }
    //details
    if (!postInfo.details || Object.keys(postInfo.details).length === 0) {
      showInfoFunc("red", "Atleast one detail required");
      return false;
    }
    return true;
  };
  //set sidebar nature for this component
  useEffect(() => {
    setSidebarToggle((prev) => ({ ...prev, type: "type2", status: false }));
  }, [setSidebarToggle]);
  
  const [pendingJob, setPendingJob] = useState<{ id: string; ticket: string; destination: string } | null>(null);
  const [jobState, setJobState] = useState("queued");

  useEffect(() => {
    if (!pendingJob) return;
    const { id, ticket, destination } = pendingJob;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let socket: WebSocket | undefined;

    function update(state: string) {
      if (!active) return;
      if (state === "queued" || state === "processing") setJobState(state);
      if (state !== "completed" && state !== "failed") return;
      active = false;
      setPendingJob(null);
      if (state === "completed") {
        handleNewMessage("Video published.");
        navigate(destination, { replace: true });
      } else {
        setShowInfo({ status: true, color: "red", message: "Video processing failed. Check the file and try again." });
      }
    }

    async function poll() {
      if (!active) return;
      const result = await sendRequest<{ state: string }>("post-jobs/" + id, "GET", null, {}, false);
      if (!active) return;
      if (result.success) update(result.data.state);
      else if (result.status === 401 || result.status === 404) {
        active = false;
        setPendingJob(null);
        setShowInfo({ status: true, color: "red", message: "Video status is unavailable. Check your channel before uploading again." });
        return;
      }
      if (active) timer = setTimeout(poll, socket?.readyState === WebSocket.OPEN ? 15000 : 2500);
    }

    try {
      const endpoint = new URL(backendHost + "/ws/video-jobs");
      endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(endpoint);
      socket.onopen = () => socket?.send(ticket);
      socket.onmessage = ({ data }) => {
        try { update(JSON.parse(String(data)).state); } catch { /* Keep polling if a status frame is invalid. */ }
      };
    } catch {
      // HTTP status checks work even when the network blocks WebSockets.
    }
    timer = setTimeout(poll, 2500);
    return () => {
      active = false;
      clearTimeout(timer);
      socket?.close();
    };
  }, [handleNewMessage, navigate, pendingJob, sendRequest]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || pendingJob || !validateData() || !postInfo.channel_id) return;
    const handler = channel?.find((item) => item._id === postInfo.channel_id)?.channelHandler;
    const destination = handler ? "/channel/" + encodeURIComponent(handler) : "/";
    const data = new FormData();
    data.append("channel_id", postInfo.channel_id);
    data.append("title", postInfo.title);
    data.append("type", postInfo.type);
    data.append("category", postInfo.category);
    data.append("tags", postInfo.tags.join(","));
    data.append("thumbnail", postInfo.thumbnail);
    data.append("videoURL", postInfo.videoURL);
    data.append("description", postInfo.description);
    data.append("details", JSON.stringify(postInfo.details));
    const result = await sendRequest<{ message: string; jobId?: string; ticket?: string }>("create_post", "POST", data, {}, false);
    if (!result.success) {
      showInfoFunc("red", result.error);
      return;
    }
    if (result.data.jobId && result.data.ticket) {
      setJobState("queued");
      setPendingJob({ id: result.data.jobId, ticket: result.data.ticket, destination });
    } else {
      handleNewMessage(result.data.message);
      navigate(destination, { replace: true });
    }
  }
  // Form with field required to create a new post, input used like text,file,radio. and onchange their respective changes to target value
  if (!signedIn) return <div className="feed-empty"><h1>Sign in to upload</h1><Link href="/login" className="action-button">Sign in</Link></div>;
  if (channelError) return <p className="feed-empty" role="alert">Unable to load your channels.</p>;
  if (!channel) return <p className="feed-empty" role="status">Loading your channels…</p>;
  return channel.length > 0 ? (
    <section className="text-text flex flex-col gap-4 p-8 md:p-4">
      <h1
        className="
  [font-variant:small-caps] justify-self-center self-center 
  text-2xl md:text-4xl font-medium tracking-wide
  bg-linear-to-b from-text from-0% via-text via-50% to-primary to-50%
  bg-clip-text text-transparent
  drop-shadow-sm
"
      >
        Create Post
      </h1>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-8 w-full md:w-3/4 xl:w-1/2 self-center"
      >
        {/* 1st row Title*/}
        <article className="whitespace-nowrap flex flex-col items-center w-full">
          <label
            htmlFor="title"
            id="titleLabel"
            className="bg-bgprimary ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
          >
            Title
          </label>
          <input
            type="text"
            name="title"
            id="title"
            value={postInfo.title}
            className="border border-border rounded-md p-2 -mt-3 w-full"
            placeholder=""
            aria-required
            onChange={(e) =>
              setPostInfo((prev) => ({ ...prev, title: e.currentTarget.value }))
            }
          />
        </article>
        {/* 2nd row type and category*/}
        <article className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* type and category+channel_id */}
          <article className="relative whitespace-nowrap flex flex-col justify-center w-full">
            <p
              id="postTypeLabel"
              className="bg-bgprimary ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
            >
              Type
            </p>
            <div className="flex flex-wrap gap-3 border-border border -mt-3 rounded-md px-2 pt-5 pb-2">
              {typeAllowed.map((cat) => (
                <label
                  key={cat.toLowerCase()}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="postType"
                    value={cat.toLowerCase()}
                    required
                    onChange={(e) =>
                      setPostInfo((prev) => ({
                        ...prev,
                        type: e.currentTarget.value,
                      }))
                    }
                    className="w-4 h-4 accent-red-600"
                  />
                  <span className="capitalize">{cat}</span>
                </label>
              ))}
            </div>
          </article>
          <article className="flex flex-col gap-2">
            <article className="whitespace-nowrap flex flex-col items-center w-full">
              <label
                htmlFor="category"
                id="categoryLabel"
                className="bg-bgprimary ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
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
                aria-required
                onChange={(e) =>
                  setPostInfo((prev) => ({
                    ...prev,
                    category: e.currentTarget.value,
                  }))
                }
              />
            </article>
            <article className="whitespace-nowrap flex flex-col items-center w-full">
              <label
                htmlFor="channelID"
                id="channelIDLabel"
                className="bg-bgprimary ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
              >
                Handler
              </label>
              <select
                className="border border-border rounded-md w-full py-4 -mt-3 bg-bgprimary text-text"
                name="channelID"
                id="channelID"
                value={postInfo.channel_id ?? ""}
                required
                onChange={(e) => {
                  const channelId = e.currentTarget.value;
                  setPostInfo((prev) => ({
                    ...prev,
                    channel_id: channelId,
                  }));

                }}
              >
                <option value="">Select a channel</option>
                {channel.map((item, index) => (
                  <option
                    key={`channelHandler/option/${index}`}
                    value={item._id}
                    className=""
                  >
                    {item.channelHandler}
                  </option>
                ))}
              </select>
            </article>
          </article>
        </article>
        {/* 3rd Row thumbnail & video*/}
        <article className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Thumbnail */}
          <article className="relative flex gap-2 items-center justify-center">
            <div
              className="border border-border w-full h-full min-h-50 rounded-md overflow-hidden bg-cover bg-center"
              style={{ backgroundImage: `url(${preview.thumbnail})` }}
            ></div>
            <div className="absolute bg-bgprimary border border-border min-w-fit p-2 rounded-xl overflow-hidden">
              <label
                htmlFor="postThumbnail"
                id="postThumbnailLabel"
                className="bg-bgprimary ml-4 z-2 w-min self-start after:content-['*'] after:text-red-600 after:ml-1 flex items-center icon"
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
                  setPostInfo((prev) => ({
                    ...prev,
                    thumbnail: e.target.files[0],
                  }));
                  setPreview((prev) => ({
                    ...prev,
                    thumbnail: URL.createObjectURL(e.target.files[0]),
                  }));
                }}
              />
            </div>
          </article>
          {/* Video */}
          <article className="relative flex gap-2 items-center justify-center">
            <video
              src={preview.video}
              className="border border-txlight aspect-video w-full h-full min-h-50 rounded-md overflow-hidden bg-cover bg-center"
            />
            <div className="absolute bg-bgprimary border border-border min-w-fit p-2 rounded-xl overflow-hidden">
              <label
                htmlFor="postVideo"
                id="postVideoLabel"
                className="bg-bgprimary ml-4 z-2 w-min self-start after:content-['*'] after:text-red-600 after:ml-1 flex items-center icon"
              >
                Video
                <div className="flex items-center px-2">
                  <IoCloudUpload className="text-4xl mt-1" />
                </div>
              </label>
              <input
                className="hidden rounded-md border-border"
                type="file"
                name="postVideo"
                id="postVideo"
                accept="video/mp4, video/wav, video/webm,video/mov"
                onChange={(e) => {
                  setPostInfo((prev) => ({
                    ...prev,
                    videoURL: e.target.files[0],
                  }));
                  setPreview((prev) => ({
                    ...prev,
                    video: `${URL.createObjectURL(e.target.files[0])}#1.5`,
                  }));
                }}
              />
            </div>
          </article>
        </article>
        {/* 4th row tags and details */}
        <article className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Tags */}
          <article className="whitespace-nowrap flex flex-col items-center w-full">
            <label
              htmlFor="tags"
              id="tagsLabel"
              className="bg-bgprimary ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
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
                aria-required
                onChange={(e) => setTag(e.currentTarget.value)}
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
              className="bg-bgprimary ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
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
                aria-required
                onChange={(e) =>
                  setDetail((prev) => ({ ...prev, key: e.currentTarget.value }))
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
                aria-required
                onChange={(e) =>
                  setDetail((prev) => ({ ...prev, value: e.currentTarget.value }))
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
        {/* 5th row Description */}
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
              setPostInfo((prev) => ({ ...prev, description: e.currentTarget.value }))
            }
          />
        </article>
        {/*backend information handler */}
        {pendingJob && <p role="status" className="text-center">{jobState === "processing" ? "Processing video…" : "Video queued for processing…"}</p>}
        {showInfo.status && (
          <p className={`text-center font-bold text-${showInfo.color}-500`}>
            {showInfo.message}
          </p>
        )}
        {/* submit& cancel button */}
        <div className="flex self-center gap-4">
          <button
            className="font-medium py-2 px-6 rounded-md border border-border icon"
            type="button"
            onClick={() => navigate("/", { replace: true })}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || Boolean(pendingJob)}
            className="flex items-center justify-center gap-2 font-medium py-2 px-6 rounded-md border border-border self-center shadow-[0.1px_0.1px_10px_0.1px_#222222_inset] icon"
          >
            <p>{pendingJob ? "Processing" : "Submit"}</p>
            {loading && (
              <p className="w-5 aspect-square rounded-full border-2 border-l-bgprimary border-r-primary border-b-secondary border-t-bgprimary animate-[spin_0.3s_linear_infinite]"></p>
            )}
          </button>
        </div>
      </form>
    </section>
  ) : (
    <section className="feed-empty">
      <h1>Create a channel to upload videos</h1>
      <Link className="action-button" href="/channel/create">Create channel</Link>
    </section>
  );
}
