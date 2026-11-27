/**
 * @file Four-week Audit Log collaboration heatmap and project mastery ring card components.
 */
import type { AuditLogEntry, Task } from "../../../domain/types.ts";

/**
 * Compute daily Audit Log counts for the past 28 days ending on `todayDate`.
 * @param logs Audit log entries.
 * @param todayDate Reference date YYYY-MM-DD.
 * @returns Array of 28 day cells with count and intensity level (0-3).
 */
function buildHeatmapCells(logs: readonly AuditLogEntry[], todayDate: string) {
  const counts = new Map<string, number>();
  for (const log of logs) {
    const day = log.created_at.slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const todayMs = Date.parse(`${todayDate}T00:00:00Z`);
  return Array.from({ length: 28 }, (_, idx) => {
    const d = new Date(todayMs - (27 - idx) * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const count = counts.get(key) ?? 0;
    const level = count >= 3 ? 3 : count >= 2 ? 2 : count >= 1 ? 1 : 0;
    return { key, dayNum: d.getUTCDate(), count, level, isToday: idx === 27 };
  });
}

/**
 * Render the 4-week team collaboration heatmap driven by Audit Log entries.
 * @param props Audit log entries and current date string.
 * @returns Heatmap card JSX.
 */
export function OverviewHeatmapCard(props: {
  readonly logs: readonly AuditLogEntry[];
  readonly todayDate: string;
}) {
  const cells = buildHeatmapCells(props.logs, props.todayDate);
  const todayCount = cells[cells.length - 1]?.count ?? 0;

  return (
    <div className="card stack">
      <div className="card-head" style={{ marginBottom: 4 }}>
        <div>
          <div className="eyebrow">四週協作打卡與操作密度</div>
          <div className="h2">團隊活躍日曆</div>
        </div>
        <span className="pill-tag good num">今日 {todayCount} 筆操作</span>
      </div>
      <div className="cal-grid">
        {["一", "二", "三", "四", "五", "六", "日"].map((label) => (
          <div key={label} className="cal-hd">{label}</div>
        ))}
        {cells.map((cell) => (
          <div
            key={cell.key}
            className={`cal-day${cell.level ? ` lvl-${cell.level}` : ""}${cell.isToday ? " today" : ""}`}
            title={`${cell.key}：${cell.count} 筆操作`}
          >
            {cell.dayNum}
          </div>
        ))}
      </div>
      <div className="row small muted" style={{ justifyContent: "space-between", fontSize: 12 }}>
        <span>統計來源：Audit Log</span>
        <span>最近 28 天共 {props.logs.length} 筆紀錄</span>
      </div>
    </div>
  );
}

/**
 * Render the big SVG mastery ring and task status breakdown card.
 * @param props Task list, today date, and overdue click handler.
 * @returns Mastery card JSX.
 */
export function OverviewMasteryCard(props: {
  readonly tasks: readonly Task[];
  readonly todayDate: string;
  readonly onFilterOverdue: () => void;
}) {
  const total = props.tasks.length;
  const doneCount = props.tasks.filter((t) => t.status === "done").length;
  const inProgressCount = props.tasks.filter((t) => t.status === "in_progress").length;
  const reviewCount = props.tasks.filter((t) => t.status === "review").length;
  const overdueCount = props.tasks.filter(
    (t) => t.status !== "done" && Boolean(t.due_date) && (t.due_date as string) < props.todayDate,
  ).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const dashOffset = Math.round(314 * (1 - pct / 100));

  return (
    <div className="card stack">
      <div className="card-head" style={{ marginBottom: 4 }}>
        <div>
          <div className="eyebrow">整體進度追蹤</div>
          <div className="h2">任務掌握度</div>
        </div>
        <button type="button" className={`pill-tag ${overdueCount ? "danger" : "good"} num`} onClick={props.onFilterOverdue}>
          {overdueCount} 項逾期
        </button>
      </div>
      <div className="big-ring-wrap">
        <div className="big-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="bg" cx="60" cy="60" r="50" />
            <circle className="fg" cx="60" cy="60" r="50" strokeDasharray="314" strokeDashoffset={dashOffset} />
          </svg>
          <div style={{ textAlign: "center" }}>
            <b className="num">{pct}%</b>
            <small>{doneCount} / {total}</small>
          </div>
        </div>
        <div className="stack" style={{ gap: 8, width: "100%" }}>
          <div className="stat-mini"><span>進行中</span><b className="num">{inProgressCount} 項</b></div>
          <div className="stat-mini"><span>待審核</span><b className="num">{reviewCount} 項</b></div>
          <div className="stat-mini"><span>已完成</span><b className="num" style={{ color: "var(--accent)" }}>{doneCount} 項</b></div>
        </div>
      </div>
    </div>
  );
}
