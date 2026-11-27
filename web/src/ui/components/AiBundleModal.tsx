/**
 * @file AI Multi-Entity Publish Bundle modal featuring 4 templates, prompt copier, guided form wizard, and JSON preview.
 */
import { useState } from "react";
import { AI_BUNDLE_SYSTEM_PROMPT, BUNDLE_TEMPLATES, buildBundleFromWizard } from "../../domain/bundleTemplates.ts";
import { parsePublishBundle, type PublishBundlePayload } from "../../domain/publishBundle.ts";
import type { MemberProfile, Phase, TaskPriority } from "../../domain/types.ts";
import { SegmentedControl } from "./SegmentedControl.tsx";
import { ModalShell } from "./UiStates.tsx";

type ModalMode = "wizard" | "json";

/**
 * Render entity count summary pills for a validated PublishBundlePayload.
 * @param props Parsed bundle payload.
 * @returns Preview summary subcard JSX.
 */
function BundlePreviewSummary(props: { readonly bundle: PublishBundlePayload }) {
  const b = props.bundle;
  const rows = [
    ["公告", b.announcements.length], ["會議紀錄", b.meeting_notes.length], ["任務", b.tasks.length],
    ["階段更新", b.phase_updates.length], ["討論議題", b.discussions.length], ["Drive 資源", b.resources.length], ["行程", b.schedule_events.length],
  ].filter(([, count]) => Number(count) > 0);
  return (
    <div className="subcard stack" style={{ gap: 6 }}>
      <div className="small" style={{ fontWeight: 700 }}>預覽組合包：{b.bundle_title}（來源：{b.source}）</div>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {rows.map(([label, count]) => <span key={String(label)} className="pill-tag good mono">{label} × {count}</span>)}
      </div>
    </div>
  );
}

/**
 * Render template switcher chips and one-click AI Prompt copier bar.
 * @param props Active template description, copy feedback flag, and selection handlers.
 * @returns Template toolbar JSX.
 */
