import Link from "next/link";
import { brand } from "@/brand";

export default function Brand() {
  return (
    <Link href="/" className="wordmark" aria-label={brand.name + " home"}>
      {brand.logo ? <img className="brand-image" src={brand.logo} alt="" /> : <span className="brand-mark" aria-hidden="true"><i /></span>}
      <strong>{brand.name}</strong>
    </Link>
  );
}
