import type { Metadata } from "next";
import type { ReactNode } from "react";
import Providers from "@/Providers";
import { getServerSession } from "@/server/session";
import { brand } from "@/brand";
import "@/index.css";

export const metadata: Metadata = {
  title: brand.name,
  description: brand.description,
  icons: { icon: brand.icon },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  return (
    <html lang="en" suppressHydrationWarning>
      <body><Providers initialUser={session?.userInfo ?? null}>{children}</Providers></body>
    </html>
  );
}
