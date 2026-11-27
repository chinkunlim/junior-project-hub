/**
 * @file Unit tests for 4-state Environment Guard Banner (Local/Online x Demo/Live).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { isLocalHostname, resolveWorkspaceBanner } from "../web/src/domain/environmentGuard.ts";

const PUBLIC_URL = "https://chinkunlim.github.io/junior-project-hub/";

test("isLocalHostname detects local dev hosts vs deployed GitHub Pages host", () => {
  assert.equal(isLocalHostname("127.0.0.1"), true);
  assert.equal(isLocalHostname("localhost"), true);
  assert.equal(isLocalHostname("::1"), true);
  assert.equal(isLocalHostname("0.0.0.0"), true);
  assert.equal(isLocalHostname(""), true);
  assert.equal(isLocalHostname("chinkunlim.github.io"), false);
});

test("resolveWorkspaceBanner returns expected banner and titlePrefix across all 4 states", () => {
  const localDemo = resolveWorkspaceBanner({ hostname: "127.0.0.1", mode: "demo", publicUrl: PUBLIC_URL });
  assert.equal(localDemo.showBanner, true);
  assert.equal(localDemo.severity, "warn");
  assert.equal(localDemo.redirectUrl, PUBLIC_URL);
  assert.equal(localDemo.titlePrefix, "[本機 Demo] ");

  const localLive = resolveWorkspaceBanner({ hostname: "127.0.0.1", mode: "live", publicUrl: PUBLIC_URL });
  assert.equal(localLive.showBanner, true);
  assert.equal(localLive.severity, "danger");
  assert.equal(localLive.redirectUrl, PUBLIC_URL);
  assert.equal(localLive.titlePrefix, "[本機 Live] ");

  const onlineDemo = resolveWorkspaceBanner({ hostname: "chinkunlim.github.io", mode: "demo", publicUrl: PUBLIC_URL });
  assert.equal(onlineDemo.showBanner, true);
  assert.equal(onlineDemo.severity, "info");
  assert.equal(onlineDemo.redirectUrl, null);
  assert.equal(onlineDemo.titlePrefix, "[Demo] ");

  const onlineLive = resolveWorkspaceBanner({ hostname: "chinkunlim.github.io", mode: "live", publicUrl: PUBLIC_URL });
  assert.equal(onlineLive.showBanner, false);
  assert.equal(onlineLive.redirectUrl, null);
  assert.equal(onlineLive.titlePrefix, "");
});
