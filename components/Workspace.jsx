"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Icon from "./Icon";
import Report, { Badge } from "./Report";
import { brands, examples, lessons } from "../lib/catalog.mjs";
import { getSupabase } from "../lib/supabase";
import { downloadFile, resultsCsv } from "../lib/export.mjs";
import { mergeHistory, savedAfterScan } from "../lib/history.mjs";
const nav = [
  ["/", "grid", "Overview"],
  ["/analyzer", "search", "Analyzer"],
  ["/batch", "layers", "Batch scan"],
  ["/history", "clock", "Scan history"],
  ["/learn", "book", "Learning center"],
  ["/settings", "settings", "Settings"],
];
const initialPrefs = { saveHistory: false, dark: false };
const storageKey = "aslix:history:v1";
function validResult(r) {
  return (
    r &&
    typeof r.id === "string" &&
    typeof r.text === "string" &&
    typeof r.score === "number" &&
    Array.isArray(r.claims) &&
    Array.isArray(r.domains) &&
    Array.isArray(r.signals) &&
    Array.isArray(r.actions) &&
    Array.isArray(r.gaps) &&
    r.reputation &&
    Array.isArray(r.reputation.reports)
  );
}
function loadHistory() {
  try {
    const v = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(v) ? v.filter(validResult).slice(0, 200) : [];
  } catch {
    return [];
  }
}
export default function Workspace({ children }) {
  const path = usePathname(),
    router = useRouter();
  const [mobile, setMobile] = useState(false),
    [ready, setReady] = useState(false),
    [prefs, setPrefs] = useState(initialPrefs),
    [history, setHistory] = useState([]),
    [session, setSession] = useState(null),
    [status, setStatus] = useState(null),
    [notice, setNotice] = useState(""),
    [text, setText] = useState(""),
    [channel, setChannel] = useState("Other"),
    [brand, setBrand] = useState(""),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [external, setExternal] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [selected, setSelected] = useState(null),
    [authMode, setAuthMode] = useState("signin"),
    [authBusy, setAuthBusy] = useState(false),
    [deletePending, setDeletePending] = useState(null);
  const userId = useRef(null);
  const loadedUserId = useRef(null);
  const historyRef = useRef([]);
  const pendingOperations = useRef(0);
  function updateHistory(rows) {
    historyRef.current = rows;
    setHistory(rows);
  }
  useEffect(() => {
    let live = true;
    try {
      setPrefs({
        ...initialPrefs,
        ...JSON.parse(localStorage.getItem("aslix:prefs") || "{}"),
      });
    } catch {}
    updateHistory(loadHistory());
    setReady(true);
    fetch("/api/status")
      .then((r) => r.json())
      .then((d) => {
        if (live) setStatus(d);
      })
      .catch(() => {
        if (live)
          setNotice("Service status could not be loaded. Try refreshing.");
      });
    const db = getSupabase();
    let subscription;
    if (db) {
      // INITIAL_SESSION is emitted by the official client too; use one source of truth.
      subscription = db.auth.onAuthStateChange((event, next) => {
        if (live) {
          userId.current = next?.user?.id || null;
          setSession(next);
          if (event === "PASSWORD_RECOVERY") setAuthMode("recovery");
        }
      }).data.subscription;
    }
    return () => {
      live = false;
      subscription?.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = prefs.dark ? "dark" : "light";
    try {
      localStorage.setItem("aslix:prefs", JSON.stringify(prefs));
    } catch {
      setNotice("Your browser blocked preference storage.");
    }
  }, [prefs, ready]);
  useEffect(() => {
    const id = session?.user?.id || null;
    if (id === loadedUserId.current) return;
    loadedUserId.current = id;
    updateHistory([]);
    setSelected(null);
    setResult(null);
    setExternal(false);
    setError("");
    setDeletePending(null);
    setText("");
    setPrefs((previous) => ({ ...previous, saveHistory: false }));
    if (!id) {
      updateHistory(loadHistory());
      return;
    }
    let active = true;
    const db = getSupabase();
    db.from("scans")
      .select("result")
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data, error: e }) => {
        if (!active || userId.current !== id) return;
        if (e)
          setNotice(
            "Cloud history could not load. Check that the database schema has been installed.",
          );
        else
          updateHistory(
            mergeHistory(
              historyRef.current,
              (data || []).map((x) => x.result).filter(validResult),
            ),
          );
      });
    return () => {
      active = false;
    };
  }, [session?.user?.id]);
  useEffect(() => {
    setMobile(false);
    setError("");
  }, [path]);
  function notify(message) {
    setNotice(message);
  }
  async function addResults(results, ownerAtStart) {
    if (userId.current !== ownerAtStart || !results.length) return;
    const next = mergeHistory(results, historyRef.current);
    updateHistory(next);
    if (!prefs.saveHistory) return;
    if (session) {
      const { error: e } = await getSupabase()
        .from("scans")
        .insert(
          results.map((r) => ({
            id: r.id,
            user_id: session.user.id,
            result: r,
          })),
        );
      if (e)
        notify(
          "Analysis succeeded, but cloud saving failed. Export the report to keep it.",
        );
    } else {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify(savedAfterScan(results, loadHistory(), true)),
        );
      } catch {
        notify(
          "Analysis succeeded, but device storage is full or blocked. Export the report.",
        );
      }
    }
  }
  async function scan(e) {
    e?.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    const owner = session?.user?.id || null;
    try {
      const r = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session
            ? { Authorization: "Bearer " + session.access_token }
            : {}),
        },
        body: JSON.stringify({
          text,
          channel,
          claimedBrand: brand,
          reputation: external,
        }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Analysis failed.");
      if (userId.current !== owner) return;
      setResult(data.result);
      await addResults([data.result], owner);
    } catch (e) {
      setError(
        e.name === "TimeoutError"
          ? "Request timed out. Try again without external reputation."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  function useExample(ex) {
    if (busy) {
      notify("Wait for the current analysis to finish.");
      return;
    }
    setText(ex.text);
    setChannel(ex.channel);
    setBrand("");
    setResult(null);
    router.push("/analyzer");
  }
  async function removeScans(id) {
    if (pendingOperations.current) return;
    pendingOperations.current++;
    const owner = session?.user?.id || null;
    try {
      if (session) {
        let q = getSupabase()
          .from("scans")
          .delete()
          .eq("user_id", session.user.id);
        if (id !== "all") q = q.eq("id", id);
        const { error: e } = await q;
        if (e) throw e;
      }
      if (userId.current !== owner) return;
      const next =
        id === "all" ? [] : historyRef.current.filter((r) => r.id !== id);
      updateHistory(next);
      if (!session) {
        if (id === "all") localStorage.removeItem(storageKey);
        else
          localStorage.setItem(
            storageKey,
            JSON.stringify(loadHistory().filter((r) => r.id !== id)),
          );
      }
      setSelected(null);
      setDeletePending(null);
      notify(id === "all" ? "History cleared." : "Scan removed.");
    } catch (e) {
      notify("History could not be deleted: " + e.message);
    } finally {
      pendingOperations.current--;
    }
  }
  async function authenticate(e) {
    e.preventDefault();
    setAuthBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      const db = getSupabase();
      if (!db) throw Error("Cloud accounts are not configured.");
      const credentials = {
        email: String(data.get("email")),
        password: String(data.get("password")),
      };
      if (authMode === "reset") {
        const { error: e } = await db.auth.resetPasswordForEmail(
          credentials.email,
          { redirectTo: window.location.origin + "/settings" },
        );
        if (e) throw e;
        notify(
          "If an account exists for that email, a recovery link will be sent.",
        );
        setAuthMode("signin");
        return;
      }
      if (authMode === "recovery") {
        const { error: e } = await db.auth.updateUser({
          password: credentials.password,
        });
        if (e) throw e;
        notify("Password updated.");
        setAuthMode("signin");
        return;
      }
      const response =
        authMode === "signin"
          ? await db.auth.signInWithPassword(credentials)
          : await db.auth.signUp(credentials);
      if (response.error) throw response.error;
      notify(
        authMode === "signup"
          ? "Account request accepted. If email confirmation is enabled, check your inbox."
          : "Signed in successfully.",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setAuthBusy(false);
    }
  }
  const recent = history.slice(0, 5),
    high = history.filter((r) => r.score >= 60).length,
    caution = history.filter((r) => r.score >= 25 && r.score < 60).length,
    unverified = history.filter((r) => r.score < 25).length;
  const current = nav.find((n) => n[0] === path)?.[2] || "Workspace";
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className={"sidebar " + (mobile ? "open" : "")}>
        <Link className="logo" href="/">
          <span>
            <Icon name="shield" size={25} />
          </span>
          AsliX
        </Link>
        <div className="workspace-label">INTELLIGENCE WORKSPACE</div>
        <nav>
          {nav.map(([href, icon, label]) => (
            <Link
              key={href}
              href={href}
              className={"nav-item " + (path === href ? "active" : "")}
              aria-current={path === href ? "page" : undefined}
            >
              <Icon name={icon} size={19} />
              {label}
              {href === "/analyzer" && <span className="nav-new">CDA</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-card">
          <div className="icon-box">
            <Icon name="spark" />
          </div>
          <strong>
            A little pause.
            <br />A better decision.
          </strong>
          <p>
            Inspect the evidence before
            <br />
            you give a message your trust.
          </p>
          <Link href="/learn">Explore the learning center</Link>
        </div>
        <div className="sidebar-user">
          <span className="avatar">
            <Icon name="user" />
          </span>
          <div>
            <strong>
              {session ? "Personal workspace" : "Guest workspace"}
            </strong>
            <small>
              {session ? "Cloud account connected" : "No account required"}
            </small>
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="sidebar-overlay"
          onClick={() => setMobile(false)}
          aria-label="Close navigation"
        />
      )}
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-button mobile-menu"
              aria-label="Toggle navigation"
              onClick={() => setMobile(!mobile)}
            >
              <Icon name="menu" />
            </button>
            <span>Workspace</span>
            <span className="crumb-slash">/</span>
            <strong>{current}</strong>
          </div>
          <div className="top-actions">
            <span className="engine-pill">
              <span /> CDA engine v1.0
            </span>
            <button
              className="icon-button"
              aria-label={prefs.dark ? "Use light theme" : "Use dark theme"}
              onClick={() => setPrefs({ ...prefs, dark: !prefs.dark })}
            >
              <Icon name="moon" size={18} />
            </button>
            <Link
              href="/settings"
              className="avatar small"
              aria-label="Account settings"
            >
              <Icon name="user" size={18} />
            </Link>
          </div>
        </header>
        <main id="main">
          {notice && (
            <div className="toast" role="status">
              <span>{notice}</span>
              <button
                className="icon-button"
                onClick={() => setNotice("")}
                aria-label="Dismiss notification"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}
          {path === "/" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">YOUR ASLIX OVERVIEW</span>
                  <h1>Clarity before you click.</h1>
                  <p>
                    A thoughtful second look at the messages asking for your
                    trust.
                  </p>
                </div>
                <Link className="btn primary" href="/analyzer">
                  <Icon name="plus" size={18} /> New analysis
                </Link>
              </div>
              <section className="hero-banner">
                <div>
                  <span className="hero-tag">
                    <Icon name="spark" size={14} /> CLAIM · DOMAIN · ACTION
                  </span>
                  <h2>
                    The full picture.
                    <br />
                    Beyond a suspicious link.
                  </h2>
                  <p>
                    Connect what a message claims, where it leads,
                    <br />
                    and what it asks you to do.
                  </p>
                  <Link className="btn hero-btn" href="/analyzer">
                    <Icon name="search" size={17} /> Analyze a message
                  </Link>
                </div>
                <div className="hero-visual" aria-hidden="true">
                  <div className="orbit orbit-one" />
                  <div className="orbit orbit-two" />
                  <div className="hero-shield">
                    <Icon name="shield" size={68} />
                  </div>
                  <span className="orbit-chip claim">
                    C <i>Identity claim</i>
                  </span>
                  <span className="orbit-chip domain">
                    D <i>Actual domain</i>
                  </span>
                  <span className="orbit-chip action">
                    A <i>Requested action</i>
                  </span>
                </div>
              </section>
              <div className="stat-grid">
                {[
                  [
                    "Total analyses",
                    history.length,
                    "Current history",
                    "search",
                    "green",
                  ],
                  [
                    "High concern",
                    high,
                    "60–100 concern points",
                    "alert",
                    "red",
                  ],
                  [
                    "Needs caution",
                    caution,
                    "25–59 concern points",
                    "shield",
                    "amber",
                  ],
                  [
                    "Unverified / few signals",
                    unverified,
                    "Not a safety verdict",
                    "file",
                    "blue",
                  ],
                ].map(([title, value, sub, icon, color]) => (
                  <div className="stat-card" key={title}>
                    <div>
                      <span>{title}</span>
                      <div className={"stat-icon " + color}>
                        <Icon name={icon} size={18} />
                      </div>
                    </div>
                    <strong>{ready ? value : "—"}</strong>
                    <small>{sub}</small>
                  </div>
                ))}
              </div>
              <div className="dashboard-grid">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <h2>Recent analyses</h2>
                      <p>Your latest checks, with the reasoning attached.</p>
                    </div>
                    <Link className="text-link" href="/history">
                      View all
                    </Link>
                  </div>
                  {recent.length ? (
                    <ScanTable
                      rows={recent}
                      onOpen={(r) => {
                        setSelected(r);
                        router.push("/history");
                      }}
                    />
                  ) : (
                    <div className="empty-state">
                      <span className="icon-box">
                        <Icon name="clock" size={24} />
                      </span>
                      <h3>Your first check starts here.</h3>
                      <p>Analyze a message to build your personal overview.</p>
                      <Link className="btn secondary" href="/analyzer">
                        Start an analysis
                      </Link>
                    </div>
                  )}
                </section>
                <section className="panel">
                  <div className="panel-head">
                    <h2>Concern distribution</h2>
                    <Icon name="layers" size={18} />
                  </div>
                  <Distribution values={[high, caution, unverified]} />
                  <div className="chart-legend">
                    {[
                      ["High concern", high, "red"],
                      ["Needs caution", caution, "amber"],
                      ["Unverified / few signals", unverified, "green"],
                    ].map(([n, v, c]) => (
                      <div key={n}>
                        <span className={"dot " + c} />
                        <span>{n}</span>
                        <strong>{v}</strong>
                      </div>
                    ))}
                  </div>
                  <p className="fineprint">
                    Calculated from your actual history. These are rule-based
                    assessments, not confirmed scam counts.
                  </p>
                </section>
              </div>
              <section className="examples-section">
                <div className="section-heading">
                  <h2>Explore with a sample</h2>
                  <span>Fictional scenarios · No real personal details</span>
                </div>
                <div className="sample-grid">
                  {examples.slice(0, 3).map((ex, i) => (
                    <button
                      className="sample-card"
                      key={ex.title}
                      onClick={() => useExample(ex)}
                    >
                      <span className={"sample-icon tone-" + i}>
                        <Icon
                          name={i === 0 ? "alert" : i === 1 ? "lock" : "link"}
                          size={20}
                        />
                      </span>
                      <strong>{ex.title}</strong>
                      <p>{ex.text}</p>
                      <span className="sample-label">
                        {ex.channel} · Load example
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
          {path === "/analyzer" && (
            <>
              <PageHeading
                tag="MESSAGE & URL ANALYSIS"
                title="Look a little closer."
                description="Inspect a message, a link, or both. Understand every signal behind the result."
              />
              <div className="analysis-grid">
                <div>
                  <section className="panel">
                    <div className="panel-head">
                      <h2>What would you like to check?</h2>
                      <span className="micro-badge">CDA ANALYSIS</span>
                    </div>
                    <form onSubmit={scan}>
                      <div className="field-row">
                        <label>
                          Message source
                          <select
                            value={channel}
                            disabled={busy}
                            onChange={(e) => {
                              setChannel(e.target.value);
                              setResult(null);
                            }}
                          >
                            {[
                              "Other",
                              "SMS",
                              "Email",
                              "WhatsApp",
                              "Social media",
                            ].map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Claimed brand
                          <select
                            value={brand}
                            disabled={busy}
                            onChange={(e) => {
                              setBrand(e.target.value);
                              setResult(null);
                            }}
                          >
                            <option value="">Auto-detect</option>
                            {brands.map((b) => (
                              <option key={b.name}>{b.name}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <label className="input-label" htmlFor="message">
                        Message or website address
                      </label>
                      <textarea
                        id="message"
                        value={text}
                        disabled={busy}
                        onChange={(e) => {
                          setText(e.target.value);
                          setResult(null);
                        }}
                        maxLength={10000}
                        rows={8}
                        required
                        placeholder="Paste an SMS, email, WhatsApp message or URL here…"
                      />
                      <div className="input-footer">
                        <span>
                          {text.length.toLocaleString()} / 10,000 characters
                        </span>
                        <button
                          type="button"
                          className="text-link"
                          disabled={busy}
                          onClick={() => {
                            setText("");
                            setResult(null);
                            setError("");
                          }}
                        >
                          Clear
                        </button>
                      </div>
                      <label className="check-label">
                        <input
                          type="checkbox"
                          checked={external}
                          disabled={
                            busy || !status?.reputationConfigured || !session
                          }
                          onChange={(e) => setExternal(e.target.checked)}
                        />
                        <span>
                          Include external reputation
                          <small>
                            {!status?.reputationConfigured
                              ? "Not configured — add a server API key to enable."
                              : !session
                                ? "Sign in to use external checks."
                                : "Sends up to 3 URL paths to VirusTotal. Query strings and credential URLs are skipped. Limit: 3 requests/day."}
                          </small>
                        </span>
                      </label>
                      <div className="privacy-caption">
                        <Icon name="lock" size={14} /> Processed by this app’s
                        backend. Links are never opened.
                      </div>
                      <button
                        className="btn primary full"
                        type="submit"
                        disabled={busy || !text.trim()}
                      >
                        <Icon name="search" size={18} />
                        {busy ? "Analyzing…" : "Analyze message"}
                      </button>
                      {error && (
                        <p className="error" role="alert">
                          {error}
                        </p>
                      )}
                      <p className="fineprint">
                        {prefs.saveHistory
                          ? session
                            ? "Results will be saved to your cloud account."
                            : "Results will be saved in this browser."
                          : "History stays in memory for this session. Enable saving in Settings to keep it."}
                      </p>
                    </form>
                  </section>
                  <div className="example-pills">
                    <span>Try a sample</span>
                    {examples.map((ex) => (
                      <button key={ex.title} onClick={() => useExample(ex)}>
                        {ex.title}
                      </button>
                    ))}
                  </div>
                  <section className="panel method-mini">
                    <span className="eyebrow">A DIFFERENT WAY TO CHECK</span>
                    <h2>Three parts. One connected analysis.</h2>
                    <div>
                      {[
                        ["C", "Claim", "Who does it claim to be?"],
                        ["D", "Domain", "Where does it really lead?"],
                        ["A", "Action", "What does it ask you to do?"],
                      ].map(([letter, title, desc]) => (
                        <article key={letter}>
                          <span>{letter}</span>
                          <strong>{title}</strong>
                          <p>{desc}</p>
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
                <Report result={result} />
              </div>
            </>
          )}
          {path === "/batch" && (
            <BatchScanner
              key={session?.user?.id || "guest"}
              session={session}
              addResults={addResults}
              notify={notify}
              saving={prefs.saveHistory}
            />
          )}
          {path === "/history" && (
            <>
              <PageHeading
                tag="YOUR ANALYSIS LOG"
                title="Every check, in context."
                description={
                  session
                    ? "Your cloud account history plus results from this session."
                    : "Your browser history plus results from this session."
                }
              />
              <div className="history-tools">
                <div className="search-field">
                  <Icon name="search" size={17} />
                  <input
                    aria-label="Search history"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search messages, brands, domains…"
                  />
                </div>
                <select
                  aria-label="Filter by concern"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {[
                    "All",
                    "High concern",
                    "Needs caution",
                    "Some signals",
                    "Unverified",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <button
                  className="btn secondary"
                  disabled={!history.length}
                  onClick={() =>
                    downloadFile(
                      "aslix-history.csv",
                      resultsCsv(history),
                      "text/csv",
                    )
                  }
                >
                  <Icon name="download" size={16} /> Export CSV
                </button>
                <button
                  className="btn secondary danger-text"
                  disabled={!history.length}
                  onClick={() => setDeletePending("all")}
                >
                  <Icon name="trash" size={16} /> Clear history
                </button>
              </div>
              <section className="panel history-panel">
                <ScanTable
                  rows={history.filter(
                    (r) =>
                      (filter === "All" || r.level === filter) &&
                      [r.text, ...r.claims, ...r.domains.map((d) => d.host)]
                        .join(" ")
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                  )}
                  onOpen={setSelected}
                  onDelete={(r) => setDeletePending(r.id)}
                />
              </section>
              <p className="fineprint">
                Showing up to 200 recent results. Export before clearing. Cloud
                and guest histories are kept separate.
              </p>
              {selected && (
                <div className="selected-report">
                  <div className="section-heading">
                    <h2>Selected analysis</h2>
                    <button
                      className="text-link"
                      onClick={() => setSelected(null)}
                    >
                      Close report
                    </button>
                  </div>
                  <div className="original-message">
                    <strong>Original message</strong>
                    <p>{selected.text}</p>
                  </div>
                  <Report result={selected} />
                </div>
              )}
            </>
          )}
          {path === "/learn" && <Learning />}
          {path === "/settings" && (
            <>
              <PageHeading
                tag="WORKSPACE PREFERENCES"
                title="Your workspace. Your choice."
                description="Control saved history, appearance, and optional cloud features."
              />
              <div className="settings-grid">
                <div>
                  <section className="panel settings-card">
                    <h2>Privacy & appearance</h2>
                    <label className="setting-row">
                      <div>
                        <strong>Save future scan history</strong>
                        <p>
                          {session
                            ? "Store messages and results in your Supabase account."
                            : "Store messages and results in this browser on this device."}{" "}
                          Turning this off does not delete existing history.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefs.saveHistory}
                        onChange={(e) =>
                          setPrefs({ ...prefs, saveHistory: e.target.checked })
                        }
                      />
                    </label>
                    <label className="setting-row">
                      <div>
                        <strong>Dark appearance</strong>
                        <p>A softer workspace for late-night checks.</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefs.dark}
                        onChange={(e) =>
                          setPrefs({ ...prefs, dark: e.target.checked })
                        }
                      />
                    </label>
                    <p className="note">
                      Avoid pasting real passwords or OTPs. Use placeholders
                      when analyzing sensitive messages. Saved reports contain
                      your original text.
                    </p>
                  </section>
                  <section className="panel settings-card">
                    <h2>Engine & integrations</h2>
                    <div className="integration">
                      <span className="icon-box">
                        <Icon name="shield" />
                      </span>
                      <div>
                        <strong>Claim–Domain–Action engine</strong>
                        <p>Transparent rule-based analysis · v1.0</p>
                      </div>
                      <span className="tag">Included</span>
                    </div>
                    <div className="integration">
                      <span className="icon-box">
                        <Icon name="user" />
                      </span>
                      <div>
                        <strong>Supabase accounts & database</strong>
                        <p>Email login and user-isolated cloud history</p>
                      </div>
                      <span className="tag">
                        {status?.cloudConfigured
                          ? "Configured"
                          : "Setup required"}
                      </span>
                    </div>
                    <div className="integration">
                      <span className="icon-box">
                        <Icon name="link" />
                      </span>
                      <div>
                        <strong>VirusTotal URL reputation</strong>
                        <p>Existing reports only · Requires login</p>
                      </div>
                      <span className="tag">
                        {status?.reputationConfigured
                          ? "Configured"
                          : "Setup required"}
                      </span>
                    </div>
                    <p className="fineprint">
                      Configured means environment variables are present; it
                      does not verify credentials or connectivity.
                    </p>
                  </section>
                </div>
                <section className="panel settings-card">
                  <h2>
                    {session ? "Your cloud account" : "Connect your workspace"}
                  </h2>
                  {session && authMode === "recovery" ? (
                    <form onSubmit={authenticate} className="auth-form">
                      <p className="muted">
                        Choose a new password for your account.
                      </p>
                      <label>
                        New password
                        <input
                          type="password"
                          name="password"
                          minLength={8}
                          autoComplete="new-password"
                          required
                        />
                      </label>
                      <button className="btn primary full" disabled={authBusy}>
                        {authBusy ? "Updating…" : "Update password"}
                      </button>
                      {error && (
                        <p className="error" role="alert">
                          {error}
                        </p>
                      )}
                    </form>
                  ) : session ? (
                    <>
                      <div className="account-summary">
                        <span className="avatar">
                          <Icon name="user" size={25} />
                        </span>
                        <strong>{session.user.email}</strong>
                        <Badge level="Connected" />
                      </div>
                      <p className="muted">
                        Cloud history is isolated by database row-level
                        security. Guest history is not uploaded automatically.
                      </p>
                      <button
                        className="btn secondary full"
                        onClick={async () => {
                          const { error: e } =
                            await getSupabase().auth.signOut();
                          if (e) notify(e.message);
                        }}
                      >
                        Sign out
                      </button>
                    </>
                  ) : status?.cloudConfigured ? (
                    <>
                      <div className="segmented">
                        <button
                          className={authMode === "signin" ? "active" : ""}
                          onClick={() => setAuthMode("signin")}
                        >
                          Sign in
                        </button>
                        <button
                          className={authMode === "signup" ? "active" : ""}
                          onClick={() => setAuthMode("signup")}
                        >
                          Create account
                        </button>
                      </div>
                      <form onSubmit={authenticate} className="auth-form">
                        <label>
                          Email
                          <input
                            type="email"
                            name="email"
                            autoComplete="email"
                            required
                          />
                        </label>
                        {authMode !== "reset" && (
                          <label>
                            Password
                            <input
                              type="password"
                              name="password"
                              minLength={8}
                              autoComplete={
                                authMode === "signin"
                                  ? "current-password"
                                  : "new-password"
                              }
                              required
                            />
                          </label>
                        )}
                        <button
                          className="btn primary full"
                          disabled={authBusy}
                        >
                          {authBusy
                            ? "Please wait…"
                            : authMode === "signin"
                              ? "Sign in"
                              : authMode === "reset"
                                ? "Send recovery link"
                                : "Create account"}
                        </button>
                        {authMode === "signin" && (
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              setError("");
                              setAuthMode("reset");
                            }}
                          >
                            Forgot your password?
                          </button>
                        )}
                        {error && (
                          <p className="error" role="alert">
                            {error}
                          </p>
                        )}
                      </form>
                    </>
                  ) : (
                    <>
                      <div className="empty-state compact-empty">
                        <span className="icon-box">
                          <Icon name="user" size={28} />
                        </span>
                        <h3>Guest mode is ready.</h3>
                        <p>
                          Scan messages, use batch analysis, download reports,
                          and save history on this device without an account.
                        </p>
                      </div>
                      <div className="note">
                        Cloud login becomes available after the owner connects
                        Supabase using the included setup guide.
                      </div>
                    </>
                  )}
                </section>
              </div>
            </>
          )}
          {children}
          <footer>
            <span>
              <Icon name="shield" size={14} /> AsliX · Clarity before you
              click.
            </span>
            <span>Explainable rules · No trained ML model connected</span>
          </footer>
        </main>
      </div>
      {deletePending && (
        <div className="modal-backdrop">
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") setDeletePending(null);
              if (event.key === "Tab") {
                const buttons = event.currentTarget.querySelectorAll("button");
                const first = buttons[0],
                  last = buttons[buttons.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first.focus();
                }
              }
            }}
          >
            <h2 id="delete-title">
              {deletePending === "all"
                ? "Clear scan history?"
                : "Delete this scan?"}
            </h2>
            <p>
              This removes saved results from{" "}
              {session ? "your cloud account" : "this browser"} and this
              session. Export anything you want to keep first.
            </p>
            <div className="button-row">
              <button
                autoFocus
                className="btn secondary"
                onClick={() => setDeletePending(null)}
              >
                Cancel
              </button>
              <button
                className="btn danger-btn"
                onClick={() => removeScans(deletePending)}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
function PageHeading({ tag, title, description }) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{tag}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
    </div>
  );
}
function ScanTable({ rows, onOpen, onDelete }) {
  if (!rows.length)
    return (
      <div className="empty-state">
        <span className="icon-box">
          <Icon name="search" size={24} />
        </span>
        <h3>No analyses to show.</h3>
        <p>Run a scan or adjust your search and filters.</p>
      </div>
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Message</th>
            <th>Assessment</th>
            <th>Score</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <button className="table-message" onClick={() => onOpen(r)}>
                  {r.text}
                </button>
                <small>
                  {r.channel} · {new Date(r.createdAt).toLocaleDateString()}
                </small>
              </td>
              <td>
                <Badge level={r.level} />
              </td>
              <td className="score-cell">
                {r.score}
                <small>/100</small>
              </td>
              <td>
                <div className="table-actions">
                  <button className="text-link" onClick={() => onOpen(r)}>
                    View
                  </button>
                  {onDelete && (
                    <button
                      className="icon-button"
                      aria-label="Delete scan"
                      onClick={() => onDelete(r)}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Distribution({ values }) {
  const total = values.reduce((a, b) => a + b, 0);
  let offset = 0;
  return (
    <div className="distribution">
      <svg
        viewBox="0 0 180 180"
        role="img"
        aria-label={
          total ? `Concern distribution across ${total} scans` : "No scans yet"
        }
      >
        <circle
          cx="90"
          cy="90"
          r="66"
          fill="none"
          stroke="var(--line)"
          strokeWidth="17"
        />
        {values.map((value, i) => {
          const length = total ? (value / total) * 414.69 : 0;
          const previous = offset;
          offset += length;
          return (
            <circle
              key={i}
              cx="90"
              cy="90"
              r="66"
              fill="none"
              stroke={["#cf786b", "#d8b26c", "#6eaa8b"][i]}
              strokeWidth="17"
              strokeDasharray={`${length} ${414.69 - length}`}
              strokeDashoffset={-previous}
              transform="rotate(-90 90 90)"
            />
          );
        })}
        <text
          x="90"
          y="88"
          textAnchor="middle"
          fill="var(--ink)"
          fontSize="31"
          fontWeight="600"
        >
          {total}
        </text>
        <text
          x="90"
          y="109"
          textAnchor="middle"
          fill="var(--muted)"
          fontSize="11"
        >
          TOTAL CHECKS
        </text>
      </svg>
    </div>
  );
}
function BatchScanner({ session, addResults, notify, saving }) {
  const [input, setInput] = useState(""),
    [results, setResults] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [selected, setSelected] = useState(null);
  const lines = input
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  async function run(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSelected(null);
    const owner = session?.user?.id || null;
    try {
      const r = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: lines }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Batch scan failed.");
      setResults(data.results);
      const successes = data.results
        .filter((x) => x.result)
        .map((x) => x.result);
      await addResults(successes, owner);
      notify(`${successes.length} of ${lines.length} messages analyzed.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      if (f.size > 250000) throw Error("Use a text file under 250 KB.");
      const t = await f.text();
      setInput(t);
      setError("");
    } catch (e) {
      setError(e.message);
    }
    e.target.value = "";
  }
  return (
    <>
      <PageHeading
        tag="BATCH ANALYSIS"
        title="More messages. Same clarity."
        description="Check up to 25 messages in one request, with a separate explanation for each."
      />
      <section className="panel">
        <div className="panel-head">
          <h2>Messages to inspect</h2>
          <label className="btn secondary upload-label">
            <Icon name="file" size={16} /> Import .txt
            <input type="file" accept=".txt,text/plain" onChange={upload} />
          </label>
        </div>
        <form onSubmit={run}>
          <label className="input-label" htmlFor="batch-input">
            One message or URL per line
          </label>
          <textarea
            id="batch-input"
            rows={9}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={250000}
            placeholder={
              "Paste the first message here…\nPaste the next message on a new line…"
            }
            required
          />
          <div className="input-footer">
            <span>{lines.length} / 25 messages</span>
            <button
              type="button"
              className="text-link"
              onClick={() => setInput(examples.map((x) => x.text).join("\n"))}
            >
              Load sample batch
            </button>
          </div>
          <div className="batch-footer">
            <p className="fineprint">
              Each line is analyzed independently. External reputation is not
              used in batch mode.{" "}
              {saving
                ? "Saving is enabled."
                : "Results remain in session memory."}
            </p>
            <button
              className="btn primary"
              disabled={busy || !lines.length || lines.length > 25}
            >
              {busy ? "Analyzing batch…" : "Analyze batch"}
              <Icon name="layers" size={17} />
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </form>
      </section>
      {results.length > 0 && (
        <section className="panel batch-results">
          <div className="panel-head">
            <h2>Batch results</h2>
            <button
              className="btn secondary"
              onClick={() =>
                downloadFile(
                  "aslix-batch.csv",
                  resultsCsv(
                    results.filter((x) => x.result).map((x) => x.result),
                  ),
                  "text/csv",
                )
              }
            >
              <Icon name="download" size={16} /> Export CSV
            </button>
          </div>
          <ScanTable
            rows={results.filter((x) => x.result).map((x) => x.result)}
            onOpen={setSelected}
          />
          {results
            .filter((x) => x.error)
            .map((x) => (
              <p key={x.index} className="error">
                Line {x.index + 1}: {x.error}
              </p>
            ))}
        </section>
      )}
      {selected && (
        <div className="selected-report">
          <div className="original-message">
            <strong>Original message</strong>
            <p>{selected.text}</p>
          </div>
          <Report result={selected} />
        </div>
      )}
    </>
  );
}
function Learning() {
  const [answers, setAnswers] = useState({});
  return (
    <>
      <PageHeading
        tag="THE LEARNING CENTER"
        title="Build your instinct for trust."
        description="Small lessons that help you recognize the details worth questioning."
      />
      <div className="learning-grid">
        {lessons.map((l, i) => (
          <section className="panel lesson" key={l.id}>
            <span className="lesson-number">0{i + 1}</span>
            <span className="eyebrow">{l.tag}</span>
            <h2>{l.title}</h2>
            <p>{l.body}</p>
            <div className="quiz">
              <strong>{l.question}</strong>
              {l.answers.map((a, j) => (
                <button
                  className={answers[l.id] === j ? "chosen" : ""}
                  key={a}
                  onClick={() => setAnswers({ ...answers, [l.id]: j })}
                >
                  {a}
                  {answers[l.id] === j && (
                    <Icon
                      name={j === l.correct ? "check" : "close"}
                      size={16}
                    />
                  )}
                </button>
              ))}
              {answers[l.id] !== undefined && (
                <p
                  className={answers[l.id] === l.correct ? "correct" : "error"}
                  role="status"
                >
                  {answers[l.id] === l.correct
                    ? "Correct. That is the key distinction."
                    : "Not quite. Try another answer and reread the explanation."}
                </p>
              )}
            </div>
          </section>
        ))}
      </div>
      <section className="panel research-note">
        <Icon name="book" size={28} />
        <div>
          <h2>Understand the limits of the tool, too.</h2>
          <p>
            AsliX v1 uses transparent rules, not a trained ML classifier.
            Its reference registry is limited, English text rules can misread
            context, and a low score does not prove safety. Research-grade
            accuracy requires a representative labelled dataset and held-out
            evaluation.
          </p>
        </div>
      </section>
    </>
  );
}
