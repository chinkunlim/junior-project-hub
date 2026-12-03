/**
 * @file Root React application shell connecting NotebookLM Studio Dock, Topbar, LoginGate, and all 8 views.
 */
import { lazy, Suspense, useEffect, useState } from "react";
import { collectArchivedItems, filterActiveDataset } from "./domain/archive.ts";
import { resolveActiveHoliday } from "./domain/holidays.ts";
import { buildUserNotifications, countUnreadNotifications } from "./domain/notifications.ts";
import type { PresenceMember } from "./domain/presence.ts";
import { buildProgressReportMarkdown } from "./domain/reports.ts";
import type { PublishBundleResult } from "./domain/publishBundle.ts";
import { hasPermission } from "./domain/permissions.ts";
import type { ProjectSettings } from "./domain/types.ts";
import { CommandPalette } from "./ui/components/CommandPalette.tsx";
import { DockNav } from "./ui/components/DockNav.tsx";
import { EnvironmentBanner } from "./ui/components/EnvironmentBanner.tsx";
import { HolidayEffectsLayer } from "./ui/components/HolidayEffectsLayer.tsx";
import { LabAmbientLayer, LabStudioFooter } from "./ui/components/LabAmbientLayer.tsx";
import { LoginGate } from "./ui/components/LoginGate.tsx";
import { NotificationCenter } from "./ui/components/NotificationCenter.tsx";
import { PasswordUpdateModal } from "./ui/components/PasswordUpdateModal.tsx";
import { TeamChatDrawer } from "./ui/components/TeamChatDrawer.tsx";
import { TopbarGreeting } from "./ui/components/TopbarGreeting.tsx";
import { ErrorBanner, LoadingCard, ToastBar } from "./ui/components/UiStates.tsx";
import { useHubApp } from "./ui/hooks/useHubApp.ts";
import { usePresence } from "./ui/hooks/usePresence.ts";
import { useTeamChat } from "./ui/hooks/useTeamChat.ts";
import { ensureActionSucceeded } from "./domain/actionResult.ts";

// Refs: ISSUE-002 — split heavy view trees (Recharts/Admin/Tables) into lazy route chunks.
const AdminView = lazy(() => import("./ui/views/admin/AdminView.tsx").then((m) => ({ default: m.AdminView })));
const AuditView = lazy(() => import("./ui/views/audit/AuditView.tsx").then((m) => ({ default: m.AuditView })));
const CustomizeView = lazy(() => import("./ui/views/customize/CustomizeView.tsx").then((m) => ({ default: m.CustomizeView })));
const MeetingsView = lazy(() => import("./ui/views/meetings/MeetingsView.tsx").then((m) => ({ default: m.MeetingsView })));
const OverviewView = lazy(() => import("./ui/views/overview/OverviewView.tsx").then((m) => ({ default: m.OverviewView })));
const ResourcesView = lazy(() => import("./ui/views/resources/ResourcesView.tsx").then((m) => ({ default: m.ResourcesView })));
const ScheduleView = lazy(() => import("./ui/views/schedule/ScheduleView.tsx").then((m) => ({ default: m.ScheduleView })));
// Refs: ISSUE-005 — the AI bundle importer opens on demand, so keep it out of the first-load chunk.
const AiBundleModal = lazy(() => import("./ui/components/AiBundleModal.tsx").then((m) => ({ default: m.AiBundleModal })));
const TasksView = lazy(() => import("./ui/views/tasks/TasksView.tsx").then((m) => ({ default: m.TasksView })));

/**
 * Download generated Markdown weekly progress report in browser.
 * @param markdown Markdown report body.
 */
