/**
 * @file Supabase Edge Function: send-notification.
 * Reads `email_automation_settings` from DB, dispatches transactional email via Resend API,
 * and logs results to `email_outbox` and `audit_logs`.
 * Security: callers must be the service role or an active whitelisted member (the public anon key is rejected);
 * recipients are limited to active whitelisted addresses; members can only send the templated task notice.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { adminApiServiceVerifier, authorizeCaller, errorResponse, filterAllowedRecipients } from "../_shared/callerAuth.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Render template variables inside email subject/body.
 * @param template Template text containing {{var}} placeholders.
 * @param vars Key-value replacement map.
 * @returns Substituted string.
 */
function renderTemplate(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{{${k}}}`, v);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
    const fromAddr = Deno.env.get("RESEND_FROM_EMAIL") ?? "onboarding@resend.dev";
    const supabase = createClient(supabaseUrl, serviceKey);
    const caller = await authorizeCaller(req, supabase, { serviceRoleKey: serviceKey, isServiceToken: adminApiServiceVerifier(supabaseUrl) });

    const payload = await req.json();
    const { data: cfg } = await supabase.from("email_automation_settings").select("*").eq("id", "singleton").single();
    if (!cfg || !cfg.enabled) {
      return new Response(JSON.stringify({ skipped: true, reason: "automation_disabled" }), {
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const recipients = await filterAllowedRecipients(supabase, payload.recipients ?? payload.task?.assignees ?? []);
    if (!recipients.length) {
      return new Response(JSON.stringify({ skipped: true, reason: "no_recipients" }), {
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    // Only the scheduled job may send free-form text; members get the admin-configured template.
    const custom = caller.kind === "service";
    const subject = (custom && payload.subject) || `${cfg.subject_prefix} 任務通知：${String(payload.task?.title ?? "").slice(0, 200)}`;
    const body = (custom && payload.body) || renderTemplate(cfg.template_body, {
      member_name: recipients.join("、"),
      task_title: String(payload.task?.title ?? "").slice(0, 200),
      due_date: payload.task?.due_date ?? "尚未設定",
    });

    let status = "queued";
    if (resendKey) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `${cfg.sender_name} <${fromAddr}>`, to: recipients, subject, text: body }),
      });
      status = res.ok ? "sent" : "failed";
    }

    await supabase.from("email_outbox").insert({
      trigger_type: payload.trigger_type || "manual",
      recipients,
      subject,
      body,
      status,
    });
    return new Response(JSON.stringify({ ok: true, status, recipients }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (err) {
    return errorResponse(err, CORS_HEADERS);
  }
});
