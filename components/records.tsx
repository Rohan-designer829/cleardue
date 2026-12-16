import React, { useState, useMemo } from "react";
import {
  ArrowUpDown,
  ChevronRight,
  Search,
  Download,
  Upload,
  Plus,
  ArrowRight,
  ClipboardCheck,
  Mail,
  ArrowUpRight,
} from "lucide-react";
import {
  useUI,
  Card,
  Person,
  Pager,
  Select,
  Empty,
  download,
  OrgFields,
  readOrg,
  ActivityList,
} from "./ui";
import {
  ageIndex,
  offset,
  dateLabel,
  ledger,
  flows,
  major,
  sum,
  totals,
  buckets,
  canDraft,
  type Row,
  type Entry,
} from "../lib/model";
import { Ageing, ActionTable, Reason } from "./overview";
export const toCSV = (rows: Row[], currency: string, name = "invoices") =>
  download("cleardue-" + name, [
    [
      "Number",
      "Customer",
      "Issued",
      "Due",
      "Currency",
      "Net",
      "Tax",
      "Discount",
      "Gross",
      "Paid",
      "Credits",
      "Balance",
      "Days overdue",
      "Status",
      "Blocker",
      "Owner",
    ],
    ...rows.map((r) => [
      r.number,
      r.customer.name,
      r.issued,
      r.due,
      currency,
      ...[r.net, r.tax, r.discount, r.gross, r.paid, r.credits, r.balance].map(
        major,
      ),
      r.age,
      r.status,
      r.block?.reason || "",
      r.owner,
    ]),
  ]);
export function Status({ r }: { r: Row }) {
  return (
    <span
      className={
        "pill " +
        (r.status === "Overdue"
          ? "red"
          : r.status === "Paid"
            ? "mint"
            : r.status === "Partially paid"
              ? "amber"
              : r.status === "Open"
                ? "blue"
                : "neutral")
      }
    >
      <i />
      {r.status}
    </span>
  );
}
export const match = (s: string, q: string) =>
  s.toLowerCase().includes(q.trim().toLowerCase());
export const findRow = (r: Row, q: string) =>
  match(
    [r.customer.name, r.number, r.owner, r.block?.reason, r.memo].join(" "),
    q,
  );
