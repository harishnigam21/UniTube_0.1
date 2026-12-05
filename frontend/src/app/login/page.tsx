import { Suspense } from "react";
import PageSkeleton from "@/component/other/PageSkeleton";
import SignIn from "@/component/Auth_Component/SignIn";

export default function Page() {
  return <Suspense fallback={<PageSkeleton layout="account" label="Loading sign in" />}><SignIn /></Suspense>;
}
