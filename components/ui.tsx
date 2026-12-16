import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  X,
  ChevronDown,
  ArrowRight,
  Inbox,
  Check,
  TriangleAlert,
} from "lucide-react";
import Papa from "papaparse";
import {
  type Session,
  type Row,
  type Data,
  type Activity,
  type Role,
  type Command,
  type Org,
} from "../lib/model";
export const pages = [
  "Overview",
  "Invoices",
  "Customers",
  "Payments",
  "Action centre",
  "Reports",
  "Activity log",
  "Settings",
] as const;
export type Page = (typeof pages)[number];
export type Modal =
  | "New invoice"
  | "Edit invoice"
  | "Invoice details"
  | "New customer"
  | "Edit customer"
  | "Customer details"
  | "Record payment"
  | "Credit note"
  | "Reverse entry"
  | "Void invoice"
  | "Record blocker"
  | "Resolve blocker"
  | "Snooze"
  | "Add note"
  | "Draft reminder"
  | "Search"
  | "Notifications"
  | "Workspaces"
  | "Create workspace"
  | "Join workspace"
  | "Help & support"
  | "Import invoices"
  | "Collection trend"
  | "Invite member"
  | "Remove sample data"
  | "Change customer status"
  | "Metric definitions"
  | "Account"
  | "New case"
  | "Navigation"
  | "Review case";
