import { Suspense, type ReactNode } from "react";
import App from "@/App";

export default function BrowseLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p className="app-loading" role="status">Loading…</p>}><App>{children}</App></Suspense>;
}
