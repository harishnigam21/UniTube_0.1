import useMediaUpload from "@/hooks/useMediaUpload";
import UploadProgress from "@/component/common/UploadProgress";
import Loading from "@/component/other/Loading";
import { useEffect, useState } from "react";
import Link from "next/link";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import { useAppDispatch as useDispatch } from "@/store/hooks";
import { updateChannel } from "../../store/Slices/userSlice";
import { addChannel } from "../../store/Slices/channelSlice";
import { useNavigate, usePageContext } from "@/navigation";
import useApi from "../../hooks/Api";
export default function CreateChannel() {
  const { setSidebarToggle, handleNewMessage } = usePageContext(); //taking props that is provided to outlet
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading: apiLoading, sendRequest } = useApi();
  const { progress, upload, clearProgress } = useMediaUpload();
  const [uploading, setUploading] = useState(false);
  const loading = apiLoading || uploading; //custom hook, using loading to manage loading between api calls and sendRequest function to make api call
  const { loading: HandlerLoading, sendRequest: HandlerRequest } = useApi();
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
  //state that manage the use availability
  const [handlerAvailability, setHandlerAvailability] = useState("na"); //yes,no,na

  //state to manage for data
  const [channelName, setChannelName] = useState("");
  const [channelHandler, setChannelHandler] = useState("");
  const [channelPicture, setChannelPicture] = useState<File | null>(null);

  //state that preview to banner and picture
  const [preview, setPreview] = useState({
    picture: "",
  });
  useEffect(() => {
    const picture = preview.picture;
    return () => { if (picture.startsWith("blob:")) URL.revokeObjectURL(picture); };
  }, [preview.picture]);
  //Handle sidebar nature
  useEffect(() => {
    setSidebarToggle((prev) => ({ ...prev, type: "type2", status: false }));
  }, [setSidebarToggle]);

  // handler validation
  const validateHandler = (name: string) => {
    const HANDLER_REGEX = /^@[a-z0-9._-]{3,30}$/;
    if (!name.startsWith("@")) {
      showInfoFunc("red", "Handler must start with @");
      return false;
    }
    // ... (other checks)
    if (!HANDLER_REGEX.test(name)) {
      showInfoFunc("red", "Invalid characters in handler");
      return false;
    }
    return true;
  };
  //form validation
  const validateData = () => {
    // 1. Channel Name
    if (!channelName || channelName.trim().length < 4) {
      showInfoFunc("red", "Channel name must be at least 4 characters");
      return false;
    }

    // 2. File Validation (Checking objects, not URLs)
    if (!channelPicture || !(channelPicture instanceof File)) {
      showInfoFunc("red", "Please select a valid Profile picture file");
      return false;
    }

    // 3. Handler (Call the function and return its result)
    return validateHandler(channelHandler);
  };

  //form submission after all field validation completes, on success response adding channel at reduc channel slice items and also update channel array at user Slice and setting state to their initial state.
  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (loading || !validateData() || !(channelPicture instanceof File)) return;
    setUploading(true);
    try {
      const { channelPicture: picture } = await upload(sendRequest, [["channelPicture", channelPicture]]);
      const result = await sendRequest("create_channel", "POST", { channelName, channelHandler, channelPicture: picture }, {}, false);
      const data = result?.data;
      showInfoFunc(result.success ? "green" : "red", data?.message ?? result.error);
      if (result && result.success) {
        dispatch(updateChannel({ id: data.data._id }));
        dispatch(addChannel({ item: data.data }));
        setHandlerAvailability("na");
        setChannelName("");
        setChannelHandler("");
        setChannelPicture(null);
        setPreview({ picture: "" });
        handleNewMessage("Channel created.", "success");
        navigate(`/channel/${data.data.channelHandler}`);
      }
    } catch (error) {
      showInfoFunc("red", error instanceof Error ? error.message : "Upload failed.");
    } finally {
      clearProgress();
      setUploading(false);
    }
  };

  //send request to check weather handler exist or not
  const checkhandlerAvailabilty = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!validateHandler(channelHandler)) {
      return;
    }
    await HandlerRequest(`validatehandler/${channelHandler}`, "GET").then(
      (result) => {
        if (result && result.success) {
          setHandlerAvailability("yes");
        } else {
          setHandlerAvailability(result.status === 409 ? "no" : "na");
          if (result.status !== 409) showInfoFunc("red", result.error);
        }
      },
    );
  }; //Form that collect information that required to create a channel,extra thing used - used URL.createObjectURL() to preview picture nad banner
  return (
    <section className="workspace create-channel-workspace">
      <header className="page-heading">
        <h1>Create a channel</h1>
        <p>Choose the name, handle, and picture viewers will see.</p>
      </header>
      <form className="workspace-panel create-channel-form" onSubmit={handleSubmit}>
        <label className="form-field">Profile picture
          <span className="avatar create-channel-avatar"><ImageWithFallback src={preview.picture} name={channelName} alt="Profile picture preview" /></span>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" required onChange={(event) => {
            const file = event.target.files?.[0];
            setChannelPicture(file ?? null);
            setPreview({ picture: file ? URL.createObjectURL(file) : "" });
          }} />
        </label>
        <label className="form-field">Channel name
          <input required minLength={4} maxLength={100} value={channelName} onChange={(event) => {
            setChannelName(event.target.value);
            setChannelHandler("@" + event.target.value.replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 30));
            setHandlerAvailability("na");
          }} />
        </label>
        <div className="form-field">
          <label htmlFor="channel-handle">Handle</label>
          <div className="form-inline">
            <input id="channel-handle" required maxLength={31} value={channelHandler} placeholder="@yourchannel" onChange={(event) => {
              setChannelHandler(event.target.value);
              setHandlerAvailability("na");
            }} />
            <button type="button" className="solid-secondary" disabled={HandlerLoading} onClick={checkhandlerAvailabilty}>{HandlerLoading && <Loading small />}{HandlerLoading ? "Checking…" : "Check availability"}</button>
          </div>
          {handlerAvailability !== "na" && <p role="status" data-feedback={handlerAvailability === "yes" ? "success" : "warning"}>{handlerAvailability === "yes" ? "Handle is available." : "This handle is taken."}</p>}
        </div>
        {showInfo.status && <p role={showInfo.color === "red" ? "alert" : "status"} data-feedback={showInfo.color === "red" ? "error" : "success"}>{showInfo.message}</p>}
        <UploadProgress percent={progress} label="Channel picture" completionLabel="Creating channel" />
        <footer className="upload-actions">
          <Link href="/channel/view" className="solid-secondary">Cancel</Link>
          <button type="submit" className="solid-primary" disabled={loading || handlerAvailability === "no"}>{loading && <Loading small />}{progress !== null && progress < 100 ? "Uploading" : loading ? "Creating" : "Create channel"}</button>
        </footer>
      </form>
    </section>
  );
}
