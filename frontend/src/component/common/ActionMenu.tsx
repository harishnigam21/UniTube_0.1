import { useId, useRef, useState, type ReactNode } from "react";
import { HiDotsVertical } from "react-icons/hi";
import { useOutsideClick } from "@/hooks/useOutsideClick";

type Action = {
  label: string;
  icon: ReactNode;
  onClick: () => void;
};

export default function ActionMenu({ label, actions, placement = "beside" }: {
  label: string;
  actions: Action[];
  placement?: "beside" | "below";
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const id = useId();
  useOutsideClick({ container, trigger, enabled: open, onOutside: () => setOpen(false) });

  return (
    <div className="action-menu" data-placement={placement} onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} type="button" className="action-menu-trigger" aria-label={label}
        aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((previous) => !previous)}>
        <HiDotsVertical aria-hidden="true" />
      </button>
      {open && (
        <div ref={container} id={id} className="action-menu-list">
          {actions.map((action) => (
            <button type="button" key={action.label} onClick={() => {
              setOpen(false);
              action.onClick();
            }}>
              <span aria-hidden="true">{action.icon}</span>{action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
