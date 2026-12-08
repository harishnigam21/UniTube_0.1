import Link from "next/link";
import { CircleAlert, Film, SearchX, WifiOff } from "lucide-react";
import type { ReactNode } from "react";

const icons = { locked: Film, missing: SearchX, request: CircleAlert, offline: WifiOff };

export default function Recovery({ variant, title, description, children }: {
  variant: keyof typeof icons; title: string; description: string; children?: ReactNode;
}) {
  const Icon = icons[variant];
  return (
    <section className="recovery" aria-labelledby="recovery-title">
      <span className="recovery-icon"><Icon size={32} aria-hidden="true" /></span>
      <h1 id="recovery-title">{title}</h1>
      <p data-feedback={variant === "locked" ? "info" : "error"}>{description}</p>
      <div className="recovery-actions">{children ?? <Link href="/" className="action-button">Go to Home</Link>}</div>
    </section>
  );
}
