"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import type { UserInfo } from "./types";
import { makeStore } from "./store/Store";

export default function Providers({ children, initialUser }: { children: ReactNode; initialUser: UserInfo | null }) {
  const [store] = useState(() => makeStore(initialUser));
  useEffect(() => {
    // Remove the browser token left by the previous session implementation.
    try { localStorage.removeItem("acTk"); } catch { /* Storage may be disabled. */ }
  }, []);
  return <Provider store={store}>{children}</Provider>;
}
