"use client";
import Icon from "./Icon";
import { downloadFile } from "../lib/export.mjs";
export function Badge({ level }) {
  return (
    <span
      className={
        "risk-badge " +
        (level === "High concern"
          ? "danger"
          : level === "Needs caution"
            ? "warn"
            : level === "Some signals"
              ? "mild"
              : "neutral")
      }
    >
      {level}
    </span>
  );
}
export default function Report({ result: r, compact = false }) {
  if (!r)
    return (
      <section className="panel report-empty">
        <div className="panel-head">
          <h2>Your analysis</h2>
          <span className="micro-badge">WAITING FOR INPUT</span>
        </div>
        <div className="empty-art">
          <Icon name="search" size={56} />
        </div>
        <h3>See the reasoning, not just a label.</h3>
        <p>
          Your result will connect the claimed identity,
          <br />
          actual destination, and requested action.
        </p>
        <div className="mini-tags">
          <span>Explainable</span>
          <span>Context-aware rules</span>
        </div>
        <div className="note">
          A concern score is not a probability. A message with no detected
          signals is still unverified.
        </div>
      </section>
    );
  return (
    <section className={"panel report " + (compact ? "compact" : "")}>
      <div className="panel-head">
        <h2>Analysis report</h2>
        <Badge level={r.level} />
      </div>
      <div className="report-score">
        <div
          className={
            "score-ring " +
            (r.score >= 60 ? "danger" : r.score >= 25 ? "warn" : "neutral")
          }
          style={{ "--score": r.score * 3.6 + "deg" }}
        >
          <div>
            <strong>{r.score}</strong>
            <span>/ 100</span>
          </div>
        </div>
        <div>
          <span className="eyebrow">CONCERN SCORE</span>
          <h3>
            {r.level === "Unverified"
              ? "Not enough to establish trust"
              : r.level}
          </h3>
          <p>
            Based on {r.signals.length} detected signal
            {r.signals.length === 1 ? "" : "s"}
            <br />
            Rule weights · Not a probability
          </p>
        </div>
      </div>
      <div className="cda-results">
        <div>
          <span>C</span>
          <small>CLAIM</small>
          <strong>{r.claims.join(", ") || "Not identified"}</strong>
          <p>{r.claimSource}</p>
        </div>
        <div>
          <span>D</span>
          <small>DOMAIN</small>
          <strong>
            {r.domains.length} link{r.domains.length === 1 ? "" : "s"} found
          </strong>
          <p>
            {r.domains.filter((d) => d.status === "Mismatch").length} reference
            mismatches
          </p>
        </div>
        <div>
          <span>A</span>
          <small>ACTION</small>
          <strong>{r.actions[0] || "Not identified"}</strong>
          <p>
            {r.actions.length > 1
              ? "+ " + (r.actions.length - 1) + " more action(s)"
              : "Requested behaviour"}
          </p>
        </div>
      </div>
      {r.domains.length > 0 && (
        <div className="report-section">
          <h3>Destination inspection</h3>
          {r.domains.map((d, i) => (
            <details className="domain-detail" key={i}>
              <summary>
                <code>{d.host}</code>
                <span className="tag">{d.status}</span>
              </summary>
              <dl>
                <dt>Input link (not clickable)</dt>
                <dd>{d.raw}</dd>
                <dt>Protocol</dt>
                <dd>{d.protocol || "Unknown"}</dd>
                <dt>Path</dt>
                <dd>{d.path || "Unknown"}</dd>
                <dt>Reference match</dt>
                <dd>{d.matchedBrands?.join(", ") || "None"}</dd>
              </dl>
            </details>
          ))}
        </div>
      )}
      <div className="report-section">
        <h3>Why this result?</h3>
        {r.signals.length ? (
          r.signals.map((s) => (
            <div className="signal" key={s.id}>
              <div>
                <Icon name="alert" size={16} />
                <strong>{s.title}</strong>
                <span>+{s.weight}</span>
              </div>
              <p>{s.detail}</p>
              <code>{s.evidence}</code>
            </div>
          ))
        ) : (
          <p className="muted">
            No configured warning rules matched. This does not establish that
            the message is genuine.
          </p>
        )}
        {r.rawScore > 100 && (
          <small className="muted">
            Combined rule weights: {r.rawScore}; displayed score capped at 100.
          </small>
        )}
      </div>
      {r.actions.length > 1 && (
        <div className="report-section">
          <h3>All requested actions</h3>
          <p>{r.actions.join(" · ")}</p>
        </div>
      )}
      <div className="advice">
        <Icon name="shield" />
        <div>
          <strong>A practical next step</strong>
          <p>{r.advice}</p>
        </div>
      </div>
      <details className="report-section">
        <summary>Evidence gaps & limitations</summary>
        <ul>
          {r.gaps.map((g) => (
            <li key={g}>{g}</li>
          ))}
          <li>
            No website visits, redirect expansion, sender verification or
            malware scanning.
          </li>
          <li>
            English rules can miss other languages, context and new scam
            patterns.
          </li>
        </ul>
      </details>
      <details className="report-section">
        <summary>
          External reputation · {r.reputation.status.replaceAll("-", " ")}
        </summary>
        {r.reputation.reports.map((p, i) => (
          <p key={i}>
            <strong>{p.host}</strong>: {p.status}
            {p.status === "found"
              ? ` · ${p.malicious} malicious / ${p.suspicious} suspicious detections. Report date: ${p.analyzedAt || "Unknown"}`
              : ""}
          </p>
        ))}
        <p>
          {r.reputation.note ||
            "External lookup is optional. No reputation check means the URL has not been checked against a third-party report."}
        </p>
      </details>
      <div className="report-actions">
        <button
          className="btn secondary"
          onClick={() =>
            downloadFile(
              "aslix-report-" + r.id.slice(0, 8) + ".json",
              JSON.stringify(r, null, 2),
            )
          }
        >
          <Icon name="download" size={16} /> JSON report
        </button>
        <button className="btn secondary" onClick={() => window.print()}>
          <Icon name="file" size={16} /> Print / PDF
        </button>
      </div>
      <small className="report-meta">
        {new Date(r.createdAt).toLocaleString()} · {r.engine}
      </small>
    </section>
  );
}
