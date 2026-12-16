import { z } from "zod";
export const id = () => crypto.randomUUID();
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RuleError(message);
}
export class RuleError extends Error {}
export const day = (zone = "Asia/Kolkata", time = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(time);
export const offset = (date: string, n: number) =>
  new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
export const diff = (a: string, b: string) =>
  (Date.parse(a) - Date.parse(b)) / 86400000;
export function dateLabel(d: string, year = true) {
  return new Date(d).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  });
}
export const moneyPattern = /^(0|[1-9]\d{0,8})(\.\d{1,2})?$/;
export function minor(raw: string) {
  check(
    moneyPattern.test(raw),
    "Enter an amount up to 9 digits with at most two decimal places.",
  );
  const [whole, frac = ""] = raw.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}
export const major = (n: number) =>
  Math.floor(n / 100) + "." + String(n % 100).padStart(2, "0");
export function money(n: number, currency = "INR") {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n / 100);
}
export function compact(n: number, currency: string) {
  const x =
    currency === "INR"
      ? ([
          [10000000, "Cr"],
          [100000, "L"],
          [1000, "k"],
        ] as const)
      : ([
          [1000000, "M"],
          [1000, "k"],
        ] as const);
  for (const [v, s] of x)
    if (n >= v * 100) return money(Math.round(n / v), currency) + s;
  return money(n, currency);
}
export const reasons = [
  "Missing PO",
  "Approval delay",
  "Invoice mismatch",
  "Delivery proof",
  "Dispute",
  "Missed promise",
  "GST discrepancy",
  "Unknown",
] as const;
export const roles = ["Admin", "Operator", "Auditor"] as const;
const name = z.string().trim().min(1).max(100),
  short = z.string().trim().max(120),
  uid = z.uuid(),
  date = z.iso.date().refine((s) => s >= "1900-01-01" && s <= "9998-12-31"),
  note = z.string().trim().min(1).max(2000);
const amt = z
  .string()
  .regex(moneyPattern, "Use up to 9 digits and 2 decimal places.");
const terms = z.coerce.number().int().min(0).max(365);
export const orgSchema = z.object({
  name,
  currency: z.enum(["INR", "USD", "GBP", "EUR", "AED"]),
  country: name,
  zone: z.enum([
    "Asia/Kolkata",
    "Asia/Dubai",
    "Asia/Singapore",
    "Europe/London",
    "America/New_York",
    "UTC",
  ]),
  terms,
  tax: z.enum(["None", "GST", "VAT"]),
  notifications: z.boolean(),
});
export type Org = z.infer<typeof orgSchema>;
export const defaults: Org = {
  name: "",
  currency: "INR",
  country: "India",
  zone: "Asia/Kolkata",
  tax: "GST",
  terms: 30,
  notifications: true,
};
const customer = z.object({
  name,
  email: z.union([z.email().max(200), z.literal("")]),
  phone: short,
  address: z.string().trim().max(400),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/,
      "Check the GSTIN format.",
    ),
  terms,
  permission: z.enum(["None", "Email", "WhatsApp", "Both"]),
});
export const invoiceFields = z.object({
  number: z.string().trim().min(1).max(50),
  customerId: uid,
  issued: date,
  due: date,
  net: amt,
  tax: amt,
  discount: amt,
  owner: short,
  memo: z.string().trim().max(600),
});
export const csvRow = invoiceFields
  .omit({ customerId: true })
  .extend({ customer: name });
