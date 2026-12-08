"use client";
import Loading from "@/component/other/Loading";


import { useState, type FormEvent } from "react";
import Link from "next/link";
import { FcGoogle } from "react-icons/fc";
import { useSearchParams } from "next/navigation";
import { brand, returnPath } from "@/brand";
import { useAppDispatch } from "@/store/hooks";
import { changeLoginStatus, newUser } from "@/store/Slices/userSlice";
import type { UserInfo } from "@/types";
import useApi from "@/hooks/Api";
import AccountLayout from "./AccountLayout";
import SignUp from "./SignUp";
import { passwordBytes, validEmail } from "./validation";
import { GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { firebaseAuth } from "@/firebaseAuth";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"email" | "password">("email");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleProfile, setGoogleProfile] = useState<{
    token: string; email: string; firstname: string; lastname: string; action: "link_account" | "complete_profile";
  } | null>(null);
  const { loading, sendRequest } = useApi();
  const dispatch = useAppDispatch();
  const destination = returnPath(useSearchParams().get("next"));

  async function googleSignIn() {
    setGoogleBusy(true);
    setError("");
    try {
      const auth = firebaseAuth("google");
      const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
      const token = await user.getIdToken();
      const [firstname = "", ...rest] = (user.displayName ?? "").trim().split(/\s+/);
      const profile = { token, email: user.email ?? "", firstname, lastname: rest.join(" ") };
      await signOut(auth);
      const result = await sendRequest<{ action?: "link_account" | "complete_profile" }>("google_login", "POST", { googleToken: token }, {}, false);
      if (!result.success) setError(result.error);
      else if (result.data.action) {
        setPassword("");
        setGoogleProfile({ ...profile, action: result.data.action });
      } else window.location.replace(destination);
    } catch {
      setError("Google sign-in could not finish. Try again.");
    } finally {
      setGoogleBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || googleBusy) return;
    setError("");
    if ((googleProfile?.action === "link_account" || step === "password") && (!password || passwordBytes(password) > 1024)) {
      setError("Enter a valid password.");
      return;
    }
    if (googleProfile?.action === "link_account") {
      const result = await sendRequest("google_login", "POST", { googleToken: googleProfile.token, password }, {}, false);
      if (result.success && result.status === 200) window.location.replace(destination);
      else setError(result.success ? "Enter your UniTube password." : result.error);
      return;
    }
    if (!validEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (step === "email") {
      setStep("password");
      return;
    }
    const result = await sendRequest<{ user: UserInfo }>("login", "POST", { email: email.trim(), password }, {}, false);
    if (!result.success) {
      setError(result.status === 404 || result.status === 401
        ? "The email or password is incorrect."
        : result.status >= 500 ? "Sign-in is temporarily unavailable. Try again." : result.error);
      return;
    }
    dispatch(newUser({ userInfo: result.data.user }));
    dispatch(changeLoginStatus({ status: true }));
    window.location.replace(destination);
  }

  if (googleProfile?.action === "complete_profile") return <SignUp google={googleProfile} />;
  if (googleProfile?.action === "link_account") return <AccountLayout title="Link your Google account"
    detail={"Confirm your UniTube password for " + googleProfile.email + "."}>
    <form className="account-form" onSubmit={submit}>
      <label>Password<input type="password" required autoComplete="current-password" value={password}
        onChange={(event) => setPassword(event.target.value)} /></label>
      {error && <p className="account-error" role="alert">{error}</p>}
      <div className="account-actions">
        <button type="button" onClick={() => { setGoogleProfile(null); setError(""); setPassword(""); }}>Back</button>
        <button className="account-primary" disabled={loading}>Link and sign in</button>
      </div>
    </form>
  </AccountLayout>;

  return (
    <AccountLayout title={step === "email" ? "Sign in" : "Enter your password"} detail={`Continue to ${brand.name}`}>
      <form className="account-form" onSubmit={submit}>
        {step === "email" ? (
          <label>Email address<input type="email" name="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        ) : (
          <>
            <input type="hidden" name="email" autoComplete="username" value={email} />
            <button type="button" className="account-identity" onClick={() => { setStep("email"); setPassword(""); setError(""); }}>{email} · Change</button>
            <label>Password<input name="password" type={visible ? "text" : "password"} autoComplete="current-password" autoFocus required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <label className="account-checkbox"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} /> Show password</label>
          </>
        )}
        {error && <p className="account-error" role="alert">{error}</p>}
        <Link href="/forgot-password">Forgot password?</Link>
        <div className="account-actions">
          <Link href={"/register?next=" + encodeURIComponent(destination)}>Create account</Link>
          <button className="account-primary" type="submit" disabled={loading || googleBusy}>{loading && !googleBusy && <Loading small />}{loading && !googleBusy ? "Signing in…" : step === "email" ? "Continue" : "Sign in"}</button>
        </div>
        <button type="button" className="account-google-button" disabled={googleBusy || loading}
          aria-busy={googleBusy} onClick={() => void googleSignIn()}>
          <FcGoogle className="account-google-icon" aria-hidden="true" />
          <span>Continue with Google</span>
          {googleBusy && <span className="account-google-spinner" aria-hidden="true"><Loading small /></span>}
        </button>
        {googleBusy && <span className="sr-only" role="status">Connecting to Google</span>}
      </form>
    </AccountLayout>
  );
}
