/**
 * @file Apple Pencil & touch-enabled Canvas handwriting/sketch pad with pressure sensitivity and palm rejection.
 */
import { useEffect, useRef, useState } from "react";

interface StrokePoint {
  readonly x: number;
  readonly y: number;
  readonly pressure: number;
}

interface StrokeRecord {
  readonly color: string;
  readonly size: number;
  readonly eraser: boolean;
  readonly points: readonly StrokePoint[];
}

const PEN_COLORS: readonly { readonly id: string; readonly label: string; readonly hex: string }[] = [
  { id: "ink", label: "深墨", hex: "#1e293b" },
  { id: "primary", label: "主題綠", hex: "#2f6f4e" },
  { id: "blue", label: "重點藍", hex: "#2563eb" },
  { id: "red", label: "標記紅", hex: "#dc2626" },
];

/**
 * Redraw all recorded strokes onto a 2D canvas context with pressure-scaled widths.
 * @param ctx 2D canvas rendering context.
 * @param width Logical canvas width.
 * @param height Logical canvas height.
 * @param strokes Recorded stroke history.
 */
function redrawCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: readonly StrokeRecord[],
): void {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.strokeStyle = stroke.eraser ? "#ffffff" : stroke.color;
    for (let i = 1; i < stroke.points.length; i += 1) {
      const prev = stroke.points[i - 1];
      const curr = stroke.points[i];
      const pressureScale = 0.55 + Math.min(1, Math.max(0.1, curr.pressure)) * 1.15;
      ctx.lineWidth = stroke.size * (stroke.eraser ? 2.4 : pressureScale);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }
    if (stroke.points.length === 1) {
      const pt = stroke.points[0];
      ctx.fillStyle = stroke.eraser ? "#ffffff" : stroke.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stroke.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Convert a pointer event into logical canvas coordinates and normalized pressure.
 * @param canvas Target HTMLCanvasElement.
 * @param e React PointerEvent.
 * @returns Normalized StrokePoint.
 */
function toCanvasPoint(canvas: HTMLCanvasElement, e: React.PointerEvent<HTMLCanvasElement>): StrokePoint {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / Math.max(1, rect.width);
  const scaleY = canvas.height / Math.max(1, rect.height);
  const rawPressure = e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
    pressure: rawPressure,
  };
}

/**
 * Render an interactive Apple Pencil / touch handwriting & sketch canvas with toolbar.
 * @param props Optional save callback and save button label.
 * @returns SketchPad JSX.
 */
export function SketchPad(props: {
  readonly saveLabel?: string;
  readonly onSaveImage?: (dataUrl: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<StrokePoint[] | null>(null);
  const [strokes, setStrokes] = useState<readonly StrokeRecord[]>([]);
  const [color, setColor] = useState<string>(PEN_COLORS[0].hex);
  const [size, setSize] = useState<number>(3);
  const [eraser, setEraser] = useState(false);
  const [penOnly, setPenOnly] = useState(false);
  const [lastPointerType, setLastPointerType] = useState<string>("");

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    redrawCanvas(ctx, canvas.width, canvas.height, strokes);
  }, [strokes]);

  /**
   * Begin a new stroke if pointer type passes palm-rejection filter.
   * @param e Pointer down event.
   */
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (penOnly && e.pointerType === "touch") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    setLastPointerType(e.pointerType);
    activeStrokeRef.current = [toCanvasPoint(canvas, e)];
  };

  /**
   * Extend the active stroke and render incrementally on the canvas.
   * @param e Pointer move event.
   */
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    if (penOnly && e.pointerType === "touch") return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const nextPt = toCanvasPoint(canvas, e);
    const pts = activeStrokeRef.current;
    const prevPt = pts[pts.length - 1];
    pts.push(nextPt);

    const pressureScale = 0.55 + Math.min(1, Math.max(0.1, nextPt.pressure)) * 1.15;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = eraser ? "#ffffff" : color;
    ctx.lineWidth = size * (eraser ? 2.4 : pressureScale);
    ctx.beginPath();
    ctx.moveTo(prevPt.x, prevPt.y);
    ctx.lineTo(nextPt.x, nextPt.y);
    ctx.stroke();
  };

  /**
   * Commit the finished stroke into React state history for Undo support.
   */
  const handlePointerUp = () => {
    const pts = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (!pts || pts.length === 0) return;
    setStrokes((prev) => [...prev, { color, size, eraser, points: pts }]);
  };

  /** Export the current canvas as a compressed WebP/PNG data URL. */
  const exportDataUrl = (): string => {
    const canvas = canvasRef.current;
    if (!canvas) return "";
    const webp = canvas.toDataURL("image/webp", 0.85);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
  };

  /** Trigger browser download of the handwritten sketch as PNG. */
  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `sketch-${new Date().toISOString().slice(0, 10)}.png`;
    link.click();
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 6, flexWrap: "wrap", justifyContent: "space-between" }}>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {PEN_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`btn btn-sm ${!eraser && color === c.hex ? "btn-primary" : "btn-ghost"}`}
              onClick={() => { setEraser(false); setColor(c.hex); }}
            >
              <span style={{ width: 10, height: 10, borderRadius: "50%", background: c.hex, display: "inline-block" }} />
              {c.label}
            </button>
          ))}
          <button
            type="button"
            className={`btn btn-sm ${eraser ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setEraser((v) => !v)}
          >
            橡皮擦
          </button>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {[2, 4, 7].map((w) => (
            <button
              key={w}
              type="button"
              className={`btn btn-sm ${size === w ? "btn-soft" : "btn-ghost"}`}
              onClick={() => setSize(w)}
            >
              {w === 2 ? "細" : w === 4 ? "中" : "粗"}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={strokes.length === 0}
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
          >
            復原
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={strokes.length === 0}
            onClick={() => setStrokes([])}
          >
            清空
          </button>
        </div>
      </div>

      <label className="row small" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <span className="row" style={{ gap: 6 }}>
          <input type="checkbox" checked={penOnly} onChange={(e) => setPenOnly(e.target.checked)} />
          僅限 Apple Pencil 書寫（開啟防手掌誤觸）
        </span>
        <span className="mono muted" style={{ fontSize: 11.5 }}>
          {lastPointerType ? `偵測輸入：${lastPointerType === "pen" ? "Apple Pencil / 觸控筆 (支援壓感)" : lastPointerType}` : "支援 Apple Pencil 壓感、觸控與滑鼠"}
        </span>
      </label>

      <canvas
        ref={canvasRef}
        width={900}
        height={460}
        className="sketch-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
        <button type="button" className="btn btn-soft btn-sm" onClick={handleDownload}>
          下載 PNG
        </button>
        {props.onSaveImage ? (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={strokes.length === 0}
            onClick={() => {
              const url = exportDataUrl();
              if (url) props.onSaveImage?.(url);
            }}
          >
            {props.saveLabel || "插入手寫筆記"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
