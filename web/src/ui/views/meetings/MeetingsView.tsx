/**
 * @file Meetings, Discussions, and Announcements combined view with segmented tab switching.
 */
import { useEffect, useState } from "react";
import type { CreateAnnouncementInput, CreateMeetingInput } from "../../../adapters/repository.ts";
import type { PresenceMember } from "../../../domain/presence.ts";
import type { HubDataset, MemberProfile } from "../../../domain/types.ts";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";
import { AnnouncementsPanel } from "./AnnouncementsPanel.tsx";
import { DiscussionsPanel } from "./DiscussionsPanel.tsx";
import { MeetingNotesPanel } from "./MeetingNotesPanel.tsx";

type MeetingsTab = "notes" | "discussions" | "announcements";

/**
 * Render the Meetings, Independent Discussions, and Announcements workspace view.
 * @param props Dataset, active user, and repository mutation callbacks.
 * @returns Meetings section JSX.
 */
export function MeetingsView(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onFocusEditingTarget: (id: string | null, title: string | null) => void;
  readonly focusTargetId?: string;
  readonly focusSubTab?: string;
  readonly onCreateMeeting: (input: CreateMeetingInput) => Promise<void>;
  readonly onConvertAction: (meetingId: string, actionItemId: string) => Promise<void>;
  readonly onCreateDiscussion: (title: string, items: readonly string[], phaseId?: string | null) => Promise<void>;
  readonly onAddReply: (discussionId: string, body: string) => Promise<void>;
  readonly onToggleDiscussionStatus: (discussionId: string) => Promise<void>;
  readonly onConvertDiscussionToTask: (discussionId: string, itemText: string) => Promise<void>;
  readonly onCreateAnnouncement: (input: CreateAnnouncementInput) => Promise<void>;
  readonly onTogglePinAnnouncement: (id: string) => Promise<void>;
  readonly onDeleteAnnouncement: (id: string) => Promise<void>;
  readonly onAcknowledge: (entity: "announcements" | "meeting_notes", id: string) => Promise<void>;
  readonly onOpenAiBundle: () => void;
  readonly onOpenTask?: (taskId: string) => void;
}) {
  const [tab, setTab] = useState<MeetingsTab>((props.focusSubTab as MeetingsTab) || "notes");
  useEffect(() => {
    if (props.focusSubTab === "notes" || props.focusSubTab === "discussions" || props.focusSubTab === "announcements") {
      setTab(props.focusSubTab);
    }
  }, [props.focusSubTab]);

  return (
    <section className="view-enter">
      <div className="row" style={{ marginBottom: "var(--s4)", justifyContent: "space-between" }}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { id: "notes", label: "會議紀錄" },
            { id: "discussions", label: "獨立討論區（含 8 項待確認）" },
            { id: "announcements", label: "專案公告中心" },
          ]}
        />
        <button type="button" className="btn btn-soft btn-sm" onClick={props.onOpenAiBundle}>
          AI 批次發佈匯入
        </button>
      </div>

      {tab === "notes" ? (
        <MeetingNotesPanel
          notes={props.dataset.meeting_notes}
          tasks={props.dataset.tasks}
          members={props.dataset.member_profiles}
          user={props.user}
          focusId={props.focusTargetId}
          onCreateNote={props.onCreateMeeting}
          onConvertAction={props.onConvertAction}
          onAcknowledge={(id) => props.onAcknowledge("meeting_notes", id)}
          onOpenTask={props.onOpenTask}
        />
      ) : null}
      {tab === "discussions" ? (
        <DiscussionsPanel
          discussions={props.dataset.discussions}
          phases={props.dataset.phases}
          tasks={props.dataset.tasks}
          members={props.dataset.member_profiles}
          user={props.user}
          onlinePeers={props.onlinePeers}
          onFocusEditingTarget={props.onFocusEditingTarget}
          focusId={props.focusTargetId}
          onCreateDiscussion={props.onCreateDiscussion}
          onAddReply={props.onAddReply}
          onToggleStatus={props.onToggleDiscussionStatus}
          onConvertToTask={props.onConvertDiscussionToTask}
          onOpenTask={props.onOpenTask}
        />
      ) : null}
      {tab === "announcements" ? (
        <AnnouncementsPanel
          announcements={props.dataset.announcements}
          members={props.dataset.member_profiles}
          user={props.user}
          onCreate={props.onCreateAnnouncement}
          onTogglePin={props.onTogglePinAnnouncement}
          onDelete={props.onDeleteAnnouncement}
          onAcknowledge={(id) => props.onAcknowledge("announcements", id)}
        />
      ) : null}
    </section>
  );
}
