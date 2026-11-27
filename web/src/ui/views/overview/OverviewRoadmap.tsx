/**
 * @file Brainie-style milestone/phase roadmap (.path + .ring) and recent Audit Log stream.
 */
import { computePhaseBar } from "../../../domain/calendar.ts";
import type { AuditLogEntry, Phase, ProjectSettings } from "../../../domain/types.ts";

/**
 * Render the Brainie-style vertical phase & milestone roadmap plus recent audit feed.
 * @param props Phases, project settings, recent audit logs, and navigation callbacks.
 * @returns Two-column roadmap and audit stream JSX.
 */
export function OverviewRoadmap(props: {
  readonly phases: readonly Phase[];
  readonly settings: ProjectSettings;
  readonly logs: readonly AuditLogEntry[];
  readonly onGoSchedule: () => void;
  readonly onGoAudit: () => void;
}) {
  const activeIdx = props.phases.findIndex((p) => p.checklist.some((c) => !c.completed));

  return (
    <div className="grid-2 wide-left section-gap">
      <div className="card">
        <div className="card-head">
          <div>
            <div className="eyebrow">六階段路線圖與細項進度</div>
            <div className="h2">專題推進路徑（{props.settings.project_start_date} → {props.settings.project_end_date}）</div>
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={props.onGoSchedule}>
            展開甘特與細項
          </button>
        </div>

        <ul className="path">
          {props.phases.map((phase, idx) => {
            const bar = computePhaseBar(phase, props.settings.project_start_date, props.settings.project_end_date);
            const dashOffset = Math.round(119 * (1 - bar.completionPct / 100));
            const isCurrent = idx === (activeIdx >= 0 ? activeIdx : 0);
            return (
              <li key={phase.id} className={isCurrent ? "current" : ""}>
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
                  </div>
                </div>
                <span className={`pill-tag ${phase.blocked ? "danger" : bar.completionPct === 100 ? "good" : isCurrent ? "warn" : ""}`}>
                  {phase.blocked ? "卡關中" : bar.completionPct === 100 ? "已完成" : isCurrent ? "目前階段" : "待推進"}
                </span>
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
          <button type="button" className="pill-tag" onClick={props.onGoAudit}>檢視全部</button>
        </div>
        <div className="stack" style={{ gap: 10, fontSize: 13 }}>
          {props.logs.slice(0, 5).map((entry) => (
            <div key={entry.id} className="subcard">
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
