"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ListVideo, Pencil, Plus, Trash2, X } from "lucide-react";
import FeedCard from "@/component/common/FeedCard";
import RelativeTime from "@/component/common/RelativeTime";
import UpdatePost from "@/component/post/UpdatePost";
import useApi from "@/hooks/Api";
import { libraryTitles, type LibraryPage, type LibrarySection, type PlaylistSummary } from "@/library";
import { usePageContext } from "@/navigation";
import type { VideoSummary } from "@/types";

type Props = { section: "playlists"; playlists: PlaylistSummary[] }
  | { section: Exclude<LibrarySection, "playlists">; data: LibraryPage };

export default function LibraryContent(props: Props) {
  const { section } = props;
  const router = useRouter();
  const { sendRequest, loading } = useApi();
  const { handleNewMessage } = usePageContext();
  const [form, setForm] = useState<"new" | "rename" | null>(null);
  const [confirm, setConfirm] = useState<"history" | "playlist" | VideoSummary | null>(null);
  const [editing, setEditing] = useState<VideoSummary | null>(null);
  const [error, setError] = useState("");
  const data = props.section === "playlists" ? undefined : props.data;
  const playlist = data?.playlist;
  const title = playlist?.title ?? libraryTitles[section];

  async function saveTitle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const name = String(new FormData(event.currentTarget).get("title") ?? "").trim();
    if (!name) {
      setError("Enter a playlist title.");
      return;
    }
    const result = await sendRequest(
      playlist ? "library/playlists/" + playlist._id : "library/playlists",
      playlist ? "PATCH" : "POST",
      { title: name }, {}, false,
    );
    if (!result.success) { setError(result.error); return; }
    setError("");
    setForm(null);
    router.refresh();
  }

  async function remove(target: "history" | "playlist" | VideoSummary) {
    if (loading) return;
    const id = typeof target === "string" ? "" : encodeURIComponent(target._id);
    let result;
    if (target === "history") result = await sendRequest("library/history", "DELETE", null, {}, false);
    else if (target === "playlist") result = await sendRequest("library/playlists/" + playlist?._id, "DELETE", null, {}, false);
    else if (section === "history") result = await sendRequest("library/history/" + id, "DELETE", null, {}, false);
    else if (section === "watch-later") result = await sendRequest("library/watch-later/" + id, "PUT", { saved: false }, {}, false);
    else if (section === "playlist") result = await sendRequest("library/playlists/" + playlist?._id + "/posts/" + id, "PUT", { saved: false }, {}, false);
    else result = await sendRequest("post/" + id, "DELETE", null, {}, false);
    if (!result.success) { setError(result.error); return; }
    setError("");
    setConfirm(null);
    if (target === "playlist") router.push("/library/playlists");
    else router.refresh();
  }

  function pageLink(page: number) {
    const params = new URLSearchParams();
    if (playlist) params.set("id", playlist._id);
    if (page > 1) params.set("page", String(page));
    return "/library/" + section + (params.size ? "?" + params.toString() : "");
  }

  return <section className="workspace library-workspace">
    <header className="page-heading page-heading-row">
      <div><h1>{title}</h1>{playlist && <Link href="/library/playlists">Back to playlists</Link>}</div>
      <div className="library-actions">
        {section === "history" && Boolean(data?.items.length) && <button type="button" className="solid-secondary" onClick={() => setConfirm("history")}>Clear history</button>}
        {section === "playlists" && <button type="button" className="solid-primary" onClick={() => setForm("new")}><Plus size={17} /> New playlist</button>}
        {playlist && <>
          <button type="button" className="solid-secondary" onClick={() => setForm("rename")}>Rename</button>
          <button type="button" className="solid-secondary" onClick={() => setConfirm("playlist")}>Delete playlist</button>
        </>}
        {section === "videos" && <Link href="/post/create/upload" className="solid-primary"><Plus size={17} /> Create post</Link>}
      </div>
    </header>
    {error && <p role="alert">{error}</p>}
    {form && <form className="workspace-panel library-form" onSubmit={saveTitle}>
      <label className="form-field">Playlist title<input name="title" defaultValue={form === "rename" ? title : ""} required maxLength={100} /></label>
      <div className="library-actions">
        <button type="button" className="solid-secondary" onClick={() => setForm(null)}>Cancel</button>
        <button className="solid-primary" disabled={loading}>{form === "new" ? "Create playlist" : "Save title"}</button>
      </div>
    </form>}
    {confirm && <section className="workspace-panel library-form" aria-label="Confirm removal">
      <p>{confirm === "history" ? "Clear your entire watch history?" : confirm === "playlist" ? "Delete this playlist?" : "Delete “" + confirm.title + "”?"}</p>
      <div className="library-actions">
        <button type="button" className="solid-secondary" disabled={loading} onClick={() => setConfirm(null)}>Cancel</button>
        <button type="button" className="solid-primary" disabled={loading} onClick={() => void remove(confirm)}>Confirm</button>
      </div>
    </section>}
    {props.section === "playlists" ? (props.playlists.length ? <div className="channel-card-grid">
      {props.playlists.map((item) => <Link key={item._id} className="workspace-panel library-playlist-card" href={"/library/playlist?id=" + encodeURIComponent(item._id)}>
        <ListVideo size={22} aria-hidden="true" /><h2>{item.title}</h2><p>{item.count} {item.count === 1 ? "post" : "posts"}</p>
      </Link>)}
    </div> : <div className="feed-empty"><ListVideo size={30} /><h2>No playlists yet</h2></div>)
      : props.data.items.length ? <div className="video-grid library-video-grid">
        {props.data.items.map((video) => <div className="library-item" key={video._id} data-post-type={video.type}>
          <FeedCard video={video} inWatchLater={section === "watch-later"} actions={section === "videos" ? [
            { label: "Edit post", icon: <Pencil size={17} />, onClick: () => setEditing(video) },
            { label: "Delete post", icon: <Trash2 size={17} />, onClick: () => setConfirm(video) },
          ] : section === "liked" ? [] : [{
            label: section === "history" ? "Remove from history" : section === "watch-later" ? "Remove from Watch later" : "Remove from playlist",
            icon: <X size={17} />, onClick: () => void remove(video),
          }]} />
          {section === "history" && video.libraryDate && <p className="library-item-actions">Watched <RelativeTime timestamp={video.libraryDate} /></p>}
        </div>)}
      </div> : <div className="feed-empty"><ListVideo size={30} /><h2>No posts to show</h2></div>}
    {data && (data.page > 1 || data.hasMore) && <nav className="studio-pagination" aria-label="Library pages">
      {data.page > 1 && <Link href={pageLink(data.page - 1)} className="solid-secondary">Previous</Link>}
      <span>Page {data.page}</span>
      {data.hasMore && <Link href={pageLink(data.page + 1)} className="solid-secondary">Next</Link>}
    </nav>}
    {editing && <UpdatePost key={editing._id} vid={editing} setShowUpdate={(show) => { if (!show) setEditing(null); }}
      handleNewMessage={(message, tone) => { handleNewMessage(message, tone); router.refresh(); }} />}
  </section>;
}
