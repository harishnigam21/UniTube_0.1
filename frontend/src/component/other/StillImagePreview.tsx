import { useEffect, useRef, useState } from "react";
import { ImageInitial } from "../common/ImageWithFallback";

export default function StillImagePreview({ file, name }: { file: File; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failedFile, setFailedFile] = useState<File>();
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || typeof createImageBitmap !== "function") {
      setFailedFile(file);
      return;
    }
    let active = true;
    context.clearRect(0, 0, element.width, element.height);
    createImageBitmap(file).then((frame) => {
      try {
        if (!active) return;
        const scale = Math.min(1, 960 / Math.max(frame.width, frame.height));
        element.width = Math.max(1, Math.round(frame.width * scale));
        element.height = Math.max(1, Math.round(frame.height * scale));
        context.drawImage(frame, 0, 0, element.width, element.height);
      } finally {
        frame.close();
      }
    }).catch(() => { if (active) setFailedFile(file); });
    return () => { active = false; };
  }, [file]);

  return failedFile === file
    ? <ImageInitial name={name} className="still-image-preview" alt="Thumbnail preview" />
    : <canvas ref={canvas} className="still-image-preview" role="img" aria-label="Thumbnail preview" />;
}
