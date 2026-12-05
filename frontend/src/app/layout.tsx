import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import Providers from "@/Providers";
import PageSkeleton from "@/component/other/PageSkeleton";
import { getServerSession } from "@/server/session";
import { brand } from "@/brand";
import "@/index.css";

export const metadata: Metadata = {
  title: brand.name,
  description: brand.description,
  icons: { icon: brand.icon },
};

async function SessionProvider({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  return <Providers initialUser={session?.userInfo ?? null}>{children}</Providers>;
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning><body><Suspense fallback={<PageSkeleton />}><SessionProvider>{children}</SessionProvider></Suspense></body></html>;
}
