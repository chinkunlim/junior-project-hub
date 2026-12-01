/**
 * @file Browser smoke tests in Demo Mode: sign-in, core navigation, mobile layout, modal keyboard handling,
 * and regressions fixed after the 2026-12 multi-role review (scroll reset, My Focus order, Chinese labels).
 */
import { expect, test, type Page } from "@playwright/test";

const VIEWS = ["任務與指派", "行程與甘特", "會議討論公告", "Drive 資源庫", "操作稽核 Log", "Admin 設定", "設計與自訂"];

/**
 * Open the app with fresh storage and enter the workspace as the first Demo admin.
 * @param page Playwright page.
 */
async function enterAsDemoAdmin(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: /（admin）/ }).first().click();
  await expect(page.getByText("MY FOCUS", { exact: false }).first()).toBeVisible();
}

test("Demo admin reaches the workspace and My Focus is shown before onboarding", async ({ page }) => {
  await enterAsDemoAdmin(page);
  const focusTop = await page.getByText("我的今日焦點", { exact: false }).first().boundingBox();
  const onboardingTop = await page.getByText("快速上手導覽", { exact: false }).first().boundingBox();
  expect(focusTop && onboardingTop && focusTop.y < onboardingTop.y).toBeTruthy();
});

test("every main view renders without horizontal overflow or console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(m.text()); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await enterAsDemoAdmin(page);
  for (const name of VIEWS) {
    await page.getByRole("button", { name, exact: true }).first().click();
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${name} overflows horizontally`).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("switching views starts the new page at the top", async ({ page }) => {
  await enterAsDemoAdmin(page);
  await page.mouse.wheel(0, 1500);
  await page.waitForFunction(() => window.scrollY > 200);
  await page.getByRole("button", { name: "任務與指派", exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("task priorities are shown in Chinese, never raw enum values", async ({ page }) => {
  await enterAsDemoAdmin(page);
  await page.getByRole("button", { name: "任務與指派", exact: true }).first().click();
  await expect(page.getByText(/高優先|中優先|低優先/).first()).toBeVisible();
  await expect(page.locator(".pill-tag", { hasText: /^(high|medium|low)$/ })).toHaveCount(0);
});

test("the AI bundle modal loads on demand and closes with Escape", async ({ page }) => {
  await enterAsDemoAdmin(page);
  await page.getByText("AI 模板／精靈一鍵批次發佈").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
