/**
 * @file Modal for creating schedule events with shared custom event-type presets.
 */
import { useMemo, useState } from "react";
import type { CreateEventInput } from "../../../adapters/repository.ts";
import type { MemberProfile, ScheduleEvent } from "../../../domain/types.ts";
import { MentionTextarea } from "../../components/MentionTextarea.tsx";
import { ModalShell } from "../../components/UiStates.tsx";
import { buildSharedEventTypes, persistSharedEventType } from "./scheduleEventTypes.ts";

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
  const [location, setLocation] = useState("指導老師研究室 / Google Meet");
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
