/**
 * @file Advisor Meeting right-hand inspector panel (with ordered checklist & @mentions) and Create Schedule modal.
 */
import { useMemo, useState } from "react";
import type { CreateEventInput } from "../../../adapters/repository.ts";
import { buildGoogleCalendarUrl } from "../../../domain/calendar.ts";
import type { EventType, MemberProfile, ScheduleEvent } from "../../../domain/types.ts";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { CustomSelect } from "../../components/CustomSelect.tsx";
import { Icon } from "../../components/Icons.tsx";
import { MentionTextarea } from "../../components/MentionTextarea.tsx";
import { EmptyState, ModalShell } from "../../components/UiStates.tsx";

const SHARED_EVENT_TYPES_KEY = "jph_shared_event_types_v1";

interface EventTypePreset {
  readonly label: string;
  readonly eventType: EventType;
}

const BUILTIN_EVENT_TYPES: readonly EventTypePreset[] = [
  { label: "指導老師 Meeting", eventType: "advisor_meeting" },
  { label: "團隊討論", eventType: "advisor_meeting" },
  { label: "施測行程", eventType: "advisor_meeting" },
  { label: "里程碑", eventType: "milestone" },
];

/**
 * Resolve display label for a ScheduleEvent, preferring shared custom label when present.
 * @param evt ScheduleEvent record.
 * @returns Human-readable type label without slash separators.
 */
function resolveEventTypeLabel(evt: ScheduleEvent): string {
  if (evt.event_type_label) return evt.event_type_label;
  if (evt.event_type === "advisor_meeting") return "指導老師 Meeting";
  if (evt.event_type === "milestone") return "里程碑";
  return "團隊討論";
}

/**
 * Collect deduplicated shared custom event type labels from localStorage and existing events.
 * @param events Existing ScheduleEvent list.
 * @returns Merged list of EventTypePreset options.
 */
function buildSharedEventTypes(events: readonly ScheduleEvent[]): EventTypePreset[] {
  const seen = new Map<string, EventTypePreset>();
  for (const item of BUILTIN_EVENT_TYPES) seen.set(item.label.toLowerCase(), item);
  if (typeof window !== "undefined") {
    try {
      const raw = JSON.parse(window.localStorage.getItem(SHARED_EVENT_TYPES_KEY) || "[]");
      if (Array.isArray(raw)) {
        for (const label of raw) {
          const clean = String(label || "").trim();
          if (clean && !seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), { label: clean, eventType: "advisor_meeting" });
        }
      }
    } catch { /* ignore malformed custom types */ }
  }
  for (const evt of events) {
    const clean = (evt.event_type_label || "").trim();
    if (clean && !seen.has(clean.toLowerCase())) seen.set(clean.toLowerCase(), { label: clean, eventType: evt.event_type });
  }
  return Array.from(seen.values());
}

/**
 * Persist a newly created custom event type label into shared storage if not already present.
 * @param label Normalized event type label.
 */
