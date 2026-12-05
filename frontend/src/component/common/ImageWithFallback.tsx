"use client";

import { useCallback, useState } from "react";
import { thumbnailTintProps } from "@/utils/thumbnailTint";

export function ImageInitial({ name, className = "", alt = "" }: { name?: string | null; className?: string; alt?: string }) {
  const initial = name?.trim().normalize().match(/^./u)?.[0].toUpperCase() || "?";
  return <span className={`image-initial ${className}`} role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={!alt || undefined}>{initial}</span>;
}

interface Props {
  src?: string | null;
  name?: string | null;
  alt?: string;
  className?: string;
  loading?: "lazy" | "eager";
  tint?: boolean;
}

export default function ImageWithFallback({ src, name, alt = "", className, loading, tint }: Props) {
  const [failedSource, setFailedSource] = useState<string>();
  const imageRef = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.currentSrc && !image.naturalWidth) setFailedSource(src);
    if (!tint || !image) return;
    if (typeof thumbnailTintProps.ref === "function") thumbnailTintProps.ref(image);
    const card = image.closest<HTMLElement>(".thumbnail-tint");
    return () => { card?.style.removeProperty("--card-color"); };
  }, [src, tint]);

  if (!src?.trim() || failedSource === src) return <ImageInitial name={name} alt={alt} className={className} />;

  return <img key={src} src={src} alt={alt} className={className} loading={loading} ref={imageRef}
    onLoad={(event) => {
      setFailedSource(undefined);
      if (tint) thumbnailTintProps.onLoad?.(event);
    }}
    onError={(event) => {
      setFailedSource(src);
      if (tint) thumbnailTintProps.onError?.(event);
    }} />;
}
