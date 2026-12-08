"use client";

import useRequireSignIn from "@/hooks/useRequireSignIn";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bookmark, X } from "lucide-react";
import Link from "next/link";
import { apiRequest } from "@/apiClient";
import type { SaveOptions } from "@/library";

export default function SavePost({ postId, short, renderTrigger }: {
  postId: string; short?: boolean; renderTrigger?: (open: () => void) => ReactNode;
}) {
  const requireSignIn = useRequireSignIn();
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(false);
  const [options, setOptions] = useState<SaveOptions>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = encodeURIComponent(postId);

  useEffect(() => {
    if (active && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [active]);

  async function open() {
    if (busy || !requireSignIn()) return;
    setActive(true);
    setBusy(true);
    setOptions(undefined);
    setError("");
    const result = await apiRequest<SaveOptions>("library/options/" + id);
    if (result.success) setOptions(result.data);
    else setError(result.error);
    setBusy(false);
  }

  async function save(playlist?: SaveOptions["playlists"][number]) {
    if (!options || busy) return;
    setBusy(true);
    setError("");
    const path = playlist ? "library/playlists/" + playlist._id + "/posts/" + id : "library/watch-later/" + id;
    const result = await apiRequest<{ saved: boolean }>(path, "PUT", { saved: !(playlist?.saved ?? options.watchLater) });
    if (result.success) {
      const { saved } = result.data;
      setOptions(playlist ? { ...options, playlists: options.playlists.map((item) =>
        item._id === playlist._id ? { ...item, saved } : item) } : { ...options, watchLater: saved });
    } else setError(result.error);
    setBusy(false);
  }

  return <>
    {renderTrigger ? renderTrigger(() => void open()) : <button type="button" className={short ? undefined : "solid-secondary"} onClick={() => void open()}>
      <Bookmark size={short ? 19 : 17} aria-hidden="true" /><span>Save</span>
    </button>}
    {active && <dialog ref={dialog} className="library-save-dialog" aria-label="Save post" onClose={() => setActive(false)}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="library-form">
        <header className="page-heading-row"><h2>Save post</h2>
          <button type="button" className="icon-button" aria-label="Close save dialog" onClick={() => dialog.current?.close()}><X size={19} /></button>
        </header>
        {error && <p role="alert">{error}</p>}
        {busy && !options && <p role="status">Loading save options…</p>}
        {options && <fieldset className="library-save-options" disabled={busy}>
          <label><input type="checkbox" checked={options.watchLater} onChange={() => void save()} /> Watch later</label>
          {options.playlists.map((item) => <label key={item._id}>
            <input type="checkbox" checked={item.saved} onChange={() => void save(item)} /> {item.title}
          </label>)}
        </fieldset>}
        <Link className="solid-secondary" href="/library/playlists" onClick={() => dialog.current?.close()}>Manage playlists</Link>
      </div>
    </dialog>}
  </>;
}
