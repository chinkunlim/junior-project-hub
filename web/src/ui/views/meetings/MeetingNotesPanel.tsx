/**
 * @file Meeting Notes accordion list (matching ResourcesView layout) with structured decisions vs. action-item checklists.
 */
import { useEffect, useState } from "react";
import type { CreateMeetingInput } from "../../../adapters/repository.ts";
import { parseNumberedPoints } from "../../../domain/meetingFormatting.ts";
import { hasPermission } from "../../../domain/permissions.ts";
import type { MeetingNote, MeetingType, MemberProfile, Task } from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
import { SketchPad } from "../../components/SketchPad.tsx";
import { EmptyState, ModalShell } from "../../components/UiStates.tsx";

const TASK_STATUS_LABEL: Record<Task["status"], string> = {
  todo: "待辦",
  in_progress: "進行中",
  review: "待審核",
  done: "已完成",
};

/**
 * Parse pasted JSON or Markdown Antigravity meeting notes in the browser modal.
 * @param raw Raw JSON or Markdown string.
 * @returns CreateMeetingInput payload.
 */
function parseAntigravityPaste(raw: string): CreateMeetingInput {
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    return {
      title: String(obj.title || "Antigravity 會議紀錄"),
      meeting_type: obj.meeting_type === "advisor" ? "advisor" : "team",
      meeting_date: String(obj.meeting_date || new Date().toISOString().slice(0, 10)).slice(0, 10),
      attendees: Array.isArray(obj.attendees) ? obj.attendees.map(String) : [],
      summary: String(obj.summary || ""),
      advisor_feedback: String(obj.advisor_feedback || ""),
      related_event_id: obj.related_event_id ? String(obj.related_event_id) : null,
      action_items: Array.isArray(obj.action_items)
        ? obj.action_items.map((a: Record<string, unknown>, idx: number) => ({
          id: `mai-${Date.now()}-${idx}`,
          title: String(a.title || ""),
          assignee_email: String(a.assignee_email || ""),
          due_date: a.due_date ? String(a.due_date) : null,
        }))
        : [],
    };
  }
  const lines = trimmed.split(/\r?\n/);
  const title = lines.find((l) => l.startsWith("# "))?.slice(2).trim() || "Antigravity 會議紀錄";
  const actions = lines
    .filter((l) => /^- \[[ xX]?\]/.test(l.trim()))
    .map((l, idx) => {
      const [t = "", email = "", due = ""] = l.replace(/^- \[[ xX]?\]\s*/, "").split("|").map((s) => s.trim());
      return { id: `mai-${Date.now()}-${idx}`, title: t, assignee_email: email, due_date: due || null };
    });
  return {
    title,
    meeting_type: trimmed.includes("advisor") || trimmed.includes("指導老師") ? "advisor" : "team",
    meeting_date: new Date().toISOString().slice(0, 10),
    attendees: [],
    summary: lines.filter((l) => l.trim() && !l.startsWith("#") && !l.startsWith("- [")).join("\n"),
    action_items: actions,
  };
}

/**
 * Render prose or numbered points as an intro paragraph plus an ordered list with hanging-indent alignment.
 * @param props Raw text string and optional muted styling flag.
 * @returns Structured text block JSX.
 */
