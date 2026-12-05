import { useEffect, useRef } from "react";

export default function StillImagePreview({ file }: { file: File }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element || typeof createImageBitmap !== "function") return;
    let active = true;
    const context = element.getContext("2d");
    context?.clearRect(0, 0, element.width, element.height);
    createImageBitmap(file).then((frame) => {
      try {
        if (!active || !context) return;
        const scale = Math.min(1, 960 / Math.max(frame.width, frame.height));
        element.width = Math.max(1, Math.round(frame.width * scale));
        element.height = Math.max(1, Math.round(frame.height * scale));
        context.drawImage(frame, 0, 0, element.width, element.height);
      } finally {
        frame.close();
      }
    }).catch((): void => { /* An unreadable file leaves the preview empty. */ });
    return () => { active = false; };
  }, [file]);

  return <canvas ref={canvas} className="still-image-preview" role="img" aria-label="Thumbnail preview" />;
}
