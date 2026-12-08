import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HiDotsVertical } from "react-icons/hi";
import { useOutsideClick } from "@/hooks/useOutsideClick";

export type MenuAction = {
  label: string;
  icon: ReactNode;
  onClick: () => void;
};

export default function ActionMenu({ label, actions, placement = "beside" }: {
  label: string;
  actions: MenuAction[];
  placement?: "beside" | "below" | "floating";
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties>();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const id = useId();
  useOutsideClick({ container, trigger, enabled: open, onOutside: () => setOpen(false) });
  useEffect(() => {
    if (!open || placement !== "floating") return;
    container.current?.querySelector("button")?.focus({ preventScroll: true });
    const close = (event: Event) => {
      if (event.target instanceof Node && container.current?.contains(event.target)) return;
      setOpen(false);
    };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open, placement]);

  function toggle() {
    if (!open && placement === "floating" && trigger.current) {
      const box = trigger.current.getBoundingClientRect();
      const below = window.innerHeight - box.bottom;
      const above = below < Math.min(actions.length * 38 + 12, 230) && box.top > below;
      const width = Math.min(208, window.innerWidth - 16);
      setPosition({
        width,
        left: Math.max(8, Math.min(box.right - width, window.innerWidth - width - 8)),
        maxHeight: Math.max(40, (above ? box.top : below) - 12),
        ...(above ? { bottom: window.innerHeight - box.top + 4 } : { top: box.bottom + 4 }),
      });
    }
    setOpen(!open);
  }

  const list = open && <div ref={container} id={id} className="action-menu-list"
    onBlur={(event) => {
      if (placement === "floating" && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) &&
          event.relatedTarget !== trigger.current) setOpen(false);
    }}
    data-floating={placement === "floating" || undefined} style={placement === "floating" ? position : undefined}>
    {actions.map((action) => (
      <button type="button" key={action.label} onClick={() => {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
        action.onClick();
      }}>
        <span aria-hidden="true">{action.icon}</span>{action.label}
      </button>
    ))}
  </div>;

  return (
    <div className="action-menu" data-placement={placement} onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} type="button" className="action-menu-trigger" aria-label={label}
        aria-expanded={open} aria-controls={open ? id : undefined} onClick={toggle}>
        <HiDotsVertical aria-hidden="true" />
      </button>
      {list && (placement === "floating" ? createPortal(list, document.body) : list)}
    </div>
  );
}
