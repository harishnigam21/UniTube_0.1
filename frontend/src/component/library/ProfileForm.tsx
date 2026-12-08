"use client";

import { useState, type FormEvent } from "react";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import UploadProgress from "@/component/common/UploadProgress";
import { mediaUrl } from "@/config";
import useApi from "@/hooks/Api";
import useMediaUpload from "@/hooks/useMediaUpload";
import { usePageContext } from "@/navigation";
import { useAppDispatch } from "@/store/hooks";
import { newUser } from "@/store/Slices/userSlice";
import type { UserInfo } from "@/types";

export default function ProfileForm({ user }: { user: UserInfo }) {
  const { sendRequest } = useApi();
  const { handleNewMessage } = usePageContext();
  const dispatch = useAppDispatch();
  const { upload, progress, clearProgress } = useMediaUpload();
  const [current, setCurrent] = useState(user);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dob = /^\d{2}-\d{2}-\d{4}$/.test(current.dob ?? "") ? current.dob?.split("-").reverse().join("-") : current.dob;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const inputs = new FormData(form);
    const fields = Object.fromEntries(["firstname", "middlename", "lastname", "gender", "dob"]
      .map((key) => [key, String(inputs.get(key) ?? "").trim()]));
    const minAge = new Date();
    minAge.setUTCFullYear(minAge.getUTCFullYear() - 13);
    if (fields.dob > minAge.toISOString().slice(0, 10)) {
      setError("You must be at least 13 years old.");
      return;
    }
    const file = inputs.get("pic");
    setBusy(true);
    setError("");
    try {
      const images = file instanceof File && file.size ? await upload(sendRequest, [["pic", file]]) : {};
      const result = await sendRequest<{ user: UserInfo }>("profile", "PATCH", { ...fields, ...images }, {}, false);
      if (!result.success) throw new Error(result.error);
      setCurrent(result.data.user);
      dispatch(newUser({ userInfo: result.data.user }));
      const input = form.elements.namedItem("pic") as HTMLInputElement | null;
      if (input) input.value = "";
      handleNewMessage("Profile updated.", "success");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update your profile.");
    } finally {
      clearProgress();
      setBusy(false);
    }
  }

  return <section className="workspace library-workspace">
    <header className="page-heading"><h1>Edit profile</h1></header>
    <form className="workspace-panel library-form" onSubmit={save}>
      <fieldset className="library-form" disabled={busy}>
        <span className="avatar library-profile-avatar"><ImageWithFallback src={current.pic && mediaUrl(current.pic)} name={current.firstname} /></span>
        <label className="form-field">Profile photo<input type="file" name="pic" accept="image/jpeg,image/png,image/webp,image/avif" /></label>
        <div className="library-form-grid">
          <label className="form-field">First name<input name="firstname" defaultValue={current.firstname} required pattern="[A-Za-z]{2,80}" autoComplete="given-name" /></label>
          <label className="form-field">Middle name (optional)<input name="middlename" defaultValue={current.middlename} pattern="[A-Za-z]{2,80}" autoComplete="additional-name" /></label>
          <label className="form-field">Last name<input name="lastname" defaultValue={current.lastname} required pattern="[A-Za-z]{2,80}" autoComplete="family-name" /></label>
          <label className="form-field">Date of birth<input name="dob" type="date" defaultValue={dob} min="1800-01-01" required autoComplete="bday" /></label>
          <label className="form-field">Gender<select name="gender" defaultValue={current.gender?.toLowerCase() ?? ""} required>
            <option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option>
          </select></label>
          <label className="form-field">Email<input type="email" readOnly value={current.email ?? ""} /></label>
        </div>
        <button className="solid-primary">{busy ? "Saving…" : "Save profile"}</button>
      </fieldset>
      <UploadProgress percent={progress} label="Profile photo" completionLabel="Saving profile" />
      {error && <p role="alert">{error}</p>}
    </form>
  </section>;
}
