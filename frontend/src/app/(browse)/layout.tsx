import { Suspense, type ReactNode } from "react";
import App from "@/App";

export default function BrowseLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}><App>{children}</App></Suspense>;
}
