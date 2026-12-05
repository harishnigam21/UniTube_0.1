import { Suspense, type ReactNode } from "react";
import App from "@/App";
import PageSkeleton from "@/component/other/PageSkeleton";

export default function BrowseLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageSkeleton />}><App>{children}</App></Suspense>;
}