function NumberedContentBlock(props: { readonly text: string; readonly muted?: boolean }) {
  const parsed = parseNumberedPoints(props.text);
  const textClass = props.muted ? "small muted" : "small";
  return (
    <div className="stack" style={{ gap: 8 }}>
      {parsed.intro ? (
        <div className={textClass} style={{ whiteSpace: "pre-line", lineHeight: 1.65 }}>
          {parsed.intro}
        </div>
      ) : null}
      {parsed.items.length > 0 ? (
        <ol className={`meeting-numbered-list ${textClass}`}>
          {parsed.items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

/**
 * Render the modal for creating or importing Antigravity meeting notes.
 * @param props Open state, close callback, and createMeeting callback.
 * @returns ModalShell JSX.
 */
function MeetingCreateModal(props: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: CreateMeetingInput) => Promise<void>;
}) {
  const [mode, setMode] = useState<"form" | "import">("form");
  const [title, setTitle] = useState("");
  const [meetingType, setMeetingType] = useState<MeetingType>("team");
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState("");
  const [actionLine, setActionLine] = useState("");
  const [pasteText, setPasteText] = useState("");

  /**
   * Submit manual meeting form or pasted Antigravity JSON/Markdown payload.
   * @param e Form event.
   */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "import") {
      await props.onCreate(parseAntigravityPaste(pasteText));
      setPasteText("");
      props.onClose();
      return;
    }
    if (!title.trim()) return;
    const actionItems = actionLine
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l, idx) => ({ id: `mai-${Date.now()}-${idx}`, title: l, assignee_email: "", due_date: null }));
    await props.onCreate({
      title: title.trim(),
      meeting_type: meetingType,
      meeting_date: meetingDate,
      attendees: [],
      summary: summary.trim(),
      action_items: actionItems,
    });
    setTitle("");
    setSummary("");
    setActionLine("");
    props.onClose();
  };

  return (
    <ModalShell open={props.open} title="新增 / 匯入 Antigravity 會議紀錄" onClose={props.onClose}>
      <div className="row">
        <button type="button" className={`btn btn-sm ${mode === "form" ? "btn-primary" : "btn-ghost"}`} onClick={() => setMode("form")}>
          表單建立
        </button>
        <button type="button" className={`btn btn-sm ${mode === "import" ? "btn-primary" : "btn-ghost"}`} onClick={() => setMode("import")}>
          匯入 Antigravity JSON / Markdown
        </button>
      </div>
      <form className="stack" onSubmit={submit}>
        {mode === "import" ? (
          <label className="small">
            貼上 Antigravity 產出的會議紀錄 JSON 或 Markdown
            <textarea
              className="textarea mono"
              style={{ minHeight: 160 }}
              required
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'{"title":"老師 Meeting","meeting_type":"advisor","summary":"...","action_items":[{"title":"完成修訂"}]}'}
            />
          </label>
        ) : (
          <>
            <label className="small">
              會議標題
              <input className="input" required value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="grid-2" style={{ gap: 10 }}>
              <label className="small">
                會議類型
                <select className="select" value={meetingType} onChange={(e) => setMeetingType(e.target.value as MeetingType)}>
                  <option value="team">組內討論 (team)</option>
                  <option value="advisor">指導老師 Meeting (advisor)</option>
                </select>
              </label>
              <label className="small">
                會議日期
                <input className="input" type="date" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} />
              </label>
            </div>
            <label className="small">
              已敲定決議與重點摘要（支援 1. 2. 3. 條列）
              <textarea className="textarea" value={summary} onChange={(e) => setSummary(e.target.value)} />
            </label>
            <label className="small">
              待繼續處理 Action Items（每行一項，可一鍵轉為 To-do）
              <textarea className="textarea" value={actionLine} onChange={(e) => setActionLine(e.target.value)} />
            </label>
          </>
        )}
        <button type="submit" className="btn btn-primary">儲存會議紀錄</button>
      </form>
    </ModalShell>
  );
}

/**
 * Render the expanded drawer directly beneath a meeting row, separating decided consensus from pending action items.
 * @param props Note detail, tasks, active members, user, sketch preview, and action callbacks.
 * @returns Expanded meeting drawer JSX.
 */
