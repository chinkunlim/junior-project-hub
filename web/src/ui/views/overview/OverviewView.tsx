/**
 * @file Overview Dashboard view: Advisor Meeting banner, 3-col rhythm, Recharts, and Brainie roadmap.
 */
import { lazy, Suspense, useState } from "react";
import { buildGoogleCalendarUrl } from "../../../domain/calendar.ts";
import type { HubDataset, MemberProfile } from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
import type { ViewId } from "../../components/DockNav.tsx";
import { AdvisorReviewCard } from "./AdvisorReviewCard.tsx";
import { MyFocusCard } from "./MyFocusCard.tsx";
import { OnboardingCard } from "./OnboardingCard.tsx";
import { OverviewHeatmapCard, OverviewMasteryCard } from "./OverviewHeatmap.tsx";
import { OverviewRoadmap } from "./OverviewRoadmap.tsx";
import { TeamResponsibilityCard } from "./TeamResponsibilityCard.tsx";

// Refs: ISSUE-005 — Recharts (~450 KB) only downloads when the user expands the stats section.
const OverviewCharts = lazy(() => import("./OverviewCharts.tsx").then((m) => ({ default: m.OverviewCharts })));

/**
 * Render the Dashboard & Analytics view (the sole 3-column rhythm view in the app).
 * @param props Complete dataset and navigation/export callbacks.
 * @returns Overview section JSX.
 */
export function OverviewView(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
  readonly readNotificationIds: readonly string[];
  readonly onboardingDismissed?: boolean;
  readonly onNavigate: (view: ViewId) => void;
  readonly onOpenTask: (taskId: string) => void;
  readonly onOpenNotifications: () => void;
  readonly onOpenSearch: () => void;
  readonly onOpenBundle: () => void;
  readonly onDismissOnboarding: () => void;
  readonly onFilterOverdueTasks: () => void;
  readonly onExportWeekly: () => void;
  readonly onSubmitAdvisorReview: (entity: "phases" | "meeting_notes", id: string, status: "approved" | "changes_requested", note: string) => Promise<void>;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const todayDate = new Date().toISOString().slice(0, 10);
  const nextAdvisor = props.dataset.schedule_events.find((e) => e.event_type === "advisor_meeting" && e.status === "upcoming");
  const nextMilestone = props.dataset.schedule_events.find((e) => e.event_type === "milestone" && e.status === "upcoming");
  const pinnedAnn = props.dataset.announcements.find((a) => a.is_pinned) ?? props.dataset.announcements[0];
  const advDone = nextAdvisor ? nextAdvisor.checklist.filter((c) => c.done).length : 0;
  const advTotal = nextAdvisor ? nextAdvisor.checklist.length : 0;

  return (
    <section className="view-enter">
      <div className="band-oat stack" style={{ gap: "var(--gap)" }}>
        <MyFocusCard
          dataset={props.dataset} user={props.user} readNotificationIds={props.readNotificationIds} todayDate={todayDate}
          onOpenTask={props.onOpenTask} onOpenTasks={() => props.onNavigate("tasks")} onOpenNotifications={props.onOpenNotifications}
        />
        {/* My Focus comes first (most important on a phone); the dismissible onboarding follows it. */}
        {!props.onboardingDismissed ? (
          <OnboardingCard onNavigate={props.onNavigate} onOpenSearch={props.onOpenSearch} onOpenBundle={props.onOpenBundle} onDismiss={props.onDismissOnboarding} />
        ) : null}
        {nextAdvisor ? (
          <div className="card continue" style={{ marginBottom: 0 }}>
            <div className="meeting-badge-disc"><Icon name="schedule" large /></div>
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">下一次指導老師 Meeting · {nextAdvisor.start_at.slice(0, 16).replace("T", " ")} · {nextAdvisor.location_or_meet}</div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{nextAdvisor.title}（會前準備清單已完成 {advDone}/{advTotal}）</div>
            </div>
            <div className="row">
              <button type="button" className="btn btn-soft" onClick={() => props.onNavigate("schedule")}>查看準備清單</button>
              <a className="btn btn-primary" href={buildGoogleCalendarUrl(nextAdvisor)} target="_blank" rel="noreferrer">加入 Google 日曆</a>
            </div>
          </div>
        ) : null}

        <div className="grid-3">
          <OverviewHeatmapCard logs={props.dataset.audit_logs} todayDate={todayDate} />
          <OverviewMasteryCard tasks={props.dataset.tasks} todayDate={todayDate} onFilterOverdue={props.onFilterOverdueTasks} />
          <div className="card stack">
            <div className="card-head" style={{ marginBottom: 4 }}>
              <div><div className="eyebrow">置頂通知與下一個里程碑</div><div className="h2">本週焦點</div></div>
              <button type="button" className="pill-tag" onClick={() => props.onNavigate("meetings")}>全部公告</button>
            </div>
            {pinnedAnn ? <div className="subcard" style={{ fontSize: 13 }}><div style={{ fontWeight: 600, marginBottom: 4 }}>{pinnedAnn.title}</div><div className="muted" style={{ fontSize: 12.5 }}>{pinnedAnn.body}</div></div> : null}
            {nextMilestone ? <div className="subcard stack" style={{ gap: 4, fontSize: 12.5 }}><div className="eyebrow">下一個專題里程碑</div><strong>{nextMilestone.title}</strong><span className="mono muted">{nextMilestone.start_at.slice(0, 10)} · {nextMilestone.location_or_meet}</span></div> : null}
            <button type="button" className="btn btn-soft btn-sm" onClick={props.onExportWeekly}><Icon name="download" />一鍵匯出本週進度報告 (Markdown)</button>
          </div>
        </div>

        <TeamResponsibilityCard members={props.dataset.member_profiles} />
      </div>

      <div className="band-paper">
        <div className="row section-gap" style={{ justifyContent: "space-between" }}>
        <span className="small muted">圖表統計與六階段路線圖已預設收合以聚焦今日代辦</span>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => setShowDetails((prev) => !prev)}>
          {showDetails ? "收合統計圖表與階段路線圖" : "展開統計圖表與六階段路線圖"}
        </button>
      </div>
      {showDetails ? (
        <>
          <Suspense fallback={<div className="subcard small muted" style={{ padding: 16 }}>載入統計圖表中...</div>}>
            <OverviewCharts tasks={props.dataset.tasks} members={props.dataset.member_profiles} logs={props.dataset.audit_logs} todayDate={todayDate} />
          </Suspense>
          <OverviewRoadmap phases={props.dataset.phases} discussions={props.dataset.discussions} settings={props.dataset.project_settings} todayDate={todayDate} logs={props.dataset.audit_logs} onGoSchedule={() => props.onNavigate("schedule")} onGoAudit={() => props.onNavigate("audit")} />
        </>
      ) : null}
      <AdvisorReviewCard dataset={props.dataset} user={props.user} onSubmitReview={props.onSubmitAdvisorReview} />
      </div>
    </section>
  );
}
