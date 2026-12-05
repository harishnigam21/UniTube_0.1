import { Suspense } from "react";
import SignUp from "@/component/Auth_Component/SignUp";

export default function Page() {
  return <Suspense fallback={<p className="app-loading" role="status">Loading…</p>}><SignUp /></Suspense>;
}
