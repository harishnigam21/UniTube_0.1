import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { returnPath } from "@/brand";
import Recovery from "./Recovery";

export default function ServerError() {
  const destination = returnPath(useSearchParams().get("next"));
  return <Recovery variant="offline" title="Something went wrong" description="We couldn’t load this page. Try opening it again.">
    <Link href={destination} className="action-button" replace>Try again</Link>
    <Link href="/" className="recovery-secondary">Go to Home</Link>
  </Recovery>;
}
