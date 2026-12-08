"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiRequest } from "@/apiClient";
import AccountLayout from "./AccountLayout";
import EmailOtp from "./EmailOtp";
import PhoneOtp from "./PhoneOtp";
import { passwordError, validEmail, validOtp } from "./validation";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState("phone");
  const [phone, setPhone] = useState<{ number: string; token: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!validEmail(email)) {
      setStatus("Enter a valid account email address.");
      return;
    }
    if (method === "phone" && !phone) {
      setStatus("Verify the mobile number on your account.");
      return;
    }
    if (method === "email" && !validOtp(code)) {
      setStatus("Enter the six-digit email code.");
      return;
    }
    const invalidPassword = passwordError(password, confirm);
    if (invalidPassword) {
      setStatus(invalidPassword);
      return;
    }
    setBusy(true);
    const result = await apiRequest<{ message: string }>("forgot_password", "POST", {
      email: email.trim(), password, cnfPassword: confirm,
      phoneToken: method === "phone" ? phone?.token : undefined,
      emailCode: method === "email" ? code : undefined,
    });
    setStatus(result.success ? result.data.message : result.error);
    setDone(result.success);
    setBusy(false);
  }

  return <AccountLayout title="Reset your password" detail="Use the mobile number saved on your UniTube account. Email recovery is available for accounts without a number.">
    {done ? <><p role="status" data-feedback="success">{status}</p><Link className="solid-primary" href="/login">Sign in</Link></> :
      <form className="account-form" onSubmit={submit}>
        <label>Account email<input type="email" autoComplete="username" required value={email}
          onChange={(event) => { setEmail(event.target.value); setCode(""); }} /></label>
        <label>Verification method<select value={method} onChange={(event) => {
          setMethod(event.target.value); setPhone(null); setCode(""); setStatus("");
        }}><option value="phone">SMS to my mobile number</option><option value="email">My account has no mobile number</option></select></label>
        {method === "phone" ? <PhoneOtp onVerified={setPhone} />
          : <EmailOtp key={email.trim().toLowerCase()} email={email} purpose="reset" code={code} setCode={setCode} />}
        <label>New password<input type="password" autoComplete="new-password" required minLength={8} value={password}
          onChange={(event) => setPassword(event.target.value)} /></label>
        <label>Confirm password<input type="password" autoComplete="new-password" required value={confirm}
          onChange={(event) => setConfirm(event.target.value)} /></label>
        {status && <p className="account-error" role="alert">{status}</p>}
        <div className="account-actions">
          <Link href="/login">Back to sign in</Link>
          <button type="submit" className="account-primary" disabled={busy}>{busy ? "Updating…" : "Reset password"}</button>
        </div>
      </form>}
  </AccountLayout>;
}
