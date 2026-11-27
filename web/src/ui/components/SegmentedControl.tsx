/**
 * @file Sliding-thumb segmented pill switcher (.seg + .seg-thumb) inherited from NotebookLM Studio.
 */
import { useEffect, useRef } from "react";

export interface SegmentOption<T extends string> {
  readonly id: T;
  readonly label: string;
}

/**
 * Render an animated pill segmented control.
 * @param props Options array, active option ID, and change callback.
 * @returns Segmented control div element.
 */
export function SegmentedControl<T extends string>(props: {
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
}) {
  const segRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const seg = segRef.current;
    const thumb = thumbRef.current;
    if (!seg || !thumb) return;
    /**
     * Align sliding white capsule thumb over the active tab button.
     */
    const place = () => {
      const active = seg.querySelector<HTMLButtonElement>("button.on");
      if (!active || !active.offsetWidth) return;
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.height = `${active.offsetHeight}px`;
      thumb.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
    };
    place();
    const timer = window.setTimeout(place, 50);
    window.addEventListener("resize", place);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", place);
    };
  }, [props.value, props.options]);

  return (
    <div className="seg" ref={segRef} role="tablist">
      <span className="seg-thumb" ref={thumbRef} aria-hidden="true" />
      {props.options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={props.value === opt.id}
          className={props.value === opt.id ? "on" : ""}
          onClick={() => props.onChange(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
