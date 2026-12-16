import {
  commands,
  check,
  day,
  minor,
  ledger,
  money,
  canDraft,
  id,
  customerDefaults,
  type Data,
  type Role,
  type Activity,
  type Invoice,
  type Entry,
  type Command,
  type Row,
} from "./model";
const key = (s: string) => s.trim().normalize("NFKC").toLowerCase();
export function validateInvoice(
  i: {
    issued: string;
    due: string;
    net: string;
    discount: string;
    tax: string;
  },
  today: string,
) {
  check(i.issued <= today, "Issue date cannot be in the future.");
  check(i.due >= i.issued, "Due date cannot be before the issue date.");
  const net = minor(i.net),
    tax = minor(i.tax),
    discount = minor(i.discount);
  check(
    net > 0 && discount <= net && net + tax - discount > 0,
    "Gross must be positive and discount cannot exceed net.",
  );
  return { net, tax, discount };
}
export function validateRows(
  rows: Extract<Command, { op: "import" }>["rows"],
  data: Data,
  today: string,
) {
  const numbers = new Set(data.invoices.map((i) => key(i.number)));
  return rows.map((i) => {
    try {
      check(!numbers.has(key(i.number)), "Duplicate invoice number");
      numbers.add(key(i.number));
      check(
        !data.customers.some(
          (c) => key(i.customer) === key(c.name) && c.archived,
        ),
        "Restore the archived customer first.",
      );
      validateInvoice(i, today);
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  });
}
// Pure transaction. Throwing discards the copy including any provisional import rows.
export function apply(
  before: Data,
  input: unknown,
  who: string,
  role: Role,
  now = new Date(),
): Data {
  const cmd = commands.parse(input);
  check(role !== "Auditor", "Auditors have read-only access.");
  const admin = role === "Admin";
  const s = structuredClone(before),
    today = day(s.org.zone, now);
  const fmt = (n: number) => money(n, s.org.currency);
  const log = (
    action: string,
    detail: string,
    invoiceId = "",
    extra: Partial<Activity> = {},
  ) => {
    s.activity.unshift({
      id: id(),
      action,
      detail,
      invoiceId,
      at: now.toISOString(),
      who,
      ...extra,
    });
  };
  const ref = (reference: string) =>
    check(
      !s.entries.some(
        (e) => e.kind !== "Reversal" && key(e.reference) === key(reference),
      ),
      "This payment or credit reference has already been used.",
    );
  function post(e: Entry, comment = "") {
    s.entries.unshift(e);
    log(
      e.kind === "Payment"
        ? "Payment recorded"
        : e.kind === "Credit"
          ? "Credit posted"
          : "Entry reversed",
      [fmt(e.amount), e.method, e.reference, comment]
        .filter(Boolean)
        .join(" · "),
      e.invoiceId,
    );
  }
  if (cmd.op === "settings") {
    check(admin, "Only admins can change preferences.");
    check(
      !s.invoices.length || s.org.currency === cmd.org.currency,
      "Currency is locked after the first invoice.",
    );
    s.org = cmd.org;
    log(
      "Preferences updated",
      s.org.name + " · " + s.org.currency + " · " + s.org.zone,
    );
  } else if (cmd.op === "customer") {
    const v = cmd.values,
      c = s.customers.find((x) => x.id === cmd.id);
    check(!cmd.id || c, "Customer not found.");
    check(
      !s.customers.some(
        (x) =>
          x !== c &&
          (key(x.name) === key(v.name) || (v.gstin && x.gstin === v.gstin)),
      ),
      "A customer with this name or GSTIN already exists.",
    );
    check(
      !["Both", "Email"].includes(v.permission) || v.email,
      "Enter an email for email reminders.",
    );
    check(
      !["Both", "WhatsApp"].includes(v.permission) ||
        /^\+?[\d ()-]{7,22}$/.test(v.phone),
      "Enter a valid phone number for WhatsApp.",
    );
    if (c) Object.assign(c, v);
    else s.customers.unshift({ ...v, id: id(), archived: false });
    log(c ? "Customer updated" : "Customer added", v.name);
  } else if (cmd.op === "archive") {
    const c = s.customers.find((x) => x.id === cmd.id);
    check(c, "Customer not found.");
    check(
      !ledger(s, today).some(
        (r) => r.customerId === c.id && (r.balance || r.stage === "Draft"),
      ),
      "Settle or void open invoices and drafts first.",
    );
    c.archived = !c.archived;
    log(c.archived ? "Customer archived" : "Customer restored", c.name);
  } else if (cmd.op === "import") {
    const errors = validateRows(cmd.rows, s, today);
    check(
      !errors.some(Boolean),
      "Import stopped. " + errors.filter(Boolean)[0],
    );
    for (const { customer, ...fields } of cmd.rows) {
      let c = s.customers.find((c) => key(c.name) === key(customer));
      if (!c) {
        c = {
          ...customerDefaults,
          terms: s.org.terms,
          name: customer,
          id: id(),
        };
        s.customers.unshift(c);
        log("Customer imported", customer);
      }
      const inv: Invoice = {
        ...fields,
        ...validateInvoice(fields, today),
        id: id(),
        customerId: c.id,
        stage: "Issued",
      };
      s.invoices.unshift(inv);
      log("Invoice imported", inv.number, inv.id);
    }
    log("CSV imported", cmd.rows.length + " invoices");
  } else if (cmd.op === "invoice") {
    const v = cmd.values,
      i = s.invoices.find((x) => x.id === cmd.id);
    check(!cmd.id || i, "Invoice not found.");
    check(
      !s.invoices.some((x) => x !== i && key(x.number) === key(v.number)),
      "Invoice number already exists.",
    );
    check(
      s.customers.some((x) => x.id === v.customerId && !x.archived),
      "Select an active customer.",
    );
    const fields = { ...v, ...validateInvoice(v, today) };
    if (i) {
      check(i.stage !== "Void", "Voided invoices are locked.");
      if (i.stage === "Issued") {
        check(
          !cmd.draft &&
            i.customerId === v.customerId &&
            i.issued === v.issued &&
            i.number === v.number,
          "Issued number, date and customer cannot change.",
        );
        check(
          !s.entries.some((e) => e.invoiceId === i.id) ||
            (i.net === fields.net &&
              i.discount === fields.discount &&
              i.tax === fields.tax),
          "Amounts are locked after posting. Use a credit note or reversal.",
        );
      }
      log("Invoice updated", v.number, i.id, { previous: { ...i } });
      Object.assign(i, fields, { stage: cmd.draft ? "Draft" : "Issued" });
    } else {
      const invoiceId = id();
      s.invoices.unshift({
        ...fields,
        id: invoiceId,
        stage: cmd.draft ? "Draft" : "Issued",
      });
      log(
        cmd.draft ? "Draft created" : "Invoice issued",
        v.number + " · " + fmt(fields.net + fields.tax - fields.discount),
        invoiceId,
      );
    }
  } else if (cmd.op === "reverse") {
    check(admin, "Admin approval is required for reversals.");
    const entry = s.entries.find((e) => e.id === cmd.entryId);
    check(
      entry &&
        entry.kind !== "Reversal" &&
        !s.entries.some((e) => e.reverses === entry.id),
      "Entry missing or already reversed.",
    );
    post(
      {
        id: id(),
        invoiceId: entry.invoiceId,
        amount: -entry.amount,
        kind: "Reversal",
        reverses: entry.id,
        date: today,
        method: entry.method,
        reference: entry.reference,
      },
      cmd.note,
    );
  } else {
    const inv = s.invoices.find((i) => i.id === cmd.invoiceId);
    check(inv, "Invoice not found.");
    const r = ledger(s, today).find((r) => r.id === inv.id)!;
    if (cmd.op === "issue" || cmd.op === "void") {
      if (cmd.op === "void") {
        check(
          admin &&
            inv.stage !== "Void" &&
            !s.entries.some((e) => e.invoiceId === inv.id),
          "Only admins can void invoices without posted entries.",
        );
        log("Invoice voided", cmd.note, inv.id, { previous: { ...inv } });
        inv.stage = "Void";
      } else {
        check(inv.stage === "Draft", "Only drafts can be issued.");
        log("Invoice issued", inv.number, inv.id, { previous: { ...inv } });
        inv.stage = "Issued";
      }
    } else if (cmd.op === "note") {
      log("Note added", cmd.note, inv.id);
    } else {
      check(r.balance > 0, "This invoice has no open balance.");
      if (cmd.op === "payment" || cmd.op === "credit") {
        const amount = minor(cmd.amount);
        check(
          amount > 0 && amount <= r.balance,
          "Enter a positive amount up to " + fmt(r.balance) + ".",
        );
        ref(cmd.reference);
        const base = {
          id: id(),
          amount,
          reference: cmd.reference,
          invoiceId: inv.id,
          reverses: "",
        };
        if (cmd.op === "payment") {
          check(
            cmd.date >= inv.issued && cmd.date <= today,
            "Payment must fall between the issue date and today.",
          );
          post({
            ...base,
            kind: "Payment",
            date: cmd.date,
            method: cmd.method,
          });
        } else {
          check(admin, "Only admins can post credits.");
          post(
            { ...base, kind: "Credit", date: today, method: "Credit note" },
            cmd.note,
          );
        }
      } else if (cmd.op === "draft") {
        check(
          canDraft(r, cmd.channel),
          "Reminders are paused. Check contact permission, dispute and payment status.",
        );
        log(cmd.channel + " draft saved", cmd.note, inv.id);
      } else {
        const b = r.issue,
          previousBlocker = b ? { ...b } : null;
        const event = (action: string, detail: string) =>
          log(action, detail, inv.id, { previousBlocker });
        if (cmd.op === "blocker") {
          check(
            !r.disputed || cmd.values.reason === "Dispute",
            "Resolve this dispute with a note before changing the reason.",
          );
          if (b) Object.assign(b, cmd.values, { resolved: false, snooze: "" });
          else
            s.blockers.push({
              id: id(),
              invoiceId: r.id,
              ...cmd.values,
              resolved: false,
              snooze: "",
            });
          event(
            b ? "Blocker updated" : "Blocker recorded",
            cmd.values.reason + " · " + cmd.values.evidence,
          );
        } else {
          check(b, "Record a blocker first.");
          if (cmd.op === "reopen") {
            check(b.resolved || b.snooze, "This case is already active.");
            b.resolved = false;
            b.snooze = "";
            event("Case reopened", b.reason);
          } else if (cmd.op === "snooze") {
            check(
              !b.resolved && cmd.date > today,
              "Choose a future date for an active case.",
            );
            b.snooze = cmd.date;
            event("Case snoozed", "Until " + cmd.date);
          } else {
            check(!b.resolved, "Already resolved.");
            b.resolved = true;
            b.snooze = "";
            event("Blocker resolved", cmd.note);
          }
        }
      }
    }
  }
  check(s.invoices.length <= 20000, "Workspace invoice limit reached.");
  return s;
}
