/**
 * @file Admin Database Settings Center combining all 5 database-persisted configuration tabs.
 */
import { useState } from "react";
import type {
  AllowedEmail,
  DailyQuotesConfig,
  EmailAutomationSettings,
  GreetingTemplates,
  HubDataset,
  PermissionMap,
  ProjectSettings,
  ReportAutomationSettings,
  RoleType,
} from "../../../domain/types.ts";
import type { ArchivedItemSummary } from "../../../domain/archive.ts";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";
import { AdminArchiveTab } from "./AdminArchiveTab.tsx";
import { AdminEmailReportsTab } from "./AdminEmailReportsTab.tsx";
import { AdminGreetingsTab } from "./AdminGreetingsTab.tsx";
import { AdminPermissionsTab } from "./AdminPermissionsTab.tsx";
import { AdminProjectTab } from "./AdminProjectTab.tsx";
import { AdminWhitelistTab } from "./AdminWhitelistTab.tsx";

type AdminTab = "whitelist" | "perms" | "email" | "greetings" | "project" | "archive";

/**
 * Render the Admin Database Settings Center view.
 * @param props Complete dataset, mode, and all Admin database mutation handlers.
 * @returns Admin section JSX.
 */
export function AdminView(props: {
  readonly dataset: HubDataset;
  readonly archivedItems: readonly ArchivedItemSummary[];
  readonly mode: "demo" | "live";
  readonly onAddWhitelist: (entry: Omit<AllowedEmail, "student_id"> & { student_id?: string }) => Promise<void>;
  readonly onUpdateWhitelist: (email: string, patch: Partial<AllowedEmail>) => Promise<void>;
  readonly onUpdateRoleTemplate: (role: RoleType, perms: PermissionMap) => Promise<void>;
  readonly onUpdateMemberPerm: (email: string, patch: Partial<PermissionMap>) => Promise<void>;
  readonly onSaveEmail: (patch: Partial<EmailAutomationSettings>) => Promise<void>;
  readonly onSaveReport: (patch: Partial<ReportAutomationSettings>) => Promise<void>;
  readonly onSaveProject: (patch: Partial<ProjectSettings>) => Promise<void>;
  readonly onSaveGreetings: (greetings: GreetingTemplates, quotes: DailyQuotesConfig) => Promise<void>;
  readonly onRunDueScan: () => Promise<void>;
  readonly onGenerateReport: (type: "daily" | "weekly") => Promise<void>;
  readonly onReconcileLinks: () => Promise<void>;
  readonly onExportJson: () => Promise<string>;
  readonly onImportJson: (jsonText: string) => Promise<void>;
  readonly onResetDemo: () => Promise<void>;
  readonly onRestoreArchived: (entity: ArchivedItemSummary["entity"], id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<AdminTab>("whitelist");

  return (
    <section className="view-enter">
      <div className="row" style={{ marginBottom: "var(--s4)", justifyContent: "space-between" }}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { id: "whitelist", label: "白名單與帳號" },
            { id: "perms", label: "角色與 14 項權限" },
            { id: "email", label: "Email 與日/週報" },
            { id: "greetings", label: "問候語與幹話" },
            { id: "project", label: "專案連結與備份" },
            { id: "archive", label: `歸檔封存區 (${props.archivedItems.length})` },
          ]}
        />
        <span className="eyebrow">全部設定 100% 寫入資料庫</span>
      </div>

      {tab === "whitelist" ? (
        <AdminWhitelistTab whitelist={props.dataset.allowed_emails} onAdd={props.onAddWhitelist} onUpdate={props.onUpdateWhitelist} />
      ) : null}
      {tab === "perms" ? (
        <AdminPermissionsTab
          roleTemplates={props.dataset.role_templates}
          members={props.dataset.member_profiles}
          onUpdateRoleTemplate={props.onUpdateRoleTemplate}
          onUpdateMemberPerm={props.onUpdateMemberPerm}
        />
      ) : null}
      {tab === "email" ? (
        <AdminEmailReportsTab
          emailSettings={props.dataset.email_automation_settings}
          reportSettings={props.dataset.report_automation_settings}
          outbox={props.dataset.email_outbox}
          archives={props.dataset.weekly_reports}
          onSaveEmail={props.onSaveEmail}
          onSaveReport={props.onSaveReport}
          onRunDueScan={props.onRunDueScan}
          onGenerateReport={props.onGenerateReport}
        />
      ) : null}
      {tab === "greetings" ? (
        <AdminGreetingsTab
          greetings={props.dataset.project_settings.greeting_templates}
          quotes={props.dataset.project_settings.daily_quotes}
          onSave={props.onSaveGreetings}
        />
      ) : null}
      {tab === "project" ? (
        <AdminProjectTab
          settings={props.dataset.project_settings}
          mode={props.mode}
          onSave={props.onSaveProject}
          onReconcileLinks={props.onReconcileLinks}
          onExportJson={props.onExportJson}
          onImportJson={props.onImportJson}
          onResetDemo={props.onResetDemo}
        />
      ) : null}
      {tab === "archive" ? (
        <AdminArchiveTab items={props.archivedItems} onRestore={props.onRestoreArchived} />
      ) : null}
    </section>
  );
}
