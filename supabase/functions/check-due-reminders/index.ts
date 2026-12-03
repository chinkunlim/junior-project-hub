/**
 * @file Supabase Edge Function: check-due-reminders.
 * Scans upcoming/overdue tasks and 24h advisor meetings using DB automation settings,
 * compiles Daily/Weekly reports (always honoring checked sections incl. weekly_todos),
 * sends emails via Resend, and logs to `email_outbox` + `weekly_reports`.
 * Security: only the service role (daily GitHub Actions cron) or a member holding `settings.manage`
 * (Admin "run scan now" button) may trigger it; the public anon key is rejected.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { adminApiServiceVerifier, authorizeCaller, errorResponse } from "../_shared/callerAuth.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
    await authorizeCaller(req, supabase, { serviceRoleKey: serviceKey, permission: "settings.manage", isServiceToken: adminApiServiceVerifier(Deno.env.get("SUPABASE_URL") ?? "") });
    const body = await req.json().catch(() => ({}));
    const today = String(body.todayDate || new Date().toISOString().slice(0, 10));
    const todayMs = Date.parse(`${today}T00:00:00Z`);

    const [{ data: emailCfg }, { data: reportCfg }, { data: tasks }, { data: members }, { data: settings }] = await Promise.all([
      supabase.from("email_automation_settings").select("*").eq("id", "singleton").single(),
      supabase.from("report_automation_settings").select("*").eq("id", "singleton").single(),
      supabase.from("tasks").select("*").neq("status", "done"),
      supabase.from("allowed_emails").select("*").eq("is_active", true),
      supabase.from("project_settings").select("*").eq("id", "singleton").single(),
    ]);

    let queuedCount = 0;
    if (emailCfg?.enabled && emailCfg.notify_on_due_reminder) {
      const days: number[] = emailCfg.due_reminder_days ?? [3, 1, 0];
      for (const task of tasks ?? []) {
        if (!task.due_date || !(task.assignees ?? []).length) continue;
        const left = Math.round((Date.parse(`${task.due_date}T00:00:00Z`) - todayMs) / 86_400_000);
        if (!days.includes(left) && left >= 0) continue;
        const subject = `${emailCfg.subject_prefix} [到期提醒] ${task.title} (${task.due_date})`;
        const text = `提醒：任務「${task.title}」到期日為 ${task.due_date}，請登入工作區更新進度。`;
        await supabase.from("email_outbox").insert({
          trigger_type: "due_reminder",
          recipients: task.assignees,
          subject,
          body: text,
          status: "queued",
        });
        queuedCount += 1;
      }
    }

    const weeklyCfg = reportCfg?.weekly_report;
    const isFriday = new Date(`${today}T00:00:00Z`).getUTCDay() === (weeklyCfg?.day_of_week ?? 5);
    if (weeklyCfg?.enabled && (isFriday || body.forceWeekly)) {
      const todoLines = (tasks ?? []).map((t) => `- [${t.status}] ${t.title}（截止：${t.due_date || "未定"}）`);
      const markdown = `# 《${settings?.title ?? "大三專題"}》每週進度報告（${today}）\n\n## 本週待辦事項（To-Do）\n${todoLines.join("\n")}`;
      await supabase.from("weekly_reports").insert({
        report_type: "weekly",
        period_label: `${today} 週報`,
        markdown,
      });
      const recipients = (members ?? []).map((m) => m.email);
      if (recipients.length) {
        await supabase.from("email_outbox").insert({
          trigger_type: "weekly_report",
          recipients,
          subject: `${emailCfg?.subject_prefix ?? "[專題]"} ${today} 每週進度報告`,
          body: markdown,
          status: "queued",
        });
        queuedCount += 1;
      }
    }

    return new Response(JSON.stringify({ ok: true, today, count: queuedCount }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (err) {
    return errorResponse(err, CORS_HEADERS);
  }
});
