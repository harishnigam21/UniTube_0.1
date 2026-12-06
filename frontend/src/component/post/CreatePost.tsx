import useMediaUpload from "@/hooks/useMediaUpload";
import UploadProgress from "@/component/common/UploadProgress";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { backendHost } from "@/config";
import type { ChannelSummary } from "@/types";
import { Film, X } from "lucide-react";
import { useNavigate, usePageContext } from "@/navigation";
import useApi from "../../hooks/Api";
import Loading from "../other/Loading";
import StillImagePreview from "../other/StillImagePreview";
import { ImageInitial } from "../common/ImageWithFallback";
import PageSkeleton from "../other/PageSkeleton";
import { useAppSelector as useSelector } from "@/store/hooks";
export default function CreatePost() {
  const { setSidebarToggle, handleNewMessage } = usePageContext();
  const { loading: apiLoading, sendRequest } = useApi();
  const { progress, upload, clearProgress } = useMediaUpload();
  const [uploading, setUploading] = useState(false);
  const loading = apiLoading || uploading; //custom hook, using loading to manage loading between api calls and sendRequest function to make api call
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

    channel_id: "",
    title: "",
    type: "",
    category: "",
    tags: [] as string[],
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
    video: "",
  });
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
    setUploading(true);
    try {
      if (!(postInfo.thumbnail instanceof File) || !(postInfo.videoURL instanceof File)) return;
      const options = { channelId: postInfo.channel_id, postType: postInfo.type };
      const { thumbnail, videoURL } = await upload(sendRequest, [
        ["thumbnail", postInfo.thumbnail],
        ["videoURL", postInfo.videoURL],
      ], options);
      const data = { ...postInfo, thumbnail, videoURL, tags: postInfo.tags.join(",") };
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
    } catch (error) {
      showInfoFunc("red", error instanceof Error ? error.message : "Upload failed.");
    } finally {
      clearProgress();
      setUploading(false);
    }
  }
  function addTag() {
    const value = tag.trim();
    if (!value || postInfo.tags.includes(value) || postInfo.tags.length >= 30) return;
    setPostInfo((previous) => ({ ...previous, tags: [...previous.tags, value] }));
    setTag("");
  }

  function addDetail() {
    const key = detail.key.trim();
    const value = detail.value.trim();
    if (!key || !value || Object.keys(postInfo.details).length >= 40) return;
    if (key.startsWith("$") || key.includes(".") || ["__proto__", "constructor", "prototype"].includes(key)) {
      showInfoFunc("red", "Use a plain label for the detail.");
      return;
    }
    setPostInfo((previous) => ({ ...previous, details: { ...previous.details, [key]: value } }));
    setDetail({ key: "", value: "" });
  }

  if (!signedIn) return <section className="feed-empty"><h1>Sign in to upload</h1><Link href="/login" className="action-button">Sign in</Link></section>;
  if (channelError) return <p className="feed-empty" role="alert">Unable to load your channels.</p>;
  if (!channel) return <PageSkeleton layout="upload" label="Loading upload form" />;
  if (!channel.length) return <section className="feed-empty"><h1>Create a channel to upload videos</h1><Link className="action-button" href="/channel/create">Create channel</Link></section>;

  return (
    <section className="workspace upload-workspace">
      <header className="page-heading">
        <h1>Create a post</h1>
        <p>Upload a video and add the details people will see in the feed.</p>
      </header>
      <form className="upload-layout" onSubmit={handleSubmit}>
        <section className="workspace-panel upload-details" aria-labelledby="upload-details">
          <h2 id="upload-details">Post details</h2>
          <label className="form-field">Title<input value={postInfo.title} required minLength={4} maxLength={200} onChange={(event) => setPostInfo({ ...postInfo, title: event.target.value })} /></label>
          <div className="form-grid">
            <label className="form-field">Channel
              <select required value={postInfo.channel_id ?? ""} onChange={(event) => setPostInfo({ ...postInfo, channel_id: event.target.value })}>
                <option value="">Select a channel</option>
                {channel.map((item) => <option key={item._id} value={item._id}>{item.channelName} · {item.channelHandler}</option>)}
              </select>
            </label>
            <label className="form-field">Post type
              <select required value={postInfo.type} onChange={(event) => setPostInfo({ ...postInfo, type: event.target.value })}>
                <option value="">Select a type</option>
                {typeAllowed.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
              </select>
            </label>
          </div>
          <label className="form-field">Category<input required minLength={3} maxLength={80} value={postInfo.category} onChange={(event) => setPostInfo({ ...postInfo, category: event.target.value })} /></label>
          <label className="form-field">Description <small>Optional</small><textarea rows={4} maxLength={500} value={postInfo.description} onChange={(event) => setPostInfo({ ...postInfo, description: event.target.value })} /></label>
          <div className="form-field">
            <label htmlFor="upload-tag">Tags</label>
            <div className="form-inline"><input id="upload-tag" maxLength={80} value={tag} onChange={(event) => setTag(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addTag(); } }} /><button className="solid-secondary" type="button" onClick={addTag}>Add tag</button></div>
            {postInfo.tags.length > 0 && <ul className="form-chips">{postInfo.tags.map((value) => <li key={value}>{value}<button type="button" aria-label={"Remove tag " + value} onClick={() => setPostInfo((previous) => ({ ...previous, tags: previous.tags.filter((item) => item !== value) }))}><X size={14} /></button></li>)}</ul>}
          </div>
          <details className="upload-extra">
            <summary>Additional details <small>Optional</small></summary>
            <div className="form-grid">
              <label className="form-field">Label<input value={detail.key} maxLength={80} onChange={(event) => setDetail({ ...detail, key: event.target.value })} /></label>
              <label className="form-field">Value<input value={detail.value} maxLength={500} onChange={(event) => setDetail({ ...detail, value: event.target.value })} /></label>
            </div>
            <button className="solid-secondary" type="button" onClick={addDetail}>Add detail</button>
            {Object.keys(postInfo.details).length > 0 && <ul className="form-chips">{Object.entries(postInfo.details).map(([key, value]) => <li key={key}>{key} · {value}<button type="button" aria-label={"Remove detail " + key} onClick={() => setPostInfo((previous) => { const details = { ...previous.details }; delete details[key]; return { ...previous, details }; })}><X size={14} /></button></li>)}</ul>}
          </details>
        </section>

        <section className="workspace-panel upload-media" aria-labelledby="upload-media">
          <h2 id="upload-media">Media</h2>
          <label className="form-field">Video file
            <span className="upload-preview">{preview.video ? <video src={preview.video} muted preload="metadata" playsInline /> : <Film size={28} aria-hidden="true" />}</span>
            <input type="file" accept="video/mp4,video/webm,video/quicktime,.mov,audio/wav,.wav" required onChange={(event) => {
              const file = event.target.files?.[0];
              setPostInfo((previous) => ({ ...previous, videoURL: file ?? "" }));
              setPreview((previous) => ({ ...previous, video: file ? URL.createObjectURL(file) + "#t=0.1" : "" }));
            }} />
          </label>
          <label className="form-field">Thumbnail
            <span className="upload-preview">{typeof postInfo.thumbnail !== "string" ? <StillImagePreview file={postInfo.thumbnail} name={postInfo.title} /> : <ImageInitial name={postInfo.title} className="still-image-preview" />}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" required onChange={(event) => {
              const file = event.target.files?.[0];
              setPostInfo((previous) => ({ ...previous, thumbnail: file ?? "" }));
            }} />
          </label>
        </section>

        <footer className="workspace-panel upload-actions">
          <UploadProgress percent={progress} label="Post media" completionLabel="Publishing post" />
          <div>
            {pendingJob && <p role="status">{jobState === "processing" ? "Processing video…" : "Video queued for processing…"}</p>}
            {showInfo.status && <p className="form-error" role="alert">{showInfo.message}</p>}
          </div>
          <Link href="/" className="solid-secondary">Cancel</Link>
          <button type="submit" className="solid-primary" disabled={loading || Boolean(pendingJob)}>{(pendingJob || loading) && <Loading small />}{pendingJob ? "Processing video" : progress === 100 ? "Publishing" : loading ? "Uploading" : "Publish post"}</button>
        </footer>
      </form>
    </section>
  );
}
