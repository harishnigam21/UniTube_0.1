import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

test("configured frontend origin survives TLS termination and preserves the origin check", async (t) => {
  const original = process.env.FRONTEND_ORIGIN;
  t.after(() => {
    if (original === undefined) delete process.env.FRONTEND_ORIGIN;
    else process.env.FRONTEND_ORIGIN = original;
  });
  const file = (await readFile(new URL("../src/server/authConfig.ts", import.meta.url), "utf8"))
    .replace('import { backendHost } from "@/config";', 'const backendHost = "http://localhost:5003";');
  const { outputText } = ts.transpileModule(file, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const { sameOrigin, accessCookieOptions } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
  const publicOrigin = "https://app.example.com";
  const proxyRequest = (origin, site = "same-origin") => new Request("http://127.0.0.1:3000/api/auth/login", {
    headers: { origin, host: "app.example.com", "sec-fetch-site": site },
  });

  delete process.env.FRONTEND_ORIGIN;
  assert.equal(sameOrigin(proxyRequest(publicOrigin)), false);
  assert.equal(sameOrigin(new Request("http://localhost:3000/api/auth/login", {
    headers: { origin: "http://localhost:3000", "sec-fetch-site": "same-origin" },
  })), true);

  process.env.FRONTEND_ORIGIN = publicOrigin;
  assert.equal(sameOrigin(proxyRequest(publicOrigin)), true);
  assert.equal(accessCookieOptions(proxyRequest(publicOrigin)).secure, true);
  assert.equal(sameOrigin(proxyRequest("http://app.example.com")), false);
  assert.equal(sameOrigin(proxyRequest("https://other.example.com")), false);
  assert.equal(sameOrigin(proxyRequest(publicOrigin, "cross-site")), false);
  assert.equal(sameOrigin(proxyRequest("http://127.0.0.1:3000")), false);
});
