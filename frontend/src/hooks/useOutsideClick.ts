"use client";

import { useEffect, type RefObject } from "react";

interface Options {
  container: RefObject<HTMLElement | null>;
  trigger?: RefObject<HTMLElement | null>;
  enabled?: boolean;
  onOutside: (event: PointerEvent) => void;
}

export function useOutsideClick({ container, trigger, enabled = true, onOutside }: Options) {
  useEffect(() => {
    const element = container.current;
    if (!enabled || !element) return;

    function handlePointerDown(event: PointerEvent) {
      const path = event.composedPath();
      const current = container.current;
      const button = trigger?.current;
      if (!current || path.includes(current) || (button && path.includes(button))) return;
      onOutside(event);
    }

    const document = element.ownerDocument;
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [container, trigger, enabled, onOutside]);
}
