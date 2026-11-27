/**
 * @file Unit tests for the starter greeting service (node --test).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config/index.js";
import { greetUser } from "../src/services/greetingService.js";

test("greetUser formats the greeting with the configured environment", () => {
  const res = greetUser("Bob", loadConfig({ APP_ENV: "test" }));
  assert.equal(res.message, "Hello, Bob!");
  assert.equal(res.environment, "test");
});
