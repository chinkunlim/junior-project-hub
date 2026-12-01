/**
 * @file Schedule & Gantt view supporting Weekly, Monthly, Project Span Gantt, and Google Calendar views.
 */
import { useState } from "react";
import type { CreateEventInput } from "../../../adapters/repository.ts";
import { generateIcsContent } from "../../../domain/calendar.ts";
import { hasPermission } from "../../../domain/permissions.ts";
import type { PresenceMember } from "../../../domain/presence.ts";
import type { HubDataset, MemberProfile, ScheduleEvent } from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
import { ResizableSplit } from "../../components/ResizableSplit.tsx";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";
import { AdvisorMeetingPanel } from "./AdvisorMeetingPanel.tsx";
import { ScheduleCreateModal } from "./ScheduleCreateModal.tsx";
import { ScheduleGcalPanel, ScheduleMonthlyPanel, ScheduleWeeklyPanel } from "./ScheduleCalendarPanels.tsx";
import { ScheduleGanttPanel } from "./ScheduleGantt.tsx";

type ScheduleTab = "project" | "weekly" | "monthly" | "gcal";

/**
 * Trigger browser file download for generated .ics calendar text.
 * @param filename Target download file name.
 * @param content File text payload.
 */
function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Render the Schedule, Gantt Phase Checklist, and Advisor Meeting module.
 * @param props Dataset, active user, and schedule/phase mutation callbacks.
 * @returns Schedule section JSX.
 */
export function ScheduleView(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onFocusEditingTarget: (id: string | null, title: string | null) => void;
  readonly focusTargetId?: string;
  readonly onTogglePhaseChecklist: (phaseId: string, itemId: string) => void;
  readonly onAddPhaseChecklist: (phaseId: string, title: string) => void;
  readonly onUpdatePhaseChecklist: (phaseId: string, itemId: string, title: string) => void;
  readonly onDeletePhaseChecklist: (phaseId: string, itemId: string) => void;
  readonly onReorderPhaseChecklist: (phaseId: string, orderedItemIds: readonly string[]) => void;
  readonly onTogglePhaseBlocked: (phaseId: string, blocked: boolean, reason: string) => void;
  readonly onTogglePhaseEarlyStart: (phaseId: string, started: boolean) => void;
  readonly onUpdatePhaseDates: (phaseId: string, startDate: string, endDate: string) => void;
  readonly onUpdatePhaseDetails: (phaseId: string, title: string, deliverables: readonly string[]) => void;
  readonly onReorderPhases: (orderedPhaseIds: readonly string[]) => void;
  readonly onOpenTask: (taskId: string) => void;
  readonly onCreateDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<void>;
  readonly onAddDiscussionReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleDiscussionStatus: (discussionId: string) => Promise<void>;
  readonly onCreateEvent: (input: CreateEventInput) => Promise<void>;
  readonly onUpdateEvent: (eventId: string, patch: Partial<Omit<ScheduleEvent, "id">>) => void;
  readonly onDeleteEvent: (eventId: string) => void;
  readonly onToggleEventChecklist: (eventId: string, itemId: string) => void;
  readonly onSaveFeedback: (eventId: string, feedback: string) => void;
}) {
  const [tab, setTab] = useState<ScheduleTab>("project");
  const [selectedEventId, setSelectedEventId] = useState(
    props.dataset.schedule_events.find((e) => e.event_type === "advisor_meeting")?.id ?? "",
  );
  const [modalOpen, setModalOpen] = useState(false);
  const todayDate = new Date().toISOString().slice(0, 10);
  const canStartEarly = hasPermission(props.user, "tasks.edit_own") || hasPermission(props.user, "schedule.manage");
  const canManageDates = hasPermission(props.user, "schedule.manage");
  const canResolveDiscussion = hasPermission(props.user, "meetings.manage") || hasPermission(props.user, "tasks.edit_own");

  return (
    <section className="view-enter">
      <div className="row" style={{ marginBottom: "var(--s4)", justifyContent: "space-between" }}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { id: "project", label: "專案全期甘特（開始→結束）" },
            { id: "weekly", label: "週檢視 Weekly" },
            { id: "monthly", label: "月檢視 Monthly" },
            { id: "gcal", label: "Google Calendar" },
          ]}
        />
        <div className="row">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => downloadTextFile("junior-project-hub.ics", generateIcsContent(props.dataset.schedule_events, props.dataset.project_settings.title))}
          >
            <Icon name="download" />
            匯出 .ics
          </button>
          {hasPermission(props.user, "schedule.manage") ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
              <Icon name="plus" />
              新增行程
            </button>
          ) : null}
        </div>
      </div>

      <ResizableSplit
        restoreLabel="展開老師 Meeting 面板"
        main={
          <div className="card">
            {tab === "project" ? (
              <ScheduleGanttPanel
                phases={props.dataset.phases}
                tasks={props.dataset.tasks}
                discussions={props.dataset.discussions}
                settings={props.dataset.project_settings}
                todayDate={todayDate}
                userEmail={props.user.email}
                onlinePeers={props.onlinePeers}
                onFocusEditingTarget={props.onFocusEditingTarget}
                focusPhaseId={props.focusTargetId}
                canStartEarly={canStartEarly}
                canManageDates={canManageDates}
                canResolveDiscussion={canResolveDiscussion}
                onToggleChecklist={props.onTogglePhaseChecklist}
                onAddChecklist={props.onAddPhaseChecklist}
                onUpdateChecklist={props.onUpdatePhaseChecklist}
                onDeleteChecklist={props.onDeletePhaseChecklist}
                onToggleBlocked={props.onTogglePhaseBlocked}
                onToggleEarlyStart={props.onTogglePhaseEarlyStart}
                onUpdateDates={props.onUpdatePhaseDates}
                onUpdatePhaseDetails={props.onUpdatePhaseDetails}
                onReorderPhases={props.onReorderPhases}
                onReorderChecklist={props.onReorderPhaseChecklist}
                onOpenTask={props.onOpenTask}
                onCreateDiscussion={props.onCreateDiscussion}
                onAddDiscussionReply={props.onAddDiscussionReply}
                onToggleDiscussionStatus={props.onToggleDiscussionStatus}
              />
            ) : null}
            {tab === "weekly" ? (
              <ScheduleWeeklyPanel events={props.dataset.schedule_events} tasks={props.dataset.tasks} todayDate={todayDate} />
            ) : null}
            {tab === "monthly" ? (
              <ScheduleMonthlyPanel events={props.dataset.schedule_events} tasks={props.dataset.tasks} todayDate={todayDate} />
            ) : null}
            {tab === "gcal" ? <ScheduleGcalPanel settings={props.dataset.project_settings} /> : null}
          </div>
        }
        side={
          <AdvisorMeetingPanel
            events={props.dataset.schedule_events}
            selectedEventId={selectedEventId}
            canDelete={canManageDates}
            onSelectEvent={setSelectedEventId}
            onToggleChecklist={props.onToggleEventChecklist}
            onSaveFeedback={props.onSaveFeedback}
            onUpdateEvent={props.onUpdateEvent}
            onDeleteEvent={props.onDeleteEvent}
          />
        }
      />

      <ScheduleCreateModal
        open={modalOpen}
        events={props.dataset.schedule_events}
        members={props.dataset.member_profiles}
        onClose={() => setModalOpen(false)}
        onCreate={props.onCreateEvent}
      />
    </section>
  );
}
