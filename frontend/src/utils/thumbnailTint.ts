import type { ComponentProps } from "react";

const sampleSize = 16;

function applyThumbnailTint(image: HTMLImageElement | null) {
  if (!image?.complete || !image.naturalWidth) return;

  const card = image.closest<HTMLElement>(".thumbnail-tint");
  if (!card) return;
  clearThumbnailTint(card);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = sampleSize;
  const context = canvas.getContext("2d");
  if (!context) return;

  try {
    context.drawImage(image, 0, 0, sampleSize, sampleSize);
    const { data } = context.getImageData(0, 0, sampleSize, sampleSize);
    const groups = new Map<number, { red: number; green: number; blue: number; weight: number }>();

    for (let offset = 0; offset < data.length; offset += 4) {
      const [red, green, blue, alpha] = data.subarray(offset, offset + 4);
      if (!alpha) continue;

      // Weight vivid colors more heavily so shadows and white borders contribute less.
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      const weight = (alpha / 255) * (0.08 + chroma / 75);
      const key = (red >> 6) * 16 + (green >> 6) * 4 + (blue >> 6);
      const group = groups.get(key) ?? { red: 0, green: 0, blue: 0, weight: 0 };
      group.red += red * weight;
      group.green += green * weight;
      group.blue += blue * weight;
      group.weight += weight;
      groups.set(key, group);
    }

    const dominant = [...groups.values()].sort((a, b) => b.weight - a.weight)[0];
    if (!dominant) return;
    const color = [dominant.red, dominant.green, dominant.blue].map((channel) => Math.round(channel / dominant.weight));
    card.style.setProperty("--card-color", "rgb(" + color.join(" ") + ")");
    card.style.setProperty("--card-tint-strength", "42%");
  } catch {
    // Images without cross-origin pixel access use the neutral hover tint.
  }
}

export function clearThumbnailTint(card: HTMLElement | null | undefined) {
  card?.style.removeProperty("--card-color");
  card?.style.removeProperty("--card-tint-strength");
}

export const thumbnailTintProps: Pick<ComponentProps<"img">, "ref" | "onLoad" | "onError"> = {
  ref: applyThumbnailTint,
  onLoad: (event) => applyThumbnailTint(event.currentTarget),
  onError: (event) => clearThumbnailTint(event.currentTarget.closest<HTMLElement>(".thumbnail-tint")),
};
