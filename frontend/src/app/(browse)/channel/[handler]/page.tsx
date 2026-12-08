import Channel from "@/component/channel/Channel";
import { serverRequest } from "@/server/session";
import { pageRequestError } from "@/server/pageRequestError";
import type { ChannelDetail } from "@/types";

export default async function ChannelPage({ params }: { params: Promise<{ handler: string }> }) {
  const handler = (await params).handler.replace(/^%40/i, "@");
  const destination = "/channel/" + encodeURIComponent(handler);
  const channel = await serverRequest<{ data: ChannelDetail }>("channel/" + encodeURIComponent(handler), true);
  if (!channel.data) pageRequestError(channel.status, destination);
  return <Channel key={handler} initialChannel={channel.data.data} />;
}
