"use client";

import { useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import type { UserInfo } from "./types";
import { makeStore } from "./store/Store";

export default function Providers({ children, initialUser }: { children: ReactNode; initialUser: UserInfo | null }) {
  const [store] = useState(() => makeStore(initialUser));
  return <Provider store={store}>{children}</Provider>;
}
