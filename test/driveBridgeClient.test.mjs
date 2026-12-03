/**
 * @file Unit tests for driveBridge client token trimming and actionable Unauthorized error messaging.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { fetchDriveFilePreview } from "../web/src/adapters/driveBridge.ts";

/**
 * Build minimal ProjectSettings for driveBridge tests.
 * @param token Raw token string.
 * @returns ProjectSettings fixture.
 */
function makeSettings(token) {
  return {
    project_name: "Test",
    project_subtitle: "Test",
    semester_start: "2026-09-01",
    semester_end: "2027-06-05",
    drive_folder_url: "",
    gas_bridge_url: "https://script.google.com/macros/s/fake/exec",
    gas_bridge_token: token,
    daily_reminder_hour: 9,
    weekly_report_day: 1,
    greeting_templates: [],
    daily_quotes: [],
  };
}

test("fetchDriveFilePreview trims gas_bridge_token and translates Unauthorized into actionable guidance", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  globalThis.fetch = async (url) => {
    capturedUrl = String(url);
    return new Response(JSON.stringify({ error: "Unauthorized Drive Bridge token" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await assert.rejects(
      () => fetchDriveFilePreview(makeSettings("  my-token-123 \n"), "file-abc"),
      (err) => err instanceof Error && err.message.includes("Admin 設定"),
    );
    assert.equal(new URL(capturedUrl).searchParams.get("token"), "my-token-123");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
