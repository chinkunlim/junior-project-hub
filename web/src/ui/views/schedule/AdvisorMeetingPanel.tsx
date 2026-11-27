/**
 * @file Advisor Meeting right-hand inspector panel and Create Schedule Event modal.
 */
import { useState } from "react";
import type { CreateEventInput } from "../../../adapters/repository.ts";
import { buildGoogleCalendarUrl } from "../../../domain/calendar.ts";
import type { EventType, ScheduleEvent } from "../../../domain/types.ts";
import { EmptyState, ModalShell } from "../../components/UiStates.tsx";

/**
 * Render the Advisor Meeting preparation checklist, feedback editor, and Google Calendar link.
 * @param props Events list, selected event ID, and mutation callbacks.
 * @returns AdvisorMeetingPanel card JSX.
 */
export function AdvisorMeetingPanel(props: {
  readonly events: readonly ScheduleEvent[];
  readonly selectedEventId: string;
  readonly onSelectEvent: (id: string) => void;
  readonly onToggleChecklist: (eventId: string, itemId: string) => void;
  readonly onSaveFeedback: (eventId: string, feedback: string) => void;
}) {
  const advisorEvents = props.events.filter((e) => e.event_type === "advisor_meeting");
  const active = props.events.find((e) => e.id === props.selectedEventId) ?? advisorEvents[0] ?? props.events[0] ?? null;
  const [feedbackDraft, setFeedbackDraft] = useState(active?.feedback ?? "");

  if (!active) {
    return (
      <div className="card">
        <EmptyState title="尚無行程事件" description="請新增指導老師 Meeting 或專題里程碑。" />
      </div>
    );
  }

  const doneCount = active.checklist.filter((c) => c.done).length;

  return (
    <div className="card stack">
      <div className="eyebrow">指導老師 Meeting 檢查面板</div>
      <select
        className="select"
        aria-label="選擇行程或 Meeting"
        value={active.id}
        onChange={(e) => {
          props.onSelectEvent(e.target.value);
          const next = props.events.find((x) => x.id === e.target.value);
          setFeedbackDraft(next?.feedback ?? "");
        }}
      >
        {props.events.map((evt) => (
          <option key={evt.id} value={evt.id}>
            [{evt.event_type}] {evt.title} ({evt.start_at.slice(0, 10)})
          </option>
        ))}
      </select>

      <div className="h2">{active.title}</div>
      <div className="small mono muted">
        {active.start_at.slice(0, 16).replace("T", " ")} · {active.location_or_meet}
      </div>
      {active.agenda ? <div className="small muted">{active.agenda}</div> : null}

      <a className="btn btn-soft btn-sm" href={buildGoogleCalendarUrl(active)} target="_blank" rel="noreferrer">
        加入 Google 日曆（預填議程）
      </a>

      {active.checklist.length ? (
        <div className="subcard stack" style={{ gap: 8, fontSize: 13 }}>
          <div style={{ fontWeight: 600 }}>會前準備清單 ({doneCount}/{active.checklist.length})</div>
          {active.checklist.map((item) => (
            <label key={item.id} className="row" style={{ gap: 8 }}>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => props.onToggleChecklist(active.id, item.id)}
              />
              <span style={{ textDecoration: item.done ? "line-through" : undefined }}>{item.title}</span>
            </label>
          ))}
        </div>
      ) : null}

      <div className="subcard stack" style={{ gap: 6, fontSize: 13 }}>
        <div style={{ fontWeight: 600 }}>指導老師回饋紀錄</div>
        <textarea
          className="textarea"
          value={feedbackDraft}
          placeholder="會議後記錄黃老師的修改建議與決議..."
          onChange={(e) => setFeedbackDraft(e.target.value)}
        />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => props.onSaveFeedback(active.id, feedbackDraft)}>
          儲存回饋至資料庫
        </button>
      </div>
    </div>
  );
}

/**
 * Render modal form for creating a new Milestone or Advisor Meeting event.
 * @param props Modal open state, close callback, and submit handler.
 * @returns ModalShell JSX.
 */
export function ScheduleCreateModal(props: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: CreateEventInput) => Promise<void>;
}) {
  const [eventType, setEventType] = useState<EventType>("advisor_meeting");
  const [title, setTitle] = useState("");
  const [dateTime, setDateTime] = useState("2026-12-10T14:00");
  const [location, setLocation] = useState("黃老師研究室 / Google Meet");
  const [agenda, setAgenda] = useState("");
  const [checklistText, setChecklistText] = useState("準備系統進度截圖\n整理本週待確認問題");

  /**
   * Validate and submit new schedule event.
   * @param e Form event.
   */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const checklist = checklistText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, idx) => ({ id: `ec-${Date.now()}-${idx}`, title: line, done: false }));
    await props.onCreate({
      event_type: eventType,
      title: title.trim(),
      start_at: `${dateTime}:00+08:00`,
      end_at: `${dateTime}:00+08:00`,
      location_or_meet: location.trim(),
      agenda: agenda.trim(),
      checklist,
    });
    setTitle("");
    props.onClose();
  };

  return (
    <ModalShell open={props.open} title="新增行程 / 指導老師 Meeting" onClose={props.onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="small">
          事件類型
          <select className="select" value={eventType} onChange={(e) => setEventType(e.target.value as EventType)}>
            <option value="advisor_meeting">指導老師 Meeting</option>
            <option value="milestone">專案里程碑</option>
          </select>
        </label>
        <label className="small">
          主題名稱
          <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <div className="grid-2" style={{ gap: 10 }}>
          <label className="small">
            日期時間
            <input className="input" type="datetime-local" value={dateTime} onChange={(e) => setDateTime(e.target.value)} />
          </label>
          <label className="small">
            地點或 Meet 連結
            <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
          </label>
        </div>
        <label className="small">
          討論議程
          <textarea className="textarea" value={agenda} onChange={(e) => setAgenda(e.target.value)} />
        </label>
        <label className="small">
          會前準備清單（每行一項）
          <textarea className="textarea" value={checklistText} onChange={(e) => setChecklistText(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-primary">建立行程</button>
      </form>
    </ModalShell>
  );
}
