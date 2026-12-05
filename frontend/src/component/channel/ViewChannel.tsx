import Link from "next/link";
import { Plus, Tv } from "lucide-react";
import { useEffect } from "react";
import useApi from "@/hooks/Api";
import { usePageContext } from "@/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setChannel } from "@/store/Slices/channelSlice";
import type { ChannelSummary } from "@/types";
import ChannelCards from "./ChannelCards";
import PageSkeleton from "../other/PageSkeleton";

export default function ViewChannel() {
  const { setSidebarToggle, handleNewMessage } = usePageContext();
  const { data, error, loading, sendRequest } = useApi();
  const dispatch = useAppDispatch();
  const channels = useAppSelector((store) => store.channels.items);
  useEffect(() => {
    setSidebarToggle({ type: "type1", status: true });
  }, [setSidebarToggle]);
  useEffect(() => {
    let active = true;
    sendRequest<{ data: ChannelSummary[] }>("my_channels").then((result) => {
      if (active && result.success) dispatch(setChannel({ items: result.data.data }));
    });
    return () => { active = false; };
  }, [dispatch, sendRequest]);

  return (
    <section className="workspace">
      <header className="page-heading page-heading-row">
        <div><h1>My channels</h1><p>View and manage the channels you own.</p></div>
        <Link className="solid-primary" href="/channel/create"><Plus size={18} /> Create channel</Link>
      </header>
      {error ? <p className="feed-empty" role="alert">{error}</p>
        : loading || data === null ? <PageSkeleton layout="channels" label="Loading channels" showHeading={false} />
        : channels.length ? <div className="channel-card-grid">{channels.map((channel) =>
          <ChannelCards key={channel._id} channel={channel} handleNewMessage={handleNewMessage} />,
        )}</div>
        : <div className="feed-empty"><Tv size={32} /><h2>No channels yet</h2><p>Create a channel to start sharing videos.</p></div>}
    </section>
  );
}
