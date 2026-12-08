import { Suspense } from "react";
import ForgotPassword from "@/component/Auth_Component/ForgotPassword";
import PageSkeleton from "@/component/other/PageSkeleton";

export default function Page() {
  return <Suspense fallback={<PageSkeleton layout="account" label="Loading password reset" />}><ForgotPassword /></Suspense>;
}
