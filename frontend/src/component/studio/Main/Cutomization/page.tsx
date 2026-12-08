"use client";

import { useState, type FormEvent } from "react";
import useApi from "@/hooks/Api";
import { useNavigate, usePageContext } from "@/navigation";
import type { ChannelSummary } from "@/types";
import useMediaUpload from "@/hooks/useMediaUpload";
import UploadProgress from "@/component/common/UploadProgress";

export default function Customization({ channels, channelId }: { channels: ChannelSummary[]; channelId?: string }) {
  const { sendRequest } = useApi();
  const { handleNewMessage } = usePageContext();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(() =>
    channels.find((channel) => channel._id === channelId)?._id ?? channels[0]?._id ?? "");
  const { progress, upload, clearProgress } = useMediaUpload();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const selected = channels.find((channel) => channel._id === selectedId);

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
      const channelName = String(form.get("channelName") ?? "").trim();
      const description = String(form.get("description") ?? "").trim();
      if (channelName.length < 4 || channelName.length > 100 || description.length > 1000) {
        setMessage("Use a channel name of 4 to 100 characters and a description of up to 1000 characters.");
        return;
      }
      if (!files.length && channelName === channel.channelName && description === (channel.description ?? "")) {
        setMessage("No channel changes to save.");
        return;
      }
      const images = files.length ? await upload(sendRequest, files, { channelId: channel._id }) : {};
      const result = await sendRequest("update_channel/" + channel._id, "PATCH", { channelName, description, ...images }, {}, false);
      if (!result.success) throw new Error(result.error);
      handleNewMessage("Channel updated.", "success");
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
      <form className="workspace-panel library-form" onSubmit={save}>
        <fieldset className="library-form" disabled={saving || !channels.length}>
          <label className="form-field">
            Channel
            <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              {channels.map((channel) => <option key={channel._id} value={channel._id}>{channel.channelName}</option>)}
            </select>
          </label>
          {selected && <div className="library-form" key={selected._id}>
            <label className="form-field">Channel name<input name="channelName" defaultValue={selected.channelName} required minLength={4} maxLength={100} /></label>
            <label className="form-field">Handle<input value={selected.channelHandler} readOnly /></label>
            <label className="form-field">Description<textarea name="description" defaultValue={selected.description ?? ""} maxLength={1000} rows={4} /></label>
            <label className="form-field">Profile picture<input type="file" name="channelPicture" accept="image/jpeg,image/png,image/webp,image/avif" /></label>
            <label className="form-field">Banner<input type="file" name="channelBanner" accept="image/jpeg,image/png,image/webp,image/avif" /></label>
          </div>}
          <button type="submit" className="solid-primary">{progress !== null && progress < 100 ? "Uploading" : saving ? "Saving" : "Save changes"}</button>
        </fieldset>
        <UploadProgress percent={progress} label="Channel images" completionLabel="Saving channel" />
        {message && <p className="form-error" role="alert">{message}</p>}
      </form>
    </section>
  );
}
