"use client";

import { useCallback, useState } from "react";
import { clearThumbnailTint, thumbnailTintProps } from "@/utils/thumbnailTint";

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
  const [sourceWithoutCors, setSourceWithoutCors] = useState<string>();
  const sampleTint = Boolean(tint && src && sourceWithoutCors !== src);
  const markImageFailure = useCallback(() => {
    if (!src) return;
    if (sampleTint) setSourceWithoutCors(src);
    else setFailedSource(src);
  }, [sampleTint, src]);
  const imageRef = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.currentSrc && !image.naturalWidth) markImageFailure();
    if (!sampleTint || !image) return;
    if (typeof thumbnailTintProps.ref === "function") thumbnailTintProps.ref(image);
    const card = image.closest<HTMLElement>(".thumbnail-tint");
    return () => clearThumbnailTint(card);
  }, [markImageFailure, sampleTint]);

  if (!src?.trim() || failedSource === src) return <ImageInitial name={name} alt={alt} className={className} />;

  return <img key={sampleTint ? "tint:" + src : src} crossOrigin={sampleTint ? "anonymous" : undefined}
    src={src} alt={alt} className={className} loading={loading} ref={imageRef}
    onLoad={(event) => {
      setFailedSource(undefined);
      if (sampleTint) thumbnailTintProps.onLoad?.(event);
    }}
    onError={(event) => {
      markImageFailure();
      if (sampleTint) thumbnailTintProps.onError?.(event);
    }} />;
}