function MeetingExpandedDrawer(props: {
  readonly note: MeetingNote;
  readonly tasks: readonly Task[];
  readonly members: readonly MemberProfile[];
  readonly user: MemberProfile;
  readonly sketchPreview: string | null;
  readonly onOpenSketch: () => void;
  readonly onClearSketch: () => void;
  readonly onConvertAction: (meetingId: string, actionItemId: string) => Promise<void>;
  readonly onAcknowledge: (id: string) => Promise<void>;
}) {
  const { note } = props;
  const ackList = note.acknowledged_by ?? [];
  const activeCount = props.members.filter((m) => m.is_active).length;
  const isAcked = ackList.includes(props.user.email);
  const pendingCount = note.action_items.filter((item) => {
    if (!item.converted_task_id) return true;
    const linked = props.tasks.find((t) => t.id === item.converted_task_id);
    return Boolean(linked && linked.status !== "done");
  }).length;

  return (
    <div className="resource-preview-drawer stack" style={{ gap: 16 }}>
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <div className="small muted">
          出席：{note.attendees.join("、") || "全員"} · 日期：{note.meeting_date}
        </div>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-soft btn-sm" onClick={props.onOpenSketch}>
            Apple Pencil 白板筆記
          </button>
          <button
            type="button"
            disabled={isAcked}
            className={`btn btn-sm ${isAcked ? "btn-ghost" : "btn-soft"}`}
            onClick={() => void props.onAcknowledge(note.id)}
          >
            <Icon name="check" />
            {isAcked ? "已詳閱" : "我已詳閱確認"} ({ackList.length}/{activeCount})
          </button>
        </div>
      </div>

      {props.sketchPreview ? (
        <div className="subcard stack" style={{ gap: 6 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="eyebrow">本次會議手寫白板（可右鍵或下載儲存）</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={props.onClearSketch}>收合</button>
          </div>
          <img src={props.sketchPreview} alt="會議手寫白板" style={{ maxWidth: "100%", borderRadius: 8, border: "1px solid var(--line)" }} />
        </div>
      ) : null}

      <div className="subcard stack" style={{ gap: 10, borderLeft: "3px solid var(--good, #2e7d32)" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="eyebrow">已敲定共識與會議重點</div>
          <span className="pill-tag good">已敲定</span>
        </div>
        {note.summary ? (
          <NumberedContentBlock text={note.summary} />
        ) : (
          <div className="small muted">尚無會議摘要內容。</div>
        )}
        {note.advisor_feedback ? (
          <div className="subcard stack" style={{ gap: 6, background: "var(--surface)" }}>
            <div className="eyebrow">指導老師回饋</div>
            <NumberedContentBlock text={note.advisor_feedback} />
          </div>
        ) : null}
      </div>

      <div className="subcard stack" style={{ gap: 8, borderLeft: pendingCount > 0 ? "3px solid var(--warn, #d97706)" : "3px solid var(--good, #2e7d32)" }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="eyebrow">待繼續處理（Action Items Checklist）</div>
          <span className={`pill-tag ${pendingCount > 0 ? "warn" : "good"}`}>
            {note.action_items.length === 0
              ? "無待辦"
              : pendingCount > 0
                ? `待處理 ${pendingCount} 項`
                : "已全部完成"}
          </span>
        </div>
        {note.action_items.length === 0 ? (
          <div className="small muted">
            本次會議尚無待繼續處理的 Action Items（可於新增紀錄時填入，或至「獨立討論區」追蹤待確認項目）。
          </div>
        ) : (
          note.action_items.map((item, idx) => {
            const linked = item.converted_task_id ? props.tasks.find((t) => t.id === item.converted_task_id) : undefined;
            const isDone = linked?.status === "done";
            return (
              <div key={item.id} className="flat-row row" style={{ justifyContent: "space-between", fontSize: 13, gap: 10 }}>
                <div className="checklist-label" style={{ flex: "1 1 240px", cursor: "default" }}>
                  <span className="mono muted" style={{ flex: "0 0 auto", minWidth: 26 }}>
                    {isDone ? "☑" : "☐"} {String(idx + 1).padStart(2, "0")}.
                  </span>
                  <span>
                    <div style={{ fontWeight: 600, textDecoration: isDone ? "line-through" : undefined }}>{item.title}</div>
                    <div className="mono small muted">{item.assignee_email || "未指定"} · {item.due_date || "無期限"}</div>
                  </span>
                </div>
                {item.converted_task_id ? (
                  <span className={`pill-tag ${isDone ? "good" : linked ? "warn" : ""}`}>
                    {linked ? `已連動：${TASK_STATUS_LABEL[linked.status]}` : "關聯任務已封存"}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => props.onConvertAction(note.id, item.id)}
                  >
                    轉為 To-do
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/**
 * Render Meeting Notes list with inline below-row expansion matching ResourcesView.
 * @param props Meeting notes, tasks, members, active user, and mutation callbacks.
 * @returns Meeting notes accordion panel JSX.
 */
export function MeetingNotesPanel(props: {
  readonly notes: readonly MeetingNote[];
  readonly tasks: readonly Task[];
  readonly members: readonly MemberProfile[];
  readonly user: MemberProfile;
  readonly focusId?: string;
  readonly onCreateNote: (input: CreateMeetingInput) => Promise<void>;
  readonly onConvertAction: (meetingId: string, actionItemId: string) => Promise<void>;
  readonly onAcknowledge: (id: string) => Promise<void>;
}) {
  const [expandedId, setExpandedId] = useState<string>(props.focusId || props.notes[0]?.id || "");
  useEffect(() => {
    if (props.focusId && props.notes.some((n) => n.id === props.focusId)) {
      setExpandedId(props.focusId);
    }
  }, [props.focusId, props.notes]);

  const [modalOpen, setModalOpen] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [sketchPreview, setSketchPreview] = useState<string | null>(null);

  return (
    <>
      <div className="card continue" style={{ marginBottom: "var(--gap)" }}>
        <div className="meeting-badge-disc"><Icon name="meetings" large /></div>
        <div>
          <div className="eyebrow">組內討論 & 指導老師 MEETING</div>
          <div style={{ fontWeight: 700 }}>會議紀錄清單（點選任一會議於下方展開已敲定決議與待辦 Checklist）</div>
        </div>
        {hasPermission(props.user, "meetings.manage") ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
            <Icon name="plus" />
            新增 / 匯入紀錄
          </button>
        ) : null}
      </div>

      {props.notes.length === 0 ? (
        <div className="card"><EmptyState title="尚無會議紀錄" description="點選右上方新增或匯入 Antigravity 會議紀錄。" /></div>
      ) : (
        <div className="card stack" style={{ gap: 0 }}>
          {props.notes.map((note, idx) => {
            const isExpanded = expandedId === note.id;
            const typeCode = note.meeting_type === "advisor" ? "ADVISOR" : "TEAM";
            const pendingCount = note.action_items.filter((a) => !a.converted_task_id).length;
            return (
              <div key={note.id}>
                <div
                  className={`typo-index-row resource-index-row${isExpanded ? " is-selected" : ""}`}
                  onClick={() => setExpandedId((cur) => (cur === note.id ? "" : note.id))}
                >
                  <div className="mono small muted">{String(idx + 1).padStart(2, "0")} / {typeCode}</div>
                  <div>
                    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                      <span className={`pill-tag ${note.meeting_type === "advisor" ? "good" : ""}`}>
                        {note.meeting_type === "advisor" ? "指導老師 Meeting" : "組內討論"}
                      </span>
                      <span style={{ fontWeight: 700 }}>{note.title}</span>
                      {pendingCount > 0 ? (
                        <span className="pill-tag warn">待處理 {pendingCount} 項</span>
                      ) : null}
                    </div>
                    <div className="small muted" style={{ marginTop: 2 }}>
                      {note.meeting_date} · {note.attendees.join("、") || "全員"}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="typo-index-arrow" style={{ color: "var(--muted)" }}>{isExpanded ? "▾" : "›"}</span>
                  </div>
                </div>

                {isExpanded ? (
                  <MeetingExpandedDrawer
                    note={note}
                    tasks={props.tasks}
                    members={props.members}
                    user={props.user}
                    sketchPreview={sketchPreview}
                    onOpenSketch={() => setSketchOpen(true)}
                    onClearSketch={() => setSketchPreview(null)}
                    onConvertAction={props.onConvertAction}
                    onAcknowledge={props.onAcknowledge}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <MeetingCreateModal open={modalOpen} onClose={() => setModalOpen(false)} onCreate={props.onCreateNote} />
      <ModalShell open={sketchOpen} title="會議手寫白板（Apple Pencil）" onClose={() => setSketchOpen(false)}>
        <SketchPad
          saveLabel="暫存至會議面板檢視"
          onSaveImage={(dataUrl) => {
            setSketchPreview(dataUrl);
            setSketchOpen(false);
          }}
        />
      </ModalShell>
    </>
  );
}
