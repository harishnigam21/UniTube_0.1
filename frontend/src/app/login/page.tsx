import { Suspense } from "react";
import SignIn from "@/component/Auth_Component/SignIn";

export default function Page() {
  return <Suspense fallback={<p className="app-loading" role="status">Loading…</p>}><SignIn /></Suspense>;
}
