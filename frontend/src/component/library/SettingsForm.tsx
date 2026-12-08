"use client";

import Link from "next/link";
import { useState } from "react";
import { apiRequest } from "@/apiClient";
import { usePageContext } from "@/navigation";

export default function SettingsForm({ initialPaused }: { initialPaused: boolean }) {
  const { theme, setAppearance, handleNewMessage } = usePageContext();
  const [paused, setPaused] = useState(initialPaused);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function changeHistory(historyPaused: boolean) {
    setBusy(true);
    setError("");
    const result = await apiRequest<{ historyPaused: boolean }>("settings", "PATCH", { historyPaused });
    if (result.success) {
      setPaused(result.data.historyPaused);
      handleNewMessage(result.data.historyPaused ? "Watch history paused." : "Watch history resumed.", "success");
    } else setError(result.error);
    setBusy(false);
  }

  return <section className="workspace library-workspace">
    <header className="page-heading"><h1>Settings</h1></header>
    <section className="workspace-panel library-form">
      <h2>Appearance</h2>
      <label className="form-field">Theme<select value={theme ?? "system"} onChange={(event) => {
        const choice = event.target.value;
        setAppearance(choice === "light" || choice === "dark" ? choice : undefined);
      }}><option value="system">System default</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    </section>
    <section className="workspace-panel library-form">
      <h2>Watch history</h2>
      <label className="library-checkbox"><input type="checkbox" checked={paused} disabled={busy}
        onChange={(event) => void changeHistory(event.target.checked)} /> Pause watch history</label>
      {error && <p role="alert">{error}</p>}
      <Link className="solid-secondary" href="/library/history">Manage history</Link>
    </section>
    <section className="workspace-panel library-form">
      <h2>Account</h2>
      <div className="library-actions">
        <Link className="solid-secondary" href="/profile">Edit profile</Link>
        <Link className="solid-secondary" href="/forgot-password">Reset password</Link>
      </div>
    </section>
  </section>;
}