function AiBundleTemplateBar(props: {
  readonly copiedPrompt: boolean;
  readonly onSelectTemplate: (jsonText: string) => void;
  readonly onCopyPrompt: () => void;
}) {
  return (
    <div className="subcard stack" style={{ gap: 6 }}>
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
        <span className="eyebrow">一鍵載入常用模板或複製 AI 提示詞</span>
        <button type="button" className="btn btn-soft btn-sm" onClick={props.onCopyPrompt}>
          {props.copiedPrompt ? "已複製 AI 整理提示詞" : "複製 AI 整理提示詞"}
        </button>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {BUNDLE_TEMPLATES.map((tpl) => (
          <button key={tpl.id} type="button" className="btn btn-ghost btn-sm" title={tpl.description} onClick={() => props.onSelectTemplate(tpl.jsonText)}>
            {tpl.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Render guided form wizard converting plain-text fields into a multi-entity AI bundle.
 * @param props Wizard submission handler returning generated JSON text to preview or publish.
 * Supports optional phases, priority, and assignees fields.
 * @returns Guided wizard form JSX.
 */
function AiBundleWizardForm(props: {
  readonly busy: boolean;
  readonly phases: readonly Phase[];
  readonly members: readonly MemberProfile[];
  readonly onGenerateJson: (jsonText: string, publishNow: boolean) => void;
}) {
  const [bundleTitle, setBundleTitle] = useState("本週會議整理與分工");
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [meetTitle, setMeetTitle] = useState("");
  const [meetSummary, setMeetSummary] = useState("");
  const [taskLines, setTaskLines] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assignees, setAssignees] = useState<string[]>([]);
  const [discTitle, setDiscTitle] = useState("");
  const [resTitle, setResTitle] = useState("");
  const [resUrl, setResUrl] = useState("");
  /**
   * Build bundle JSON from current wizard state and invoke preview or immediate publish.
   * @param publishNow True to validate and publish directly, false to inspect JSON first.
   */
  const submit = (publishNow: boolean) => props.onGenerateJson(buildBundleFromWizard({ bundleTitle, announcementTitle: annTitle, announcementBody: annBody, meetingTitle: meetTitle, meetingSummary: meetSummary, taskLines, phaseId: phaseId || null, priority, assignees, discussionTitle: discTitle, resourceTitle: resTitle, resourceUrl: resUrl }), publishNow);

  return (
    <div className="stack" style={{ gap: 8 }}>
      <input className="input" placeholder="組合包主題名稱（例：第 12 週週會同步）" value={bundleTitle} onChange={(e) => setBundleTitle(e.target.value)} />
      <div className="grid-2" style={{ gap: 8 }}>
        <input className="input" placeholder="選填：公告標題" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
        <input className="input" placeholder="選填：會議紀錄標題" value={meetTitle} onChange={(e) => setMeetTitle(e.target.value)} />
      </div>
      {annTitle ? <input className="input" placeholder="公告詳細內容..." value={annBody} onChange={(e) => setAnnBody(e.target.value)} /> : null}
      {meetTitle ? <textarea className="textarea" style={{ minHeight: 56 }} placeholder="會議重點與決議摘要..." value={meetSummary} onChange={(e) => setMeetSummary(e.target.value)} /> : null}
      <textarea className="textarea" style={{ minHeight: 68 }} placeholder="批次任務（每行一項任務標題）..." value={taskLines} onChange={(e) => setTaskLines(e.target.value)} />
      <div className="grid-2" style={{ gap: 8 }}>
        <select className="select" aria-label="關聯階段" value={phaseId} onChange={(e) => setPhaseId(e.target.value)}>
          <option value="">任務關聯階段（選填）</option>
          {props.phases.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <select className="select" aria-label="任務優先級" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)}>
          <option value="high">高優先 (high)</option><option value="medium">中優先 (medium)</option><option value="low">低優先 (low)</option>
        </select>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {props.members.filter((m) => m.role !== "advisor").map((m) => (
          <button key={m.email} type="button" className={`btn btn-sm ${assignees.includes(m.email) ? "btn-primary" : "btn-ghost"}`} onClick={() => setAssignees((cur) => (cur.includes(m.email) ? cur.filter((x) => x !== m.email) : [...cur, m.email]))}>{m.nickname}</button>
        ))}
      </div>
      <div className="grid-2" style={{ gap: 8 }}>
        <input className="input" placeholder="選填：討論議題標題" value={discTitle} onChange={(e) => setDiscTitle(e.target.value)} />
        <input className="input" placeholder="選填：Drive/參考資源標題" value={resTitle} onChange={(e) => setResTitle(e.target.value)} />
      </div>
      {resTitle ? <input className="input" placeholder="資源 URL（https://...）" value={resUrl} onChange={(e) => setResUrl(e.target.value)} /> : null}
      <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => submit(false)}>轉為 JSON 預覽</button>
        <button type="button" className="btn btn-primary" disabled={props.busy} onClick={() => submit(true)}>{props.busy ? "發佈中..." : "直接批次發佈"}</button>
      </div>
    </div>
  );
}

/**
 * Render AI multi-entity batch publishing import modal.
 * @param props Open flag, close callback, and bundle submit handler.
 * Accepts phases and members lists for wizard assignment selectors.
 * @returns Modal dialog JSX.
 */
export function AiBundleModal(props: {
  readonly open: boolean;
  readonly phases: readonly Phase[];
  readonly members: readonly MemberProfile[];
  readonly onClose: () => void;
  readonly onImportBundle: (payload: PublishBundlePayload) => Promise<void>;
}) {
  const [mode, setMode] = useState<ModalMode>("json");
  const [rawJson, setRawJson] = useState(BUNDLE_TEMPLATES[0].jsonText);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [wizardErr, setWizardErr] = useState("");
  const [busy, setBusy] = useState(false);

  let parsed: PublishBundlePayload | null = null;
  let parseErr = "";
  try { parsed = rawJson.trim() ? parsePublishBundle(rawJson) : null; }
  catch (err) { parseErr = err instanceof Error ? err.message : "格式錯誤"; }

  /**
   * Persist validated bundle payload and close modal on completion.
   * @param payload Validated PublishBundlePayload.
   */
  const runPublish = async (payload: PublishBundlePayload) => {
    setBusy(true);
    try { await props.onImportBundle(payload); props.onClose(); }
    finally { setBusy(false); }
  };

  /**
   * Handle template selection and automatically switch to JSON preview mode.
   * @param jsonText Selected template JSON string.
   */
  const selectTemplate = (jsonText: string) => { setRawJson(jsonText); setWizardErr(""); setMode("json"); };

  /**
   * Handle wizard form conversion and optional immediate publish.
   * @param jsonText Generated JSON string from wizard fields.
   * @param publishNow Whether to immediately submit if valid.
   */
  const handleWizard = (jsonText: string, publishNow: boolean) => {
    setRawJson(jsonText);
    try {
      const valid = parsePublishBundle(jsonText);
      setWizardErr("");
      if (publishNow) void runPublish(valid);
      else setMode("json");
    } catch (err) { setWizardErr(err instanceof Error ? err.message : "請至少填寫一項內容"); }
  };

  return (
    <ModalShell open={props.open} title="AI 全類型批次發佈匯入台" disableDismiss={busy} onClose={props.onClose}>
      <div className="stack" style={{ gap: 10 }}>
        <AiBundleTemplateBar
          copiedPrompt={copiedPrompt}
          onSelectTemplate={selectTemplate}
          onCopyPrompt={() => { void navigator.clipboard?.writeText(AI_BUNDLE_SYSTEM_PROMPT); setCopiedPrompt(true); window.setTimeout(() => setCopiedPrompt(false), 2000); }}
        />
        <SegmentedControl value={mode} onChange={setMode} options={[{ id: "wizard", label: "表單精靈模式" }, { id: "json", label: "JSON 模板／貼上匯入" }]} />
        {mode === "wizard" ? (
          <>
            {wizardErr ? <div className="small" style={{ color: "var(--danger)" }}>{wizardErr}</div> : null}
            <AiBundleWizardForm busy={busy} phases={props.phases} members={props.members} onGenerateJson={handleWizard} />
          </>
        ) : (
          <>
            <textarea className="textarea mono" style={{ minHeight: 190, fontSize: 12 }} aria-label="AI 批次發佈 JSON 內容" value={rawJson} onChange={(e) => setRawJson(e.target.value)} />
            {parseErr ? <div className="small" style={{ color: "var(--danger)" }}>{parseErr}</div> : null}
            {parsed ? <BundlePreviewSummary bundle={parsed} /> : null}
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-primary" disabled={!parsed || busy} onClick={() => parsed && void runPublish(parsed)}>{busy ? "發佈中..." : "確認批次發佈"}</button>
            </div>
          </>
        )}
      </div>
    </ModalShell>
  );
}
