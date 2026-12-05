import type { ReactNode } from "react";
import Brand from "@/component/common/Brand";

export default function AccountLayout({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <main className="account-page">
      <section className="account-card" aria-labelledby="account-title">
        <header className="account-intro">
          <Brand />
          <h1 id="account-title">{title}</h1>
          <p>{detail}</p>
        </header>
        {children}
      </section>
    </main>
  );
}
