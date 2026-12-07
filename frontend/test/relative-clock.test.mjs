import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadModule(file) {
  const source = await readFile(new URL("../src/utils/" + file + ".ts", import.meta.url), "utf8");
  const resolved = source.replace(/from "(date-fns(?:-tz)?)"/g, (_match, specifier) =>
    "from " + JSON.stringify(import.meta.resolve(specifier)));
  const { outputText } = ts.transpileModule(resolved, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
}

test("legacy India timestamps and ISO timestamps display the same relative age", async () => {
  const { parsePublishedTime, relativeTimeLabel } = await loadModule("getDate");
  const time = parsePublishedTime("07-12-2026_15:00:00");
  assert.equal(time, parsePublishedTime("2026-12-07T09:30:00Z"));
  assert.equal(relativeTimeLabel(time, time + 12 * 60000 + 59000), "12 minutes ago");
  assert.equal(relativeTimeLabel(time, time + 13 * 60000), "13 minutes ago");
  assert.equal(relativeTimeLabel(time, time + 59000), "Just now");
  assert.equal(parsePublishedTime("invalid"), null);
});

test("one timer serves all labels and pauses until the tab is visible", async (t) => {
  const document = new EventTarget();
  document.hidden = false;
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
  t.after(() => { delete globalThis.document; });
  let now = 100000;
  t.mock.method(Date, "now", () => now);
  const active = new Map();
  let id = 0;
  t.mock.method(globalThis, "setInterval", (callback, delay) => {
    assert.equal(delay, 60000);
    active.set(++id, callback);
    return id;
  });
  t.mock.method(globalThis, "clearInterval", (id) => active.delete(id));
  const { subscribeToRelativeClock, relativeClockNow } = await loadModule("relativeClock");
  const updates = [];
  const first = subscribeToRelativeClock(() => updates.push("first"));
  const second = subscribeToRelativeClock(() => updates.push("second"));
  assert.equal(active.size, 1);
  now += 60000;
  [...active.values()][0]();
  assert.equal(relativeClockNow(), now);
  assert.deepEqual(updates, ["first", "first", "second"]);

  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(active.size, 0);
  now += 5 * 60000;
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(relativeClockNow(), now);
  assert.equal(active.size, 1);
  first();
  assert.equal(active.size, 1);
  second();
  assert.equal(active.size, 0);
});
