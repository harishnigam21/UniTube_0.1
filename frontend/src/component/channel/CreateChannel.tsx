import { useEffect, useState } from "react";
import {
  IoCloudUpload,
  IoEnterSharp,
  IoCheckmarkCircleSharp,
} from "react-icons/io5";
import { FaCircleXmark } from "react-icons/fa6";
import dummyUploadAsset from "../../assets/images/dummy_upload.jpg";
const dummyUpload = dummyUploadAsset.src;
import { useAppDispatch as useDispatch } from "@/store/hooks";
import { updateChannel } from "../../store/Slices/userSlice";
import { addChannel } from "../../store/Slices/channelSlice";
import { useNavigate, usePageContext } from "@/navigation";
import useApi from "../../hooks/Api";
export default function CreateChannel() {
  const { setSidebarToggle, handleNewMessage } = usePageContext(); //taking props that is provided to outlet
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, sendRequest } = useApi(); //custom hook, using loading to manage loading between api calls and sendRequest function to make api call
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
    picture: dummyUpload,
  });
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
    // Only proceed if validateData returns TRUE
    if (!validateData()) {
      return; // Stop the function here
    }
    console.log("validation completed..");
    const data = new FormData();
    data.append("channelName", channelName);
    data.append("channelHandler", channelHandler);
    data.append("channelPicture", channelPicture);
    sendRequest("create_channel", "POST", data, {}, false)
      .then((result) => {
        const data = result?.data;
        showInfoFunc(result.success ? "green" : "red", data?.message ?? result.error);
        if (result && result.success) {
          dispatch(updateChannel({ id: data.data._id }));
          dispatch(addChannel({ item: data.data }));
          setHandlerAvailability("na");
          setChannelName("");
          setChannelHandler("");
          setChannelPicture(null);
          setPreview({ picture: dummyUpload });
          handleNewMessage("Redirecting to your channel page....");
          navigate(`/channel/${data.data.channelHandler}`);
        }
      })
      .finally(() => {
        URL.revokeObjectURL(preview.picture);
      });
  };

  //send request to check weather handler exist or not
  const checkhandlerAvailabilty = async (e: React.MouseEvent<SVGElement>) => {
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
    <section className="absolute top-0 left-0 w-screen h-screen text-text flex flex-col items-center-safe justify-center-safe gap-4 p-2 md:p-4 z-50 backdrop-blur-xs">
      <div className="flex flex-col gap-4 rounded-xl p-4 border border-border w-full md:w-3/4 xl:w-[40%] bg-border">
        <h2 className="font-bold text-xl sm:text-2xl">How you'll appear</h2>
        <form
          onSubmit={handleSubmit}
          className="flex flex-col items-center gap-1 w-full"
        >
          {/* channel picture */}
          <article className="flex flex-col items-center-safe gap-2 mt-14">
            <div
              style={{ backgroundImage: `url(${preview.picture})` }}
              className={`border border-border w-full min-w-30 max-w-80 aspect-square rounded-full bg-cover bg-center`}
            ></div>
            <div className="my-4">
              <label
                htmlFor="cpicture"
                id="cpictureLabel"
                className=" after:content-['*'] after:text-red-600 after:ml-1 text-tertiary cursor-pointer"
              >
                Select Picture
              </label>
              <input
                className="hidden"
                type="file"
                name="cpicture"
                id="cpicture"
                accept="image/png, image/jpeg, image/webp,image/jpg"
                onChange={(e) => {
                  setChannelPicture(e.target.files[0]);
                  setPreview((prev) => ({
                    ...prev,
                    picture: URL.createObjectURL(e.target.files[0]),
                  }));
                }}
              />
            </div>
          </article>
          {/* channel name */}
          <article className="whitespace-nowrap flex flex-col items-center min-w-[64%] max-w-96">
            <label
              htmlFor="cname"
              id="cnameLabel"
              className="bg-border ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
            >
              Name
            </label>
            <input
              type="text"
              name="cname"
              id="cname"
              value={channelName}
              className="border border-borderhover rounded-md p-3 -mt-3 w-full  outline-none focus:border-tertiary"
              placeholder=""
              aria-required
              onChange={(e) => {
                setChannelName(e.target.value);
                setChannelHandler(
                  `@${e.target.value.replace(/[^a-zA-Z0-9]/g, "").toLowerCase()}`,
                );
              }}
            />
          </article>
          {/* channel handler */}
          <article className="relative whitespace-nowrap flex flex-col items-center justify-center min-w-[64%] max-w-96">
            <label
              htmlFor="chandler"
              id="chandlerLabel"
              className="bg-border ml-4 z-2 w-fit self-start after:content-['*'] after:text-red-600 after:ml-1"
            >
              Handle
            </label>
            <input
              type="text"
              name="chandler"
              id="chandler"
              value={channelHandler}
              className="border border-borderhover rounded-md outline-none focus:border-tertiary p-3 -mt-3 w-full"
              placeholder="@...."
              aria-required
              onChange={(e) => {
                setChannelHandler(e.target.value);
                setHandlerAvailability("na");
              }}
            />
            <div className="absolute right-2 mt-3">
              {HandlerLoading ? (
                <p className="w-5 aspect-square rounded-full border-2 border-l-bgprimary border-r-primary border-b-secondary border-t-bgprimary animate-[spin_0.3s_linear_infinite]"></p>
              ) : handlerAvailability == "yes" ? (
                <IoCheckmarkCircleSharp
                  title="available"
                  className="text-green-500 text-2xl icon"
                />
              ) : handlerAvailability == "no" ? (
                <FaCircleXmark
                  title="available"
                  className="text-red-500 text-2xl icon"
                />
              ) : (
                <IoEnterSharp
                  title="check handler availability"
                  className="text-tertiary text-2xl icon"
                  onClick={checkhandlerAvailabilty}
                />
              )}
            </div>
          </article>
          <small className="min-w-[64%] max-w-96 text-[9px] mt-10">
            By clicking Create channel, you agree to{" "}
            <span className="text-tertiary">UniTube's Terms of Service.</span>
            Changes made to your name and profile picture are visible only on
            YouTube and not other Google services.{" "}
            <span className="text-tertiary">Learn more</span>
          </small>
          {/*backend information handler */}
          {showInfo.status && (
            <p className={`text-center font-bold text-${showInfo.color}-500`}>
              {showInfo.message}
            </p>
          )}
          {/* submit& cancel button */}
          <div className="flex self-end justify-end mt-5 gap-2">
            <button
              className="font-medium p-2 rounded-md border border-border icon"
              onClick={() => navigate("/", { replace: true })}
            >
              Cancel
            </button>
            <button
              disabled={
                loading ||
                channelName.length == 0 ||
                channelHandler.length == 0 ||
                handlerAvailability == "no"
              }
              type="submit"
              className="flex items-center justify-center gap-2 font-medium p-2 rounded-md border border-border self-center shadow-[0.1px_0.1px_10px_0.1px_#222222_inset] icon text-tertiary"
            >
              <p>Create Channel</p>
              {loading && (
                <p className="w-5 aspect-square rounded-full border-2 border-l-bgprimary border-r-primary border-b-secondary border-t-bgprimary animate-[spin_0.3s_linear_infinite]"></p>
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
