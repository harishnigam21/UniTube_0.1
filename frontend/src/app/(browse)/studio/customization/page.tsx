import { Suspense } from "react";
import Customization from "@/component/studio/Main/Cutomization/page";
import PageSkeleton from "@/component/other/PageSkeleton";
import { serverRequest } from "@/server/session";
import { pageRequestError } from "@/server/pageRequestError";
import type { ChannelSummary } from "@/types";

async function CustomizeContent({ searchParams }: { searchParams: Promise<{ channel?: string }> }) {
  const { channel } = await searchParams;
  const channels = await serverRequest<{ data: ChannelSummary[] }>("my_channels");
  if (!channels.data) pageRequestError(channels.status,
    "/studio/customization" + (typeof channel === "string" ? "?channel=" + encodeURIComponent(channel) : ""));
  return <Customization key={channel} channels={channels.data.data} channelId={channel} />;
}

export default function CustomizePage({ searchParams }: { searchParams: Promise<{ channel?: string }> }) {
  return <Suspense fallback={<PageSkeleton layout="upload" label="Loading channel customization" />}>
    <CustomizeContent searchParams={searchParams} />
  </Suspense>;
}
