/**
 * @file Theme-matched custom dropdown menu replacing jarring OS-native select popups.
 */
import { useEffect, useRef, useState } from "react";

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

/**
 * Render a styled studio dropdown menu with outside-click and Escape-key dismissal.
 * @param props Current value, options list, change callback, optional ariaLabel and style.
 * @returns CustomSelect JSX.
 */
export function CustomSelect(props: {
  readonly value: string;
  readonly options: readonly SelectOption[];
  readonly onChange: (value: string) => void;
  readonly ariaLabel?: string;
  readonly style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const active = props.options.find((o) => o.value === props.value) ?? props.options[0];

  useEffect(() => {
    if (!open) return undefined;
    /**
     * Close dropdown when clicking outside or pressing Escape.
     * @param e Pointer or keyboard event.
     */
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    /**
     * Close dropdown on Escape key press.
     * @param e Keyboard event.
     */
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="custom-select" style={props.style}>
      <button
        type="button"
        className="custom-select-btn select"
        aria-label={props.ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {active?.label ?? ""}
        </span>
        <span className="muted" style={{ fontSize: 10, marginLeft: 8 }}>▾</span>
      </button>
      {open ? (
        <div className="custom-select-menu" role="listbox" aria-label={props.ariaLabel}>
          {props.options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={opt.value === props.value}
              className={`custom-select-item${opt.value === props.value ? " on" : ""}`}
              onClick={() => {
                props.onChange(opt.value);
                setOpen(false);
              }}
            >
              <span>{opt.label}</span>
              {opt.value === props.value ? <span style={{ color: "var(--primary)" }}>✓</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
