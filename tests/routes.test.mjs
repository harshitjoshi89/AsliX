import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/batch/route.js";
import { GET } from "../app/api/status/route.js";
import { POST as analyzePost } from "../app/api/analyze/route.js";
const request = (body) =>
  new Request("https://app.example/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
test("single analysis route produces explained result", async () => {
  const r = await analyzePost(
    request({
      text: "Amazon verify password immediately at https://evil.example",
    }),
  );
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.result.level, "High concern");
  assert.ok(body.result.signals.length);
});
test("single analysis route reports link limit as HTTP 400", async () => {
  const r = await analyzePost(
    request({
      text: Array.from({ length: 21 }, (_, i) => `https://a${i}.example`).join(
        " ",
      ),
    }),
  );
  assert.equal(r.status, 400);
});
test("single analysis route rejects malformed typed input", async () => {
  const r = await analyzePost(request({ text: 5 }));
  assert.equal(r.status, 400);
});
test("single analysis route rejects cross origin before processing", async () => {
  const r = await analyzePost(
    new Request("https://app.example/api/analyze", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    }),
  );
  assert.equal(r.status, 403);
});
test("batch route returns a real JSON response with per-item results", async () => {
  const r = await POST(
    new Request("https://app.example/api/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: ["Hello", ""] }),
    }),
  );
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.ok(body.results[0].result);
  assert.ok(body.results[1].error);
  assert.equal(r.headers.get("cache-control"), "no-store");
});
test("batch route rejects oversized batch with HTTP 400", async () => {
  const r = await POST(
    new Request("https://app.example/api/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: Array(26).fill("hi") }),
    }),
  );
  assert.equal(r.status, 400);
});
test("batch route rejects hostile browser origin with HTTP 403", async () => {
  const r = await POST(
    new Request("https://app.example/api/batch", {
      method: "POST",
      headers: {
        origin: "https://other.example",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
  );
  assert.equal(r.status, 403);
});
test("status response does not contain credentials", async () => {
  const r = await GET();
  const json = await r.json();
  assert.deepEqual(Object.keys(json).sort(), [
    "cloudConfigured",
    "engine",
    "model",
    "reputationConfigured",
  ]);
});
