"use client";
import Loading from "@/component/other/Loading";


import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { brand, returnPath } from "@/brand";
import { useNavigate } from "@/navigation";
import useApi from "@/hooks/Api";
import AccountLayout from "./AccountLayout";
import EmailOtp from "./EmailOtp";
import PhoneOtp from "./PhoneOtp";
import { passwordError, validOtp, validSignupEmail } from "./validation";

const initial = {
  firstname: "", middlename: "", lastname: "", gender: "", dob: "",
  email: "", password: "", cnfPassword: "",
};

type GoogleProfile = { token: string; email: string; firstname: string; lastname: string };

export default function SignUp({ google }: { google?: GoogleProfile }) {
  const [values, setValues] = useState(() => google
    ? { ...initial, email: google.email, firstname: google.firstname, lastname: google.lastname }
    : initial);
  const [phone, setPhone] = useState<{ number: string; token: string } | null>(null);
  const [emailCode, setEmailCode] = useState("");
  const [step, setStep] = useState<"profile" | "credentials">("profile");
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const { sendRequest, loading } = useApi();
  const navigate = useNavigate();
  const destination = returnPath(useSearchParams().get("next"));
  const signIn = "/login?next=" + encodeURIComponent(destination);
  const title = step === "profile" ? (google ? "Complete your profile" : "Create your account") : "Verify your details";
  const detail = step === "profile" ? `Join ${brand.name} to watch and share videos.`
    : google ? "Verify your mobile number to finish Google sign-in." : "Verify your mobile number and email to create an account.";

  function field(name: keyof typeof initial) {
    return {
      name,
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        if (name === "email") setEmailCode("");
        setValues((previous) => ({ ...previous, [name]: event.target.value }));
      },
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    if (step === "profile") {
      const latestBirthday = new Date();
      latestBirthday.setFullYear(latestBirthday.getFullYear() - 13);
      if (new Date(values.dob + "T00:00:00") > latestBirthday) {
        setError("You must be at least 13 years old to create an account.");
        return;
      }
      setStep("credentials");
      return;
    }
    if (!validSignupEmail(values.email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!phone) {
      setError("Verify your mobile number first.");
      return;
    }
    if (!google && !validOtp(emailCode)) {
      setError("Enter the six-digit email code.");
      return;
    }
    const invalidPassword = google ? "" : passwordError(values.password, values.cnfPassword);
    if (invalidPassword) {
      setError(invalidPassword);
      return;
    }
    const result = await sendRequest("register", "POST", {
      ...values,
      mobileno: phone.number,
      phoneToken: phone.token,
      emailCode,
      googleToken: google?.token,
      email: values.email.trim(),
      dob: values.dob.split("-").reverse().join("-"),
    }, {}, false);
    if (result.success && google) window.location.replace(destination);
    else if (result.success) navigate(signIn, { replace: true });
    else setError(result.status >= 500 ? "Account creation is temporarily unavailable. Try again." : result.error);
  }

  return (
    <AccountLayout title={title} detail={detail}>
      <form className="account-form" onSubmit={submit}>
        <p className="account-step">Step {step === "profile" ? "1 of 2" : "2 of 2"}</p>
        {step === "profile" ? <>
          <div className="account-fields">
            <label>First name<input {...field("firstname")} autoComplete="given-name" pattern="[A-Za-z]{2,}" title="At least two letters" required /></label>
            <label>Last name<input {...field("lastname")} autoComplete="family-name" pattern="[A-Za-z]{2,}" title="At least two letters" required /></label>
          </div>
          <label>Middle name (optional)<input {...field("middlename")} autoComplete="additional-name" pattern="[A-Za-z]{2,}" title="At least two letters if provided" /></label>
          <div className="account-fields">
            <label>Date of birth<input {...field("dob")} type="date" autoComplete="bday" min="1800-01-01" required /></label>
            <label>Gender<select {...field("gender")} required><option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></label>
          </div>
        </> : <>
          <label>Email address<input {...field("email")} type="email" autoComplete="username" readOnly={Boolean(google)} required /></label>
          <PhoneOtp onVerified={setPhone} />
          {!google && <>
          {phone && <EmailOtp key={values.email.trim().toLowerCase()} email={values.email} phoneToken={phone.token}
            purpose="register" code={emailCode} setCode={setEmailCode} />}
          <label>Password<input {...field("password")} type={visible ? "text" : "password"} autoComplete="new-password" required /></label>
          <label>Confirm password<input {...field("cnfPassword")} type={visible ? "text" : "password"} autoComplete="new-password" required /></label>
          <label className="account-checkbox"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} /> Show passwords</label>
          </>}
        </>}
        {error && <p className="account-error" role="alert">{error}</p>}
        <div className="account-actions">
          {step === "profile" ? <Link href={signIn}>Sign in instead</Link> : <button type="button" onClick={() => { setStep("profile"); setError(""); setPhone(null); setEmailCode(""); }}>Back</button>}
          <button className="account-primary" type="submit" disabled={loading}>{loading && <Loading small />}{loading ? "Creating account…" : step === "profile" ? "Continue" : "Create account"}</button>
        </div>
      </form>
    </AccountLayout>
  );
}
