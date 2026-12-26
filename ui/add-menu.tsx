import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";

type Props = {
  open: boolean;
  disabled: boolean;
  toggle: () => void;
  children: ReactNode;
};

export function AddMenu({ open, disabled, toggle, children }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const initial = useRef<number | null>(null);

  useLayoutEffect(() => {
    const button = trigger.current;
    const popup = panel.current;
    if (!open || !button || !popup) return;

    const sidebar = button.closest(".sidebar");
    const gap = 7;
    const place = () => {
      const rect = button.getBoundingClientRect();
      const top = sidebar?.getBoundingClientRect().top ?? 0;
      const above = Math.max(0, rect.top - top - gap - 4);
      const below = Math.max(0, window.innerHeight - rect.bottom - gap - 4);
      // Measure the uncapped panel, including its padding and borders.
      popup.style.maxHeight = "none";
      const height = popup.getBoundingClientRect().height;
      const up = height > below && above > below;
      const distance = `calc(100% + ${gap}px)`;
      popup.style.top = up ? "auto" : distance;
      popup.style.bottom = up ? distance : "auto";
      popup.style.maxHeight = Math.floor(up ? above : below) + "px";
      popup.querySelector<HTMLElement>(":focus")?.scrollIntoView({ block: "nearest" });
    };
    place();
    const buttons = popup.querySelectorAll("button");
    if (initial.current !== null) {
      buttons[initial.current < 0 ? buttons.length - 1 : 0]?.focus();
      initial.current = null;
    }
    const observer = new ResizeObserver(place);
    observer.observe(button);
    const list = button.parentElement?.previousElementSibling;
    if (list) observer.observe(list);
    buttons.forEach((item) => observer.observe(item));
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [open]);

  function navigate(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || disabled) return;
    if (open && e.key === "Escape") {
      e.preventDefault();
      toggle();
      trigger.current?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" &&
        !(open && (e.key === "Home" || e.key === "End"))) return;
    e.preventDefault();
    const backwards = e.key === "ArrowUp" || e.key === "End";
    if (!open) {
      initial.current = backwards ? -1 : 0;
      toggle();
      return;
    }
    const items = Array.from(panel.current!.querySelectorAll("button"));
    const i = items.findIndex((item) => item === e.target);
    const next = i < 0 || e.key === "Home" || e.key === "End"
      ? backwards ? items.length - 1 : 0
      : (i + (backwards ? -1 : 1) + items.length) % items.length;
    items[next]?.focus();
  }
  return (
    <div
      className="add popupRoot"
      onKeyDown={navigate}
      onBlur={(e) => {
        if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) toggle();
      }}
    >
      <button
        ref={trigger}
        className="btn"
        aria-expanded={open}
        aria-controls={open ? "register-options" : undefined}
        onClick={(e) => {
          initial.current = !open && e.detail === 0 ? 0 : null;
          toggle();
        }}
        disabled={disabled}
      >
        <Plus />봇 등록
      </button>
      {open && (
        <div id="register-options" ref={panel} className="popup">
          {children}
        </div>
      )}
    </div>
  );
}
