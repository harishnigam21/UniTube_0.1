import Link from "next/link";
import { brand } from "@/brand";
import ImageWithFallback from "./ImageWithFallback";

export default function Brand() {
  return (
    <Link href="/" className="wordmark" aria-label={brand.name + " home"}>
      {brand.logo ? <ImageWithFallback className="brand-image" src={brand.logo} name={brand.name} /> : <span className="brand-mark" aria-hidden="true"><i /></span>}
      <strong className="break-all line-clamp-1">{brand.name}</strong>
    </Link>
  );
}
