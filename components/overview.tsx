import React, { useState, useMemo } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Expand,
  HandCoins,
  Wallet,
  Clock3,
  ShieldAlert,
  CircleHelp,
  ChartNoAxesCombined,
  FileWarning,
  ArrowDownLeft,
  FileText,
  Sparkles,
  ChevronRight,
  ClipboardList,
  AlertCircle,
} from "lucide-react";
import { useUI, Card, ViewAll, Person, ActivityList, Empty } from "./ui";
import {
  sum,
  flows,
  offset,
  dateLabel,
  money,
  compact,
  totals,
  buckets,
  ledger,
  day,
  type Row,
  type Data,
} from "../lib/model";
const colors = ["#1d6249", "#89cda2", "#ebbf59", "#f29765", "#dd625c"];
function path(values: number[], w: number, h: number, max: number, min = 0) {
  const y = values.map((n) => h - (h * (n - min)) / Math.max(1, max - min));
  const dx = w / (y.length - 1);
  return y
    .map((v, i) =>
      i
        ? `C${dx * (i - 0.58)} ${y[i - 1]} ${dx * (i - 0.42)} ${v} ${dx * i} ${v}`
        : `M0 ${v}`,
    )
    .join(" ");
}
function Spark({ v, color, n }: { v: number[]; color: string; n: number }) {
  const line = path(v, 87, 27, Math.max(...v), Math.min(...v));
  return (
    <svg className="spark" viewBox="-1 -2 89 37" aria-hidden>
      <defs>
        <linearGradient id={"k" + n} x2="0" y2="100%">
          <stop stopColor={color} stopOpacity=".18" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + "L87 35H0Z"} fill={`url(#k${n})`} />
      <path
        d={line}
        stroke={color}
        fill="none"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function KPIs() {
  const { rows, data, period, today, fmt, go, open } = useUI(),
    m = totals(rows);
  const receipts = flows(data).filter(
    (e) => e.date >= offset(today, 1 - period) && e.date <= today,
  );
  const trends = useMemo(() => {
    const f = flows(data);
    return Array.from({ length: 14 }, (_, k) => {
      const end = offset(today, Math.round((period * (k - 13)) / 13));
      const snap = totals(ledger(data, end, true));
      return [
        snap.total,
        snap.overdue,
        sum(
          f.filter(
            (e) =>
              e.date <= end && e.date > offset(end, -Math.ceil(period / 8)),
          ),
          (e) => e.amount,
        ),
        snap.held,
      ];
    });
  }, [period, today, data]);
  const stats = [
    {
      label: "Total outstanding",
      icon: Wallet,
      value: m.total,
      hint: m.open.length + " open invoices",
      tone: "mint",
      color: "#239764",
      filter: "Outstanding",
    },
    {
      label: "Overdue",
      icon: Clock3,
      value: m.overdue,
      hint: m.debt.length + " overdue invoices",
      tone: "red",
      color: "#ea6761",
      filter: "Overdue",
    },
    {
      label: "Collected",
      icon: ArrowDownLeft,
      value: sum(receipts, (e) => e.amount),
      hint: "Last " + period + " days",
      tone: "blue",
      color: "#5289eb",
      filter: "Period",
    },
    {
      label: "Blocked amount",
      icon: ShieldAlert,
      value: m.held,
      hint: m.blocked.length + " blocked invoices",
      tone: "amber",
      color: "#de9a2f",
      filter: "Blocked",
    },
  ];
  return (
    <div className="metrics">
      {stats.map((s, k) => (
        <button
          className="metric card"
          key={s.label}
          onClick={() => go(k === 2 ? "Payments" : "Invoices", s.filter)}
        >
          <span className="metriclabel">
            <span className={"square " + s.tone}>
              <s.icon size={18} />
            </span>
            {s.label}
          </span>
          <strong>{fmt(s.value)}</strong>
          <span className="hint">{s.hint}</span>
          <Spark n={k} v={trends.map((t) => t[k])} color={s.color} />
        </button>
      ))}
    </div>
  );
}
export function Trend({ full = false }: { full?: boolean }) {
  const { period, today, data, fmt, open } = useUI();
  const [active, hover] = useState<number | null>(null);
  const currency = data.org.currency;
  const receipts = flows(data);
  const count = period === 7 ? 7 : 15;
  const start = offset(today, 1 - period);
  const points = Array.from({ length: count }, (_, i) => {
    const from = offset(start, Math.floor((period * i) / count)),
      to = offset(start, Math.floor((period * (i + 1)) / count) - 1);
    const total = (shift: number) =>
      sum(
        receipts.filter(
          (r) => r.date >= offset(from, shift) && r.date <= offset(to, shift),
        ),
        (r) => r.amount,
      );
    return {
      x: dateLabel(to, false),
      label:
        from === to
          ? dateLabel(to, false)
          : dateLabel(from, false) + " – " + dateLabel(to, false),
      a: total(0),
      b: total(-period),
    };
  });
  const a = points.map((p) => p.a),
    b = points.map((p) => p.b);
  const max = Math.max(1, ...a, ...b),
    min = Math.min(0, ...a, ...b);
  const unit = 10 ** Math.floor(Math.log10((max - min) / 4)),
    step = (Math.ceil(((max - min) / 4 / unit) * 2) / 2) * unit;
  const bottom = Math.floor(min / step) * step,
    top = Math.max(bottom + 4 * step, Math.ceil(max / step) * step);
  const line = path(a, 640, 190, top, bottom);
  const t = active === null ? null : points[active];
  const body = (
    <>
      <div className="legend">
        <span>Selected period</span>
        <span>Previous period</span>
      </div>
      <div className="plot">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="guide" style={{ top: i * 25 + "%" }}>
            <span>
              {compact(Math.round(top - (i * (top - bottom)) / 4), currency)}
            </span>
          </div>
        ))}
        <svg
          viewBox="0 0 640 190"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Collections ${fmt(sum(a, (x) => x))}. Previous period ${fmt(sum(b, (x) => x))}. Open the trend for values by date.`}
        >
          <defs>
            <linearGradient id={"area" + full} x2="0" y2="100%">
              <stop stopColor="#42ad75" stopOpacity=".25" />
              <stop offset="1" stopColor="#47b981" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path d={line + "L640 190H0Z"} fill={`url(#area${full})`} />
          <path
            d={path(b, 640, 190, top, bottom)}
            stroke="#a9b3c0"
            strokeWidth="2"
            strokeDasharray="5 5"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            stroke="#218455"
            strokeWidth="2.7"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          className="enddot"
          style={{ top: ((top - a[count - 1]) / (top - bottom)) * 100 + "%" }}
        />
        {points.map((pt, i) => (
          <React.Fragment key={i}>
            {i % (period === 7 ? 1 : 2) === 0 && (
              <span
                className="xlabel"
                style={{ left: (i * 100) / (count - 1) + "%" }}
              >
                {pt.x}
              </span>
            )}
            <button
              aria-label={pt.label + " " + fmt(pt.a) + " vs " + fmt(pt.b)}
              className="hit"
              style={{
                left: (i * 100) / (count - 1) + "%",
                width: 100 / (count - 1) + "%",
              }}
              onPointerEnter={() => hover(i)}
              onFocus={() => hover(i)}
              onClick={() => hover(i)}
              onPointerLeave={() => hover(null)}
              onBlur={() => hover(null)}
            />
          </React.Fragment>
        ))}
        {t && (
          <div
            className="tip"
            style={{
              left:
                Math.max(18, Math.min(81, (active! * 100) / (count - 1))) + "%",
            }}
          >
            <b>{t.label}</b>
            <span>Collected {fmt(t.a)}</span>
            <span>Previous {fmt(t.b)}</span>
          </div>
        )}
      </div>
    </>
  );
  if (full)
    return (
      <>
        <div className="fullplot">{body}</div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Date range</th>
                <th>Collected</th>
                <th>Previous period</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.x}>
                  <td>{p.label}</td>
                  <td>{fmt(p.a)}</td>
                  <td>{fmt(p.b)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  return (
    <Card
      cl="trend"
      title="Collection trend"
      action={
        <button
          className="icon"
          aria-label="Expand collection trend"
          onClick={() => open("Collection trend")}
        >
          <Expand size={17} />
        </button>
      }
    >
      {body}
    </Card>
  );
}
export function Ageing({ set }: { set?: Row[] }) {
  const { rows, go, fmt, data, open } = useUI();
  const { total, ageing } = totals(set ?? rows);
  const [idx, setIdx] = useState(-1);
  let pos = 0;
  return (
    <Card
      cl="agecard"
      title="Receivables ageing"
      action={
        <button
          aria-label="Metric definitions"
          className="icon"
          onClick={() => open("Metric definitions")}
        >
          <CircleHelp size={17} />
        </button>
      }
    >
      <div className="agebody">
        <div className="donut">
          <svg viewBox="0 0 180 180" aria-hidden>
            <circle
              cx="90"
              cy="90"
              r="75"
              fill="none"
              stroke="#f0f3f1"
              strokeWidth="21"
            />
            {total > 0 &&
              ageing.map((v, i) => {
                const len = (100 * v) / total,
                  begin = pos;
                pos += len;
                return (
                  v > 0 && (
                    <circle
                      key={i}
                      cx="90"
                      cy="90"
                      r="75"
                      pathLength="100"
                      stroke={colors[i]}
                      strokeWidth={idx === i ? 25 : 21}
                      fill="none"
                      strokeDasharray={
                        Math.max(0.03, len - (len === 100 ? 0 : 0.65)) + " 100"
                      }
                      strokeDashoffset={-begin}
                      transform="rotate(-90 90 90)"
                      onPointerEnter={() => setIdx(i)}
                      onPointerLeave={() => setIdx(-1)}
                    />
                  )
                );
              })}
          </svg>
          <span>
            <strong>
              {idx < 0
                ? compact(total, data.org.currency)
                : Math.round((100 * ageing[idx]) / (total || 1)) + "%"}
            </strong>
            <small>{idx < 0 ? "Outstanding" : buckets[idx]}</small>
          </span>
        </div>
        <div className="agelegend">
          {buckets.map((b, i) => (
            <button
              key={b}
              disabled={!!set}
              onClick={() => go("Invoices", b)}
              onFocus={() => setIdx(i)}
              onBlur={() => setIdx(-1)}
              onPointerEnter={() => setIdx(i)}
              onPointerLeave={() => setIdx(-1)}
            >
              <i style={{ background: colors[i] }} />
              {b}
              <b>{fmt(ageing[i])}</b>
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}
export function Reason({ row }: { row: Row }) {
  const r = row.block?.reason || "Unknown";
  const [tone, Icon] =
    r === "Dispute" || r === "Invoice mismatch"
      ? (["red", AlertCircle] as const)
      : r === "Approval delay"
        ? (["purple", Clock3] as const)
        : r === "Missing PO"
          ? (["amber", FileWarning] as const)
          : (["blue", ClipboardList] as const);
  return (
    <span className={"pill " + tone}>
      <Icon size={14} />
      {r}
    </span>
  );
}
export function ActionTable({
  items,
  brief = false,
}: {
  items: Row[];
  brief?: boolean;
}) {
  const { open, fmt, today } = useUI();
  return !items.length ? (
    <Empty>No actions need your attention.</Empty>
  ) : (
    <div className="scroll">
      <table className="actionstable">
        <thead>
          <tr>
            <th>Customer</th>
            <th>Invoice</th>
            <th>Outstanding</th>
            <th>Overdue by</th>
            <th>Blocker</th>
            {!brief && <th>Owner</th>}
            <th>
              <span className="sr-only">Review</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr
              className="click"
              key={r.id}
              onClick={() => open("Review case", r.id)}
            >
              <td>
                <button className="textbutton">
                  <Person name={r.customer.name} />
                </button>
              </td>
              <td className="muted">{r.number}</td>
              <td className="num">{fmt(r.balance)}</td>
              <td>
                {r.overdue ? (
                  <span className="late">
                    {r.age} {r.age === 1 ? "day" : "days"}
                  </span>
                ) : (
                  "Not overdue"
                )}
              </td>
              <td>
                <Reason row={r} />
              </td>
              {!brief && <td>{r.issue?.owner || r.owner || "Unassigned"}</td>}
              <td>
                <button aria-label={"Review " + r.number} className="btn small">
                  Review
                  <ArrowRight size={14} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Exposure({ items }: { items: Row[] }) {
  const { fmt, go, open } = useUI();
  const customers = Array.from(
    new Set(items.filter((r) => r.balance).map((r) => r.customer)),
  )
    .map((c) => ({
      c,
      val: sum(
        items.filter((r) => r.customerId === c.id),
        (r) => r.balance,
      ),
    }))
    .sort((a, b) => b.val - a.val);
  return (
    <Card
      title="Top customers by balance"
      action={<ViewAll page="Customers" />}
    >
      {customers.length ? (
        <div className="list">
          {customers.slice(0, 5).map(({ c, val }) => (
            <button key={c.id} onClick={() => open("Customer details", c.id)}>
              <Person name={c.name} />
              <strong>{fmt(val)}</strong>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      ) : (
        <Empty>No outstanding balances.</Empty>
      )}
    </Card>
  );
}
export function Overview() {
  const { actions, data, rows, go, today, fmt, open, role } = useUI();
  const upcoming = rows.filter(
    (r) =>
      r.balance && !r.disputed && r.due >= today && r.due <= offset(today, 6),
  );
  return (
    <>
      {!data.invoices.length && role !== "Auditor" && (
        <section className="banner">
          <div>
            <h2>Bring in your first invoices</h2>
            <p>
              Import a CSV or start with one customer and create an invoice.
            </p>
          </div>
          <button className="btn" onClick={() => open("Import invoices")}>
            Import CSV
          </button>
          <button className="btn primary" onClick={() => open("New customer")}>
            New customer
          </button>
        </section>
      )}
      <KPIs />
      <div className="charts">
        <Trend />
        <Ageing />
      </div>
      <Card
        title={
          <>
            <span className="shine">
              <Sparkles size={18} />
            </span>
            Action centre <span className="count">{actions.length}</span>
          </>
        }
        action={<ViewAll page="Action centre" />}
      >
        <ActionTable items={actions.slice(0, 5)} brief />
      </Card>
      <button
        className="banner"
        onClick={() => go("Invoices", "Due this week")}
      >
        <HandCoins size={22} />
        <div>
          <h2>{fmt(sum(upcoming, (r) => r.balance))} due in the next 7 days</h2>
          <p>{upcoming.length} scheduled invoices, excluding disputes</p>
        </div>
        <ArrowUpRight size={20} />
      </button>
      <div className="two">
        <Exposure items={rows} />
        <Card title="Recent activity" action={<ViewAll page="Activity log" />}>
          <ActivityList items={data.activity.slice(0, 3)} />
        </Card>
      </div>
    </>
  );
}
