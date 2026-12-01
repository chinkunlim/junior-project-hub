/**
 * @file Advisor Meeting right-hand inspector panel (with ordered checklist & @mentions).
 */
import { useEffect, useState } from "react";
import { buildGoogleCalendarUrl } from "../../../domain/calendar.ts";
import type { EventType, ScheduleEvent } from "../../../domain/types.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { CustomSelect } from "../../components/CustomSelect.tsx";
import { Icon } from "../../components/Icons.tsx";
import { EmptyState } from "../../components/UiStates.tsx";
import { resolveEventTypeLabel } from "./scheduleEventTypes.ts";

/**
 * Render checklist item text with highlighted `@mention` chips.
 * @param text Raw checklist item text.
 * @returns Text fragments and `.mention-chip` spans.
 */
function renderChecklistWithMentions(text: string) {
  return text.split(/(@[^\s@]+)/g).map((part, idx) =>
    part.startsWith("@") ? (
      <span key={idx} className="mention-chip">{part}</span>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

/**
 * Format an ISO/TIMESTAMPTZ string into local `YYYY-MM-DD HH:MM` for display.
 * @param iso Raw ISO timestamp string.
 * @returns Local formatted date-time string.
 */
function formatLocalDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

/**
 * Convert an ISO/TIMESTAMPTZ string into `YYYY-MM-DDTHH:MM` for `<input type="datetime-local">`.
 * @param iso Raw ISO timestamp string.
 * @returns Local datetime-local input value.
 */
function toLocalDateTimeInput(iso: string): string {
  return formatLocalDateTime(iso).replace(" ", "T");
}

type EventSortKey = "time_asc" | "time_desc" | "type";

/**
 * Sort schedule events by start time or event type for the inspector dropdown.
 * @param events Unordered schedule events.
 * @param sortBy Selected sort key.
 * @returns Newly sorted ScheduleEvent array.
 */
function sortScheduleEvents(events: readonly ScheduleEvent[], sortBy: EventSortKey): ScheduleEvent[] {
  return [...events].sort((a, b) => {
    if (sortBy === "time_desc") return b.start_at.localeCompare(a.start_at);
    if (sortBy === "type") return a.event_type.localeCompare(b.event_type) || a.start_at.localeCompare(b.start_at);
    return a.start_at.localeCompare(b.start_at);
  });
}

/**
 * Render the Advisor Meeting preparation ordered list, feedback editor, and Google Calendar link.
 * @param props Events list, selected event ID, and mutation callbacks.
 * @returns AdvisorMeetingPanel card JSX.
 */
export function AdvisorMeetingPanel(props: {
  readonly events: readonly ScheduleEvent[];
  readonly selectedEventId: string;
  readonly canDelete?: boolean;
  readonly onSelectEvent: (id: string) => void;
  readonly onToggleChecklist: (eventId: string, itemId: string) => void;
  readonly onSaveFeedback: (eventId: string, feedback: string) => void;
  readonly onUpdateEvent?: (eventId: string, patch: Partial<Omit<ScheduleEvent, "id">>) => void;
  readonly onDeleteEvent?: (eventId: string) => void;
}) {
  const [sortBy, setSortBy] = useState<EventSortKey>("time_asc");
  const sortedEvents = sortScheduleEvents(props.events, sortBy);
  const advisorEvents = sortedEvents.filter((e) => e.event_type === "advisor_meeting");
  const active = sortedEvents.find((e) => e.id === props.selectedEventId) ?? advisorEvents[0] ?? sortedEvents[0] ?? null;
  const [feedbackDraft, setFeedbackDraft] = useState(active?.feedback ?? "");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editType, setEditType] = useState<EventType>("advisor_meeting");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editAgenda, setEditAgenda] = useState("");
  const [editChecklistText, setEditChecklistText] = useState("");

  useEffect(() => {
    setFeedbackDraft(active?.feedback ?? "");
    setEditing(false);
  }, [active?.id, active?.feedback]);

  /** Populate inline edit form fields from the currently selected event. */
  const startEditing = () => {
    if (!active) return;
    setEditTitle(active.title);
    setEditType(active.event_type);
    setEditStart(toLocalDateTimeInput(active.start_at));
    setEditEnd(toLocalDateTimeInput(active.end_at || active.start_at));
    setEditLocation(active.location_or_meet);
    setEditAgenda(active.agenda);
    setEditChecklistText(active.checklist.map((c) => c.title).join("\n"));
    setEditing(true);
  };

  /**
   * Save edited schedule event fields via repository callback.
   * @param e Form submit event.
   */
  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !props.onUpdateEvent || !editTitle.trim()) return;
    const prevDone = new Map(active.checklist.map((c) => [c.title, c.done]));
    const checklist = editChecklistText.split("\n").map((s) => s.trim()).filter(Boolean).map((line, i) => ({
      id: active.checklist[i]?.id ?? `chk-${Date.now()}-${i}`,
      title: line,
      done: prevDone.get(line) ?? false,
    }));
    const startParsed = new Date(editStart);
    const endParsed = new Date(editEnd || editStart);
    props.onUpdateEvent(active.id, {
      title: editTitle.trim(),
      event_type: editType,
      start_at: Number.isNaN(startParsed.getTime()) ? active.start_at : startParsed.toISOString(),
      end_at: Number.isNaN(endParsed.getTime()) ? active.end_at : endParsed.toISOString(),
      location_or_meet: editLocation.trim(),
      agenda: editAgenda.trim(),
      checklist,
    });
    setEditing(false);
  };

  if (!active) {
    return (
      <div className="card">
        <EmptyState title="尚無行程事件" description="請點擊「新增行程」建立指導老師 Meeting、討論或里程碑。" />
      </div>
    );
  }

  const doneCount = active.checklist.filter((c) => c.done).length;

  return (
    <div className="card stack">
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <div className="eyebrow">行程與 Meeting 檢查面板</div>
        <CustomSelect
          ariaLabel="行程排序"
          style={{ minWidth: 120 }}
          value={sortBy}
          options={[
            { value: "time_asc", label: "時間近→遠" },
            { value: "time_desc", label: "時間遠→近" },
            { value: "type", label: "依類型排序" },
          ]}
          onChange={(v) => setSortBy(v as EventSortKey)}
        />
      </div>
      <CustomSelect
        ariaLabel="選擇行程或 Meeting"
        value={active.id}
        options={sortedEvents.map((evt) => ({
          value: evt.id,
          label: `[${resolveEventTypeLabel(evt)}] ${evt.title} (${evt.start_at.slice(0, 10)})`,
        }))}
        onChange={(nextId) => {
          props.onSelectEvent(nextId);
          const next = sortedEvents.find((x) => x.id === nextId);
          setFeedbackDraft(next?.feedback ?? "");
        }}
      />

      <div className="h2">{active.title}</div>
      <div className="small mono muted">
        {formatLocalDateTime(active.start_at)}
        {active.end_at && active.end_at !== active.start_at ? ` – ${formatLocalDateTime(active.end_at).slice(11)}` : ""}
        {" · "}{active.location_or_meet}
      </div>
      {active.agenda ? <div className="small muted">{active.agenda}</div> : null}

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <a className="btn btn-soft btn-sm" href={buildGoogleCalendarUrl(active)} target="_blank" rel="noreferrer">
          加入 Google 日曆（預填議程）
        </a>
        {props.canDelete && props.onUpdateEvent ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => (editing ? setEditing(false) : startEditing())}
          >
            {editing ? "取消編輯" : "編輯行程"}
          </button>
        ) : null}
        {props.canDelete && props.onDeleteEvent ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Icon name="trash" />
            刪除行程
          </button>
        ) : null}
      </div>

      {editing ? (
        <form className="subcard stack" style={{ gap: 8 }} onSubmit={saveEdit}>
          <div style={{ fontWeight: 600 }}>編輯行程內容（Admin）</div>
          <label className="small">標題<input className="input" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} /></label>
          <label className="small">類型
            <select className="input" value={editType} onChange={(e) => setEditType(e.target.value as EventType)}>
              <option value="advisor_meeting">指導老師 Meeting / 討論</option>
              <option value="milestone">里程碑</option>
              <option value="task_deadline">任務截止</option>
            </select>
          </label>
          <div className="grid-2">
            <label className="small">開始時間<input className="input" type="datetime-local" required value={editStart} onChange={(e) => setEditStart(e.target.value)} /></label>
            <label className="small">結束時間<input className="input" type="datetime-local" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} /></label>
          </div>
          <label className="small">地點或連結<input className="input" value={editLocation} onChange={(e) => setEditLocation(e.target.value)} /></label>
          <label className="small">議程與說明<textarea className="textarea" value={editAgenda} onChange={(e) => setEditAgenda(e.target.value)} /></label>
          <label className="small">會前準備清單（每行一項）<textarea className="textarea" value={editChecklistText} onChange={(e) => setEditChecklistText(e.target.value)} /></label>
          <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>取消</button>
            <button type="submit" className="btn btn-primary btn-sm">儲存行程修改</button>
          </div>
        </form>
      ) : null}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="確定刪除此行程事件？"
        message={`刪除「${active.title}」後將從行程表與行事曆移除，並寫入 Audit Log。`}
        confirmLabel="確認刪除"
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          props.onDeleteEvent?.(active.id);
        }}
      />

      {active.checklist.length ? (
        <div className="subcard stack" style={{ gap: 8, fontSize: 13 }}>
          <div style={{ fontWeight: 600 }}>會前準備清單 ({doneCount}/{active.checklist.length})</div>
          <ol className="checklist-ol">
            {active.checklist.map((item) => (
              <li key={item.id}>
                <label className="row" style={{ gap: 8, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => props.onToggleChecklist(active.id, item.id)}
                  />
                  <span style={{ textDecoration: item.done ? "line-through" : undefined }}>
                    {renderChecklistWithMentions(item.title)}
                  </span>
                </label>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="subcard stack" style={{ gap: 6, fontSize: 13 }}>
        <div style={{ fontWeight: 600 }}>會議紀錄與回饋</div>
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

