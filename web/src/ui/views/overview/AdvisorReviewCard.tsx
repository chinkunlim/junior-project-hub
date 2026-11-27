/**
 * @file Advisor Review Inbox card for `advisor` and `admin` roles to approve or request changes on phases and meetings.
 */
import { useState } from "react";
import type { HubDataset, MemberProfile } from "../../../domain/types.ts";

/**
 * Render one reviewable phase or meeting row with approve / request-changes buttons.
 * @param props Item metadata, reviewer capability flag, and submit review callback.
 * @returns Review row JSX.
 */
function ReviewQueueRow(props: {
  readonly entity: "phases" | "meeting_notes";
  readonly id: string;
  readonly badge: string;
  readonly title: string;
  readonly status: "pending" | "approved" | "changes_requested";
  readonly existingNote: string;
  readonly canReview: boolean;
  readonly onSubmit: (entity: "phases" | "meeting_notes", id: string, status: "approved" | "changes_requested", note: string) => Promise<void>;
}) {
  const [note, setNote] = useState(props.existingNote);
  const label = props.status === "approved" ? "已核可" : props.status === "changes_requested" ? "需修訂" : "待老師審閱";
  const tone = props.status === "approved" ? "good" : props.status === "changes_requested" ? "danger" : "warn";

  return (
    <div className="subcard stack" style={{ gap: 8, fontSize: 13 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="row" style={{ gap: 6 }}>
          <span className="pill-tag">{props.badge}</span>
          <strong>{props.title}</strong>
        </div>
        <span className={`pill-tag ${tone}`}>{label}</span>
      </div>
      {props.existingNote && !props.canReview ? <div className="small muted">老師評語：{props.existingNote}</div> : null}
      {props.canReview ? (
        <div className="row" style={{ gap: 8 }}>
          <input className="input" placeholder="輸入審閱評語或修正建議..." value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void props.onSubmit(props.entity, props.id, "approved", note)}>
            核可通過
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => void props.onSubmit(props.entity, props.id, "changes_requested", note)}>
            需修訂
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Render the Advisor Review Inbox aggregating phases and advisor meetings needing feedback.
 * @param props Dataset, active user profile, and review submission handler.
 * @returns AdvisorReviewCard section JSX.
 */
export function AdvisorReviewCard(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
  readonly onSubmitReview: (entity: "phases" | "meeting_notes", id: string, status: "approved" | "changes_requested", note: string) => Promise<void>;
}) {
  const canReview = props.user.role === "advisor" || props.user.role === "admin";
  const advisorNotes = props.dataset.meeting_notes.filter((m) => m.meeting_type === "advisor");

  return (
    <div className="card stack section-gap">
      <div className="card-head" style={{ marginBottom: 4 }}>
        <div>
          <div className="eyebrow">指導老師審閱收件匣（Advisor Review Queue）</div>
          <div className="h2">階段產出與指導會議審閱回饋</div>
        </div>
        <span className="pill-tag good">{canReview ? "可核可 / 退回修訂" : "即時檢視審閱狀態"}</span>
      </div>
      <div className="grid-2" style={{ gap: 10 }}>
        {props.dataset.phases.slice(0, 4).map((ph) => (
          <ReviewQueueRow
            key={ph.id}
            entity="phases"
            id={ph.id}
            badge="專題階段"
            title={ph.title}
            status={ph.advisor_review_status ?? "pending"}
            existingNote={ph.advisor_review_note ?? ""}
            canReview={canReview}
            onSubmit={props.onSubmitReview}
          />
        ))}
        {advisorNotes.slice(0, 2).map((mn) => (
          <ReviewQueueRow
            key={mn.id}
            entity="meeting_notes"
            id={mn.id}
            badge="老師會議"
            title={mn.title}
            status={mn.advisor_review_status ?? "pending"}
            existingNote={mn.advisor_review_note ?? mn.advisor_feedback}
            canReview={canReview}
            onSubmit={props.onSubmitReview}
          />
        ))}
      </div>
    </div>
  );
}
