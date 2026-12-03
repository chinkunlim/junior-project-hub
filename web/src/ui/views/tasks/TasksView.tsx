/**
 * @file Tasks workspace view combining SegmentedControl (Kanban / List / Mine), multi-filters, and ResizableSplit.
 */
import { useEffect, useState } from "react";
import type { CreateTaskInput } from "../../../adapters/repository.ts";
import { canEditTask, hasPermission } from "../../../domain/permissions.ts";
import type { PresenceMember } from "../../../domain/presence.ts";
import type { HubDataset, MemberProfile, Task, TaskStatus } from "../../../domain/types.ts";
import { CustomSelect } from "../../components/CustomSelect.tsx";
import { Icon } from "../../components/Icons.tsx";
import { ResizableSplit } from "../../components/ResizableSplit.tsx";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";
import { EmptyState } from "../../components/UiStates.tsx";
import { TaskCreateModal } from "./TaskCreateModal.tsx";
import { TaskInspector } from "./TaskInspector.tsx";
import { TaskKanban } from "./TaskKanban.tsx";
import { TaskTable } from "./TaskTable.tsx";

type TaskMode = "kanban" | "list" | "mine";
type TaskSortKey = "default" | "due_asc" | "priority_desc" | "status" | "title_asc";

const PRIORITY_RANK: Record<Task["priority"], number> = { high: 0, medium: 1, low: 2 };
const STATUS_RANK: Record<TaskStatus, number> = { in_progress: 0, todo: 1, review: 2, done: 3 };

/**
 * Sort filtered tasks according to the selected sort mode.
 * @param tasks Filtered tasks array.
 * @param sortBy Selected sort key.
 * @returns Newly sorted Task array.
 */
