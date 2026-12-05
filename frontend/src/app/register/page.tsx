import { Suspense } from "react";
import PageSkeleton from "@/component/other/PageSkeleton";
import SignUp from "@/component/Auth_Component/SignUp";

export default function Page() {
  return <Suspense fallback={<PageSkeleton layout="account" label="Loading registration" />}><SignUp /></Suspense>;
}
