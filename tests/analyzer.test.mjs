import test from "node:test";
import assert from "node:assert/strict";
import { analyze, extractLinks, hostMatches } from "../lib/analyzer.mjs";
import { validateScan, runBatch, readJson, sameOrigin } from "../lib/api.mjs";
import { lookupReputation } from "../lib/reputation.mjs";
import { csvCell, resultsCsv } from "../lib/export.mjs";
test("blank and oversized input is rejected", () => {
  for (const v of ["", null, " ".repeat(3), "x".repeat(10001)])
    assert.throws(() => analyze(v));
});
test("reference host matching uses a dot boundary", () => {
  assert.ok(hostMatches("www.amazon.in", "amazon.in"));
  assert.ok(!hostMatches("notamazon.in", "amazon.in"));
  assert.ok(!hostMatches("amazon.in.evil.example", "amazon.in"));
});
test("claimed brand plus misleading subdomain triggers concern", () => {
  const r = analyze(
    "Amazon: Verify your password immediately at https://amazon.in.evil.example",
  );
  assert.equal(r.level, "High concern");
  assert.equal(r.domains[0].host, "amazon.in.evil.example");
  assert.ok(r.signals.some((s) => s.id === "claim-domain"));
});
test("userinfo never becomes the destination", () => {
  const r = analyze("Microsoft visit https://microsoft.com@evil.example/login");
  assert.equal(r.domains[0].host, "evil.example");
  assert.ok(r.signals.some((s) => s.id === "userinfo"));
});
test("brand in a URL is not silently treated as a claimed brand", () => {
  const r = analyze("https://amazon.in.evil.example");
  assert.deepEqual(r.claims, []);
  assert.equal(r.domains[0].status, "Unverified");
});
test("user can supply the claimed brand for a URL-only scan", () => {
  const r = analyze("https://evil.example", { claimedBrand: "Amazon" });
  assert.equal(r.claimSource, "User selected");
  assert.equal(r.domains[0].status, "Mismatch");
});
test("reference match does not produce a safe verdict", () => {
  const r = analyze("Amazon: Visit https://www.amazon.in/orders");
  assert.equal(r.domains[0].status, "Reference match");
  assert.equal(r.level, "Unverified");
});
test("mixed links retain independent destination evidence", () => {
  const r = analyze("Amazon visit https://amazon.in and https://evil.example");
  assert.deepEqual(
    r.domains.map((d) => d.status),
    ["Reference match", "Mismatch"],
  );
  assert.ok(r.score >= 40);
});
test("multiple claims are retained without implying every brand matches", () => {
  const r = analyze("Amazon and Google https://amazon.in");
  assert.deepEqual(r.domains[0].matchedBrands, ["Amazon"]);
  assert.deepEqual(r.domains[0].unmatchedBrands, ["Google"]);
});
test("simple safety advice is not treated as an OTP request", () => {
  const r = analyze("Never share your OTP or password with anyone.");
  assert.ok(!r.signals.some((s) => s.id === "secret-request"));
});
test("positive request after safety advice is still detected", () => {
  const r = analyze("Never share your OTP. Send your PIN immediately.");
  assert.ok(r.signals.some((s) => s.id === "secret-request"));
});
test("email addresses are not parsed as website links", () => {
  assert.equal(
    extractLinks("Contact help@example.com for information").length,
    0,
  );
});
test("bare hosts and closing punctuation are parsed", () => {
  const r = analyze("Visit www.example.com/help, or https://test.example/ok.");
  assert.deepEqual(
    r.domains.map((d) => d.host),
    ["www.example.com", "test.example"],
  );
});
test("IP destinations and insecure schemes produce signals", () => {
  const r = analyze("visit http://127.0.0.1/");
  assert.ok(r.signals.some((s) => s.id === "ip"));
  assert.ok(r.signals.some((s) => s.id === "http"));
});
test("punycode is exposed for inspection", () => {
  const r = analyze("https://xn--pple-43d.com");
  assert.ok(r.signals.some((s) => s.id === "punycode"));
});
test("duplicates do not inflate rule scores", () => {
  const a = analyze("Amazon http://evil.example"),
    b = analyze("Amazon http://evil.example http://another.example");
  assert.equal(a.score, b.score);
});
test("shortener destinations stay unknown", () => {
  const r = analyze("https://bit.ly/example");
  assert.ok(r.signals.some((s) => s.id === "shortener"));
});
test("high total rule weight is capped but retained", () => {
  const r = analyze(
    "Amazon: You won a lottery! Pay a fee immediately and send OTP at http://amazon.in@evil.example",
  );
  assert.equal(r.score, 100);
  assert.ok(r.rawScore > 100);
});
test("maximum links per message is enforced", () => {
  assert.throws(() =>
    analyze(
      Array.from({ length: 21 }, (_, i) => `https://a${i}.example`).join(" "),
    ),
  );
});
test("batch keeps successes when a row is invalid", () => {
  const r = runBatch({ items: ["Hello", "", "https://example.com"] });
  assert.equal(r.length, 3);
  assert.ok(r[0].result);
  assert.ok(r[1].error);
  assert.ok(r[2].result);
});
test("batch size bounds are enforced", () => {
  assert.throws(() => runBatch({ items: [] }));
  assert.throws(() => runBatch({ items: Array(26).fill("x") }));
});
test("API validates types and channels", () => {
  assert.throws(() => validateScan({ text: 123 }));
  assert.throws(() => validateScan({ text: "hello", reputation: "true" }));
  assert.throws(() => validateScan({ text: "hello", channel: "invalid" }));
  assert.equal(validateScan({ text: "hello" }).reputation, false);
});
test("bounded JSON reader rejects malformed bodies and excessive bytes", async () => {
  const req = (s) =>
    new Request("https://app.example/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: s,
    });
  assert.deepEqual(await readJson(req('{"ok":1}')), { ok: 1 });
  await assert.rejects(() => readJson(req("{broken")));
  await assert.rejects(() => readJson(req('{"ok":1}'), 2));
});
test("JSON content type is required", async () => {
  await assert.rejects(() =>
    readJson(
      new Request("https://app.example", { method: "POST", body: "{}" }),
    ),
  );
});
test("cross-origin browser calls are rejected", () => {
  assert.equal(
    sameOrigin(
      new Request("https://app.example/api", {
        headers: { origin: "https://evil.example" },
      }),
    ),
    false,
  );
  assert.equal(
    sameOrigin(
      new Request("https://app.example/api", {
        headers: { origin: "https://app.example" },
      }),
    ),
    true,
  );
});
test("CSV export neutralizes formula injection", () => {
  assert.equal(csvCell("=SUM(A1)"), '"\'=SUM(A1)"');
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.ok(resultsCsv([analyze("=1+1")]).includes('"\'=1+1"'));
});
test("external lookup is disabled without credentials", async () => {
  let called = false;
  const r = await lookupReputation([], "", () => {
    called = true;
  });
  assert.equal(r.status, "not-configured");
  assert.equal(called, false);
});
test("external lookup does not transmit query tokens or credentials", async () => {
  let called = false;
  const r = await lookupReputation(
    [
      { url: "https://example.com/?token=private", host: "example.com" },
      { url: "https://user:pass@example.com/", host: "example.com" },
    ],
    "test",
    () => {
      called = true;
    },
  );
  assert.equal(called, false);
  assert.ok(r.reports.every((x) => x.status === "skipped-private-url"));
});
test("external lookup targets only the fixed reputation service", async () => {
  let target;
  const r = await lookupReputation(
    [{ url: "https://example.com/path", host: "example.com" }],
    "test",
    async (url) => {
      target = url;
      return Response.json({
        data: {
          attributes: {
            last_analysis_stats: { malicious: 2, suspicious: 1 },
            last_analysis_date: 1700000000,
          },
        },
      });
    },
  );
  assert.ok(target.startsWith("https://www.virustotal.com/api/v3/urls/"));
  assert.equal(r.reports[0].malicious, 2);
});
test("missing external report is not marked safe", async () => {
  const r = await lookupReputation(
    [{ url: "https://example.com/", host: "example.com" }],
    "test",
    async () => new Response("", { status: 404 }),
  );
  assert.equal(r.reports[0].status, "no-report");
});
test("external timeout produces an unavailable report", async () => {
  const r = await lookupReputation(
    [{ url: "https://example.com/", host: "example.com" }],
    "test",
    async () => {
      throw Error("timeout");
    },
  );
  assert.equal(r.reports[0].status, "unavailable");
});
test("external request cap is three URLs", async () => {
  let count = 0;
  await lookupReputation(
    Array.from({ length: 8 }, (_, i) => ({
      url: `https://a${i}.example/`,
      host: `a${i}.example`,
    })),
    "test",
    async () => {
      count++;
      return new Response("", { status: 404 });
    },
  );
  assert.equal(count, 3);
});
