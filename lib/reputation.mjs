export async function lookupReputation(domains, key, fetcher = fetch) {
  if (!key) return { status: "not-configured", reports: [] };
  const reports = [];
  for (const d of domains.filter((d) => d.url).slice(0, 3)) {
    const u = new URL(d.url);
    // Avoid transmitting userinfo, query tokens or fragments to the third party.
    if (u.username || u.password || u.search || u.hash) {
      reports.push({ host: d.host, status: "skipped-private-url" });
      continue;
    }
    if (
      u.hostname === "localhost" ||
      u.hostname.endsWith(".local") ||
      /^[\d.]+$/.test(u.hostname) ||
      u.hostname.startsWith("[")
    ) {
      reports.push({ host: d.host, status: "skipped-local-host" });
      continue;
    }
    try {
      const id = Buffer.from(u.href).toString("base64url");
      const r = await fetcher("https://www.virustotal.com/api/v3/urls/" + id, {
        headers: { "x-apikey": key },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      });
      if (!r.ok) {
        reports.push({
          host: d.host,
          status:
            r.status === 404
              ? "no-report"
              : r.status === 429
                ? "rate-limited"
                : "unavailable",
        });
        continue;
      }
      const data = await r.json();
      const a = data?.data?.attributes;
      const stats = a?.last_analysis_stats;
      if (!stats) {
        reports.push({ host: d.host, status: "unavailable" });
        continue;
      }
      reports.push({
        host: d.host,
        status: "found",
        malicious: Number(stats.malicious) || 0,
        suspicious: Number(stats.suspicious) || 0,
        harmless: Number(stats.harmless) || 0,
        undetected: Number(stats.undetected) || 0,
        analyzedAt: a.last_analysis_date
          ? new Date(a.last_analysis_date * 1000).toISOString()
          : null,
      });
    } catch {
      reports.push({ host: d.host, status: "unavailable" });
    }
  }
  return {
    status: "checked",
    reports,
    note: "Existing third-party reports only. Zero detections is not proof of safety. Up to three URLs checked.",
  };
}
