import CreatePost from "@/component/post/CreatePost";
import { serverRequest } from "@/server/session";
import { pageRequestError } from "@/server/pageRequestError";
import type { ChannelSummary } from "@/types";

export default async function UploadPage() {
  const channels = await serverRequest<{ data: ChannelSummary[] }>("my_channels");
  if (!channels.data) pageRequestError(channels.status, "/post/create/upload");
  return <CreatePost channel={channels.data.data} />;
}
