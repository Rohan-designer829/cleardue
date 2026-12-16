"use client";
import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  LayoutDashboard,
  FileText,
  UsersRound,
  WalletCards,
  ChartColumn,
  History,
  Settings as Gear,
  Search,
  Bell,
  ChevronDown,
  ChevronsUpDown,
  PanelLeft,
  Plus,
  CalendarDays,
  Menu,
  ArrowRight,
  ArrowUpRight,
  Check,
  WifiOff,
  Command,
  Sparkles,
  CircleHelp,
  Building2,
  ChevronsLeft,
  LogOut,
  FlaskConical,
  ArrowLeft,
  RefreshCw,
  ChevronRight,
  ShieldCheck,
  Layers3,
  LoaderCircle,
} from "lucide-react";
import {
  type Session,
  ledger,
  type Row,
  day,
  id,
  money,
  defaults,
  empty,
  totals,
  flows,
  sum,
} from "../lib/model";
import { apply } from "../lib/service";
import { sample } from "../lib/sample";
import {
  Brand,
  Workspace,
  OrgFields,
  read,
  readOrg,
  initials,
  pages,
  useUI,
  Dialog,
  Fail,
  Select,
  type Page,
  type Panel,
  type UI,
  type Modal,
} from "./ui";
import {
  Invoices,
  Customers,
  Payments,
  Actions,
  Reports,
  Activity,
  Settings,
} from "./records";
import { Overview, Trend, Ageing } from "./overview";
import { Panels } from "./forms";
const icons = [
  LayoutDashboard,
  FileText,
  UsersRound,
  WalletCards,
  Sparkles,
  ChartColumn,
  History,
  Gear,
];
const captions = [
  "Track your receivables and stay on top of collections.",
  "Manage invoices, due dates and outstanding balances.",
  "Review customer balances, terms and contact permissions.",
  "Track manual receipts, credits and reversals.",
  "Prioritise overdue accounts and resolve payment blockers.",
  "Review historical balances and scheduled receipts.",
  "Trace changes made across your workspace.",
  "Manage your workspace, members and connections.",
];
const ctas: (Modal | null)[] = [
  "New invoice",
  "New invoice",
  "New customer",
  "Record payment",
  "New case",
  null,
  null,
  null,
];
const sections = [
  Overview,
  Invoices,
  Customers,
  Payments,
  Actions,
  Reports,
  Activity,
  Settings,
];
function Sidebar({ narrow, toggle }: { narrow: boolean; toggle: () => void }) {
  const { data, session, page, go, open, actions, demo, leave } = useUI();
  function nav(n: number) {
    const Icon = icons[n],
      p = pages[n];
    return (
      <button
        key={n}
        className="nav"
        title={p}
        aria-label={narrow ? p : undefined}
        aria-current={page === p ? "page" : undefined}
        onClick={() => go(p)}
      >
        <Icon size={19} />
        <span>{p}</span>
        {n === 4 && actions.length > 0 && <b>{actions.length}</b>}
      </button>
    );
  }
  return (
    <aside className="sidebar">
      <button
        className="brandhome"
        onClick={() => go("Overview")}
        title="Return to overview"
        aria-label={narrow ? "ClearDue AI overview" : undefined}
      >
        <Brand />
      </button>
      <button
        className="switch"
        onClick={() => open("Workspaces")}
        aria-label={data.org.name + " · Switch workspace"}
      >
        <span className="building">
          <Building2 size={18} />
        </span>
        <span>{data.org.name}</span>
        <ChevronsUpDown size={15} />
      </button>
      <nav aria-label="Workspace">
        <p>Workspace</p>
        {[0, 1, 2, 3].map(nav)}
        <p>Collection tools</p>
        {[4, 5, 6].map(nav)}
      </nav>
      <div className="sidebottom">
        {demo && (
          <div className="demo">
            <strong>
              <FlaskConical size={15} />
              Demo workspace
            </strong>
            <p>Sample data resets on reload.</p>
            <button onClick={leave}>
              Exit demo <ArrowUpRight size={14} />
            </button>
          </div>
        )}
        {nav(7)}
        <button
          className="nav"
          aria-label="Help & support"
          title="Help & support"
          onClick={() => open("Help & support")}
        >
          <CircleHelp size={19} />
          <span>Help & support</span>
        </button>
      </div>
    </aside>
  );
}
function Shell() {
  const {
    session,
    role,
    page,
    go,
    open,
    actions,
    data,
    demo,
    offline,
    error,
    panel,
    period,
    setPeriod,
    loading,
  } = useUI();
  const [fold, toggle] = useState(false);
  const idx = pages.indexOf(page),
    Section = sections[idx],
    cta = ctas[idx];
  return (
    <div className={"shell " + (fold ? "folded" : "")}>
      <Sidebar narrow={fold} toggle={() => toggle(!fold)} />
      <div className="main">
        <header className="top">
          <button
            className="icon notmobile"
            aria-label="Toggle sidebar"
            onClick={() => toggle(!fold)}
          >
            <PanelLeft size={19} />
          </button>
          <button
            className="icon mobileonly"
            aria-label="Open menu"
            onClick={() => open("Navigation")}
          >
            <Menu size={21} />
          </button>
          <span className="divider" />
          <div className="crumb">
            <button onClick={() => open("Workspaces")}>Workspace</button>
            <ChevronRight size={14} />
            <strong>{page}</strong>
          </div>
          <div className="grow" />
          <button
            title="Search workspace"
            className="searchbar"
            aria-keyshortcuts="Control+k Meta+k"
            onClick={() => open("Search")}
          >
            <Search size={17} />
            <span>Search anything...</span>
            <span className="sr-only">Search workspace</span>
            <kbd>
              <Command size={12} /> K
            </kbd>
          </button>
          <button
            className="icon bell"
            aria-label="Notifications"
            onClick={() => open("Notifications")}
          >
            <Bell size={20} />
            {actions.length > 0 && data.org.notifications && <i />}
          </button>
          <span className="divider" />
          <button
            className="userbtn"
            aria-label={initials(session.user) + " · Account"}
            onClick={() => open("Account")}
          >
            <span>{initials(session.user)}</span>
            <ChevronDown size={15} />
          </button>
        </header>
        <main className="workspace">
          {offline && !demo && (
            <div className="err">
              <WifiOff size={16} />
              You’re offline. Reconnect before making changes.
            </div>
          )}
          {!panel && error && (
            <div>
              <Fail msg={error} />
              <button className="link" onClick={() => location.reload()}>
                Refresh workspace
              </button>
            </div>
          )}
          <div className="pagehead">
            <div>
              <h1>{page === "Overview" ? "Receivables overview" : page}</h1>
              <p>{captions[idx]}</p>
            </div>
            <div className="headtools">
              {page === "Overview" && (
                <Select
                  label="Collection period"
                  icon={<CalendarDays size={16} />}
                  value={String(period)}
                  change={(v) => setPeriod(Number(v))}
                  options={[
                    ["7", "Last 7 days"],
                    ["30", "Last 30 days"],
                    ["90", "Last 90 days"],
                  ]}
                />
              )}
              {cta && role !== "Auditor" && (
                <button className="btn primary" onClick={() => open(cta)}>
                  <Plus size={18} />
                  {cta}
                </button>
              )}
            </div>
          </div>
          <Section />
        </main>
      </div>
    </div>
  );
}
function Welcome({
  start,
  auth,
  connected,
  standalone,
}: {
  start: () => void;
  auth: (mode: string) => void;
  connected: boolean;
  standalone: boolean;
}) {
  return (
    <div className="site">
      <header>
        <Brand />
        <div className="grow" />
        <a href="#features">Product</a>
        <a href="#pricing">Pricing</a>
        <a href="#questions">FAQ</a>
        {connected && (
          <button className="link" onClick={() => auth("login")}>
            Sign in
          </button>
        )}
        <button
          className="btn primary"
          onClick={() => (connected ? auth("signup") : start())}
        >
          {connected ? "Get started" : "Open demo"}
          <ArrowRight size={16} />
        </button>
      </header>
      <main>
        <section className="hero">
          <div className="heroCopy">
            <p className="eyebrow">
              <Layers3 size={15} />
              Receivables for service businesses
            </p>
            <h1>
              Get paid for the work you’ve <em>already done.</em>
            </h1>
            <p>
              See who owes you, find out what’s holding up payment and give your
              team a clear next step for every invoice.
            </p>
            <div className="inlinebuttons">
              <button className="btn primary" onClick={start}>
                Explore demo <ArrowRight size={18} />
              </button>
              {connected ? (
                <button className="btn" onClick={() => auth("signup")}>
                  Create workspace
                </button>
              ) : (
                <a className="btn" href="#features">
                  How it works
                </a>
              )}
            </div>
            <small>
              Fictional demo data resets on reload.
              {!connected &&
                (standalone
                  ? " Open the server app for saved accounts."
                  : " Account services are not connected.")}
            </small>
          </div>
          <div className="heroPic">
            <div className="card heroCard">
              <div className="between">
                <span>Outstanding balance</span>
                <span className="pill mint">Sample</span>
              </div>
              <h2>₹11,40,600</h2>
              <svg viewBox="0 0 400 120" aria-hidden>
                <defs>
                  <linearGradient id="fill" x2="0" y2="100%">
                    <stop stopColor="#77cb9a" stopOpacity=".45" />
                    <stop offset="1" stopColor="#77cb9a" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 98C26 99 27 64 53 67S92 95 116 74 138 20 178 43 215 77 244 49 278 8 305 28 351 72 400 4V120H0Z"
                  fill="url(#fill)"
                />
                <path
                  d="M0 98C26 99 27 64 53 67S92 95 116 74 138 20 178 43 215 77 244 49 278 8 305 28 351 72 400 4"
                  fill="none"
                  stroke="#228359"
                  strokeWidth="3"
                />
              </svg>
              <div className="between">
                <span>Invoice</span>
                <strong>Orbit Labs · ₹1,25,000</strong>
              </div>
              <div className="between">
                <span>Blocker</span>
                <span className="pill amber">Missing PO</span>
              </div>
            </div>
            <button className="floatCard" onClick={start}>
              <span className="square mint">
                <Sparkles size={20} />
              </span>
              <div>
                <small>Recommended action</small>
                <strong>Request purchase order</strong>
              </div>
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
        <section id="features" className="three">
          {[
            [
              "Track what’s due",
              "Import invoices in bulk, see ageing and reconcile partial payments against the right balance.",
            ],
            [
              "Resolve the delay",
              "Keep purchase orders, disputes and promises in context. Record the evidence before closing a case.",
            ],
            [
              "Follow up with care",
              "Review a draft for each permitted channel. You control the copy. This version sends nothing.",
            ],
          ].map(([t, p], i) => (
            <article key={t}>
              <b>0{i + 1}</b>
              <h2>{t}</h2>
              <p>{p}</p>
            </article>
          ))}
        </section>
        <section id="pricing">
          <h2>Proposed monthly plans</h2>
          <p>
            Indicative pricing only. Subscriptions and billing are not
            connected.
          </p>
          <div className="plans">
            {[
              ["Individual", "₹299"],
              ["Starter", "₹999"],
              ["Business", "₹2,999"],
              ["Enterprise", "₹14,999+"],
            ].map(([t, p]) => (
              <article key={t}>
                {t}
                <h2>{p}</h2>
              </article>
            ))}
          </div>
        </section>
        <section id="questions">
          <h2>Frequently asked questions</h2>
          {[
            [
              "Can I try this without an account?",
              "Yes. The demo works in memory and resets when you reload. Use fictional information only.",
            ],
            [
              "How is access controlled?",
              "Connected workspaces use sign-in and role checks. Admins can invite operators or read-only auditors. Demo records are separate from connected accounts.",
            ],
            [
              "Does ClearDue move money?",
              "No. It records manual entries for review alongside your accounting ledger. Payment processing, document uploads and automated delivery are not connected.",
            ],
          ].map(([k, v]) => (
            <details key={k}>
              <summary>{k}</summary>
              <p>{v}</p>
            </details>
          ))}
        </section>
      </main>
    </div>
  );
}
export default function Application({
  startDemo = false,
  standalone = false,
  welcome = false,
}: {
  startDemo?: boolean;
  standalone?: boolean;
  welcome?: boolean;
}) {
  const [session, set] = useState<Session>();
  const [demo, setDemo] = useState(false),
    [connected, connect] = useState(false),
    [mode, auth] = useState(""),
    [boot, setBoot] = useState(true);
  const [page, change] = useState<Page>("Overview"),
    [filter, choose] = useState(""),
    [period, setPeriod] = useState(30);
  const [panel, show] = useState<Panel>(),
    [error, fail] = useState(""),
    [toast, tell] = useState(""),
    [loading, busy] = useState(false),
    [offline, net] = useState(false);
  const lock = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    pending = useRef<{ key: string; payload: string } | null>(null);
  const notify = (msg: string) => {
    tell(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tell(""), 3800);
  };
  const close = () => {
    if (!lock.current) {
      show(undefined);
      fail("");
      if (session?.invite) set({ ...session, invite: undefined });
    }
  };
  const open: UI["open"] = (kind, id) => {
    fail("");
    show({ kind, id });
  };
  const go: UI["go"] = (p, f = "") => {
    change(p);
    choose(f);
    show(undefined);
    fail("");
    window.scrollTo(0, 0);
  };
  const start = () => {
    set(sample());
    setDemo(true);
    auth("");
    setBoot(false);
    go("Overview");
  };
  const request = async (command?: Record<string, unknown>) => {
    const res = await fetch(
      "/api/workspace",
      command
        ? {
            method: "POST",
            body: JSON.stringify(command),
            headers: { "Content-Type": "application/json", "X-ClearDue": "1" },
          }
        : { cache: "no-store" },
    );
    const body = await res.json();
    if (!res.ok) {
      if (res.status === 401 && session) {
        set(undefined);
        show(undefined);
        auth("login");
      }
      throw Error(body.error || "Please try again.");
    }
    connect(body.connected);
    return body as { session?: Session; verify?: boolean; connected: boolean };
  };
  useEffect(() => {
    let live = true;
    const init = async () => {
      if (startDemo || standalone) {
        start();
        return;
      }
      try {
        const body = await request();
        if (!live) return;
        if (body.session && !welcome) set(body.session);
        else if (
          !welcome &&
          body.connected &&
          !body.session &&
          !location.hash &&
          ["localhost", "127.0.0.1"].includes(location.hostname)
        ) {
          start();
          return;
        }
      } catch {
        if (live)
          fail(
            "Could not load the workspace. Check your connection and refresh.",
          );
      }
      if (live) setBoot(false);
    };
    init();
    const check = () => net(!navigator.onLine);
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      live = false;
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        session?.data
      ) {
        e.preventDefault();
        open("Search");
      }
      if (e.key === "Escape" && !panel && mode) auth("");
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [session, mode, panel]);
  const account: UI["account"] = async (cmd, msg) => {
    if (lock.current) return;
    lock.current = true;
    busy(true);
    fail("");
    try {
      const body = await request(cmd);
      if (body.verify) {
        auth("verify");
        return;
      }
      set(body.session);
      setDemo(false);
      auth("");
      if (cmd.op !== "invite") {
        go("Overview");
        if (location.pathname !== "/" && location.protocol !== "file:")
          history.replaceState({}, "", "/");
      }
      if (msg) notify(msg);
    } catch (e) {
      fail(
        e instanceof TypeError
          ? "Could not reach the server. Check your connection."
          : (e as Error).message,
      );
    } finally {
      lock.current = false;
      busy(false);
    }
  };
  const leave = () => {
    if (!demo) {
      account({ op: "logout" });
      return;
    }
    set(undefined);
    setDemo(false);
    go("Overview");
    if (!standalone) {
      if (location.pathname !== "/welcome")
        history.replaceState({}, "", "/welcome");
      request().catch(() => fail("Could not connect to the server."));
    }
  };
  const data = session?.data;
  const today = day(data?.org.zone);
  const rows = useMemo(() => (data ? ledger(data, today) : []), [data, today]);
  const actions = useMemo(
    () =>
      rows.filter((r) => r.actionable).sort((a, b) => b.priority - a.priority),
    [rows],
  );
  const role =
    session?.spaces.find((s) => s.id === session.active)?.role || "Auditor";
  const mutate: UI["mutate"] = async (command, msg, back) => {
    if (lock.current || !data || !session) return;
    lock.current = true;
    busy(true);
    fail("");
    try {
      if (demo) {
        const d = apply(data, command, session.user, role);
        set({
          ...session,
          data: d,
          spaces: [{ ...session.spaces[0], name: d.org.name }],
        });
      } else {
        const args = {
          op: "mutate",
          space: session.active,
          revision: session.revision,
          command,
        };
        const payload = JSON.stringify(args);
        if (pending.current?.payload !== payload)
          pending.current = { payload, key: id() };
        const body = await request({ ...args, key: pending.current.key });
        set(body.session);
        pending.current = null;
      }
      show(back);
      notify(msg);
    } catch (e) {
      const message =
        e instanceof TypeError
          ? "Could not confirm your change. Refresh before retrying."
          : (e as Error).message;
      fail(
        message.startsWith("[")
          ? "Please check your entries. Use valid amounts, dates and contact details."
          : message,
      );
      document.querySelector("dialog")?.scrollTo(0, 0);
    } finally {
      lock.current = false;
      busy(false);
    }
  };
  let content: React.ReactNode;
  if (boot)
    content = (
      <div className="boot">
        <Brand />
        <LoaderCircle size={22} className="spin" />
      </div>
    );
  else if (!session) {
    const changeAuth = (s: string) => {
      auth(s);
      fail("");
    };
    content = (
      <>
        {!mode && error && <Fail msg={error} />}
        <Welcome
          connected={connected}
          standalone={standalone}
          start={start}
          auth={changeAuth}
        />
        {mode && (
          <Dialog
            title={
              mode === "verify"
                ? "Verify your email"
                : mode === "signup"
                  ? "Create your account"
                  : "Sign in to ClearDue"
            }
            close={() => changeAuth("")}
          >
            {mode === "verify" ? (
              <div className="stack">
                <p>
                  Check your inbox for a confirmation link. If you have an
                  account, sign in with your existing password.
                </p>
                <button
                  className="btn primary"
                  onClick={() => changeAuth("login")}
                >
                  Sign in
                </button>
              </div>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  account({ op: mode, ...read(new FormData(e.currentTarget)) });
                }}
              >
                <Fail msg={error} />
                {mode === "signup" && (
                  <label className="field">
                    Your name
                    <input
                      name="name"
                      autoComplete="name"
                      required
                      maxLength={70}
                    />
                  </label>
                )}
                <label className="field">
                  Work email
                  <input
                    type="email"
                    autoComplete="email"
                    name="email"
                    required
                  />
                </label>
                <label className="field">
                  Password
                  <input
                    type="password"
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    name="password"
                    placeholder="At least 10 characters"
                    minLength={10}
                    required
                  />
                </label>
                <button className="btn primary" disabled={loading}>
                  {mode === "signup" ? "Create account" : "Sign in"}
                </button>
                <button
                  type="button"
                  className="link"
                  onClick={() =>
                    changeAuth(mode === "signup" ? "login" : "signup")
                  }
                >
                  {mode === "signup"
                    ? "Already registered? Sign in"
                    : "Create an account"}
                </button>
              </form>
            )}
          </Dialog>
        )}
      </>
    );
  } else if (!data) {
    const join = mode === "join";
    content = (
      <div className="onboard">
        <Brand />
        <div className="card pad">
          <h1>{join ? "Join a workspace" : "Create your workspace"}</h1>
          <p>Signed in as {session.email}</p>
          <Fail msg={error} />
          <form
            className="gridform"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              account(
                join
                  ? { op: "join", ...read(f) }
                  : { op: "create", org: readOrg(f) },
              );
            }}
          >
            {join ? (
              <label className="field span">
                Invitation code
                <input name="code" required />
              </label>
            ) : (
              <OrgFields org={defaults} />
            )}
            <button className="btn primary span" disabled={loading}>
              {join ? "Join workspace" : "Create workspace"}
            </button>
          </form>
          <div className="between">
            <button
              className="link"
              onClick={() => {
                auth(join ? "" : "join");
                fail("");
              }}
            >
              {join ? "Create a new workspace" : "Use an invitation code"}
            </button>
            <button className="link" onClick={leave}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  } else {
    const clear = () => {
      set({ ...session, data: empty(data.org) });
      go("Overview");
      notify("Sandbox cleared");
    };
    const ui: UI = {
      data,
      session,
      role,
      demo,
      offline,
      rows,
      actions,
      today,
      fmt: (v) => money(v, data.org.currency),
      period,
      setPeriod,
      page,
      filter,
      go,
      open,
      close,
      panel,
      mutate,
      account,
      loading,
      error,
      notify,
      leave,
      clear,
    };
    content = (
      <Workspace.Provider value={ui}>
        <Shell key={session.active + "-" + filter} />
        {panel?.kind === "Navigation" ? (
          <Dialog close={close} title="Navigation">
            <Sidebar narrow={false} toggle={() => {}} />
          </Dialog>
        ) : (
          panel && <Panels panel={panel} key={panel.kind + panel.id} />
        )}
      </Workspace.Provider>
    );
  }
  return (
    <>
      {content}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
    </>
  );
}