function sortTasks(tasks: readonly Task[], sortBy: TaskSortKey): Task[] {
  if (sortBy === "default") return [...tasks];
  return [...tasks].sort((a, b) => {
    if (sortBy === "due_asc") return (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31");
    if (sortBy === "priority_desc") return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (sortBy === "status") return STATUS_RANK[a.status] - STATUS_RANK[b.status];
    return a.title.localeCompare(b.title, "zh-Hant");
  });
}

/**
 * Filter task list by active tab, assignee, priority, overdue flag, and search query.
 * @param params Filter criteria and dataset context.
 * @returns Matching Task array.
 */
function filterTasks(params: {
  readonly tasks: readonly Task[];
  readonly mode: TaskMode;
  readonly userEmail: string;
  readonly assigneeFilter: string;
  readonly overdueOnly: boolean;
  readonly query: string;
  readonly todayDate: string;
}): Task[] {
  const q = params.query.trim().toLowerCase();
  return params.tasks.filter((t) => {
    if (params.mode === "mine" && !t.assignees.includes(params.userEmail)) return false;
    if (params.assigneeFilter && !t.assignees.includes(params.assigneeFilter)) return false;
    if (params.overdueOnly && (t.status === "done" || !t.due_date || t.due_date >= params.todayDate)) return false;
    if (!q) return true;
    return `${t.title} ${t.description} ${t.tags.join(" ")}`.toLowerCase().includes(q);
  });
}

/**
 * Render the complete Tasks module (Kanban + List + Inspector + Create Modal).
 * @param props Dataset, current user, initial overdue filter flag, and CRUD callbacks.
 * @returns Tasks section JSX.
 */
export function TasksView(props: {
  readonly dataset: HubDataset;
  readonly user: MemberProfile;
  readonly onlinePeers: readonly PresenceMember[];
  readonly onFocusEditingTarget: (id: string | null, title: string | null) => void;
  readonly focusTaskId?: string;
  readonly initialOverdueOnly?: boolean;
  readonly createModalOpen: boolean;
  readonly onSetCreateModalOpen: (open: boolean) => void;
  readonly onCreateTask: (input: CreateTaskInput) => Promise<void>;
  readonly onUpdateTask: (taskId: string, patch: Partial<Task>) => void;
  readonly onDeleteTask: (taskId: string) => void;
  readonly onAddComment: (taskId: string, body: string, attachmentUrl: string) => void;
  readonly onNotify?: (msg: string) => void;
}) {
  const [mode, setMode] = useState<TaskMode>("kanban");
  const [sortBy, setSortBy] = useState<TaskSortKey>("default");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(Boolean(props.initialOverdueOnly));
  const [query, setQuery] = useState("");
  const [inspectorCollapsed, setInspectorCollapsed] = useState(true);
  const [selectedId, setSelectedId] = useState(props.focusTaskId || props.dataset.tasks[0]?.id || "");
  useEffect(() => {
    if (props.focusTaskId) {
      setSelectedId(props.focusTaskId);
      setInspectorCollapsed(false);
    }
  }, [props.focusTaskId]);
  const todayDate = new Date().toISOString().slice(0, 10);

  /**
   * Select a task card/row and expand the right-hand Task Inspector.
   * @param taskId Selected task ID.
   */
  const selectTask = (taskId: string) => {
    setSelectedId(taskId);
    setInspectorCollapsed(false);
  };

  const filtered = filterTasks({
    tasks: props.dataset.tasks,
    mode,
    userEmail: props.user.email,
    assigneeFilter,
    overdueOnly,
    query,
    todayDate,
  });
  const sorted = sortTasks(filtered, sortBy);
  const selectedTask = sorted.find((t) => t.id === selectedId) ?? sorted[0] ?? null;
  const comments = selectedTask
    ? props.dataset.task_comments.filter((c) => c.task_id === selectedTask.id)
    : [];

  const canClaim = props.user.role !== "advisor" && (hasPermission(props.user, "tasks.edit_own") || hasPermission(props.user, "tasks.assign"));
  const canAssign = hasPermission(props.user, "tasks.assign");
  /**
   * Claim a task for the active member without requiring full reassign permissions.
   * @param task Target task to claim.
   */
  const claimTask = (task: Task) => {
    if (task.assignees.includes(props.user.email)) return;
    void props.onUpdateTask(task.id, {
      assignees: [...task.assignees, props.user.email],
      expected_updated_at: task.updated_at,
    });
  };
  /**
   * Toggle a specific member's assignment on a task from the inline quick-assign picker.
   * @param task Target task.
   * @param email Member email to toggle.
   */
  const toggleTaskAssignee = (task: Task, email: string) => {
    const nextAssignees = task.assignees.includes(email)
      ? task.assignees.filter((a) => a !== email)
      : [...task.assignees, email];
    void props.onUpdateTask(task.id, {
      assignees: nextAssignees,
      expected_updated_at: task.updated_at,
    });
  };

  return (
    <section className="view-enter">
      <div className="row" style={{ marginBottom: "var(--s4)", justifyContent: "space-between" }}>
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { id: "kanban", label: "看板檢視" },
            { id: "list", label: "列表檢視" },
            { id: "mine", label: "指派給我" },
          ]}
        />
        <div className="row" style={{ gap: 8 }}>
          {hasPermission(props.user, "tasks.create") ? (
            <button type="button" className="btn btn-primary" onClick={() => props.onSetCreateModalOpen(true)}>
              <Icon name="plus" />
              建立新任務
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-ghost"
            aria-label={inspectorCollapsed ? "展開任務檢查器" : "收合任務檢查器"}
            onClick={() => setInspectorCollapsed((c) => !c)}
          >
            {inspectorCollapsed ? (
              <>
                <Icon name="chevronLeft" />
                <span>展開任務檢查器</span>
              </>
            ) : (
              <>
                <span>收合任務檢查器</span>
                <Icon name="chevronRight" />
              </>
            )}
          </button>
        </div>
      </div>

      <ResizableSplit
        restoreLabel="展開任務檢查器"
        collapsed={inspectorCollapsed}
        onCollapsedChange={setInspectorCollapsed}
        hideFloatingToggle
        main={
          <div className="card stack">
            <div className="row" style={{ gap: 10 }}>
              <input
                className="input"
                style={{ maxWidth: 220 }}
                placeholder="搜尋任務標題或標籤..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <CustomSelect
                ariaLabel="依負責人篩選"
                style={{ minWidth: 150 }}
                value={assigneeFilter}
                options={[
                  { value: "", label: "全部負責人" },
                  ...props.dataset.member_profiles
                    .filter((m) => m.role !== "advisor")
                    .map((m) => ({ value: m.email, label: m.display_name })),
                ]}
                onChange={setAssigneeFilter}
              />
              <CustomSelect
                ariaLabel="排序方式"
                style={{ minWidth: 140 }}
                value={sortBy}
                options={[
                  { value: "default", label: "預設排序" },
                  { value: "due_asc", label: "截止日近→遠" },
                  { value: "priority_desc", label: "優先級高→低" },
                  { value: "status", label: "依狀態進度" },
                  { value: "title_asc", label: "依標題排序" },
                ]}
                onChange={(v) => setSortBy(v as TaskSortKey)}
              />
              <label className="row small">
                <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
                只看逾期
              </label>
            </div>

            {!sorted.length ? (
              <EmptyState
                title="沒有符合篩選條件的任務"
                description="試著清除搜尋條件，或建立一項新的任務。"
                actionLabel="清除篩選"
                onAction={() => {
                  setQuery("");
                  setAssigneeFilter("");
                  setOverdueOnly(false);
                }}
              />
            ) : mode === "list" ? (
              <TaskTable
                tasks={sorted}
                selectedTaskId={selectedTask?.id ?? ""}
                members={props.dataset.member_profiles}
                currentUserEmail={props.user.email}
                canClaim={canClaim}
                canAssign={canAssign}
                canEdit={(t) => canEditTask(props.user, t)}
                onClaim={claimTask}
                onToggleAssignee={toggleTaskAssignee}
                onUpdateTask={props.onUpdateTask}
                onSelect={selectTask}
                onMoveStatus={(id, status: TaskStatus) => props.onUpdateTask(id, { status })}
              />
            ) : (
              <TaskKanban
                tasks={sorted}
                selectedTaskId={selectedTask?.id ?? ""}
                members={props.dataset.member_profiles}
                todayDate={todayDate}
                currentUserEmail={props.user.email}
                canClaim={canClaim}
                canAssign={canAssign}
                canEdit={(t) => canEditTask(props.user, t)}
                onClaim={claimTask}
                onToggleAssignee={toggleTaskAssignee}
                onUpdateTask={props.onUpdateTask}
                onSelect={selectTask}
                onMoveStatus={(id, status: TaskStatus) => props.onUpdateTask(id, { status })}
              />
            )}
          </div>
        }
        side={
          <TaskInspector
            task={selectedTask}
            allTasks={props.dataset.tasks}
            onlinePeers={props.onlinePeers}
            onFocusEditingTarget={props.onFocusEditingTarget}
            comments={comments}
            user={props.user}
            members={props.dataset.member_profiles}
            phases={props.dataset.phases}
            settings={props.dataset.project_settings}
            onUpdate={props.onUpdateTask}
            onDelete={props.onDeleteTask}
            onAddComment={props.onAddComment}
            onNotify={props.onNotify}
          />
        }
      />

      <TaskCreateModal
        open={props.createModalOpen}
        members={props.dataset.member_profiles}
        phases={props.dataset.phases}
        onClose={() => props.onSetCreateModalOpen(false)}
        onCreate={props.onCreateTask}
      />
    </section>
  );
}