export function Query({
  q,
  set,
  placeholder,
}: {
  q: string;
  set: (s: string) => void;
  placeholder: string;
}) {
  return (
    <label className="query">
      <Search size={17} />
      <input
        type="search"
        placeholder={placeholder}
        aria-label={placeholder}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Invoices() {
  const { data, rows, fmt, open, today, filter, role } = useUI();
  const [q, set] = useState(""),
    [choice, select] = useState(filter || "All invoices");
  const [sort, setSort] = useState<keyof Row>("issued"),
    [sign, dir] = useState(-1);
  const items = rows
    .filter(
      (r) =>
        findRow(r, q) &&
        (choice === "All invoices" ||
          (choice === "Overdue"
            ? r.overdue
            : choice === "Outstanding"
              ? r.balance
              : choice === "Blocked"
                ? r.documented
                : choice === "Disputed"
                  ? r.disputed
                  : choice === "Due this week"
                    ? r.balance &&
                      !r.disputed &&
                      r.due >= today &&
                      r.due <= offset(today, 6)
                    : buckets.includes(choice)
                      ? r.balance && buckets[r.bucket] === choice
                      : r.status === choice)),
    )
    .sort(
      (a, b) =>
        sign *
        String(sort === "customer" ? a.customer.name : a[sort]).localeCompare(
          String(sort === "customer" ? b.customer.name : b[sort]),
          "en",
          { numeric: true },
        ),
    );
  const head = (label: string, k: keyof Row) => (
    <th
      aria-sort={
        sort === k ? (sign === 1 ? "ascending" : "descending") : "none"
      }
    >
      <button
        className="sort"
        onClick={() => {
          dir(sort === k ? -sign : 1);
          setSort(k);
        }}
      >
        {label}
        <ArrowUpDown size={12} />
      </button>
    </th>
  );
  return (
    <section className="card">
      <div className="tools">
        <Query q={q} set={set} placeholder="Search invoices or customers" />
        <Select
          label="Invoice filter"
          value={choice}
          change={select}
          options={[
            "All invoices",
            "Outstanding",
            "Overdue",
            "Open",
            "Partially paid",
            "Paid",
            "Draft",
            "Void",
            "Blocked",
            "Disputed",
            "Due this week",
            ...buckets,
          ]}
        />
        <div className="grow" />
        {role !== "Auditor" && (
          <button className="btn" onClick={() => open("Import invoices")}>
            <Upload size={16} />
            Import CSV
          </button>
        )}
        <button className="btn" onClick={() => toCSV(items, data.org.currency)}>
          <Download size={16} />
          Export
        </button>
      </div>
      <div className="totalbar">
        {items.length} invoices{" "}
        <span>{fmt(totals(items).total)} outstanding</span>
      </div>
      <Pager items={items} key={q + choice}>
        {(list) => (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {head("Invoice", "number")}
                  {head("Customer", "customer")}
                  {head("Due date", "due")}
                  {head("Balance", "balance")}
                  {head("Status", "status")}
                  {head("Days late", "age")}
                  <th>Blocker</th>
                  {head("Gross", "gross")}
                  {head("Paid", "paid")}
                  {head("Credits", "credits")}
                  {head("Issued", "issued")}
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr
                    className="click"
                    key={r.id}
                    onClick={() => open("Invoice details", r.id)}
                  >
                    <td>
                      <button className="link">{r.number}</button>
                    </td>
                    <td>
                      <Person name={r.customer.name} />
                    </td>
                    <td>{dateLabel(r.due)}</td>
                    <td className="num">{fmt(r.balance)}</td>
                    <td>
                      <Status r={r} />
                    </td>
                    <td className={r.age ? "late" : ""}>{r.age || "—"}</td>
                    <td>{r.block ? <Reason row={r} /> : "—"}</td>
                    {[r.gross, r.paid, r.credits].map((v, i) => (
                      <td key={i}>{fmt(v)}</td>
                    ))}
                    <td>{dateLabel(r.issued)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Pager>
    </section>
  );
}
export function Customers() {
  const { data, rows, fmt, open } = useUI(),
    [q, set] = useState(""),
    [choice, select] = useState("Active");
  const items = data.customers.filter(
    (c) =>
      c.archived === (choice === "Archived") &&
      match(c.name + " " + c.email + " " + c.gstin, q),
  );
  return (
    <section className="card">
      <div className="tools">
        <Query q={q} set={set} placeholder="Search customers" />
        <Select
          label="Customer status"
          value={choice}
          change={select}
          options={["Active", "Archived"]}
        />
      </div>
      <Pager items={items} key={q + choice}>
        {(list) => (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Terms</th>
                  <th>Open invoices</th>
                  <th>Outstanding</th>
                  <th>Overdue</th>
                  <th>Reminders</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((c) => {
                  const m = totals(rows.filter((r) => r.customerId === c.id));
                  return (
                    <tr
                      key={c.id}
                      className="click"
                      onClick={() => open("Customer details", c.id)}
                    >
                      <td>
                        <button className="textbutton">
                          <Person name={c.name} sub={c.email} />
                        </button>
                      </td>
                      <td>{c.terms} days</td>
                      <td>{m.open.length}</td>
                      <td className="num">{fmt(m.total)}</td>
                      <td className={m.overdue ? "late" : ""}>
                        {fmt(m.overdue)}
                      </td>
                      <td>{c.permission}</td>
                      <td>
                        <ChevronRight size={16} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Pager>
    </section>
  );
}
export function Entries({ items }: { items: Entry[] }) {
  const { rows, fmt, open, data, role } = useUI();
  return (
    <Pager items={items} size={8}>
      {(list) => (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Invoice</th>
                <th>Entry</th>
                <th>Reference</th>
                <th>Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((e) => {
                const r = rows.find((r) => r.id === e.invoiceId)!;
                return (
                  <tr key={e.id}>
                    <td>{dateLabel(e.date)}</td>
                    <td>
                      <button
                        className="link"
                        onClick={() => open("Invoice details", r.id)}
                      >
                        {r.number}
                      </button>
                      <small>{r.customer.name}</small>
                    </td>
                    <td>
                      {e.kind}
                      <small>{e.method}</small>
                    </td>
                    <td>{e.reference}</td>
                    <td className="num">{fmt(e.amount)}</td>
                    <td>
                      {data.entries.some((x) => x.reverses === e.id) ? (
                        "Reversed"
                      ) : e.kind !== "Reversal" && role === "Admin" ? (
                        <button
                          className="link"
                          onClick={() => open("Reverse entry", e.id)}
                        >
                          Reverse
                        </button>
                      ) : (
                        ""
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Pager>
  );
}
export function Payments() {
  const { data, rows, filter, today, period, fmt } = useUI(),
    [q, set] = useState(""),
    [choice, select] = useState(
      filter ? "Last " + period + " days" : "All entries",
    );
  const items = (
    choice.startsWith("Last")
      ? flows(data).filter(
          (e) => e.date >= offset(today, 1 - period) && e.date <= today,
        )
      : data.entries.filter(
          (e) => choice === "All entries" || e.kind === choice,
        )
  )
    .filter(
      (e) =>
        match(e.reference, q) ||
        findRow(
          rows.find((r) => r.id === e.invoiceId)!,
          q,
        ),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="card">
      <div className="tools">
        <Query q={q} set={set} placeholder="Search reference or invoice" />
        <Select
          label="Payment filter"
          value={choice}
          change={select}
          options={[
            "All entries",
            "Last " + period + " days",
            "Payment",
            "Credit",
            "Reversal",
          ]}
        />
        <div className="grow" />
        <button
          className="btn"
          onClick={() =>
            download("cleardue-payments", [
              [
                "Invoice",
                "Kind",
                "Amount",
                "Currency",
                "Method",
                "Date",
                "Reference",
              ],
              ...items.map((e) => [
                rows.find((r) => r.id === e.invoiceId)!.number,
                e.kind,
                major(e.amount),
                data.org.currency,
                e.method,
                e.date,
                e.reference,
              ]),
            ])
          }
        >
          <Download size={16} />
          Export
        </button>
      </div>
      <div className="totalbar">
        {items.length} manual entries{" "}
        <span>
          {choice.startsWith("Last")
            ? fmt(sum(items, (e) => e.amount)) + " collected"
            : "Provider verification not connected"}
        </span>
      </div>
      <Entries items={items} />
    </section>
  );
}
export function Actions() {
  const { rows, actions, today } = useUI(),
    [q, set] = useState(""),
    [choice, select] = useState("Active");
  const items = (
    choice === "Active"
      ? actions
      : rows.filter(
          (r) =>
            r.issue &&
            (choice === "Snoozed"
              ? r.balance && r.block && r.block.snooze > today
              : choice === "Disputes"
                ? r.disputed
                : choice === "Resolved"
                  ? r.issue.resolved
                  : choice === "Settled"
                    ? !r.balance
                    : false),
        )
  ).filter((r) => findRow(r, q));
  return (
    <section className="card">
      <div className="tools">
        <Query q={q} set={set} placeholder="Search cases" />
        <Select
          label="Case status"
          value={choice}
          change={select}
          options={["Active", "Snoozed", "Disputes", "Resolved", "Settled"]}
        />
      </div>
      <div className="totalbar">
        {items.length} cases{" "}
        <span>
          {choice === "Active"
            ? "Ordered by dispute, commitment, age and balance"
            : choice}
        </span>
      </div>
      <Pager items={items} key={q + choice}>
        {(list) => <ActionTable items={list} />}
      </Pager>
    </section>
  );
}
export function Activity() {
  const { data } = useUI(),
    [q, set] = useState("");
  const items = data.activity.filter((a) =>
    match(
      [
        a.action,
        a.who,
        a.detail,
        data.invoices.find((i) => i.id === a.invoiceId)?.number,
      ].join(" "),
      q,
    ),
  );
  return (
    <section className="card">
      <div className="tools">
        <Query q={q} set={set} placeholder="Search activity" />
        <div className="grow" />
        <button
          className="btn"
          onClick={() =>
            download("cleardue-audit", [
              ["Time UTC", "Member", "Action", "Details", "Invoice ID"],
              ...items.map((a) => [
                a.at,
                a.who,
                a.action,
                a.detail,
                a.invoiceId,
              ]),
            ])
          }
        >
          <Download size={16} />
          Export log
        </button>
      </div>
      <Pager items={items} key={q}>
        {(list) => <ActivityList items={list} />}
      </Pager>
    </section>
  );
}
export function Reports() {
  const { data, fmt, today, period } = useUI(),
    [from, setFrom] = useState(offset(today, 1 - period)),
    [to, setTo] = useState(today);
  const valid = from && to && to >= from && to <= today;
  const rows = useMemo(
      () => (valid ? ledger(data, to, true) : []),
      [data, to, valid],
    ),
    m = totals(rows);
  const collected = sum(
    flows(data).filter((e) => e.date >= from && e.date <= to),
    (e) => e.amount,
  );
  const expected = sum(
    rows.filter(
      (r) => !r.disputed && r.due >= to && r.due <= offset(to || today, 29),
    ),
    (r) => r.balance,
  );
  const [group, select] = useState("Customer");
  const field = (r: Row) =>
    group === "Owner" ? r.owner || "Unassigned" : r.customer.name;
  const grouped = Array.from(new Set(m.open.map(field)))
    .map((label) => ({
      label,
      ...totals(m.open.filter((r) => field(r) === label)),
    }))
    .sort((a, b) => b.total - a.total);
  return (
    <>
      <div className="card tools">
        <label>
          From{" "}
          <input
            aria-label="Report from"
            type="date"
            value={from}
            max={today}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          As of{" "}
          <input
            aria-label="Report as of"
            type="date"
            value={to}
            max={today}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <div className="grow" />
        <button
          className="btn primary"
          disabled={!valid}
          onClick={() => toCSV(rows, data.org.currency, "balances-as-of-" + to)}
        >
          <Download size={16} />
          Export balances
        </button>
      </div>
      {!valid ? (
        <p role="alert">Choose a valid range ending today or earlier.</p>
      ) : (
        <>
          <div className="charts reportcards">
            <Card title={"Balances on " + dateLabel(to)}>
              <dl>
                {[
                  ["Outstanding", fmt(m.total)],
                  [
                    "Overdue",
                    fmt(m.overdue) +
                      " · " +
                      (m.total ? Math.round((100 * m.overdue) / m.total) : 0) +
                      "%",
                  ],
                  ["In dispute", fmt(m.disputed)],
                  ["Collected in period", fmt(collected)],
                  ["Due in next 30 days¹", fmt(expected)],
                  ["Days sales outstanding", "Unavailable²"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            <Ageing set={rows} />
          </div>
          <Card
            title="Outstanding balances"
            action={
              <Select
                label="Group by"
                value={group}
                change={select}
                options={["Customer", "Owner"]}
              />
            }
          >
            <Pager items={grouped}>
              {(items) => (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>{group}</th>
                        <th>Open</th>
                        <th>Outstanding</th>
                        <th>Overdue</th>
                        <th>Disputed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((g) => (
                        <tr key={g.label}>
                          <td>{g.label}</td>
                          <td>{g.open.length}</td>
                          <td>{fmt(g.total)}</td>
                          <td>{fmt(g.overdue)}</td>
                          <td>{fmt(g.disputed)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Pager>
          </Card>
          <p className="foot">
            Balances use invoice issue dates, dated postings and revisions known
            at the end of the selected day. Backdated entries restate earlier
            balances. The start date applies to collections only.
            <br />¹ Scheduled, including the selected date and excluding
            disputes. Actual receipts may differ.
            <br />² Complete credit sales data is unavailable.
          </p>
        </>
      )}
    </>
  );
}
export function Settings() {
  const { data, session, role, demo, mutate, open, loading } = useUI(),
    admin = role === "Admin";
  return (
    <div className="two align-start">
      <Card title="Workspace preferences">
        <form
          className="pad"
          onSubmit={(e) => {
            e.preventDefault();
            mutate(
              { op: "settings", org: readOrg(new FormData(e.currentTarget)) },
              "Preferences saved",
            );
          }}
        >
          <fieldset disabled={!admin} className="gridform">
            <OrgFields org={data.org} locked={!!data.invoices.length} />
            {!!data.invoices.length && (
              <p className="span muted">
                Currency is fixed once an invoice exists. Create another
                workspace to use a different currency.
              </p>
            )}
            <button className="btn primary span" disabled={loading}>
              Save preferences
            </button>
          </fieldset>
        </form>
      </Card>
      <div className="stack">
        <Card
          title="Members"
          action={
            admin && !demo ? (
              <button className="link" onClick={() => open("Invite member")}>
                <Plus size={16} />
                Invite member
              </button>
            ) : undefined
          }
        >
          <dl>
            {session.members.map((m) => (
              <div key={m.email}>
                <dt>{m.email}</dt>
                <dd>{m.role}</dd>
              </div>
            ))}
          </dl>
          <p className="foot pad">
            Admins manage settings, members, credits and reversals. Operators
            can manage invoices and payments. Auditors can read and export.
          </p>
        </Card>
        <Card title="Integrations">
          <dl>
            {[
              "Email & WhatsApp",
              "Accounting sync",
              "Online payments",
              "AI & document extraction",
              "Subscriptions",
            ].map((x) => (
              <div key={x}>
                <dt>{x}</dt>
                <dd className="muted">Not connected</dd>
              </div>
            ))}
          </dl>
          <p className="foot pad">
            Suggestions use recorded facts and rules. No messages or charges are
            initiated.
          </p>
        </Card>
        {demo && (
          <Card title="Sample workspace">
            <div className="pad">
              <p>
                This is a temporary sandbox. Use fictional details only. Reload
                to restore the original sample.
              </p>
              <button
                className="btn mt-4"
                onClick={() => open("Remove sample data")}
              >
                Remove sample data
              </button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
