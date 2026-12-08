"use client";

import { RecaptchaVerifier, signInWithPhoneNumber, signOut, type ConfirmationResult } from "firebase/auth";
import { useEffect, useRef, useState } from "react";
import { firebaseAuth } from "@/firebaseAuth";
import { validMobile, validOtp } from "./validation";

export default function PhoneOtp({ onVerified }: { onVerified: (proof: { number: string; token: string } | null) => void }) {
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const captcha = useRef<HTMLDivElement>(null);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  useEffect(() => () => {
    verifier.current?.clear();
    verifier.current = null;
  }, []);

  async function send() {
    if (busy || !captcha.current) return;
    if (!validMobile(mobile)) {
      setError("Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const auth = firebaseAuth("phone");
      verifier.current?.clear();
      verifier.current = new RecaptchaVerifier(auth, captcha.current, { size: "normal" });
      setConfirmation(await signInWithPhoneNumber(auth, "+91" + mobile, verifier.current));
    } catch {
      setError("SMS could not be sent. Check your number and try again.");
    } finally {
      verifier.current?.clear();
      verifier.current = null;
      setBusy(false);
    }
  }

  async function verify() {
    if (busy || !confirmation || !validOtp(code)) return;
    setBusy(true);
    setError("");
    try {
      const { user } = await confirmation.confirm(code);
      const token = await user.getIdToken();
      await signOut(firebaseAuth("phone"));
      onVerified({ number: "+91" + mobile, token });
      setVerified(true);
    } catch {
      setError("The SMS code is incorrect or expired.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="account-form">
    <label>Mobile number (+91)<input type="tel" value={mobile} inputMode="numeric" autoComplete="tel-national"
      maxLength={10} disabled={busy} onChange={(event) => {
        setMobile(event.target.value.replace(/\D/g, "")); setVerified(false); setConfirmation(null); setCode(""); setError(""); onVerified(null);
      }} /></label>
    <div ref={captcha} />
    {!verified && <p className="account-step">By requesting an SMS, you agree to share this number with Google for verification and abuse prevention.</p>}
    {verified ? <><p role="status" data-feedback="success">SMS code verified</p><button type="button" onClick={() => {
      setVerified(false); setConfirmation(null); setCode(""); onVerified(null);
    }}>Verify again</button></> : <>
      <button type="button" className="solid-secondary" disabled={busy} onClick={() => void send()}>
        {busy ? "Please wait…" : confirmation ? "Resend SMS code" : "Send SMS code"}
      </button>
      {confirmation && <>
        <label>SMS code<input inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /></label>
        <button type="button" className="solid-secondary" disabled={busy || !validOtp(code)} onClick={() => void verify()}>Verify mobile</button>
      </>}
    </>}
    {error && <p className="account-error" role="alert">{error}</p>}
  </div>;
}