function persistSharedEventType(label: string): void {
  if (typeof window === "undefined") return;
  const clean = label.trim();
  if (!clean) return;
  try {
    const prev = JSON.parse(window.localStorage.getItem(SHARED_EVENT_TYPES_KEY) || "[]");
    const list: string[] = Array.isArray(prev) ? prev.map(String) : [];
    if (!list.some((x) => x.trim().toLowerCase() === clean.toLowerCase())) {
      window.localStorage.setItem(SHARED_EVENT_TYPES_KEY, JSON.stringify([...list, clean]));
    }
  } catch { /* ignore storage errors */ }
}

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
  readonly onDeleteEvent?: (eventId: string) => void;
}) {
  const advisorEvents = props.events.filter((e) => e.event_type === "advisor_meeting");
  const active = props.events.find((e) => e.id === props.selectedEventId) ?? advisorEvents[0] ?? props.events[0] ?? null;
  const [feedbackDraft, setFeedbackDraft] = useState(active?.feedback ?? "");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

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
      <div className="eyebrow">行程與 Meeting 檢查面板</div>
      <CustomSelect
        ariaLabel="選擇行程或 Meeting"
        value={active.id}
        options={props.events.map((evt) => ({
          value: evt.id,
          label: `[${resolveEventTypeLabel(evt)}] ${evt.title} (${evt.start_at.slice(0, 10)})`,
        }))}
        onChange={(nextId) => {
          props.onSelectEvent(nextId);
          const next = props.events.find((x) => x.id === nextId);
          setFeedbackDraft(next?.feedback ?? "");
        }}
      />

      <div className="h2">{active.title}</div>
      <div className="small mono muted">
        {active.start_at.slice(0, 16).replace("T", " ")}
        {active.end_at && active.end_at !== active.start_at ? ` – ${active.end_at.slice(11, 16)}` : ""}
        {" · "}{active.location_or_meet}
      </div>
      {active.agenda ? <div className="small muted">{active.agenda}</div> : null}

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <a className="btn btn-soft btn-sm" href={buildGoogleCalendarUrl(active)} target="_blank" rel="noreferrer">
          加入 Google 日曆（預填議程）
        </a>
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

/**
 * Render modal form for creating a schedule event with shared custom types, start/end time, and @mention checklist.
 * @param props Modal open state, existing events, members, close callback, and submit handler.
 * @returns ModalShell JSX.
 */
export function ScheduleCreateModal(props: {
  readonly open: boolean;
  readonly events: readonly ScheduleEvent[];
  readonly members: readonly MemberProfile[];
  readonly onClose: () => void;
  readonly onCreate: (input: CreateEventInput) => Promise<void>;
}) {
  const [sharedVersion, setSharedVersion] = useState(0);
  const typeOptions = useMemo(() => buildSharedEventTypes(props.events), [props.events, sharedVersion]);
  const [selectedLabel, setSelectedLabel] = useState("指導老師 Meeting");
  const [customTypeInput, setCustomTypeInput] = useState("");
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("2026-12-10");
  const [startTime, setStartTime] = useState("14:00");
  const [endTime, setEndTime] = useState("15:30");
  const [location, setLocation] = useState("黃老師研究室 / Google Meet");
  const [agenda, setAgenda] = useState("");
  const [checklistText, setChecklistText] = useState("準備系統進度截圖\n整理本週待確認問題");

  /**
   * Add or reuse a shared custom event type label across the whole team.
   */
  const addSharedType = () => {
    const clean = customTypeInput.trim().replace(/\s+/g, " ");
    if (!clean) return;
    const existing = typeOptions.find((o) => o.label.toLowerCase() === clean.toLowerCase());
    if (existing) {
      setSelectedLabel(existing.label);
    } else {
      persistSharedEventType(clean);
      setSharedVersion((v) => v + 1);
      setSelectedLabel(clean);
    }
    setCustomTypeInput("");
  };

  /**
   * Validate and submit new schedule event.
   * @param e Form event.
   */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const matched = typeOptions.find((o) => o.label.toLowerCase() === selectedLabel.toLowerCase());
    const checklist = checklistText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, idx) => ({ id: `ec-${Date.now()}-${idx}`, title: line, done: false }));
    const safeEnd = endTime >= startTime ? endTime : startTime;
    await props.onCreate({
      event_type: matched?.eventType ?? "advisor_meeting",
      event_type_label: matched?.label ?? selectedLabel,
      title: title.trim(),
      start_at: `${eventDate}T${startTime}:00+08:00`,
      end_at: `${eventDate}T${safeEnd}:00+08:00`,
      location_or_meet: location.trim(),
      agenda: agenda.trim(),
      checklist,
    });
    setTitle("");
    props.onClose();
  };

  return (
    <ModalShell open={props.open} title="新增行程" onClose={props.onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="stack" style={{ gap: 6 }}>
          <span className="small" style={{ fontWeight: 600 }}>行程類型（點選共用類型，避免重複建立標籤）</span>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {typeOptions.map((opt) => (
              <button
                key={opt.label}
                type="button"
                className={`btn btn-sm ${selectedLabel === opt.label ? "btn-primary" : "btn-ghost"}`}
                onClick={() => setSelectedLabel(opt.label)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <input
              className="input"
              value={customTypeInput}
              onChange={(e) => setCustomTypeInput(e.target.value)}
              placeholder="輸入新類型（建立後將與全組共用，例如：IRB 審查）"
              maxLength={24}
            />
            <button type="button" className="btn btn-soft btn-sm" onClick={addSharedType}>
              新增共用類型
            </button>
          </div>
        </div>

        <label className="small">
          行程名稱
          <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：第 13 週專題進度討論" />
        </label>

        <div className="grid-3" style={{ gap: 10 }}>
          <label className="small">
            日期
            <input className="input" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </label>
          <label className="small">
            開始時間
            <input className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </label>
          <label className="small">
            結束時間
            <input className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </label>
        </div>

        <label className="small">
          地點或 Meet 連結
          <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
        </label>

        <label className="small">
          討論議程
          <textarea className="textarea" value={agenda} onChange={(e) => setAgenda(e.target.value)} />
        </label>

        <div className="stack" style={{ gap: 6 }}>
          <span className="small" style={{ fontWeight: 600 }}>會前準備清單（每行一項，輸入 @ 可提及組員或自己）</span>
          <MentionTextarea
            value={checklistText}
            onChange={setChecklistText}
            placeholder="每行輸入一項準備工作，輸入 @ 可提及所有人（包含自己）…"
            members={props.members}
            rows={3}
          />
        </div>

        <button type="submit" className="btn btn-primary">建立行程</button>
      </form>
    </ModalShell>
  );
}
