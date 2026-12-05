"use client";
import Loading from "@/component/other/Loading";


import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { brand, returnPath } from "@/brand";
import { useAppDispatch } from "@/store/hooks";
import { changeLoginStatus, newUser } from "@/store/Slices/userSlice";
import type { UserInfo } from "@/types";
import useApi from "@/hooks/Api";
import AccountLayout from "./AccountLayout";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"email" | "password">("email");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const { loading, sendRequest } = useApi();
  const dispatch = useAppDispatch();
  const destination = returnPath(useSearchParams().get("next"));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    if (step === "email") {
      setStep("password");
      return;
    }
    const result = await sendRequest<{ actk: string; user: UserInfo }>("login", "POST", { email: email.trim(), password }, {}, false);
    if (!result.success) {
      setError(result.status === 404 || result.status === 401
        ? "The email or password is incorrect."
        : result.status >= 500 ? "Sign-in is temporarily unavailable. Try again." : result.error);
      return;
    }
    localStorage.setItem("acTk", JSON.stringify(result.data.actk));
    dispatch(newUser({ userInfo: result.data.user }));
    dispatch(changeLoginStatus({ status: true }));
    window.location.replace(destination);
  }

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
        <div className="account-actions">
          <Link href={"/register?next=" + encodeURIComponent(destination)}>Create account</Link>
          <button className="account-primary" type="submit" disabled={loading}>{loading && <Loading small />}{loading ? "Signing in…" : step === "email" ? "Continue" : "Sign in"}</button>
        </div>
      </form>
    </AccountLayout>
  );
}