const blocker = z.object({
  reason: z.enum(reasons),
  evidence: note,
  owner: name,
  followUp: date,
  promise: z.union([date, z.literal("")]),
});
const onInvoice = { invoiceId: uid };
export const commands = z.discriminatedUnion("op", [
  z.object({ op: z.literal("settings"), org: orgSchema }),
  z.object({ op: z.literal("customer"), id: uid.optional(), values: customer }),
  z.object({ op: z.literal("archive"), id: uid }),
  z.object({
    op: z.literal("invoice"),
    id: uid.optional(),
    values: invoiceFields,
    draft: z.boolean(),
  }),
  z.object({ op: z.literal("import"), rows: z.array(csvRow).min(1).max(500) }),
  z.object({ op: z.literal("issue"), ...onInvoice }),
  z.object({ op: z.literal("void"), ...onInvoice, note }),
  z.object({
    op: z.literal("payment"),
    ...onInvoice,
    amount: amt,
    date,
    method: z.enum(["Bank transfer", "UPI", "Cheque", "Cash", "Other"]),
    reference: name,
  }),
  z.object({
    op: z.literal("credit"),
    ...onInvoice,
    amount: amt,
    reference: name,
    note,
  }),
  z.object({ op: z.literal("reverse"), entryId: uid, note }),
  z.object({ op: z.literal("blocker"), ...onInvoice, values: blocker }),
  z.object({ op: z.literal("resolve"), ...onInvoice, note }),
  z.object({ op: z.literal("snooze"), ...onInvoice, date }),
  z.object({ op: z.literal("reopen"), ...onInvoice }),
  z.object({ op: z.literal("note"), ...onInvoice, note }),
  z.object({
    op: z.literal("draft"),
    ...onInvoice,
    channel: z.enum(["Email", "WhatsApp"]),
    note,
  }),
]);
export type Command = z.infer<typeof commands>;
export type Role = (typeof roles)[number];
export type Customer = z.infer<typeof customer> & {
  id: string;
  archived: boolean;
};
export type Invoice = Omit<
  z.infer<typeof invoiceFields>,
  "net" | "tax" | "discount"
> & {
  id: string;
  net: number;
  tax: number;
  discount: number;
  stage: "Draft" | "Issued" | "Void";
};
export type Entry = {
  id: string;
  invoiceId: string;
  kind: "Payment" | "Credit" | "Reversal";
  amount: number;
  date: string;
  method: string;
  reference: string;
  reverses: string;
};
export type Blocker = z.infer<typeof blocker> & {
  id: string;
  invoiceId: string;
  resolved: boolean;
  snooze: string;
};
export type Activity = {
  id: string;
  invoiceId: string;
  at: string;
  who: string;
  action: string;
  detail: string;
  previous?: Invoice;
  previousBlocker?: Blocker | null;
};
export type Data = {
  org: Org;
  customers: Customer[];
  invoices: Invoice[];
  entries: Entry[];
  blockers: Blocker[];
  activity: Activity[];
};
export type Space = { id: string; name: string; role: Role };
export type Session = {
  user: string;
  email: string;
  spaces: Space[];
  active: string;
  revision: number;
  data?: Data;
  members: { email: string; role: Role }[];
  invite?: string;
};
export const empty = (org: Org): Data => ({
  org,
  customers: [],
  invoices: [],
  entries: [],
  blockers: [],
  activity: [],
});
export const buckets = [
  "Not due",
  "1–30 days",
  "31–60 days",
  "61–90 days",
  "90+ days",
];
export const ageIndex = (days: number) =>
  days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4;
