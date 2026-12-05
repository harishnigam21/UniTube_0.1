import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { returnPath } from "@/brand";
import Recovery from "./Recovery";

export default function Login() {
  const destination = returnPath(useSearchParams().get("next"));
  return <Recovery variant="locked" title="Sign in to continue" description="Sign in to watch videos and interact with creators.">
    <Link href={"/login?next=" + encodeURIComponent(destination)} className="action-button">Sign in</Link>
    <Link href="/" className="recovery-secondary">Go to Home</Link>
  </Recovery>;
}
