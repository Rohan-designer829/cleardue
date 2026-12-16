import {
  type Session,
  type Invoice,
  type Activity,
  defaults,
  customerDefaults,
  id,
  offset,
  day,
  empty,
  reasons,
} from "./model";
export function sample(): Session {
  const org = { ...defaults, name: "Forma Studio" };
  const s = empty(org),
    today = day(),
    active = id();
  const companies = [
    "Orbit Labs",
    "Layers Design",
    "Mintly Foods",
    "Pixelcraft",
    "Northstar Tech",
    "Prism Retail",
    "Tandem Works",
    "Nimble Systems",
    "Fieldstone",
    "Ember Digital",
    "Scale Logistics",
    "Cloudline",
    "Meridian Creative",
    "Paper Kite",
    "Lighthouse Co.",
    "Alto Media",
  ];
  s.customers = companies.map((name, i) => ({
    ...customerDefaults,
    id: id(),
    name,
    permission: "Email",
    email: "accounts@" + name.split(" ")[0].toLowerCase() + i + ".example",
    address: ["Bengaluru", "Mumbai", "Hyderabad", "Pune"][i % 4] + ", India",
  }));
  const by = ["Arjun Mehta", "Isha Rao", "Dev Kumar"];
  let counter = 1037;
  function add(idx: number, amount: number, due: number, term = 30) {
    const inv: Invoice = {
      id: id(),
      number: "INV-" + counter++,
      stage: "Issued",
      customerId: s.customers[idx % companies.length].id,
      net: amount * 100,
      tax: 0,
      discount: 0,
      owner: by[idx % 3],
      memo: "Design and consulting services",
      issued: offset(today, due - term),
      due: offset(today, due),
    };
    s.invoices.unshift(inv);
    event(inv, inv.issued, "Invoice issued", inv.number);
    return inv;
  }
  function event(
    i: Invoice,
    d: string,
    action: string,
    detail: string,
    extras: Partial<Activity> = {},
  ) {
    s.activity.push({
      id: id(),
      invoiceId: i.id,
      at: new Date(
        Math.min(
          Date.now() - s.activity.length * 3000,
          Date.parse(d + "T05:10:00Z") + s.activity.length * 71000,
        ),
      ).toISOString(),
      who: i.owner,
      action,
      detail,
      ...extras,
    });
  }
  function pay(i: Invoice, d: number, amount = i.net) {
    const date = offset(today, d);
    s.entries.push({
      id: id(),
      invoiceId: i.id,
      kind: "Payment",
      date,
      amount,
      method: "Bank transfer",
      reference: "BNK" + (70301 + s.entries.length),
      reverses: "",
    });
    event(i, date, "Payment recorded", i.number + " · Bank transfer");
  }
  const intervals = [
    64, 72, 45, 82, 97, 61, 90, 118, 76, 62, 88, 108, 74, 100, 122, 28, 46, 38,
    26, 44, 61, 45, 34, 56, 48, 59, 67, 35, 56, 63,
  ];
  for (let j = 0; j < 90; j++) {
    const value = j < 30 ? intervals[j] * 550 : 17000 + ((j * 21737) % 48000);
    const d = -2 * j - (j % 3 === 0 ? 0 : 1);
    pay(add(6 + j, value, d - 4), d);
  }
  const open = [
    [0, 125000, -48],
    [1, 84000, -34],
    [2, 68000, -21],
    [3, 42000, -98],
    [4, 55000, -71],
    [5, 32400, -14],
    [6, 52500, -9],
    [7, 38700, -5],
    [8, 72000, 4],
    [9, 95000, 9],
    [10, 110000, 14],
    [11, 85000, 11],
    [12, 129000, 22],
    [13, 56000, 18],
    [14, 48000, 27],
    [15, 48000, 2],
  ];
  const evidence = [
    "Purchase order missing from the accounts team’s invoice checklist.",
    "Finance confirmed that the business head’s approval is pending.",
    "Customer flagged a mismatch with the agreed service fee.",
    "The customer requested a signed delivery acknowledgement.",
    "The customer has challenged the number of hours billed.",
    "The agreed payment date has passed without a receipt.",
  ];
  const order = [0, 1, 2, 3, 4, 5];
  open.forEach(([idx, amount, due]) => {
    const invoice = add(idx, amount + (idx === 6 ? 15000 : 0), due);
    if (idx === 6) pay(invoice, -5, 1500000);
    if (idx < 6) {
      const reason = reasons[order[idx]];
      s.blockers.push({
        id: id(),
        invoiceId: invoice.id,
        reason,
        owner: invoice.owner,
        followUp: offset(today, idx % 3),
        evidence: evidence[idx],
        resolved: false,
        promise: idx === 5 ? offset(today, -2) : "",
        snooze: "",
      });
      event(
        invoice,
        offset(today, -idx),
        "Blocker recorded",
        reason + " · " + evidence[idx],
        { previousBlocker: null },
      );
    }
  });
  s.activity.sort((a, b) => b.at.localeCompare(a.at));
  s.entries.sort((a, b) => b.date.localeCompare(a.date));
  return {
    user: by[0],
    email: "arjun@forma.example",
    active,
    revision: 1,
    spaces: [{ id: active, name: org.name, role: "Admin" }],
    data: s,
    members: by.map((n, i) => ({
      email: n.split(" ")[0].toLowerCase() + "@forma.example",
      role: i ? "Operator" : "Admin",
    })),
  };
}
