/**
 * @file Pure state mutation & audit/outbox helper functions used by DemoRepository.
 */
import { createAuditEntry } from "../domain/audit.ts";
import { hasPermission } from "../domain/permissions.ts";
import { renderEmailTemplate } from "../domain/reports.ts";
import type {
  EmailOutboxItem,
  HubDataset,
  MemberProfile,
  PermissionKey,
  Task,
} from "../domain/types.ts";

/**
 * Generate a compact unique identifier with a domain prefix.
 * @param prefix Entity prefix such as `task` or `evt`.
 * @returns Unique string identifier.
 */
export function nextId(prefix: string): string {
  const rand = Math.random().toString(16).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Assert that an authenticated member exists and holds the required permission.
 * @param actor Active member profile or null.
 * @param perm Required dynamic permission key.
 * @param actionLabel Human-readable action description for error messages.
 * @returns Non-null authorized MemberProfile.
 * @throws Error when not logged in or lacking permission.
 */
export function requirePerm(
  actor: MemberProfile | null,
  perm: PermissionKey,
  actionLabel: string,
): MemberProfile {
  if (!actor) throw new Error("請先透過 Email 白名單登入工作區。");
  if (!hasPermission(actor, perm)) {
    throw new Error(`權限不足：您目前的帳號未開啟「${actionLabel} (${perm})」權限。`);
  }
  return actor;
}

/**
 * Append a new immutable audit entry to the head of `dataset.audit_logs`.
 * @param dataset Current dataset snapshot.
 * @param actor Actor performing the operation.
 * @param details Audit metadata payload.
 * @returns Updated HubDataset with the new audit entry prepended.
 */
export function appendAudit(
  dataset: HubDataset,
  actor: MemberProfile,
  details: {
    readonly module: string;
    readonly action: string;
    readonly target_id: string;
    readonly target_title: string;
    readonly before_data: Record<string, unknown> | null;
    readonly after_data: Record<string, unknown> | null;
    readonly summary: string;
  },
): HubDataset {
  const entry = createAuditEntry({
    actor_email: actor.email,
    actor_name: actor.display_name,
    ...details,
  });
  return {
    ...dataset,
    audit_logs: [entry, ...dataset.audit_logs],
  };
}

/**
 * Append a simulated or queued notification email record to `dataset.email_outbox`.
 * @param dataset Current dataset snapshot.
 * @param item Outbox item payload without id/created_at.
 * @returns Updated HubDataset with the outbox entry prepended.
 */
export function enqueueOutbox(
  dataset: HubDataset,
  item: Omit<EmailOutboxItem, "id" | "created_at">,
): HubDataset {
  const entry: EmailOutboxItem = {
    id: nextId("outbox"),
    created_at: new Date().toISOString(),
    ...item,
  };
  return {
    ...dataset,
    email_outbox: [entry, ...dataset.email_outbox],
  };
}

/**
 * Build an assignment notification email when email automation allows it.
 * @param dataset Current dataset snapshot.
 * @param task Newly created or newly assigned task.
 * @returns Updated dataset with queued outbox message if enabled.
 */
export function maybeEnqueueTaskAssignEmail(dataset: HubDataset, task: Task): HubDataset {
  const cfg = dataset.email_automation_settings;
  if (!cfg.enabled || !cfg.notify_on_task_assign || !task.assignees.length) return dataset;
  const names = task.assignees
    .map((e) => dataset.member_profiles.find((m) => m.email === e)?.display_name || e)
    .join("、");
  const body = renderEmailTemplate(cfg.template_body, {
    member_name: names,
    task_title: task.title,
    due_date: task.due_date || "尚未設定",
  });
  return enqueueOutbox(dataset, {
    trigger_type: "task_assigned",
    recipients: [...task.assignees],
    subject: `${cfg.subject_prefix} [任務指派] ${task.title}`,
    body,
    status: "queued_demo",
  });
}

/**
 * Extract `@nickname` or `@name` mentions from a comment body and map to member emails.
 * @param body Comment text.
 * @param members Active member profiles.
 * @returns Unique array of mentioned email addresses.
 */
export function extractMentions(body: string, members: readonly MemberProfile[]): string[] {
  const found: string[] = [];
  for (const m of members) {
    if (body.includes(`@${m.nickname}`) || body.includes(`@${m.display_name}`)) {
      found.push(m.email);
    }
  }
  return Array.from(new Set(found));
}
