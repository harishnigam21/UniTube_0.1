"use client";

import NextLink, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, type ComponentProps, type Dispatch, type SetStateAction } from "react";

export interface ScreenSize { width: number; height: number }
export interface SidebarState { status: boolean; type: "type1" | "type2" }
export type FeedbackTone = "error" | "success" | "info" | "warning";
export type Notify = (message: string, tone?: FeedbackTone) => void;

interface PageContext {
  screenSize: ScreenSize;
  setSidebarToggle: Dispatch<SetStateAction<SidebarState>>;
  setShowCategory: Dispatch<SetStateAction<boolean>>;
  handleNewMessage: Notify;
  creatorRevision: number;
  theme?: "light" | "dark";
  setAppearance: (theme?: "light" | "dark") => void;
}

export const PageContext = createContext<PageContext | null>(null);

export function usePageContext() {
  const context = useContext(PageContext);
  if (!context) throw new Error("Page context is unavailable outside the app shell");
  return context;
}

export function useNavigate() {
  const { push, replace, back } = useRouter();
  return useCallback((to: string | -1, options?: { replace?: boolean }) => {
    if (to === -1) return back();
    const href = to.startsWith("?") ? window.location.pathname + to : to;
    return options?.replace ? replace(href) : push(href);
  }, [back, push, replace]);
}

type LegacyLinkProps = Omit<ComponentProps<typeof NextLink>, "href"> & { to: LinkProps["href"] };
export function Link({ to, ...props }: LegacyLinkProps) {
  return <NextLink href={to} {...props} />;
}
