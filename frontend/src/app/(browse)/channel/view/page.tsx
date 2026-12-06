import ViewChannel from "@/component/channel/ViewChannel";
import { serverRequest } from "@/server/session";
import { pageRequestError } from "@/server/pageRequestError";
import type { ChannelSummary } from "@/types";

export default async function MyChannelsPage() {
  const channels = await serverRequest<{ data: ChannelSummary[] }>("my_channels");
  if (!channels.data) pageRequestError(channels.status, "/channel/view");
  return <ViewChannel initialChannels={channels.data.data} />;
}
