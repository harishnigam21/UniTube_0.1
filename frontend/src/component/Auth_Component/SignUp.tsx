"use client";
import Loading from "@/component/other/Loading";


import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { brand, returnPath } from "@/brand";
import { useNavigate } from "@/navigation";
import useApi from "@/hooks/Api";
import AccountLayout from "./AccountLayout";

const initial = {
  firstname: "", middlename: "", lastname: "", gender: "", dob: "",
  email: "", mobileno: "", password: "", cnfPassword: "",
};

export default function SignUp() {
  const [values, setValues] = useState(initial);
  const [step, setStep] = useState<"profile" | "credentials">("profile");
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const { sendRequest, loading } = useApi();
  const navigate = useNavigate();
  const signIn = "/login?next=" + encodeURIComponent(returnPath(useSearchParams().get("next")));

  function field(name: keyof typeof initial) {
    return {
      name,
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setValues((previous) => ({ ...previous, [name]: event.target.value })),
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
    if (!/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[!@#$%^&*()_+])\S{8,}$/.test(values.password)) {
      setError("Use at least 8 characters including uppercase, lowercase, a number and a symbol like ! or @.");
      return;
    }
    if (values.password !== values.cnfPassword) {
      setError("The passwords do not match.");
      return;
    }
    const result = await sendRequest("register", "POST", {
      ...values,
      email: values.email.trim(),
      dob: values.dob.split("-").reverse().join("-"),
    }, {}, false);
    if (result.success) navigate(signIn, { replace: true });
    else setError(result.status >= 500 ? "Account creation is temporarily unavailable. Try again." : result.error);
  }

  return (
    <AccountLayout title={step === "profile" ? "Create your account" : "Set up your sign-in"} detail={step === "profile" ? `Join ${brand.name} to watch and share videos.` : "Choose the email and password you’ll use to sign in."}>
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
          <label>Email address<input {...field("email")} type="email" autoComplete="username" required /></label>
          <label>Mobile number<input {...field("mobileno")} type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" title="Enter a 10-digit number starting with 6–9" required /></label>
          <label>Password<input {...field("password")} type={visible ? "text" : "password"} autoComplete="new-password" required /></label>
          <label>Confirm password<input {...field("cnfPassword")} type={visible ? "text" : "password"} autoComplete="new-password" required /></label>
          <label className="account-checkbox"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} /> Show passwords</label>
        </>}
        {error && <p className="account-error" role="alert">{error}</p>}
        <div className="account-actions">
          {step === "profile" ? <Link href={signIn}>Sign in instead</Link> : <button type="button" onClick={() => { setStep("profile"); setError(""); }}>Back</button>}
          <button className="account-primary" type="submit" disabled={loading}>{loading && <Loading small />}{loading ? "Creating account…" : step === "profile" ? "Continue" : "Create account"}</button>
        </div>
      </form>
    </AccountLayout>
  );
}
