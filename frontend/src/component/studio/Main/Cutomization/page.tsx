"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import useApi from "@/hooks/Api";
import { useNavigate, usePageContext } from "@/navigation";
import type { ChannelSummary } from "@/types";
import useMediaUpload from "@/hooks/useMediaUpload";
import UploadProgress from "@/component/common/UploadProgress";

export default function Customization() {
  const { sendRequest } = useApi();
  const { handleNewMessage } = usePageContext();
  const navigate = useNavigate();
  const channelId = useSearchParams().get("channel");
  const [channels, setChannels] = useState<ChannelSummary[]>([]);
  const [selectedId, setSelectedId] = useState(channelId ?? "");
  const { progress, upload, clearProgress } = useMediaUpload();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void sendRequest<{ data: ChannelSummary[] }>("my_channels").then((result) => {
      if (!active) return;
      if (!result.success) {
        setMessage(result.error);
        return;
      }
      setChannels(result.data.data);
      setSelectedId((previous) => result.data.data.find((channel) => channel._id === previous)?._id ?? result.data.data[0]?._id ?? "");
    });
    return () => { active = false; };
  }, [sendRequest]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const channel = channels.find((item) => item._id === selectedId);
    if (!channel || saving) return;
    const form = new FormData(event.currentTarget);
    setMessage("");
    setSaving(true);

    try {
      const files: ["channelPicture" | "channelBanner", File][] = [];
      for (const field of ["channelPicture", "channelBanner"] as const) {
        const file = form.get(field);
        if (file instanceof File && file.size) files.push([field, file]);
      }
      if (!files.length) {
        setMessage("Choose a profile picture or banner to upload.");
        return;
      }
      const images = await upload(sendRequest, files, { channelId: channel._id });
      const result = await sendRequest("update_channel/" + channel._id, "PATCH", images);
      if (!result.success) throw new Error(result.error);
      handleNewMessage("Channel images updated.");
      navigate("/channel/" + encodeURIComponent(channel.channelHandler));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      clearProgress();
      setSaving(false);
    }
  }

  return (
    <section className="workspace">
      <header className="page-heading"><h1>Customize channel</h1></header>
      <form className="workspace-panel" onSubmit={save}>
        <fieldset disabled={saving || !channels.length}>
          <label>
            Channel
            <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              {channels.map((channel) => <option key={channel._id} value={channel._id}>{channel.channelName}</option>)}
            </select>
          </label>
          <label>Profile picture <input type="file" name="channelPicture" accept="image/jpeg,image/png,image/webp,image/avif" /></label>
          <label>Banner <input type="file" name="channelBanner" accept="image/jpeg,image/png,image/webp,image/avif" /></label>
          <button type="submit" className="solid-primary">{progress !== null && progress < 100 ? "Uploading" : saving ? "Saving" : "Save images"}</button>
        </fieldset>
        <UploadProgress percent={progress} label="Channel images" completionLabel="Saving channel" />
        {message && <p className="form-error" role="alert">{message}</p>}
      </form>
    </section>
  );
}
