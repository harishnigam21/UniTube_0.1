"use client";

import { useState } from "react";
import { apiRequest } from "@/apiClient";
import { validEmail, validSignupEmail } from "./validation";

export default function EmailOtp({ email, purpose, phoneToken, code, setCode }: {
  email: string; purpose: "register" | "reset"; phoneToken?: string; code: string; setCode: (code: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const canSend = purpose === "register" ? validSignupEmail(email) && Boolean(phoneToken) : validEmail(email);

  async function send() {
    if (sending || !canSend) return;
    setSending(true);
    const result = await apiRequest<{ message: string }>("email_code", "POST", { email: email.trim(), purpose, phoneToken });
    setFailed(!result.success);
    setMessage(result.success ? result.data.message : result.error);
    setSending(false);
  }

  return <div className="account-form">
    <button type="button" className="solid-secondary" disabled={sending || !canSend}
      onClick={() => void send()}>{sending ? "Sending…" : "Send email code"}</button>
    {message && <p role={failed ? "alert" : "status"} data-feedback={failed ? "error" : "info"}>{message}</p>}
    <label>Email code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required
      value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /></label>
  </div>;
}
