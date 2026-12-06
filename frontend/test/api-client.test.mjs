import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadClient() {
  const source = await readFile(new URL("../src/apiClient.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
}

test("same-origin protected requests share read recovery without exposing tokens or replaying writes", async (t) => {
  const { apiRequest } = await loadClient();
  const calls = [];
  let expired = false;
  let refreshStatus = 200;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, method: options.method, body: options.body });
    assert.equal(new Headers(options.headers).get("authorization"), null);
    assert.equal(options.credentials, "include");
    if (url === "/api/auth/refresh") {
      await new Promise((resolve) => setImmediate(resolve));
      if (refreshStatus === 200) expired = false;
      return Response.json(refreshStatus === 200 ? { userInfo: {} } : { code: "SESSION_EXPIRED" }, { status: refreshStatus });
    }
    if (expired) return Response.json({ code: "TOKEN_EXPIRED" }, { status: 401 });
    return Response.json({ saved: true });
  });

  assert.ok((await apiRequest("posts")).success);
  assert.deepEqual(calls.map((call) => call.url), ["/api/backend/posts"]);

  expired = true;
  const form = new FormData();
  form.append("title", "Example");
  assert.equal((await apiRequest("create_post", "POST", form)).code, "TOKEN_EXPIRED");
  assert.deepEqual(calls.slice(1), [{ url: "/api/backend/create_post", method: "POST", body: form }]);

  const results = await Promise.all([apiRequest("posts"), apiRequest("my_channels")]);
  assert.ok(results.every((result) => result.success));
  assert.equal(calls.filter((call) => call.url === "/api/auth/refresh").length, 1);

  expired = true;
  refreshStatus = 401;
  assert.equal((await apiRequest("posts")).code, "SESSION_EXPIRED");
});
