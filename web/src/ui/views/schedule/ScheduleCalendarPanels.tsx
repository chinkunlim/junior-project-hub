/**
 * @file Weekly, Monthly, and Google Calendar embed panels for the Schedule view.
 */
import { useState } from "react";
import { buildMonthGrid, buildWeekDays } from "../../../domain/calendar.ts";
import type { ProjectSettings, ScheduleEvent, Task } from "../../../domain/types.ts";

/**
 * Normalize tasks with due dates and schedule events into uniform day badges.
 * @param events Schedule milestones and advisor meetings.
 * @param tasks Tasks with optional due_date.
 * @returns Array of dated calendar entries.
 */
function mergeDayEntries(events: readonly ScheduleEvent[], tasks: readonly Task[]) {
  const fromEvents = events.map((e) => ({
    id: e.id,
    date: e.start_at.slice(0, 10),
    title: e.title,
    type: e.event_type,
    timeLabel: e.start_at.slice(11, 16),
  }));
  const fromTasks = tasks
    .filter((t) => Boolean(t.due_date))
    .map((t) => ({
      id: t.id,
      date: t.due_date as string,
      title: `截止：${t.title}`,
      type: "task_deadline" as const,
      timeLabel: "截止",
    }));
  return [...fromEvents, ...fromTasks];
}

/**
 * Render the 7-day weekly schedule column view.
 * @param props Schedule events, tasks, and reference date.
 * @returns Weekly panel JSX.
 */
export function ScheduleWeeklyPanel(props: {
  readonly events: readonly ScheduleEvent[];
  readonly tasks: readonly Task[];
  readonly todayDate: string;
}) {
  const days = buildWeekDays(props.todayDate);
  const allEntries = mergeDayEntries(props.events, props.tasks);
  const weekdayNames = ["週一", "週二", "週三", "週四", "週五", "週六", "週日"];

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="eyebrow">本週排程（{days[0]} ~ {days[6]}）</div>
          <div className="h2">週檢視 Weekly</div>
        </div>
        <span className="pill-tag good">週檢視</span>
      </div>
      <div className="grid-2" style={{ gap: 10 }}>
        {days.map((day, idx) => {
          const items = allEntries.filter((e) => e.date === day);
          return (
            <div key={day} className="subcard stack" style={{ gap: 6, outline: day === props.todayDate ? "2px solid var(--primary)" : undefined }}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong className="mono">{weekdayNames[idx]} {day.slice(5)}</strong>
                {day === props.todayDate ? <span className="pill-tag good">今日</span> : null}
              </div>
              {items.length ? items.map((item) => (
                <div key={item.id} className="small" style={{ borderLeft: `3px solid var(--h-${item.type === "advisor_meeting" ? "advisor" : item.type === "milestone" ? "milestone" : "task"})`, paddingLeft: 8 }}>
                  <span className="mono muted">{item.timeLabel}</span> {item.title}
                </div>
              )) : <div className="small muted">無排定行程</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Render the interactive monthly calendar grid with clickable date details.
 * @param props Schedule events, tasks, and reference today date.
 * @returns Monthly calendar JSX.
 */
export function ScheduleMonthlyPanel(props: {
  readonly events: readonly ScheduleEvent[];
  readonly tasks: readonly Task[];
  readonly todayDate: string;
}) {
  const [cursor, setCursor] = useState(() => {
    const [y, m] = props.todayDate.split("-").map(Number);
    return { year: y || 2026, month: m || 11 };
  });
  const [selectedDay, setSelectedDay] = useState(props.todayDate);
  const cells = buildMonthGrid(cursor.year, cursor.month);
  const allEntries = mergeDayEntries(props.events, props.tasks);
  const selectedEntries = allEntries.filter((e) => e.date === selectedDay);

  /**
   * Shift calendar cursor backward or forward by one month.
   * @param delta Month offset (-1 or +1).
   */
  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(cursor.year, cursor.month - 1 + delta, 1));
    setCursor({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 });
  };

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="eyebrow">{cursor.year} 年 {cursor.month} 月</div>
          <div className="h2">月檢視 Monthly</div>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => shiftMonth(-1)}>上個月</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => shiftMonth(1)}>下個月</button>
        </div>
      </div>

      <div className="cal-grid" style={{ gap: 6 }}>
        {["一", "二", "三", "四", "五", "六", "日"].map((d) => <div key={d} className="cal-hd">{d}</div>)}
        {cells.map((cell) => {
          const dayItems = allEntries.filter((e) => e.date === cell.date);
          return (
            <button
              key={cell.date}
              type="button"
              className="subcard"
              style={{
                padding: 6,
                minHeight: 56,
                textAlign: "left",
                opacity: cell.inMonth ? 1 : 0.45,
                outline: cell.date === selectedDay ? "2px solid var(--primary)" : undefined,
              }}
              onClick={() => setSelectedDay(cell.date)}
            >
              <div className="mono small" style={{ fontWeight: cell.date === props.todayDate ? 700 : 500 }}>{cell.dayNum}</div>
              {dayItems.slice(0, 2).map((item) => (
                <div key={item.id} style={{ fontSize: 10, color: "var(--primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.title}
                </div>
              ))}
            </button>
          );
        })}
      </div>

      <div className="subcard stack" style={{ gap: 6 }}>
        <div className="small" style={{ fontWeight: 700 }}>{selectedDay} 當日行程</div>
        {selectedEntries.length ? selectedEntries.map((item) => (
          <div key={item.id} className="small">[{item.type}] {item.title}</div>
        )) : <div className="small muted">此日暫無行程或截止任務</div>}
      </div>
    </div>
  );
}

/**
 * Render embedded Google Calendar iframe or setup prompt when URL is blank.
 * @param props Project settings containing `google_calendar_embed_url`.
 * @returns Google Calendar embed JSX.
 */
export function ScheduleGcalPanel(props: { readonly settings: ProjectSettings }) {
  const url = props.settings.google_calendar_embed_url.trim();
  if (!url) {
    return (
      <div className="subcard stack" style={{ textAlign: "center", padding: 36 }}>
        <div className="h2">Google Calendar 團隊共用日曆內嵌區</div>
        <p className="small muted">
          請至「Admin 設定 → 專案與外部連結」填入 Google Calendar Embed URL 並寫入資料庫，所有組員即可在此檢視共用日曆。
        </p>
      </div>
    );
  }
  return (
    <div className="stack">
      <div className="eyebrow">Google Calendar 即時內嵌</div>
      <iframe
        title="團隊共用 Google 日曆"
        src={url}
        style={{ width: "100%", height: 520, border: 0, borderRadius: "var(--radius-m)" }}
      />
    </div>
  );
}
