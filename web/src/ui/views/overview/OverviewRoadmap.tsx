/**
 * @file Brainie-style milestone/phase roadmap (.path + .ring) and recent Audit Log stream.
 */
import { computePhaseBar } from "../../../domain/calendar.ts";
import { summarizePhaseDiscussions } from "../../../domain/phaseDiscussions.ts";
import { resolvePhaseExecutionState } from "../../../domain/phaseState.ts";
import type { AuditLogEntry, Discussion, Phase, ProjectSettings } from "../../../domain/types.ts";
import { MonsterMoodMark } from "../../components/Icons.tsx";

/**
 * Render the Brainie-style vertical phase & milestone roadmap plus recent audit feed.
 * @param props Phases, project settings, recent audit logs, and navigation callbacks.
 * @param props.todayDate Reference date in YYYY-MM-DD format for resolving active and early-started phases.
 * @returns Two-column roadmap and audit stream JSX.
 */
export function OverviewRoadmap(props: {
  readonly phases: readonly Phase[];
  readonly discussions: readonly Discussion[];
  readonly settings: ProjectSettings;
  readonly todayDate: string;
  readonly logs: readonly AuditLogEntry[];
  readonly onGoSchedule: () => void;
  readonly onGoAudit: () => void;
}) {

  return (
    <div className="grid-2 wide-left section-gap lab-split-4-8">
      <div className="card">
        <div className="card-head lab-sticky-head">
          <div>
            <div className="eyebrow">六階段路線圖與細項進度</div>
            <div className="h2">專題推進路徑（{props.settings.project_start_date} → {props.settings.project_end_date}）</div>
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={props.onGoSchedule}>
            展開甘特與細項
          </button>
        </div>

        <ul className="path">
          {props.phases.map((phase) => {
            const bar = computePhaseBar(phase, props.settings.project_start_date, props.settings.project_end_date);
            const state = resolvePhaseExecutionState(phase, props.todayDate);
            const disc = summarizePhaseDiscussions(phase.id, props.discussions);
            const dashOffset = Math.round(119 * (1 - bar.completionPct / 100));
            return (
              <li key={phase.id} className={state.isActive ? "current" : ""}>
                <div className="ring">
                  <svg viewBox="0 0 44 44" aria-hidden="true">
                    <circle className="bg" cx="22" cy="22" r="19" />
                    <circle className="fg" cx="22" cy="22" r="19" strokeDasharray="119" strokeDashoffset={dashOffset} />
                  </svg>
                  <b className="num">{bar.completionPct}%</b>
                </div>
                <div>
                  <div className="path-title">{phase.title}</div>
                  <div className="path-meta">
                    {phase.start_date} ~ {phase.end_date} · 細項 {bar.doneCount}/{bar.totalCount}
                    {disc.threads.length ? ` · 討論 ${disc.totalReplies} 則` : ""}
                    {state.code === "early_started" && phase.started_by ? ` · ${phase.started_by} 提前啟動` : ""}
                  </div>
                </div>
                <div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <span className="meta-text">{disc.label}</span>
                  <span className={`pill-tag ${state.pillTone}`}>
                    <MonsterMoodMark mood={bar.completionPct === 100 ? "done" : state.code === "in_progress" || state.code === "early_started" ? "working" : "idle"} size={13} />
                    {state.label}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <div className="eyebrow">防竄改即時追蹤</div>
            <div className="h2">最近組員操作紀錄</div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={props.onGoAudit}>檢視全部</button>
        </div>
        <div className="stack" style={{ gap: 2, fontSize: 13 }}>
          {props.logs.slice(0, 5).map((entry) => (
            <div key={entry.id} className="flat-row">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>{entry.actor_name}</strong>
                <span className="mono muted" style={{ fontSize: 12 }}>
                  {entry.created_at.slice(5, 16).replace("T", " ")}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>{entry.summary}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