export type Panel = { kind: Modal; id?: string };
export type UI = {
  data: Data;
  session: Session;
  role: Role;
  demo: boolean;
  offline: boolean;
  rows: Row[];
  actions: Row[];
  today: string;
  fmt: (n: number) => string;
  period: number;
  setPeriod: (p: number) => void;
  page: Page;
  filter: string;
  go: (p: Page, filter?: string) => void;
  open: (kind: Modal, id?: string) => void;
  close: () => void;
  panel?: Panel;
  mutate: (cmd: unknown, msg: string, back?: Panel) => Promise<void>;
  account: (cmd: Record<string, unknown>, msg?: string) => Promise<void>;
  loading: boolean;
  error: string;
  notify: (msg: string) => void;
  leave: () => void;
  clear: () => void;
};
export const Workspace = createContext<UI>(null!);
export const useUI = () => useContext(Workspace);
export function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 38 38" width="36" height="36" fill="none" aria-hidden>
        <path
          d="M30 9a14.6 14.6 0 1 0 2.5 16"
          stroke="currentColor"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path
          d="M13 18.4 18.3 24 34 8.2"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      ClearDue<span>AI</span>
    </div>
  );
}
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
export function Avatar({ name }: { name: string }) {
  const codes = [
    "#6252db",
    "#ed7932",
    "#158574",
    "#2464cb",
    "#ef5b60",
    "#aa56cd",
    "#236256",
    "#ad6330",
  ];
  const brands = [
    "Orbit Labs",
    "Layers Design",
    "Mintly Foods",
    "Pixelcraft",
    "Northstar Tech",
    "Prism Retail",
    "Tandem Works",
    "Nimble Systems",
  ];
  const k = brands.indexOf(name),
    color = codes[k < 0 ? name.length % 8 : k];
  return (
    <span
      aria-hidden
      className="avatar"
      style={{ color: k < 0 ? "#244636" : color, background: color + "15" }}
    >
      {k === -1 ? (
        initials(name)
      ) : (
        <svg viewBox="0 0 32 32" width="24" height="24" fill="currentColor">
          {k === 0 ? (
            <g fill="none" stroke="currentColor" strokeWidth="3">
              <ellipse
                cx="16"
                cy="16"
                rx="7"
                ry="14"
                transform="rotate(40 16 16)"
              />
              <ellipse
                cx="16"
                cy="16"
                rx="7"
                ry="14"
                transform="rotate(-40 16 16)"
              />
            </g>
          ) : k === 1 ? (
            <path d="M1 10l15-8 15 8-15 8zm0 6 4-2 11 6 11-6 4 2-15 8zm0 6 4-2 11 6 11-6 4 2-15 8z" />
          ) : k === 2 ? (
            <path d="M2 27V10q0-9 7-5l7 10 7-10q7-4 7 5v17h-7V14L16 25 9 14v13z" />
          ) : k === 3 ? (
            <path d="M3 3h12v12H3zm14 0h12v12H17zM3 17h12v12H3zm14 0h8v8h-8z" />
          ) : (
            <g>
              {[0, 45, 90, 135].map((deg) => (
                <rect
                  key={deg}
                  x="13"
                  y="1"
                  width="6"
                  height="30"
                  rx="3"
                  transform={`rotate(${deg} 16 16)`}
                />
              ))}
            </g>
          )}
        </svg>
      )}
    </span>
  );
}
export function Person({ name, sub }: { name: string; sub?: string }) {
  return (
    <span className="person">
      <Avatar name={name} />
      <span>
        {name}
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}
export function Select({
  label,
  value,
  change,
  options,
  icon,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
  options: (string | [string, string])[];
  icon?: ReactNode;
}) {
  return (
    <label className="selector">
      {icon}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {options.map((o) =>
          Array.isArray(o) ? (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ) : (
            <option key={o}>{o}</option>
          ),
        )}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}
export function Empty({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <Inbox size={27} />
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Fail({ msg }: { msg: string }) {
  return msg ? (
    <div className="err" role="alert">
      <TriangleAlert size={18} />
      {msg}
    </div>
  ) : null;
}
export function Card({
  title,
  action,
  children,
  cl = "",
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  cl?: string;
}) {
  return (
    <section className={"card " + cl}>
      <div className="cardhead">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export function ViewAll({ page }: { page: Page }) {
  const { go } = useUI();
  return (
    <button className="link" onClick={() => go(page)}>
      View all <ArrowRight size={15} />
    </button>
  );
}
export function Dialog({
  title,
  children,
  close,
  large = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  large?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const focus = el.querySelector<HTMLElement>("[data-focus]");
    focus?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      onKeyDownCapture={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
      aria-labelledby="dlgTitle"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      className={large ? "large" : ""}
    >
      <div className="dialogbox">
        <div className="dialoghead">
          <h2 id="dlgTitle">{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close dialog"
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        <div className="dialogbody">{children}</div>
      </div>
    </dialog>
  );
}
export function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? "field span" : "field"}>
      {label}
      {children}
    </label>
  );
}
export function Form({
  children,
  submit,
  button,
  danger = false,
  disabled = false,
}: {
  children: ReactNode;
  submit: (f: FormData) => void;
  button: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  const { loading, close } = useUI();
  return (
    <form
      className="gridform"
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      {children}
      <div className="formactions span">
        <button type="button" className="btn" onClick={close}>
          Cancel
        </button>
        <button
          className={"btn " + (danger ? "danger" : "primary")}
          disabled={loading || disabled}
        >
          {loading ? "Saving…" : button}
        </button>
      </div>
    </form>
  );
}
export const read = (f: FormData) =>
  Object.fromEntries(f.entries()) as Record<string, string>;
export function download(name: string, rows: (number | string)[][]) {
  const file = new Blob(
    ["\uFEFF" + Papa.unparse(rows, { escapeFormulae: true })],
    { type: "text/csv;charset=utf-8;" },
  );
  const a = document.createElement("a");
  a.download = name + ".csv";
  a.href = URL.createObjectURL(file);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function Pager<T>({
  items,
  children,
  size = 10,
}: {
  items: T[];
  children: (slice: T[]) => ReactNode;
  size?: number;
}) {
  const [n, set] = useState(0),
    pages = Math.ceil(items.length / size),
    page = Math.min(n, pages - 1);
  if (!items.length) return <Empty>No matching records</Empty>;
  return (
    <>
      {children(items.slice(page * size, page * size + size))}
      {pages > 1 && (
        <div className="pager">
          <span>
            {page * size + 1}–{Math.min(page * size + size, items.length)} of{" "}
            {items.length}
          </span>
          <button
            className="btn small"
            disabled={!page}
            onClick={() => set(page - 1)}
          >
            Previous
          </button>
          <button
            className="btn small"
            disabled={page === pages - 1}
            onClick={() => set(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
export function ActivityList({ items }: { items: Activity[] }) {
  const { data, open } = useUI();
  if (!items.length)
    return <Empty>Activity will appear here as you work.</Empty>;
  return (
    <div className="timeline">
      {items.map((a) => {
        const invoice = data.invoices.find((i) => i.id === a.invoiceId);
        return (
          <div key={a.id}>
            <span className="doticon">
              <Check size={14} />
            </span>
            <div>
              <strong>{a.action}</strong>
              {invoice && (
                <button
                  className="link inline"
                  onClick={() => open("Invoice details", invoice.id)}
                >
                  {invoice.number}
                </button>
              )}
              <p>{a.detail}</p>
              <small>
                {a.who} ·{" "}
                {new Date(a.at).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  timeZone: data.org.zone,
                })}
              </small>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export function OrgFields({
  org,
  locked = false,
}: {
  org: Org;
  locked?: boolean;
}) {
  return (
    <>
      <Field label="Legal business name" wide>
        <input
          name="name"
          placeholder="Your business name"
          defaultValue={org.name}
          data-focus
          required
          maxLength={100}
        />
      </Field>
      <Field label="Country">
        <input name="country" defaultValue={org.country} required />
      </Field>
      <Field label="Currency">
        <select name="currency" defaultValue={org.currency} disabled={locked}>
          {["INR", "USD", "GBP", "EUR", "AED"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {locked && <input type="hidden" name="currency" value={org.currency} />}
      </Field>
      <Field label="Time zone">
        <select name="zone" defaultValue={org.zone}>
          {[
            "Asia/Kolkata",
            "Asia/Dubai",
            "Asia/Singapore",
            "Europe/London",
            "America/New_York",
            "UTC",
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="Tax label">
        <select name="tax" defaultValue={org.tax}>
          {["None", "GST", "VAT"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="Payment terms (days)">
        <input
          type="number"
          name="terms"
          min="0"
          max="365"
          defaultValue={org.terms}
          required
        />
      </Field>
      <Field label="In-app notifications">
        <select
          name="notifications"
          defaultValue={org.notifications ? "on" : "off"}
        >
          <option value="on">Enabled</option>
          <option value="off">Disabled</option>
        </select>
      </Field>
    </>
  );
}
export const readOrg = (f: FormData) =>
  ({
    ...read(f),
    notifications: f.get("notifications") === "on",
    terms: Number(f.get("terms")),
  }) as Org;
