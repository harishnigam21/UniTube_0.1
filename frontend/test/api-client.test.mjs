import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadClient() {
  const source = await readFile(new URL("../src/apiClient.ts", import.meta.url), "utf8");
  const config = "data:text/javascript,export const backendHost = 'http://fixture.invalid';";
  const { outputText } = ts.transpileModule(source.replace('"./config"', JSON.stringify(config)), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
}

test("expired concurrent reads and writes share one refresh and replay each request once", async (t) => {
  const store = new Map([["acTk", JSON.stringify("expired")]]);
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  const localStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (localStorage) Object.defineProperty(globalThis, "localStorage", localStorage);
    else delete globalThis.localStorage;
  });

  const { apiRequest } = await loadClient();
  const calls = [];
  let expire = true;
  let refreshStatus = 200;
  let retryStillExpired = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const path = new URL(url, "http://fixture.invalid").pathname.replace("/api/auth/", "/");
    const token = new Headers(options.headers).get("authorization");
    calls.push({ path, method: options.method, token, body: options.body });
    if (path === "/refresh") {
      await new Promise((resolve) => setImmediate(resolve));
      return Response.json({ acTk: "renewed" }, { status: refreshStatus });
    }
    if (path === "/forbidden") return Response.json({ message: "Forbidden" }, { status: 403 });
    if (expire && token !== "Bearer renewed" || retryStillExpired) {
      return Response.json({ code: "TOKEN_EXPIRED" }, { status: 401 });
    }
    return Response.json({ saved: true });
  });

  const form = new FormData();
  form.append("title", "Example");
  const results = await Promise.all([apiRequest("posts"), apiRequest("create_post", "POST", form)]);
  assert.ok(results.every((result) => result.success));
  assert.equal(calls.filter((call) => call.path === "/refresh").length, 1);
  const writes = calls.filter((call) => call.path === "/create_post");
  assert.deepEqual(writes.map((call) => [call.method, call.token]), [["POST", "Bearer expired"], ["POST", "Bearer renewed"]]);
  assert.ok(writes.every((call) => call.body === form));
  assert.equal(storage.getItem("acTk"), JSON.stringify("renewed"));

  assert.equal((await apiRequest("forbidden")).status, 403);
  assert.equal(storage.getItem("acTk"), JSON.stringify("renewed"));
  storage.setItem("acTk", JSON.stringify("expired"));
  refreshStatus = 401;
  const rejected = await apiRequest("create_post", "POST", form);
  assert.equal(rejected.code, "SESSION_EXPIRED");
  assert.equal(storage.getItem("acTk"), null);
  assert.equal(calls.filter((call) => call.path === "/create_post").length, 3);

  storage.setItem("acTk", JSON.stringify("expired"));
  refreshStatus = 200;
  retryStillExpired = true;
  const start = calls.length;
  assert.equal((await apiRequest("posts")).code, "TOKEN_EXPIRED");
  assert.deepEqual(calls.slice(start).map((call) => call.path), ["/posts", "/refresh", "/posts"]);

  const tokenFor = (id) => "header." + Buffer.from(JSON.stringify({ id })).toString("base64url") + ".signature";
  storage.setItem("acTk", JSON.stringify(tokenFor("first-user")));
  const refreshedAccount = tokenFor("different-user");
  const accountRequests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const path = new URL(url, "http://fixture.invalid").pathname.replace("/api/auth/", "/");
    accountRequests.push(path);
    return path === "/refresh"
      ? Response.json({ acTk: refreshedAccount })
      : Response.json({ code: "TOKEN_EXPIRED" }, { status: 401 });
  });
  assert.equal((await apiRequest("create_post", "POST", form)).code, "SESSION_EXPIRED");
  assert.deepEqual(accountRequests, ["/create_post", "/refresh"]);
  assert.equal(storage.getItem("acTk"), null);

  expire = false;
  retryStillExpired = false;
  t.mock.method(globalThis, "fetch", async () => { throw new Error("network interrupted"); });
  assert.equal((await apiRequest("create_post", "POST", form)).status, 503);
});
