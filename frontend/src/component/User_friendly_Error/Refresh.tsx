import Loading from "@/component/other/Loading";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { returnPath } from "@/brand";
import { useNavigate } from "@/navigation";
import { useAppDispatch } from "@/store/hooks";
import { changeLoginStatus, newUser } from "@/store/Slices/userSlice";
import type { UserInfo } from "@/types";
import useApi from "@/hooks/Api";
import Recovery from "./Recovery";

export default function Refresh() {
  const [error, setError] = useState("");
  const { loading, sendRequest } = useApi();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const destination = returnPath(useSearchParams().get("next"));

  async function refresh() {
    setError("");
    const result = await sendRequest<{ acTk: string; userInfo: UserInfo }>("refresh", "GET", null, {}, false);
    if (result.success) {
      dispatch(newUser({ userInfo: result.data.userInfo }));
      dispatch(changeLoginStatus({ status: true }));
      navigate(destination, { replace: true });
    } else if (result.status === 401 || result.status === 403) {
      localStorage.removeItem("acTk");
      dispatch(changeLoginStatus({ status: false }));
      navigate("/login?next=" + encodeURIComponent(destination), { replace: true });
    } else {
      setError("We couldn’t reconnect. Please try again.");
    }
  }

  return <Recovery variant="locked" title="Reconnect to your account" description="Your session expired. Reconnect to pick up where you left off.">
    <button type="button" className="action-button" onClick={refresh} disabled={loading}>{loading && <Loading small />}{loading ? "Reconnecting…" : "Reconnect"}</button>
    <Link href={"/login?next=" + encodeURIComponent(destination)} className="recovery-secondary">Sign in</Link>
    {error && <p className="account-error" role="alert">{error}</p>}
  </Recovery>;
}
