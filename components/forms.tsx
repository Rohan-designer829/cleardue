import React, { useState, type ReactNode } from "react";
import {
  ArrowRight,
  Download,
  Copy,
  Upload,
  FileText,
  Check,
  Mail,
  Plus,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import Papa from "papaparse";
import {
  useUI,
  Field,
  Form,
  OrgFields,
  readOrg,
  read,
  ActivityList,
  Person,
  Card,
  Pager,
  Empty,
  download,
  Dialog,
  Fail,
  type Modal,
  type Panel,
} from "./ui";
import {
  csvRow,
  day,
  dateLabel,
  offset,
  minor,
  major,
  customerDefaults,
  defaults,
  reasons,
  totals,
  suggestion,
  message,
  canDraft,
  type Row,
  type Customer,
  type Command,
} from "../lib/model";
import { validateRows } from "../lib/service";
import { findRow, match, Status, toCSV, Entries } from "./records";
import { Trend, Reason } from "./overview";

const amtPattern = "(0|[1-9][0-9]{0,8})([.][0-9]{1,2})?";
function Amount({
  label,
  name,
  value = "",
  onChange,
}: {
  label: string;
  name: string;
  value?: string;
  onChange?: (v: string) => void;
}) {
  return (
    <Field label={label}>
      <input
        name={name}
        inputMode="decimal"
        pattern={amtPattern}
        title="Enter an amount with up to 2 decimal places"
        required
        defaultValue={value}
        placeholder="0.00"
        onChange={(e) => onChange?.(e.target.value)}
      />
    </Field>
  );
}
function Owner({ value }: { value?: string }) {
  const { session } = useUI();
  return (
    <Field label="Owner">
      <input
        name="owner"
        list="owners"
        defaultValue={value || session.user}
        maxLength={100}
        required
      />
      <datalist id="owners">
        {session.members.map((m) => (
          <option key={m.email} value={m.email} />
        ))}
      </datalist>
    </Field>
  );
}
function CustomerForm({ c }: { c?: Customer }) {
  const { data, mutate } = useUI();
  const v = c || customerDefaults;
  return (
    <Form
      submit={(f) =>
        mutate(
          { op: "customer", id: c?.id, values: read(f) },
          c ? "Customer updated" : "Customer added",
        )
      }
      button={c ? "Save changes" : "Create customer"}
    >
      <Field label="Customer name" wide>
        <input
          data-focus
          name="name"
          defaultValue={v.name}
          maxLength={100}
          required
          placeholder="Company or customer name"
        />
      </Field>
      <Field label="Billing email">
        <input
          name="email"
          type="email"
          placeholder="accounts@example.com"
          defaultValue={v.email}
        />
      </Field>
      <Field label="Phone number">
        <input type="tel" name="phone" defaultValue={v.phone} />
      </Field>
      <Field label="GSTIN (optional)">
        <input name="gstin" maxLength={15} defaultValue={v.gstin} />
      </Field>
      <Field label="Payment terms (days)">
        <input
          min={0}
          max={365}
          name="terms"
          type="number"
          defaultValue={c?.terms ?? data.org.terms}
          required
        />
      </Field>
      <Field label="Billing address" wide>
        <textarea
          name="address"
          defaultValue={v.address}
          maxLength={400}
          rows={2}
        />
      </Field>
      <Field label="Permitted reminder channels" wide>
        <select name="permission" defaultValue={v.permission}>
          {["None", "Email", "WhatsApp", "Both"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </Field>
      <p className="muted span">
        Only enable a channel after confirming the customer’s permission. This
        does not send a message.
      </p>
    </Form>
  );
}
function InvoiceForm({ r, customer }: { r?: Row; customer?: string }) {
  const { data, today, fmt, mutate, open, session } = useUI();
  const customers = data.customers.filter((c) => !c.archived);
  const [cid, setCid] = useState(r?.customerId || customer || "");
  const [issued, setIssued] = useState(r?.issued || today);
  const terms = (key: string) =>
    customers.find((c) => c.id === key)?.terms ?? data.org.terms;
  const [due, setDue] = useState(r?.due || offset(issued, terms(cid)));
  const [net, n] = useState(r ? major(r.net) : ""),
    [tax, t] = useState(r ? major(r.tax) : "0"),
    [discount, d] = useState(r ? major(r.discount) : "0");
  const [draft, setDraft] = useState(r?.stage === "Draft");
  const locked = r?.stage === "Issued";
  let total = "—";
  try {
    total = fmt(minor(net) + minor(tax) - minor(discount));
  } catch {}
  if (!customers.length)
    return (
      <Empty>
        Create your first customer to issue an invoice.
        <button
          className="btn primary mt-4"
          onClick={() => open("New customer")}
        >
          New customer
        </button>
      </Empty>
    );
  return (
    <Form
      button={draft ? "Save draft" : r ? "Save invoice" : "Issue invoice"}
      submit={(f) =>
        mutate(
          {
            op: "invoice",
            id: r?.id,
            values: { ...read(f), customerId: cid, issued },
            draft,
          },
          draft ? "Draft saved" : r ? "Invoice updated" : "Invoice issued",
        )
      }
    >
      <Field label="Customer" wide>
        <select
          name="customerId"
          data-focus
          required
          disabled={locked}
          value={cid}
          onChange={(e) => {
            setCid(e.target.value);
            if (issued) setDue(offset(issued, terms(e.target.value)));
          }}
        >
          <option value="">Choose a customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      {!locked && (
        <button
          className="link span"
          type="button"
          onClick={() => open("New customer")}
        >
          <Plus size={14} />
          New customer
        </button>
      )}
      <Field label="Invoice number">
        <input
          name="number"
          maxLength={50}
          required
          readOnly={locked}
          defaultValue={
            r?.number ||
            "INV-" +
              Math.max(
                1001,
                ...data.invoices.map(
                  (i) =>
                    (Number(i.number.match(/^INV-(\d{1,9})$/)?.[1]) || 0) + 1,
                ),
              )
          }
        />
      </Field>
      <Owner value={r?.owner} />
      <Field label="Issue date">
        <input
          name="issued"
          type="date"
          value={issued}
          onChange={(e) => {
            setIssued(e.target.value);
            if (e.target.value) setDue(offset(e.target.value, terms(cid)));
          }}
          max={today}
          readOnly={locked}
          required
        />
      </Field>
      <Field label="Due date">
        <input
          name="due"
          type="date"
          value={due}
          min={issued}
          onChange={(e) => setDue(e.target.value)}
          required
        />
      </Field>
      <Amount
        name="net"
        label={"Net amount (" + data.org.currency + ")"}
        value={net}
        onChange={n}
      />
      <Amount
        name="tax"
        label={(data.org.tax === "None" ? "Tax" : data.org.tax) + " amount"}
        value={tax}
        onChange={t}
      />
      <Amount name="discount" label="Discount" value={discount} onChange={d} />
      <div className="summary">
        <small>Gross amount</small>
        <b>{total}</b>
      </div>
      <Field label="Description or PO reference" wide>
        <textarea name="memo" rows={2} defaultValue={r?.memo} maxLength={600} />
      </Field>
      {!locked && (
        <label className="check span">
          <input
            type="checkbox"
            checked={draft}
            onChange={(e) => setDraft(e.target.checked)}
          />
          Save as draft
        </label>
      )}
      <p className="muted span">
        Issuing creates a receivable. It won’t email your customer.
      </p>
    </Form>
  );
}
function Payment({ r, credit }: { r?: Row; credit: boolean }) {
  const { today, data, rows, fmt, mutate, open } = useUI();
  const [key, set] = useState(r?.id || "");
  const item = rows.find((x) => x.id === key);
  if (!rows.some((r) => r.balance))
    return <Empty>There are no open balances.</Empty>;
  return (
    <Form
      button={credit ? "Approve credit" : "Record payment"}
      submit={(f) =>
        mutate(
          { op: credit ? "credit" : "payment", ...read(f), invoiceId: key },
          credit ? "Credit posted" : "Payment recorded",
          { kind: "Invoice details", id: key },
        )
      }
    >
      <Field label="Invoice" wide>
        <select
          name="invoiceId"
          value={key}
          onChange={(e) => set(e.target.value)}
          required
          data-focus
        >
          <option value="">Choose invoice</option>
          {rows
            .filter((r) => r.balance)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.number} · {r.customer.name} · {fmt(r.balance)}
              </option>
            ))}
        </select>
      </Field>
      {item && (
        <div className="notice span">
          Remaining balance <strong>{fmt(item.balance)}</strong>
        </div>
      )}
      <Amount
        label={"Amount (" + data.org.currency + ")"}
        key={key}
        name="amount"
        value={item ? major(item.balance) : ""}
      />
      <Field label={credit ? "Credit note number" : "Payment reference"}>
        <input
          name="reference"
          required
          maxLength={100}
          placeholder={credit ? "CN-001" : "Bank or UPI reference"}
        />
      </Field>
      {credit ? (
        <Note label="Reason for credit" />
      ) : (
        <>
          <Field label="Payment date">
            <input
              name="date"
              defaultValue={today}
              min={item?.issued}
              type="date"
              required
              max={today}
            />
          </Field>
          <Field label="Method">
            <select name="method">
              {["Bank transfer", "UPI", "Cheque", "Cash", "Other"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
        </>
      )}
      <p className="muted span">
        Manual entry only. Verify the reference and amount before posting. This
        does not move money.
      </p>
    </Form>
  );
}
function Note({ label }: { label: string }) {
  return (
    <Field label={label} wide>
      <textarea name="note" required maxLength={2000} rows={4} data-focus />
    </Field>
  );
}
function Blocker({ r }: { r: Row }) {
  const { mutate, today } = useUI(),
    b = r.block;
  return (
    <Form
      button="Save blocker"
      submit={(f) =>
        mutate(
          { op: "blocker", invoiceId: r.id, values: read(f) },
          "Blocker recorded",
          { kind: "Review case", id: r.id },
        )
      }
    >
      <Field label="Blocker">
        <select name="reason" data-focus defaultValue={b?.reason || "Unknown"}>
          {reasons.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </Field>
      <Owner value={b?.owner || r.owner} />
      <Field label="Evidence or known facts" wide>
        <textarea
          name="evidence"
          required
          defaultValue={b?.evidence}
          rows={4}
          maxLength={2000}
          placeholder="Record who confirmed the issue and where. Choose Unknown if unverified."
        />
      </Field>
      <Field label="Follow-up date">
        <input
          name="followUp"
          type="date"
          required
          defaultValue={b?.followUp || today}
        />
      </Field>
      <Field label="Promised payment date">
        <input name="promise" type="date" defaultValue={b?.promise || ""} />
      </Field>
      <p className="muted span">An open dispute pauses reminder drafting.</p>
    </Form>
  );
}
function Draft({ r }: { r: Row }) {
  const { mutate, notify, data } = useUI();
  const [text, set] = useState(message(r, data.org));
  const options = (["Email", "WhatsApp"] as const).filter((ch) =>
    canDraft(r, ch),
  );
  if (!options.length)
    return (
      <Empty>
        Drafts require an open, undisputed balance and a permitted contact
        channel.
      </Empty>
    );
  return (
    <Form
      button="Save draft"
      submit={(f) =>
        mutate(
          { op: "draft", invoiceId: r.id, ...read(f) },
          "Draft saved. No message sent.",
          { kind: "Invoice details", id: r.id },
        )
      }
    >
      <Field label="Channel" wide>
        <select name="channel">
          {options.map((ch) => (
            <option key={ch} value={ch}>
              {ch +
                " · " +
                (ch === "Email" ? r.customer.email : r.customer.phone)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Message" wide>
        <textarea
          name="note"
          data-focus
          rows={9}
          value={text}
          required
          maxLength={2000}
          onChange={(e) => set(e.target.value)}
        />
      </Field>
      <button
        className="link"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            notify("Draft copied");
          } catch {
            notify("Select the message and copy it manually.");
          }
        }}
      >
        <Copy size={15} />
        Copy draft
      </button>
      <p className="muted span">
        Rules-based draft. Delivery is not connected. Saving adds this draft to
        the activity log.
      </p>
    </Form>
  );
}
function Detail({ r, review }: { r: Row; review: boolean }) {
  const { data, fmt, open, mutate, role, today, loading } = useUI();
  const entries = data.entries.filter((x) => x.invoiceId === r.id),
    history = data.activity.filter((a) => a.invoiceId === r.id);
  const can = role !== "Auditor",
    admin = role === "Admin",
    b = r.issue;
  const go = (kind: Modal) => () => open(kind, r.id);
  return (
    <div className="stack detail">
      <div className="between">
        <button
          className="textbutton"
          onClick={() => open("Customer details", r.customerId)}
        >
          <Person name={r.customer.name} sub={r.number} />
        </button>
        <Status r={r} />
      </div>
      <div className="banner">
        <div>
          <p>Outstanding</p>
          <h2>{fmt(r.balance)}</h2>
          <p>{r.age ? r.age + " days overdue" : "Due " + dateLabel(r.due)}</p>
        </div>
        {!!r.balance && can && (
          <button className="btn primary" onClick={go("Record payment")}>
            Record payment
          </button>
        )}
      </div>
      {!review && (
        <>
          <dl>
            {[
              ["Issue date", dateLabel(r.issued)],
              ["Due date", dateLabel(r.due)],
              ["Owner", r.owner || "Unassigned"],
              [
                "Net + tax − discount",
                fmt(r.net) + " + " + fmt(r.tax) + " − " + fmt(r.discount),
              ],
              ["Gross", fmt(r.gross)],
              ["Paid", fmt(r.paid)],
              ["Credits", fmt(r.credits)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {r.memo && <p>{r.memo}</p>}
        </>
      )}
      {(!!r.balance || b) && (
        <div className="casebox">
          <div className="between">
            <h3>
              {b?.resolved
                ? "Resolved blocker"
                : !r.balance
                  ? "Closed case"
                  : b?.snooze && b.snooze > today
                    ? "Snoozed until " + dateLabel(b.snooze)
                    : "Payment blocker"}
            </h3>
            {r.block ? <Reason row={r} /> : b?.reason || "Unverified"}
          </div>
          {b && (
            <>
              <p className="evidence">{b.evidence}</p>
              <p>
                {b.owner} · Follow up {dateLabel(b.followUp)}
                {b.promise ? " · Promised " + dateLabel(b.promise) : ""}
              </p>
            </>
          )}
          {r.balance > 0 && !b?.resolved && <strong>{suggestion(b)}</strong>}
          {!!r.balance && can && (
            <div className="inlinebuttons">
              {b?.resolved || !!(b?.snooze && b.snooze > today) ? (
                <button
                  className="btn"
                  disabled={loading}
                  onClick={() =>
                    mutate({ op: "reopen", invoiceId: r.id }, "Case reopened", {
                      kind: "Review case",
                      id: r.id,
                    })
                  }
                >
                  Reopen
                </button>
              ) : (
                <>
                  <button className="btn small" onClick={go("Record blocker")}>
                    {b ? "Edit blocker" : "Record blocker"}
                  </button>
                  {b && (
                    <>
                      <button className="btn small" onClick={go("Snooze")}>
                        Snooze
                      </button>
                      <button
                        className="btn small"
                        onClick={go("Resolve blocker")}
                      >
                        Resolve blocker
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
      {can && (
        <div className="inlinebuttons">
          {r.balance > 0 &&
            (canDraft(r, "Email") || canDraft(r, "WhatsApp")) && (
              <button className="btn" onClick={go("Draft reminder")}>
                <Mail size={16} />
                Draft reminder
              </button>
            )}
          {r.stage === "Draft" && (
            <button
              className="btn primary"
              disabled={loading}
              onClick={() =>
                mutate({ op: "issue", invoiceId: r.id }, "Invoice issued")
              }
            >
              Issue invoice
            </button>
          )}
          <button className="btn" onClick={go("Add note")}>
            Add note
          </button>
          {review ? (
            <button className="btn" onClick={go("Invoice details")}>
              Invoice details
            </button>
          ) : (
            <>
              {r.stage !== "Void" && (
                <button className="btn" onClick={go("Edit invoice")}>
                  Edit invoice
                </button>
              )}
              {admin && r.balance > 0 && (
                <button className="btn" onClick={go("Credit note")}>
                  Credit note
                </button>
              )}
              {admin && r.stage !== "Void" && !entries.length && (
                <button className="btn warn" onClick={go("Void invoice")}>
                  Void invoice
                </button>
              )}
            </>
          )}
        </div>
      )}
      {r.balance > 0 && !canDraft(r, "Email") && !canDraft(r, "WhatsApp") && (
        <p className="foot">
          {r.disputed
            ? "Reminders paused during dispute."
            : "Reminder drafts require a permitted channel in customer details."}
        </p>
      )}
      {!!entries.length && !review && (
        <Card title="Payment history">
          <Entries items={entries} />
        </Card>
      )}
      <Card title="Activity">
        <Pager items={history} size={4}>
          {(list) => <ActivityList items={list} />}
        </Pager>
      </Card>
    </div>
  );
}
function CustomerDetails({ c }: { c: Customer }) {
  const { open, rows, role, fmt, data } = useUI();
  const items = rows.filter((r) => r.customerId === c.id),
    m = totals(items);
  const drafts = data.activity.filter(
    (a) =>
      a.action.includes("draft saved") &&
      items.some((r) => r.id === a.invoiceId),
  );
  return (
    <div className="stack">
      <Person name={c.name} sub={c.email || "No billing email"} />
      <p>{[c.phone, c.address, c.gstin].filter(Boolean).join(" · ")}</p>
      <p>
        {c.terms} day terms · Permitted reminders — {c.permission}
      </p>
      <div className="banner">
        <div>
          <p>Outstanding</p>
          <h2>{fmt(m.total)}</h2>
        </div>
        <button
          className="btn"
          onClick={() => toCSV(items, data.org.currency, "statement")}
        >
          <Download size={15} />
          Statement
        </button>
      </div>
      {role !== "Auditor" && (
        <div className="inlinebuttons">
          {!c.archived && (
            <button
              className="btn primary"
              onClick={() => open("New invoice", c.id)}
            >
              New invoice
            </button>
          )}
          <button className="btn" onClick={() => open("Edit customer", c.id)}>
            Edit customer
          </button>
          <button
            className="btn"
            onClick={() => open("Change customer status", c.id)}
          >
            {c.archived ? "Restore" : "Archive"}
          </button>
        </div>
      )}
      <Card title="Invoices">
        <Pager items={items}>
          {(list) => (
            <div className="list">
              {list.map((r) => (
                <button
                  key={r.id}
                  onClick={() => open("Invoice details", r.id)}
                >
                  {r.number}
                  <Status r={r} />
                  <strong>{fmt(r.balance)}</strong>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          )}
        </Pager>
      </Card>
      {!!drafts.length && (
        <Card title="Draft history">
          <ActivityList items={drafts} />
        </Card>
      )}
    </div>
  );
}

function Importer() {
  const { data, today, mutate, loading } = useUI();
  const [file, setFile] = useState<string[][]>([]),
    [mapping, map] = useState<Record<string, string>>({}),
    [err, error] = useState("");
  const fields = [
    "Number",
    "Customer",
    "Issued",
    "Due",
    "Net",
    "Tax",
    "Discount",
    "Owner",
  ];
  const load = async (f?: File) => {
    setFile([]);
    error("");
    if (!f) return;
    try {
      if (f.size > 500000 || !f.name.toLowerCase().endsWith(".csv"))
        throw Error("Choose a CSV of at most 500 KB.");
      const parsed = Papa.parse<string[]>(await f.text(), {
        skipEmptyLines: "greedy",
        delimiter: ",",
      });
      if (
        parsed.errors.length ||
        parsed.data.length < 2 ||
        parsed.data.length > 501 ||
        parsed.data[0].length > 60
      )
        throw Error("Provide a header and 1–500 valid comma-separated rows.");
      const head = parsed.data[0].map((v) => v.trim().toLowerCase());
      if (
        head.some((v) => !v) ||
        new Set(head).size !== head.length ||
        parsed.data.some((r) => r.length !== head.length)
      )
        throw Error(
          "Use unique column headers and the same number of cells per row.",
        );
      if (
        head.includes("currency") &&
        parsed.data
          .slice(1)
          .some(
            (r) =>
              r[head.indexOf("currency")].trim().toUpperCase() !==
              data.org.currency,
          )
      )
        throw Error("CSV currency must match your workspace.");
      if (
        ["paid", "credits"].some(
          (k) =>
            head.includes(k) &&
            parsed.data.slice(1).some((r) => Number(r[head.indexOf(k)]) !== 0),
        )
      )
        throw Error(
          "Import unpaid invoices only. Post payments and credits separately.",
        );
      setFile(parsed.data);
      map(
        Object.fromEntries(
          fields.map((k) => [k, String(head.indexOf(k.toLowerCase()))]),
        ),
      );
    } catch (e) {
      error((e as Error).message);
    }
  };
  const selected = Object.values(mapping).filter((x) => x !== "-1");
  const mapped =
    !!file.length &&
    fields.slice(0, 5).every((k) => mapping[k] !== "-1") &&
    new Set(selected).size === selected.length;
  const records = mapped
    ? file.slice(1).map((r) => {
        const v = fields.map((k) => r[Number(mapping[k])]?.trim() || "");
        return csvRow.safeParse({
          number: v[0],
          customer: v[1],
          issued: v[2],
          due: v[3],
          net: v[4],
          tax: v[5] || "0",
          discount: v[6] || "0",
          owner: v[7],
          memo: "",
        });
      })
    : [];
  const valid = records.flatMap((r) => (r.success ? [r.data] : [])),
    checks = validateRows(valid, data, today);
  let j = 0;
  const issues = records.map((r) =>
    r.success
      ? checks[j++]
      : r.error.issues.map((i) => "Check " + String(i.path[0])).join(", "),
  );
  const errors = issues.filter(Boolean).length;
  return (
    <div className="stack">
      <p>
        Upload unpaid invoices in {data.org.currency}. Use YYYY-MM-DD dates and
        plain amounts. New customer names create contacts with reminders
        disabled.
      </p>
      <button
        className="link"
        onClick={() =>
          download("cleardue-template", [
            fields,
            [
              "IN-001",
              "Example Studio",
              today,
              offset(today, 30),
              "10000",
              "0",
              "0",
              "",
            ],
          ])
        }
      >
        <Download size={15} />
        Download CSV template
      </button>
      <Field label="Choose CSV · 500 KB or less">
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => load(e.target.files?.[0])}
        />
      </Field>
      <Fail msg={err} />
      {!!file.length && (
        <>
          <h3>Match columns</h3>
          <div className="gridform">
            {fields.map((k, i) => (
              <Field key={k} label={k + (i < 5 ? " *" : "")}>
                <select
                  value={mapping[k]}
                  onChange={(e) => map({ ...mapping, [k]: e.target.value })}
                >
                  <option value="-1">Not mapped</option>
                  {file[0].map((c, n) => (
                    <option value={n} key={n}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
          {mapped ? (
            <>
              <h3>
                {records.length - errors} ready · {errors} errors
              </h3>
              <Pager items={records.map((r, i) => i)} size={6}>
                {(list) => (
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Row</th>
                          <th>Invoice</th>
                          <th>Customer</th>
                          <th>Net</th>
                          <th>Result</th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((i) => (
                          <tr key={i}>
                            <td>{i + 2}</td>
                            {["Number", "Customer", "Net"].map((k) => (
                              <td key={k}>{file[i + 1][Number(mapping[k])]}</td>
                            ))}
                            <td className={issues[i] ? "late" : ""}>
                              {issues[i] || "Ready"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Pager>
              {!!errors && (
                <p>
                  Correct the listed rows and upload the CSV again. No invoices
                  were changed.
                </p>
              )}
              <button
                disabled={!!errors || loading}
                onClick={() =>
                  mutate(
                    { op: "import", rows: valid },
                    valid.length + " invoices imported · 0 skipped",
                  )
                }
                className="btn primary"
              >
                Import {valid.length} invoices
              </button>
            </>
          ) : (
            <p>Map each required field to a different column.</p>
          )}
        </>
      )}
    </div>
  );
}
function SearchPanel() {
  const { data, rows, open } = useUI(),
    [q, set] = useState("");
  const invoices = rows.filter((r) => findRow(r, q)).slice(0, 7),
    people = data.customers
      .filter((c) => match(c.name + " " + c.email, q))
      .slice(0, 5);
  return (
    <div className="stack">
      <input
        aria-label="Global search"
        type="search"
        data-focus
        value={q}
        onChange={(e) => set(e.target.value)}
        placeholder="Invoice number, customer or owner"
      />
      {!people.length && !invoices.length && (
        <Empty>No results for “{q}”</Empty>
      )}
      <div className="list">
        {people.map((c) => (
          <button key={c.id} onClick={() => open("Customer details", c.id)}>
            <Person name={c.name} />
            <strong>Customer</strong>
          </button>
        ))}
        {invoices.map((r) => (
          <button key={r.id} onClick={() => open("Invoice details", r.id)}>
            <FileText size={17} />
            {r.number}
            <strong>{r.customer.name}</strong>
          </button>
        ))}
      </div>
    </div>
  );
}
export function Panels({ panel }: { panel: Panel }) {
  const ui = useUI(),
    {
      data,
      session,
      demo,
      leave,
      clear,
      open,
      mutate,
      close,
      account,
      rows,
      actions,
      fmt,
      today,
      error,
      role,
      go,
    } = ui;
  const { kind, id } = panel,
    r = rows.find((r) => r.id === id),
    c = data.customers.find((c) => c.id === id);
  const entry = data.entries.find((e) => e.id === id);
  let content: ReactNode;
  switch (kind) {
    case "New customer":
    case "Edit customer":
      content = <CustomerForm c={c} />;
      break;
    case "Customer details":
      if (c) content = <CustomerDetails c={c} />;
      break;
    case "New invoice":
    case "Edit invoice":
      content = <InvoiceForm r={r} customer={c?.id} />;
      break;
    case "Invoice details":
    case "Review case":
      if (r) content = <Detail r={r} review={kind === "Review case"} />;
      break;
    case "Record payment":
    case "Credit note":
      content = <Payment r={r} credit={kind === "Credit note"} />;
      break;
    case "Record blocker":
      if (r) content = <Blocker r={r} />;
      break;
    case "New case":
      content = (
        <div className="list">
          <p>Select an open invoice to document its blocker.</p>
          <Pager items={rows.filter((x) => x.balance)}>
            {(list) =>
              list.map((x) => (
                <button key={x.id} onClick={() => open("Record blocker", x.id)}>
                  {x.number}
                  <strong>{x.customer.name}</strong>
                  {fmt(x.balance)}
                </button>
              ))
            }
          </Pager>
        </div>
      );
      break;
    case "Draft reminder":
      if (r) content = <Draft r={r} />;
      break;
    case "Snooze":
      content = (
        <Form
          button="Snooze"
          submit={(f) =>
            mutate({ op: "snooze", invoiceId: id, ...read(f) }, "Case snoozed")
          }
        >
          <Field label="Show again on" wide>
            <input type="date" required min={offset(today, 1)} name="date" />
          </Field>
        </Form>
      );
      break;
    case "Add note":
    case "Resolve blocker":
    case "Void invoice":
    case "Reverse entry": {
      const action = {
        "Add note": "note",
        "Resolve blocker": "resolve",
        "Void invoice": "void",
        "Reverse entry": "reverse",
      }[kind];
      content = (
        <Form
          danger={["void", "reverse"].includes(action)}
          button={kind}
          submit={(f) =>
            mutate(
              { op: action, invoiceId: id, entryId: id, ...read(f) },
              action === "note"
                ? "Note saved"
                : action === "void"
                  ? "Invoice voided"
                  : action === "resolve"
                    ? "Blocker resolved"
                    : "Reversal recorded",
              r ? { kind: "Invoice details", id } : undefined,
            )
          }
        >
          {action === "void" && (
            <p className="span">
              Voiding {r?.number} removes its balance and preserves its history.
              This cannot be undone.
            </p>
          )}
          {action === "reverse" && entry && (
            <p className="span">
              Reverse {fmt(entry.amount)} for {entry.reference} and restore the
              balance? Both entries will remain visible.
            </p>
          )}
          <Note
            label={
              action === "note"
                ? "Note"
                : action === "resolve"
                  ? "What resolved the blocker?"
                  : "Reason"
            }
          />
        </Form>
      );
      break;
    }
    case "Change customer status":
      content = (
        <Form
          button={c?.archived ? "Restore" : "Archive"}
          submit={() =>
            mutate({ op: "archive", id }, "Customer status updated")
          }
        >
          <p className="span">
            {c?.archived ? "Restore" : "Archive"} {c?.name}? All history will be
            retained.
          </p>
        </Form>
      );
      break;
    case "Import invoices":
      content = <Importer />;
      break;
    case "Search":
      content = <SearchPanel />;
      break;
    case "Collection trend":
      content = <Trend full />;
      break;
    case "Metric definitions":
      content = (
        <div className="stack">
          <p>
            Outstanding includes every issued invoice’s remaining gross balance
            after payments, credits and reversals. Drafts and voids are
            excluded.
          </p>
          <p>
            Overdue begins the day after the due date in {data.org.zone}. The
            final bucket begins at 91 days.
          </p>
          <p>
            Blocked is the outstanding amount with an active documented reason.
            Blocked and overdue can overlap. Both are part of the outstanding
            balance.
          </p>
          <p>
            Collected is net manual payment activity in the selected period.
            Credits are excluded. The trend compares equal periods. Small charts
            show balance changes or rolling receipts.
          </p>
        </div>
      );
      break;
    case "Notifications":
      content = !data.org.notifications ? (
        <p>In-app notifications are disabled in Settings.</p>
      ) : (
        <div className="list">
          {actions.length ? (
            actions.slice(0, 12).map((a) => (
              <button key={a.id} onClick={() => open("Review case", a.id)}>
                <AlertCircle size={16} />
                {a.number} · {a.block?.reason || "Overdue"}
                <strong>{fmt(a.balance)}</strong>
              </button>
            ))
          ) : (
            <Empty>You’re all caught up.</Empty>
          )}
        </div>
      );
      break;
    case "Account":
      content = (
        <div className="stack">
          <Person name={session.user} sub={session.email} />
          <p>
            {demo
              ? "Temporary sandbox · All data resets on reload."
              : role + " · " + data.org.name}
          </p>
          <button className="btn" onClick={() => go("Settings")}>
            Workspace settings
          </button>
          <button className="btn primary" onClick={leave}>
            {demo ? "Exit demo" : "Sign out"}
          </button>
        </div>
      );
      break;
    case "Workspaces":
      content = (
        <div className="stack">
          <div className="list">
            {session.spaces.map((s) => (
              <button
                disabled={s.id === session.active}
                key={s.id}
                onClick={() => account({ op: "switch", space: s.id })}
              >
                <Person name={s.name} />
                <strong>{s.role}</strong>
                {s.id === session.active && <Check size={16} />}
              </button>
            ))}
          </div>
          {demo ? (
            <>
              <p>
                Fictional sample workspace. Changes last until you reload or
                exit.
              </p>
              <button
                className="btn"
                onClick={() => open("Remove sample data")}
              >
                Remove sample data
              </button>
              <button className="btn primary" onClick={leave}>
                Exit demo
              </button>
            </>
          ) : (
            <>
              <button className="btn" onClick={() => open("Create workspace")}>
                Create workspace
              </button>
              <button className="btn" onClick={() => open("Join workspace")}>
                Join workspace
              </button>
            </>
          )}
        </div>
      );
      break;
    case "Remove sample data":
      content = (
        <Form danger button="Clear sandbox" submit={clear}>
          <p className="span">
            Clear all sample data including your sandbox changes? Reload to
            restore the original example.
          </p>
        </Form>
      );
      break;
    case "Create workspace":
      content = (
        <Form
          button="Create workspace"
          submit={(f) =>
            account({ op: "create", org: readOrg(f) }, "Workspace created")
          }
        >
          <OrgFields org={defaults} />
        </Form>
      );
      break;
    case "Invite member":
      content = session.invite ? (
        <div className="stack">
          <p>
            Share this single-use code privately with the invited member. It
            expires in 48 hours. No email was sent.
          </p>
          <textarea
            aria-label="Invitation code"
            readOnly
            value={session.invite}
            onFocus={(e) => e.target.select()}
          />
        </div>
      ) : (
        <Form
          button="Generate code"
          submit={(f) =>
            account({ op: "invite", space: session.active, ...read(f) })
          }
        >
          <Field label="Member email" wide>
            <input type="email" name="email" required />
          </Field>
          <Field label="Access" wide>
            <select name="role">
              <option>Operator</option>
              <option>Auditor</option>
            </select>
          </Field>
        </Form>
      );
      break;
    case "Join workspace":
      content = (
        <Form button="Join" submit={(f) => account({ op: "join", ...read(f) })}>
          <Field label="Invitation code" wide>
            <input name="code" required />
          </Field>
        </Form>
      );
      break;
    case "Help & support":
      content = (
        <div className="stack">
          <h3>Getting started</h3>
          <p>
            Create a customer, then issue an invoice. For bulk entry, use Import
            CSV on the Invoices page.
          </p>
          <p>
            Open a balance to document a blocker, review evidence and draft a
            permitted reminder. Enter payments manually after checking your bank
            statement.
          </p>
          <p>
            Press Ctrl or ⌘ + K to search. Press Escape to close any dialog.
          </p>
          <button className="btn" onClick={() => open("Metric definitions")}>
            How balances are calculated
          </button>
          <button className="btn" onClick={() => go("Settings")}>
            Review connection status
          </button>
        </div>
      );
      break;
  }
  return (
    <Dialog
      title={kind}
      close={close}
      large={[
        "Collection trend",
        "Import invoices",
        "Invoice details",
        "Review case",
      ].includes(kind)}
    >
      <Fail msg={error} />
      {content || <Empty>This record is no longer available.</Empty>}
    </Dialog>
  );
}
