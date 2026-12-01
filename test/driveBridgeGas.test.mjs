/**
 * @file Offline tests for gas/DriveBridge.gs security guards, run in a Node VM with mocked Apps Script services:
 * the bridge fails closed without BRIDGE_TOKEN and only previews files inside the project FOLDER_ID tree.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GOOD_TOKEN = "t".repeat(24);

/**
 * Load DriveBridge.gs into a sandbox with fake Script Properties.
 * @param {Record<string, string>} props Script property values.
 * @returns {object} Sandbox exposing the script's global functions.
 */
function loadBridge(props) {
  const ctx = { PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null }) } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "gas/DriveBridge.gs"), "utf-8"), ctx);
  return ctx;
}

/**
 * Build a Drive-style iterator.
 * @param {Array} items Items to iterate.
 * @returns {{hasNext: Function, next: Function}} Iterator.
 */
const iter = (items) => { let i = 0; return { hasNext: () => i < items.length, next: () => items[i++] }; };
/**
 * Build a fake folder.
 * @param {string} id Folder ID.
 * @param {Array} parents Parent folders.
 * @returns {object} Fake folder.
 */
const folder = (id, parents = []) => ({ getId: () => id, getParents: () => iter(parents) });
/**
 * Build a fake file.
 * @param {Array} parents Parent folders.
 * @returns {object} Fake file.
 */
const file = (parents) => ({ getParents: () => iter(parents) });

test("DriveBridge fails closed when BRIDGE_TOKEN is not configured", () => {
  const gas = loadBridge({ FOLDER_ID: "root" });
  assert.throws(() => gas.assertToken(""), /disabled/);
  assert.throws(() => gas.assertToken("anything"), /disabled/);
});

test("DriveBridge rejects a wrong or missing token and accepts the configured one", () => {
  const gas = loadBridge({ FOLDER_ID: "root", BRIDGE_TOKEN: GOOD_TOKEN });
  assert.throws(() => gas.assertToken(""), /Unauthorized/);
  assert.throws(() => gas.assertToken("wrong-token-wrong-token"), /Unauthorized/);
  assert.doesNotThrow(() => gas.assertToken(GOOD_TOKEN));
});

test("DriveBridge only previews files inside the project folder tree", () => {
  const gas = loadBridge({ FOLDER_ID: "root", BRIDGE_TOKEN: GOOD_TOKEN });
  const root = folder("root");
  const sub = folder("sub", [root]);
  const deep = folder("deep", [sub]);
  assert.equal(gas.isInsideProjectFolder(file([root]), "root"), true);
  assert.equal(gas.isInsideProjectFolder(file([deep]), "root"), true);
  assert.equal(gas.isInsideProjectFolder(file([folder("my-drive")]), "root"), false);
  assert.equal(gas.isInsideProjectFolder(file([]), "root"), false);
});
