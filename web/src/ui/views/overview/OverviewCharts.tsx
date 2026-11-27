/**
 * @file Four Recharts analytics visualizations for Dashboard overview (Donut, Weekly Trend, Workload, Activity).
 */
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AuditLogEntry, MemberProfile, Task } from "../../../domain/types.ts";

const STATUS_COLORS = ["#6c7b72", "#44699a", "#a0662a", "#3f8f6b", "#b0443a"];

/**
 * Render the Task Status Donut chart card.
 * @param props Tasks array and today date string.
 * @returns Donut chart card JSX.
 */
function StatusDonutCard(props: { readonly tasks: readonly Task[]; readonly todayDate: string }) {
  const overdue = props.tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < props.todayDate).length;
  const statusData = [
    { name: "待辦", value: props.tasks.filter((t) => t.status === "todo").length },
    { name: "進行中", value: props.tasks.filter((t) => t.status === "in_progress").length },
    { name: "待審核", value: props.tasks.filter((t) => t.status === "review").length },
    { name: "已完成", value: props.tasks.filter((t) => t.status === "done").length },
    { name: "逾期", value: overdue },
  ].filter((d) => d.value > 0);

  return (
    <div className="card stack">
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div><div className="eyebrow">狀態比例</div><div className="h2">任務狀態分佈</div></div>
      </div>
      <div className="chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={82} paddingAngle={3}>
              {statusData.map((entry, idx) => (
                <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Render the Weekly Progress Trend area chart card.
 * @param props Tasks array.
 * @returns Weekly trend card JSX.
 */
function WeeklyTrendCard(props: { readonly tasks: readonly Task[] }) {
  const doneNow = props.tasks.filter((t) => t.status === "done").length;
  const remNow = props.tasks.filter((t) => t.status !== "done").length;
  const trendData = [
    { week: "W1", done: 1, remaining: 11 },
    { week: "W2", done: 2, remaining: 10 },
    { week: "W3", done: 3, remaining: 9 },
    { week: "本週", done: doneNow, remaining: remNow },
  ];

  return (
    <div className="card stack">
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div><div className="eyebrow">進度燃盡與累積</div><div className="h2">每週進度趨勢</div></div>
      </div>
      <div className="chart-box">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trendData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
            <XAxis dataKey="week" stroke="var(--muted)" fontSize={12} />
            <YAxis stroke="var(--muted)" fontSize={12} />
            <Tooltip />
            <Area type="monotone" dataKey="done" name="已完成" stroke="var(--accent)" fill="var(--accent-soft)" />
            <Area type="monotone" dataKey="remaining" name="待完成" stroke="var(--h-milestone)" fill="transparent" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Render all 4 interactive Recharts visualizations for the Overview dashboard.
 * @param props Tasks, member profiles, audit logs, and reference date.
 * @returns Charts section JSX.
 */
export function OverviewCharts(props: {
  readonly tasks: readonly Task[];
  readonly members: readonly MemberProfile[];
  readonly logs: readonly AuditLogEntry[];
  readonly todayDate: string;
}) {
  const studentMembers = props.members.filter((m) => m.role !== "advisor");
  const workloadData = studentMembers.map((m) => {
    const owned = props.tasks.filter((t) => t.assignees.includes(m.email));
    return {
      name: m.nickname,
      todo: owned.filter((t) => t.status === "todo").length,
      inProgress: owned.filter((t) => t.status === "in_progress" || t.status === "review").length,
      done: owned.filter((t) => t.status === "done").length,
    };
  });
  const activityData = studentMembers.map((m) => ({
    name: m.nickname,
    actions: props.logs.filter((l) => l.actor_email === m.email).length,
  }));

  return (
    <>
      <div className="grid-2 section-gap">
        <StatusDonutCard tasks={props.tasks} todayDate={props.todayDate} />
        <WeeklyTrendCard tasks={props.tasks} />
      </div>
      <div className="grid-2 section-gap">
        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div><div className="eyebrow">分工均衡度</div><div className="h2">組員工作量堆疊圖</div></div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workloadData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis dataKey="name" stroke="var(--muted)" fontSize={12} />
                <YAxis stroke="var(--muted)" fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="done" stackId="a" name="已完成" fill="var(--accent)" />
                <Bar dataKey="inProgress" stackId="a" name="進行/審核" fill="var(--h-task)" />
                <Bar dataKey="todo" stackId="a" name="待辦" fill="var(--track)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div><div className="eyebrow">Audit Log 統計</div><div className="h2">組員操作活躍度</div></div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                <XAxis dataKey="name" stroke="var(--muted)" fontSize={12} />
                <YAxis stroke="var(--muted)" fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="actions" name="操作次數" fill="var(--primary)" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </>
  );
}
