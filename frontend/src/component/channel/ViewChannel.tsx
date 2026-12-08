"use client";

import Link from "next/link";
import { Plus, Tv } from "lucide-react";
import { useEffect, useState } from "react";
import { usePageContext } from "@/navigation";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setChannel } from "@/store/Slices/channelSlice";
import type { ChannelSummary } from "@/types";
import ChannelCards from "./ChannelCards";

export default function ViewChannel({ initialChannels }: { initialChannels: ChannelSummary[] }) {
  const { setSidebarToggle, handleNewMessage } = usePageContext();
  const dispatch = useAppDispatch();
  const [hydrated, setHydrated] = useState(false);
  const storedChannels = useAppSelector((store) => store.channels.items);
  const channels = hydrated ? storedChannels : initialChannels;
  useEffect(() => {
    setSidebarToggle({ type: "type1", status: true });
  }, [setSidebarToggle]);
  useEffect(() => {
    dispatch(setChannel({ items: initialChannels }));
    setHydrated(true);
  }, [dispatch, initialChannels]);

  return (
    <section className="workspace">
      <header className="page-heading page-heading-row">
        <div><h1>Your channels</h1><p>View and manage the channels you own.</p></div>
        <Link className="solid-primary" href="/channel/create"><Plus size={18} /> Create channel</Link>
      </header>
      {channels.length ? <div className="channel-card-grid">{channels.map((channel) =>
          <ChannelCards key={channel._id} channel={channel} handleNewMessage={handleNewMessage} />,
        )}</div>
        : <div className="feed-empty"><Tv size={32} /><h2>No channels yet</h2><p>Create a channel to start sharing videos.</p></div>}
    </section>
  );
}