function downloadMarkdownReport(markdown: string): void {
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `weekly-report-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Render the active workspace view selected in the NotebookLM Dock.
 * @param ctx App hook state and UI modal/filter callbacks.
 * @returns Active view JSX.
 */
function ActiveWorkspaceView(ctx: {
  readonly app: ReturnType<typeof useHubApp>;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onFocusEditingTarget: (id: string | null, title: string | null) => void;
  readonly overdueFilter: boolean;
  readonly taskModalOpen: boolean;
  readonly setTaskModalOpen: (open: boolean) => void;
  readonly onOpenNotif: () => void;
  readonly onOpenSearch: () => void;
  readonly onOpenBundle: () => void;
  readonly onFilterOverdueTasks: () => void;
  readonly onExportWeekly: () => void;
}) {
  const { app } = ctx;
  const ds = filterActiveDataset(app.dataset!);
  const user = app.session!.user;

  if (app.activeView === "overview") {
    return (
      <OverviewView
        dataset={ds}
        user={user}
        readNotificationIds={app.activePrefs.read_notification_ids ?? []}
        onboardingDismissed={app.activePrefs.onboarding_dismissed}
        onNavigate={app.setActiveView}
        onOpenTask={(id) => app.navigateTo("tasks", id)}
        onOpenNotifications={ctx.onOpenNotif}
        onOpenSearch={ctx.onOpenSearch}
        onOpenBundle={ctx.onOpenBundle}
        onDismissOnboarding={() => void app.runAction(() => app.repo.updateUserPreferences({ onboarding_dismissed: true }), "已隱藏新手導覽")}
        onFilterOverdueTasks={ctx.onFilterOverdueTasks}
        onExportWeekly={ctx.onExportWeekly}
        onSubmitAdvisorReview={(ent, id, st, note) => app.runAction(() => app.repo.submitAdvisorReview(ent, id, st, note), "已儲存指導老師審閱回饋")}
      />
    );
  }
  if (app.activeView === "tasks") {
    return (
      <TasksView
        dataset={ds}
        user={user}
        onlinePeers={ctx.onlinePeers}
        onFocusEditingTarget={ctx.onFocusEditingTarget}
        focusTaskId={app.focusTarget?.view === "tasks" ? app.focusTarget.targetId : undefined}
        initialOverdueOnly={ctx.overdueFilter}
        createModalOpen={ctx.taskModalOpen}
        onSetCreateModalOpen={ctx.setTaskModalOpen}
        onCreateTask={(inp) => app.runAction(() => app.repo.createTask(inp), "已建立任務並記錄至 Audit Log", "tasks")}
        onUpdateTask={(id, patch) => void app.runAction(
          () => app.repo.updateTask(id, patch),
          "已更新任務狀態",
          patch.status !== undefined || patch.phase_id !== undefined ? undefined : "tasks",
        )}
        onDeleteTask={(id) => void app.runAction(() => app.repo.deleteTask(id), "已歸檔封存任務（資料庫保留、介面隱藏）", "tasks")}
        onAddComment={(id, body, att) => void app.runAction(() => app.repo.addTaskComment(id, body, att), "已送出任務留言", "task_comments")}
        onNotify={app.notify}
      />
    );
  }
  if (app.activeView === "schedule") {
    return (
      <ScheduleView
        dataset={ds}
        user={user}
        onlinePeers={ctx.onlinePeers}
        onFocusEditingTarget={ctx.onFocusEditingTarget}
        focusTargetId={app.focusTarget?.view === "schedule" ? app.focusTarget.targetId : undefined}
        onTogglePhaseChecklist={(pId, iId) => void app.runAction(() => app.repo.togglePhaseChecklistItem(pId, iId), "已更新階段細項完成狀態")}
        onAddPhaseChecklist={(pId, t) => void app.runAction(() => app.repo.addPhaseChecklistItem(pId, t), "已新增階段細項", "phases")}
        onUpdatePhaseChecklist={(pId, iId, t) => void app.runAction(() => app.repo.updatePhaseChecklistItem(pId, iId, t), "已更新階段細項內容", "phases")}
        onDeletePhaseChecklist={(pId, iId) => void app.runAction(() => app.repo.deletePhaseChecklistItem(pId, iId), "已刪除階段細項", "phases")}
        onReorderPhaseChecklist={(pId, ids) => void app.runAction(() => app.repo.reorderPhaseChecklist(pId, ids), "已調整階段細項排序", "phases")}
        onTogglePhaseBlocked={(pId, blk, rsn) => void app.runAction(() => app.repo.togglePhaseBlocked(pId, blk, rsn), "已更新階段卡關狀態", "phases")}
        onTogglePhaseEarlyStart={(pId, started) => void app.runAction(() => app.repo.togglePhaseEarlyStart(pId, started), started ? "已提前啟動該階段進行前置作業" : "已恢復為未來階段", "phases")}
        onUpdatePhaseDates={(pId, s, e) => void app.runAction(() => app.repo.updatePhaseDates(pId, s, e), "已更新專題階段時程", "phases")}
        onUpdatePhaseDetails={(pId, t, d) => void app.runAction(() => app.repo.updatePhaseDetails(pId, t, d), "已更新階段名稱與交付項目", "phases")}
        onReorderPhases={(ids) => void app.runAction(() => app.repo.reorderPhases(ids), "已調整專案階段排序", "phases")}
        onOpenTask={(taskId) => app.navigateTo("tasks", taskId)}
        onCreateDiscussion={(t, items, pId) => app.runAction(() => app.repo.createDiscussion(t, items, pId), "已開啟階段討論串", "discussions")}
        onAddDiscussionReply={(dId, b) => app.runAction(() => app.repo.addDiscussionReply(dId, b), "已送出階段討論回覆", "discussions")}
        onToggleDiscussionStatus={(dId) => app.runAction(() => app.repo.toggleDiscussionStatus(dId), "已同步更新討論解決狀態", "discussions")}
        onCreateEvent={(inp) => app.runAction(() => app.repo.createScheduleEvent(inp), "已新增行程並寫入 Audit Log")}
        onUpdateEvent={(eId, patch) => void app.runAction(() => app.repo.updateScheduleEvent(eId, patch), "已更新行程內容")}
        onDeleteEvent={(eId) => void app.runAction(() => app.repo.deleteScheduleEvent(eId), "已刪除行程事件")}
        onToggleEventChecklist={(eId, iId) => void app.runAction(() => app.repo.toggleEventChecklistItem(eId, iId))}
        onSaveFeedback={(eId, fb) => void app.runAction(() => app.repo.updateEventFeedback(eId, fb), "已儲存指導老師回饋")}
      />
    );
  }
  if (app.activeView === "meetings") {
    return (
      <MeetingsView
        dataset={ds}
        user={user}
        onlinePeers={ctx.onlinePeers}
        onFocusEditingTarget={ctx.onFocusEditingTarget}
        focusTargetId={app.focusTarget?.view === "meetings" ? app.focusTarget.targetId : undefined}
        focusSubTab={app.focusTarget?.view === "meetings" ? app.focusTarget.subTab : undefined}
        onCreateMeeting={(inp) => app.runAction(() => app.repo.createMeetingNote(inp), "已歸檔會議紀錄")}
        onConvertAction={(mId, aId) => app.runAction(() => app.repo.convertActionItemToTask(mId, aId), "已將 Action Item 轉為任務")}
        onCreateDiscussion={(t, items, pId) => app.runAction(() => app.repo.createDiscussion(t, items, pId), "已發起討論議題", "discussions")}
        onAddReply={(dId, b) => app.runAction(() => app.repo.addDiscussionReply(dId, b), "已送出討論回覆", "discussions")}
        onToggleDiscussionStatus={(dId) => app.runAction(() => app.repo.toggleDiscussionStatus(dId), "已更新討論解決狀態", "discussions")}
        onConvertDiscussionToTask={(dId, txt) => app.runAction(() => app.repo.convertDiscussionToTask(dId, txt), "已將討論項目轉為任務")}
        onCreateAnnouncement={(inp) => app.runAction(() => app.repo.createAnnouncement(inp), "已發佈公告", "announcements")}
        onTogglePinAnnouncement={(id) => app.runAction(() => app.repo.togglePinAnnouncement(id), "已更新公告置頂狀態", "announcements")}
        onDeleteAnnouncement={(id) => app.runAction(() => app.repo.deleteAnnouncement(id), "已歸檔封存公告（資料庫保留、介面隱藏）", "announcements")}
        onAcknowledge={(ent, id) => app.runAction(() => app.repo.acknowledgeItem(ent, id), "已記錄您的詳閱確認")}
        onOpenAiBundle={ctx.onOpenBundle}
        onOpenTask={(taskId) => app.navigateTo("tasks", taskId)}
      />
    );
  }
  if (app.activeView === "resources") {
    return (
      <ResourcesView
        dataset={ds}
        user={user}
        onCreateResource={(inp) => app.runAction(() => app.repo.createResource(inp), "已加入資源庫")}
        onUpdateResource={(id, patch) => app.runAction(() => app.repo.updateResource(id, patch), "已儲存資源備註")}
        onDeleteResource={(id) => app.runAction(() => app.repo.deleteResource(id), "已歸檔封存資源（資料庫保留、介面隱藏）")}
        onApplyDriveSync={(plan, toast) => app.runAction(async () => {
          for (const id of plan.toArchive) await app.repo.deleteResource(id);
          for (const upd of plan.toUpdate) await app.repo.updateResource(upd.id, upd.patch);
          for (const item of plan.toCreate) await app.repo.createResource(item);
        }, toast, "resources")}
        onCreateAnnotation={async (inp) => ensureActionSucceeded(await app.tryAction(() => app.repo.createResourceAnnotation(inp), "已儲存筆記到 Supabase", "resource_annotations"), "筆記未能儲存到 Supabase，草稿已保留，請稍後再試")}
        onUpdateAnnotation={async (id, patch) => ensureActionSucceeded(await app.tryAction(() => app.repo.updateResourceAnnotation(id, patch), "已更新筆記", "resource_annotations"), "筆記更新失敗，修改內容已保留")}
        onDeleteAnnotation={async (id) => ensureActionSucceeded(await app.tryAction(() => app.repo.deleteResourceAnnotation(id), "已刪除筆記", "resource_annotations"), "筆記刪除失敗")}
        onToast={app.notify}
      />
    );
  }
  if (app.activeView === "audit" && user.role === "admin" && hasPermission(user, "audit.view_all")) {
    return <AuditView dataset={ds} user={user} />;
  }
  if (app.activeView === "admin" && (hasPermission(user, "settings.manage") || hasPermission(user, "team.manage_permissions"))) {
    return (
      <AdminView
        dataset={ds}
        archivedItems={collectArchivedItems(app.dataset!)}
        mode={app.repo.mode}
        onAddWhitelist={(entry) => app.runAction(() => app.repo.addWhitelistEntry(entry), "已新增白名單帳號")}
        onUpdateWhitelist={(email, patch) => app.runAction(() => app.repo.updateWhitelistEntry(email, patch), "已更新白名單狀態")}
        onUpdateRoleTemplate={(role, perms) => app.runAction(() => app.repo.updateRoleTemplate(role, perms), "已更新角色權限模板")}
        onUpdateMemberPerm={(email, patch) => app.runAction(() => app.repo.updateMemberPermissions(email, patch), "已即時套用動態權限矩陣")}
        onSaveEmail={(patch) => app.runAction(() => app.repo.updateEmailAutomation(patch), "已更新自動 Email 規則")}
        onSaveReport={(patch) => app.runAction(() => app.repo.updateReportAutomation(patch), "已更新日報/週報設定")}
        onSaveProject={(patch) => app.runAction(() => app.repo.updateProjectSettings(patch), "已更新專案與整合連結設定")}
        onSaveGreetings={(g, q) => app.runAction(() => app.repo.updateGreetingsAndQuotes(g, q), "已更新問候語與每日幹話")}
        onRunDueScan={() => app.runAction(() => app.repo.runDueReminderScan(), "已完成到期提醒掃描並寫入 Outbox")}
        onGenerateReport={(type) => app.runAction(() => app.repo.generateAndArchiveReport(type), "已產生並歸檔進度報告")}
        onReconcileLinks={async () => {
          const ok = await app.tryAction(async () => {
            const res = await app.repo.reconcileWorkLinks();
            const total = res.meetings + res.discussions + res.checklists;
            app.notify(
              total > 0
                ? `已補齊連動：會議待辦 ${res.meetings} 筆、討論 ${res.discussions} 筆、階段細項 ${res.checklists} 筆`
                : "所有任務、階段細項與會議待辦皆已連動，無需補齊",
            );
          });
          if (!ok) app.notify("跨模組連動檢查失敗，請稍後再試");
        }}
        onExportJson={() => app.repo.exportDatasetJson()}
        onImportJson={(txt) => app.runAction(() => app.repo.importDatasetJson(txt), "已匯入並遷移 JSON 專案資料")}
        onResetDemo={() => app.runAction(() => app.repo.resetDemoDataset(), "已重置為 seed 初始資料")}
        onRestoreArchived={(ent, id) => app.runAction(() => app.repo.restoreArchivedItem(ent, id), "已還原封存項目至工作區")}
      />
    );
  }
  return <CustomizeView userEmail={user.email} prefs={app.activePrefs} onUpdatePrefs={(patch) => app.runAction(() => app.repo.updateUserPreferences(patch), "已儲存個人視覺偏好")} />;
}

/**
 * Export and archive a Markdown weekly progress report for the current dataset.
 * @param app App hook instance containing dataset and repository.
 */
function exportWeeklyReport(app: ReturnType<typeof useHubApp>): void {
  const ds = app.dataset!;
  downloadMarkdownReport(buildProgressReportMarkdown(ds, "weekly", new Date().toISOString().slice(0, 10)));
  void app.runAction(() => app.repo.generateAndArchiveReport("weekly"), "已匯出並歸檔本週 Markdown 進度報告");
}

/**
 * Persist newly read notification IDs into active member preferences.
 * @param app App hook instance.
 * @param ids Notification IDs to mark read.
 */
function markReadIds(app: ReturnType<typeof useHubApp>, ids: readonly string[]): void {
  const prev = app.activePrefs.read_notification_ids ?? [];
  const next = Array.from(new Set([...prev, ...ids]));
  void app.runAction(() => app.repo.updateUserPreferences({ read_notification_ids: next }));
}

/**
 * Register Cmd/Ctrl+K global keyboard shortcut for Command Palette search.
 * @param toggleSearch Callback toggling search modal state.
 */
function useSearchShortcut(toggleSearch: () => void): void {
  useEffect(() => {
    /**
     * Toggle global Command Palette when Cmd+K or Ctrl+K is pressed.
     * @param e Keyboard event.
     */
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); toggleSearch(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSearch]);
}

/**
 * Soft-archive every task, announcement, and resource created by the last imported AI bundle.
 * @param app App hook instance.
 * @param bundleResult Result containing `created_ids` from last bundle import.
 * @param clearUndo Callback clearing the undo banner state.
 */
async function undoImportedBundle(
  app: ReturnType<typeof useHubApp>,
  bundleResult: PublishBundleResult,
  clearUndo: () => void,
): Promise<void> {
  const ids = bundleResult.created_ids;
  if (!ids) { clearUndo(); return; }
  await app.runAction(async () => {
    for (const id of ids.tasks) await app.repo.deleteTask(id);
    for (const id of ids.announcements) await app.repo.deleteAnnouncement(id);
    for (const id of ids.resources) await app.repo.deleteResource(id);
  }, `已撤銷整包「${bundleResult.bundle_title}」並移至封存保險箱`);
  clearUndo();
}

/**
 * Render workspace Notification Center and Cmd/Ctrl+K Command Palette modals.
 * @param props App state and modal visibility controls.
 * @returns Overlay modals and toast bar JSX.
 */
function ShellModals(props: {
  readonly app: ReturnType<typeof useHubApp>;
  readonly notifOpen: boolean;
  readonly searchOpen: boolean;
  readonly bundleOpen: boolean;
  readonly setNotifOpen: (open: boolean) => void;
  readonly setSearchOpen: (open: boolean) => void;
  readonly setBundleOpen: (open: boolean) => void;
  readonly onBundleImported: (result: PublishBundleResult) => void;
  readonly notifications: ReturnType<typeof buildUserNotifications>;
}) {
  const { app } = props;
  // Mount the lazy bundle importer on first open, then keep it mounted so an unfinished draft survives closing.
  const [bundleMounted, setBundleMounted] = useState(false);
  useEffect(() => { if (props.bundleOpen) setBundleMounted(true); }, [props.bundleOpen]);
  return (
    <>
      <NotificationCenter
        open={props.notifOpen} user={app.session!.user} notifications={props.notifications} onClose={() => props.setNotifOpen(false)}
        onMarkRead={(id) => markReadIds(app, [id])} onMarkAllRead={() => markReadIds(app, props.notifications.map((n) => n.id))}
        onSelectItem={(item) => { markReadIds(app, [item.id]); app.navigateTo(item.targetView, item.targetId, item.subTab); props.setNotifOpen(false); }}
      />
      <CommandPalette open={props.searchOpen} dataset={app.dataset!} onClose={() => props.setSearchOpen(false)} onSelectResult={(r) => app.navigateTo(r.targetView, r.targetId, r.subTab)} />
      {(props.bundleOpen || bundleMounted) && (
        <Suspense fallback={null}>
          <AiBundleModal
        open={props.bundleOpen} phases={app.dataset!.phases} members={app.dataset!.member_profiles} onClose={() => props.setBundleOpen(false)}
        onImportBundle={(payload) => app.runAction(async () => { const r = await app.repo.importPublishBundle(payload); if (r.created_ids) props.onBundleImported(r); }, `已完成批次發佈「${payload.bundle_title}」`)}
          />
        </Suspense>
      )}
      <ToastBar message={app.toastMsg} />
      <PasswordUpdateModal open={app.passwordModalOpen} onClose={() => app.setPasswordModalOpen(false)} onSubmit={app.updatePassword} />
    </>
  );
}

/**
 * Render dismissible banner offering one-click soft-archive undo for the last imported AI bundle.
 * @param props Bundle result with `created_ids`, undo callback, and dismiss callback.
 * @returns Banner subcard JSX or null.
 */
function BundleUndoBanner(props: {
  readonly bundleResult: PublishBundleResult | null;
  readonly onUndo: (bundleResult: PublishBundleResult) => void;
  readonly onDismiss: () => void;
}) {
  const b = props.bundleResult;
  if (!b) return null;
  return (
    <div className="subcard row" style={{ justifyContent: "space-between", marginBottom: "var(--s4)" }}>
      <span className="small">剛匯入組合包「{b.bundle_title}」（任務 {b.tasks}、公告 {b.announcements}、資源 {b.resources}）</span>
      <div className="row" style={{ gap: 6 }}>
        <button type="button" className="btn btn-danger btn-sm" onClick={() => props.onUndo(b)}>撤銷剛才整包匯入</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onDismiss}>忽略</button>
      </div>
    </div>
  );
}

/**
 * Prefetch the other view chunks once the browser is idle, skipping data-saver and 2G/3G connections.
 * Refs: ISSUE-005 — prefetching 200 ms after login competed with the first render on phones.
 * @returns Cleanup function that cancels a pending prefetch.
 */
function schedulePrefetchViews(): () => void {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || /(^|-)2g$|^3g$/.test(conn?.effectiveType ?? "")) return () => undefined;
  /**
   * Start background downloads of the main view chunks.
   */
  const run = () => {
    void import("./ui/views/tasks/TasksView.tsx");
    void import("./ui/views/schedule/ScheduleView.tsx");
    void import("./ui/views/meetings/MeetingsView.tsx");
    void import("./ui/views/resources/ResourcesView.tsx");
  };
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 4000 });
    return () => window.cancelIdleCallback?.(id);
  }
  const timer = window.setTimeout(run, 2500);
  return () => window.clearTimeout(timer);
}

/**
 * Render authenticated NotebookLM Studio shell with Dock, Topbar, and active view.
 * @param app App hook instance (destructured from props).
 * @returns Authenticated workspace JSX.
 */
function AuthenticatedShell({ app }: { readonly app: ReturnType<typeof useHubApp> }) {
  const [overdueFilter, setOverdueFilter] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [bundleOpen, setBundleOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [lastBundleUndo, setLastBundleUndo] = useState<PublishBundleResult | null>(null);
  useSearchShortcut(() => setSearchOpen((prev) => !prev));
  useEffect(() => schedulePrefetchViews(), []);
  const ds = app.dataset!;
  const session = app.session!;
  const presence = usePresence(session.user, app.activeView, app.repo.getClient?.(), app.activePrefs.avatar_id);
  const teamChat = useTeamChat(session.user, app.activePrefs.avatar_id, chatOpen, app.repo.getClient?.());
  const todayIso = new Date().toISOString().slice(0, 10);
  const notifications = buildUserNotifications(ds, session.user, app.activePrefs.read_notification_ids ?? [], todayIso);
  const activeHoliday = resolveActiveHoliday(app.activePrefs.holiday_effect, todayIso);
  const isLab = app.activePrefs.style === "lab";
  return (
    <div className={`app${app.activePrefs.dock_expanded ? " dock-x" : ""}`} data-holiday={activeHoliday?.id ?? "none"}>
      {isLab ? <LabAmbientLayer /> : null}
      <HolidayEffectsLayer holiday={activeHoliday} />
      <div className="shell" style={{ position: "relative", zIndex: 1 }}>
        <DockNav activeView={app.activeView} user={session.user} avatarId={app.activePrefs.avatar_id} projectShortTitle={ds.project_settings.title} expanded={app.activePrefs.dock_expanded} onNavigate={(v) => { setOverdueFilter(false); app.setActiveView(v); }} onToggleExpand={() => void app.runAction(() => app.repo.updateUserPreferences({ dock_expanded: !app.activePrefs.dock_expanded }))} />
        <main className="main">
          <EnvironmentBanner mode={app.repo.mode} projectTitle={ds.project_settings.title} />
          <TopbarGreeting settings={ds.project_settings} user={session.user} avatarId={app.activePrefs.avatar_id} mode={app.repo.mode} activeMemberCount={ds.allowed_emails.filter((a) => a.is_active).length} unreadNotificationCount={countUnreadNotifications(notifications)} onlinePeers={presence.peers} holiday={activeHoliday} onOpenSearch={() => setSearchOpen(true)} onOpenNotifications={() => setNotifOpen(true)} onOpenBundle={() => setBundleOpen(true)} members={ds.member_profiles} onGoOverview={() => app.setActiveView("overview")} onExportWeekly={() => exportWeeklyReport(app)} onNewTask={() => { app.setActiveView("tasks"); setTaskModalOpen(true); }} onSwitchActor={(email) => void app.login({ email, method: "demo_switch" })} onOpenPasswordModal={() => app.setPasswordModalOpen(true)} onLogout={() => void app.logout()} />
          <div className="views">
            <ErrorBanner message={app.errorMsg} onDismiss={() => app.setErrorMsg(null)} />
            <BundleUndoBanner bundleResult={lastBundleUndo} onUndo={(b) => void undoImportedBundle(app, b, () => setLastBundleUndo(null))} onDismiss={() => setLastBundleUndo(null)} />
            <Suspense fallback={<LoadingCard message="載入分頁模組中..." />}><ActiveWorkspaceView app={app} onlinePeers={presence.peers} onFocusEditingTarget={presence.setEditingTarget} overdueFilter={overdueFilter} taskModalOpen={taskModalOpen} setTaskModalOpen={setTaskModalOpen} onOpenNotif={() => setNotifOpen(true)} onOpenSearch={() => setSearchOpen(true)} onOpenBundle={() => setBundleOpen(true)} onFilterOverdueTasks={() => { setOverdueFilter(true); app.setActiveView("tasks"); }} onExportWeekly={() => exportWeeklyReport(app)} /></Suspense>
          </div>
          {isLab ? <LabStudioFooter title={ds.project_settings.title} department={ds.project_settings.department} advisorName={ds.project_settings.advisor_name} /> : null}
        </main>
      </div>
      <TeamChatDrawer open={chatOpen} onToggleOpen={() => setChatOpen((prev) => !prev)} user={session.user} avatarId={app.activePrefs.avatar_id} projectTitle={ds.project_settings.title} members={ds.member_profiles} peers={presence.peers} rooms={teamChat.rooms} activeRoomId={teamChat.activeRoomId} unreadCount={teamChat.unreadCount} messages={teamChat.messages} customPassphrase={teamChat.customPassphrase} onSelectRoom={teamChat.setActiveRoomId} onCreateRoom={teamChat.createOrOpenRoom} onAddMemberToRoom={teamChat.addMemberToActiveRoom} onUpdatePassphrase={teamChat.updatePassphrase} onSendMessage={teamChat.sendMessage} onSelectAvatar={(avatarId) => void app.runAction(() => app.repo.updateUserPreferences({ avatar_id: avatarId }), "已更換我的小怪獸頭像")} />
      <ShellModals app={app} notifOpen={notifOpen} searchOpen={searchOpen} bundleOpen={bundleOpen} setNotifOpen={setNotifOpen} setSearchOpen={setSearchOpen} setBundleOpen={setBundleOpen} onBundleImported={setLastBundleUndo} notifications={notifications} />
    </div>
  );
}

const DEFAULT_LOGIN_SETTINGS: ProjectSettings = Object.freeze({
  id: "default",
  title: "腦中的小怪獸製造所",
  subtitle: "以生成式 AI 外化負向想法促進情緒調節之前導性研究",
  english_title: "Monster Factory of the Mind: A Feasibility Study of Externalizing Negative Thoughts with Generative AI to Support Emotion Regulation",
  department: "國立東華大學諮商與臨床心理學系",
  advisor_name: "",
  advisor_email: "",
  project_start_date: "",
  project_end_date: "",
  report_due_date: "",
  drive_root_url: "",
  gas_bridge_url: "",
  gas_bridge_token: "",
  google_calendar_embed_url: "",
  greeting_templates: { morning: "", afternoon: "", evening: "", late_night: "" },
  daily_quotes: { enabled: false, date_specials: {}, pool: [] },
});

/**
 * Root Application component managing loading and whitelist authentication gate.
 * @returns Root JSX.
 */
export function App() {
  const app = useHubApp();
  if (app.loading) {
    return (
      <div className="app">
        <div className="views" style={{ paddingTop: 40 }}><LoadingCard /></div>
      </div>
    );
  }
  if (!app.session) {
    const loginSettings = app.dataset?.project_settings ?? DEFAULT_LOGIN_SETTINGS;
    return (
      <div className="app">
        <EnvironmentBanner mode={app.repo.mode} projectTitle={loginSettings.title} />
        <LoginGate
          settings={loginSettings}
          mode={app.repo.mode}
          whitelist={app.dataset?.allowed_emails ?? []}
          onLogin={app.login}
        />
        <ToastBar message={app.toastMsg} />
      </div>
    );
  }
  if (!app.dataset) {
    return (
      <div className="app">
        <div className="views" style={{ paddingTop: 40 }}>
          <ErrorBanner message={app.errorMsg} onDismiss={() => app.setErrorMsg(null)} />
          <LoadingCard />
        </div>
      </div>
    );
  }
  return <AuthenticatedShell app={app} />;
}
