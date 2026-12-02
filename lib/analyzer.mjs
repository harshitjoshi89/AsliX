import { brands } from "./catalog.mjs";
export const ENGINE_VERSION = "cda-1.0.0";
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (text, term) =>
  new RegExp("\\b" + escapeRegex(term) + "\\b", "i").test(text);
export function hostMatches(host, domain) {
  return host === domain || host.endsWith("." + domain);
}
export function extractLinks(text) {
  const regex =
    /(?:https?:\/\/|www\.)[^\s<>"']+|(?<![\w@])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s<>"']*)?/gi;
  const found = [];
  for (const m of text.matchAll(regex)) {
    const raw = m[0].replace(/[.,;!?)\]}]+$/, "");
    if (text[m.index - 1] === "@") continue;
    if (!found.some((x) => x.raw === raw)) found.push({ raw, start: m.index });
  }
  return found;
}
export function analyze(text, { channel = "Other", claimedBrand = "" } = {}) {
  if (typeof text !== "string" || !text.trim())
    throw new Error("Enter a message or URL.");
  if (text.length > 10000)
    throw new Error("Keep each message under 10,000 characters.");
  text = text.trim();
  const links = extractLinks(text);
  if (links.length > 20)
    throw new Error("Use no more than 20 links per message.");
  let prose = text;
  for (const l of links) prose = prose.replaceAll(l.raw, " ");
  const detected = brands.filter((b) => b.aliases.some((a) => word(prose, a)));
  const selected = brands.find((b) => b.name === claimedBrand);
  const claims = selected ? [selected] : detected;
  const signals = [];
  const signal = (id, title, detail, weight, evidence) => {
    if (!signals.some((s) => s.id === id))
      signals.push({ id, title, detail, weight, evidence });
  };
  const sentences = prose
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  // Suppress straightforward prevention advice, but retain a later positive request.
  const requests = sentences.filter(
    (s) =>
      !/(?:never|do not|don't|won't|will not|should not)\s+(?:ever\s+)?(?:share|send|enter|provide|ask|give|disclose)/i.test(
        s,
      ),
  );
  const actionText = requests.join(" ");
  const sensitive =
    /\b(otp|one.time password|password|pin|cvv|credentials|bank details)\b/i.test(
      actionText,
    ) &&
    /\b(share|send|enter|provide|give|confirm|submit|verify|update|reply|disclose)\b/i.test(
      actionText,
    );
  const payment =
    /\b(pay|payment|transfer|fee|deposit|upi|bank transfer)\b/i.test(
      actionText,
    );
  const account = /\b(login|log in|sign in|verify|update|kyc|reset)\b/i.test(
    actionText,
  );
  const download =
    /\b(download|install|apk|remote access|anydesk|teamviewer)\b/i.test(
      actionText,
    );
  const actions = [];
  if (sensitive) actions.push("Provide sensitive information");
  if (payment) actions.push("Make a payment");
  if (account) actions.push("Access or verify an account");
  if (download) actions.push("Download or install software");
  if (!actions.length && /\b(click|open|visit)\b/i.test(actionText))
    actions.push("Open a link");
  if (sensitive)
    signal(
      "secret-request",
      "Sensitive information requested",
      "A request appears alongside OTP, PIN, password or other sensitive details. Context still matters.",
      35,
      actionText.slice(0, 180),
    );
  if (
    /\b(urgent|immediately|suspended|blocked|within \d+|expires? today|last warning|act now)\b/i.test(
      actionText,
    )
  )
    signal(
      "pressure",
      "Pressure to act",
      "Urgency or account-threat language can reduce time for verification.",
      15,
      actionText.match(
        /.{0,25}(?:urgent|immediately|suspended|blocked|within \d+|expires? today|last warning|act now).{0,40}/i,
      )?.[0],
    );
  if (/\b(won|winner|lottery|free gift|claim.{0,20}prize)\b/i.test(actionText))
    signal(
      "reward",
      "Unexpected reward language",
      "Unsolicited rewards need independent verification.",
      15,
      "Reward or prize wording",
    );
  if (payment && /\b(won|winner|lottery|prize|gift)\b/i.test(actionText))
    signal(
      "advance-fee",
      "Payment tied to a reward",
      "The message pairs a reward with a payment request.",
      25,
      "Payment + reward",
    );
  if (
    download &&
    /\b(apk|remote access|anydesk|teamviewer)\b/i.test(actionText)
  )
    signal(
      "software",
      "Software or remote access request",
      "Installing software or granting remote access can expose your device. Verify the source first.",
      25,
      "Software installation language",
    );
  const domains = links.map(({ raw }) => {
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
      const host = u.hostname.toLowerCase().replace(/\.$/, "");
      if (!["http:", "https:"].includes(u.protocol))
        throw new Error("Unsupported URL");
      const matches = claims.filter((b) =>
        b.domains.some((d) => hostMatches(host, d)),
      );
      const mismatch = claims.filter((b) => !matches.includes(b));
      if (claims.length && !matches.length)
        signal(
          "claim-domain",
          "Claim and destination differ",
          "The host is outside the limited reference list for the claimed brand. Unlisted partners can also cause this result.",
          40,
          `${claims.map((b) => b.name).join(", ")} → ${host}`,
        );
      if (u.username || u.password)
        signal(
          "userinfo",
          "Brand text before @ can mislead",
          "The host after @ is the actual destination.",
          25,
          host,
        );
      if (host.includes("xn--"))
        signal(
          "punycode",
          "Internationalized hostname",
          "Punycode may represent a legitimate international name or a visual lookalike. Inspect carefully.",
          10,
          host,
        );
      if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":"))
        signal(
          "ip",
          "IP address destination",
          "An IP address obscures a recognisable website identity.",
          15,
          host,
        );
      if (
        ["bit.ly", "tinyurl.com", "t.co", "shorturl.at", "cutt.ly"].some((d) =>
          hostMatches(host, d),
        )
      )
        signal(
          "shortener",
          "Shortened link",
          "The final destination is unknown because redirects are not followed.",
          15,
          host,
        );
      if (u.protocol === "http:")
        signal(
          "http",
          "Unencrypted URL",
          "HTTP does not encrypt the connection. HTTPS would not prove legitimacy.",
          10,
          raw,
        );
      if (
        claims.length &&
        !matches.length &&
        claims.some((b) =>
          b.aliases.some(
            (a) => a.length > 3 && host.includes(a.replace(/ /g, "")),
          ),
        )
      )
        signal(
          "brand-host",
          "Brand name embedded in another host",
          "A brand name inside a hostname does not establish brand ownership.",
          10,
          host,
        );
      return {
        raw,
        url: u.href,
        host,
        protocol: u.protocol.replace(":", ""),
        port: u.port || "default",
        path: u.pathname,
        hasQuery: !!u.search,
        hasCredentials: !!(u.username || u.password),
        status: matches.length
          ? "Reference match"
          : claims.length
            ? "Mismatch"
            : "Unverified",
        matchedBrands: matches.map((b) => b.name),
        unmatchedBrands: mismatch.map((b) => b.name),
      };
    } catch {
      return { raw, host: "Unparseable URL", status: "Invalid", url: null };
    }
  });
  const rawScore = signals.reduce((n, s) => n + s.weight, 0),
    score = Math.min(rawScore, 100);
  const level =
    score >= 60
      ? "High concern"
      : score >= 25
        ? "Needs caution"
        : score > 0
          ? "Some signals"
          : "Unverified";
  const gaps = [];
  if (!claims.length) gaps.push("No supported claimed brand was identified.");
  if (!domains.length) gaps.push("No website link was found.");
  if (!actions.length) gaps.push("No clear requested action was found.");
  if (domains.some((d) => d.status === "Unverified"))
    gaps.push("Unknown domain ownership.");
  gaps.push(
    "Sender identity and website content were not verified.",
    "Reference domains are limited and may omit genuine partners.",
  );
  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    text,
    channel,
    claimedBrand: claimedBrand || null,
    claims: claims.map((b) => b.name),
    claimSource: selected ? "User selected" : "Detected from message",
    actions,
    domains,
    signals,
    score,
    rawScore,
    level,
    coverage: {
      claim: claims.length > 0,
      domain: domains.length > 0,
      action: actions.length > 0,
    },
    gaps,
    engine: ENGINE_VERSION,
    method: "Explainable rules; score is not a probability.",
    advice:
      score >= 25
        ? "Pause before clicking, paying or sharing details. Open the official app independently or contact the organization using a number you already trust."
        : "This result cannot establish safety. Verify the sender and destination independently before acting.",
    reputation: { status: "not-requested", reports: [] },
  };
}