export function sum<T>(xs: T[], fn: (x: T) => number) {
  return xs.reduce((s, x) => s + fn(x), 0);
}
export function suggestion(b?: Blocker) {
  if (!b) return "Unknown — request clarification";
  return {
    "Missing PO": "Request purchase order",
    "Delivery proof": "Request delivery receipt",
    "Approval delay": "Check approval status",
    "Invoice mismatch": "Review invoice details",
    "GST discrepancy": "Verify tax details",
    Dispute: "Review dispute",
    "Missed promise": "Confirm payment date",
    Unknown: "Unknown — request clarification",
  }[b.reason];
}
export function ledger(
  data: Data,
  asOf = day(data.org.zone),
  historic = false,
) {
  const { org } = data;
  const customers = new Map(data.customers.map((c) => [c.id, c]));
  const issues = new Map(data.blockers.map((b) => [b.invoiceId, b]));
  const invoices = new Map(data.invoices.map((i) => [i.id, i]));
  if (historic) {
    for (const a of data.activity) {
      if (day(org.zone, new Date(a.at)) <= asOf) break;
      if (a.previous) invoices.set(a.invoiceId, a.previous);
      if (a.previousBlocker !== undefined) {
        if (a.previousBlocker) issues.set(a.invoiceId, a.previousBlocker);
        else issues.delete(a.invoiceId);
      }
    }
  }
  const entries = new Map(data.entries.map((e) => [e.id, e]));
  const amounts = new Map<string, { paid: number; credits: number }>();
  for (const e of data.entries) {
    if (e.date > asOf) continue;
    const val = amounts.get(e.invoiceId) ?? { paid: 0, credits: 0 };
    const original = entries.get(e.reverses) ?? e;
    if (original.kind === "Payment") val.paid += e.amount;
    else val.credits += e.amount;
    amounts.set(e.invoiceId, val);
  }
  return [...invoices.values()]
    .filter((i) => !historic || i.issued <= asOf)
    .map((i) => {
      const { paid, credits } = amounts.get(i.id) ?? { paid: 0, credits: 0 };
      const gross = i.net + i.tax - i.discount,
        balance = i.stage === "Issued" ? gross - paid - credits : 0;
      const age = balance > 0 ? Math.max(0, diff(asOf, i.due)) : 0;
      const status =
        i.stage !== "Issued"
          ? i.stage
          : !balance
            ? "Paid"
            : paid
              ? "Partially paid"
              : age
                ? "Overdue"
                : "Open";
      const issue = issues.get(i.id);
      const block = balance && issue && !issue.resolved ? issue : undefined;
      const disputed = block?.reason === "Dispute";
      const documented = !!block && block.reason !== "Unknown";
      const overdue = age > 0;
      const actionable =
        balance > 0 &&
        !issue?.resolved &&
        (block || overdue) &&
        (!block?.snooze || block.snooze <= asOf);
      const priority =
        (disputed ? 80 : 0) +
        (block?.promise && block.promise < asOf ? 60 : 0) +
        (documented ? 25 : 0) +
        age +
        Math.log10(1 + balance) * 5;
      return {
        ...i,
        customer: customers.get(i.customerId)!,
        age,
        bucket: ageIndex(age),
        status,
        overdue,
        paid,
        credits,
        balance,
        gross,
        issue,
        block,
        documented,
        disputed,
        actionable,
        priority,
      };
    });
}
export type Row = ReturnType<typeof ledger>[number];
export function flows(data: Data) {
  const lookup = new Map(data.entries.map((e) => [e.id, e]));
  return data.entries.filter(
    (e) => (lookup.get(e.reverses) ?? e).kind === "Payment",
  );
}
export function totals(rows: Row[]) {
  const open = rows.filter((r) => r.balance);
  const debt = open.filter((r) => r.overdue),
    blocked = open.filter((r) => r.documented),
    disputes = open.filter((r) => r.disputed);
  const bal = (r: Row) => r.balance;
  return {
    open,
    debt,
    blocked,
    disputes,
    total: sum(open, bal),
    overdue: sum(debt, bal),
    held: sum(blocked, bal),
    disputed: sum(disputes, bal),
    ageing: buckets.map((_, k) =>
      sum(
        open.filter((r) => r.bucket === k),
        bal,
      ),
    ),
  };
}
export function canDraft(r: Row, channel: "Email" | "WhatsApp") {
  const c = r.customer;
  return !!(
    r.balance &&
    !r.disputed &&
    (c.permission === channel || c.permission === "Both") &&
    (channel === "Email" ? c.email : c.phone)
  );
}
export function message(r: Row, org: Org) {
  const request =
    r.block && r.block.reason !== "Unknown"
      ? `Could you help us with the following step — ${suggestion(r.block).toLowerCase()}?`
      : "Could you confirm the payment date or let us know if any information is missing?";
  return `Hello ${r.customer.name} team,\n\nI’m following up on invoice ${r.number}, due ${dateLabel(r.due)}. The outstanding balance is ${money(r.balance, org.currency)}. ${request}\n\nThank you,\n${org.name}`;
}

export const customerDefaults: Omit<Customer, "id"> = {
  name: "",
  email: "",
  address: "",
  phone: "",
  gstin: "",
  terms: 30,
  permission: "None",
  archived: false,
};
