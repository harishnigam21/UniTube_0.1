import Loading from "@/component/other/Loading";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { mediaUrl } from "@/config";
import type { ChannelSummary } from "@/types";
import { useAppDispatch } from "@/store/hooks";
import { deleteChannelID } from "@/store/Slices/userSlice";
import { deleteChannel } from "@/store/Slices/channelSlice";
import useApi from "@/hooks/Api";

export default function ChannelCards({ channel, handleNewMessage }: { channel: ChannelSummary; handleNewMessage: (message: string) => void }) {
  const dispatch = useAppDispatch();
  const { loading, sendRequest } = useApi();
  const [confirming, setConfirming] = useState(false);
  const [brokenImage, setBrokenImage] = useState(false);

  async function remove() {
    const result = await sendRequest<{ data: string; message: string }>("delete_channel/" + channel._id, "DELETE", null, {}, false);
    if (result.success) {
      dispatch(deleteChannelID({ id: result.data.data }));
      dispatch(deleteChannel({ id: result.data.data }));
      handleNewMessage(result.data.message);
    } else {
      handleNewMessage(result.error);
    }
  }

  return (
    <article className="channel-card">
      <div className="channel-card-cover">{channel.channelBanner && <img src={mediaUrl(channel.channelBanner)} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}</div>
      <div className="channel-card-body">
        <span className="avatar channel-card-avatar">{channel.channelPicture && !brokenImage ? <img src={mediaUrl(channel.channelPicture)} alt="" loading="lazy" onError={() => setBrokenImage(true)} /> : channel.channelName[0]?.toUpperCase()}</span>
        <h2>{channel.channelName}</h2>
        <p>{channel.channelHandler}</p>
        <div className="channel-card-counts"><span>{channel.subscribers ?? 0} subscribers</span><span>{channel.posts ?? 0} posts</span></div>
        {confirming ? <div className="channel-card-confirm">
          <p>Delete this channel and its posts?</p>
          <div className="channel-card-actions">
            <button className="solid-secondary" type="button" disabled={loading} onClick={() => setConfirming(false)}>Cancel</button>
            <button className="solid-primary" type="button" disabled={loading} onClick={remove}>{loading && <Loading small />}{loading ? "Deleting…" : "Delete channel"}</button>
          </div>
        </div> : <div className="channel-card-actions">
          <Link className="solid-secondary" href={"/channel/" + encodeURIComponent(channel.channelHandler)}>View channel <ArrowUpRight size={16} /></Link>
          <button className="icon-button" type="button" aria-label={"Delete " + channel.channelName} onClick={() => setConfirming(true)}><Trash2 size={18} /></button>
        </div>}
      </div>
    </article>
  );
}
