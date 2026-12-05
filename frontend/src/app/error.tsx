"use client";

import Link from "next/link";
import Brand from "@/component/common/Brand";
import Recovery from "@/component/User_friendly_Error/Recovery";

export default function AppError({ reset }: { reset: () => void }) {
  return <main><header className="recovery-header"><Brand /></header>
    <Recovery variant="offline" title="Something went wrong" description="Try loading this page again.">
      <button type="button" className="action-button" onClick={reset}>Try again</button>
      <Link href="/" className="recovery-secondary">Go to Home</Link>
    </Recovery>
  </main>;
}
