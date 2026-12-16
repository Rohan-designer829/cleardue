import { test, expect, type Page, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { day, offset } from "../lib/model";
import fs from "node:fs/promises";
const btn = (p: Page | Locator, name: string) =>
  p.getByRole("button", { name, exact: true });
const nav = (p: Page, n: string) =>
  p.locator("aside:visible").getByTitle(n, { exact: true }).click();
const email = () => crypto.randomUUID() + "@example.org";
const dialog = (p: Page) => p.getByRole("dialog");
async function signup(p: Page, addr: string) {
  await p.goto("/welcome");
  await btn(p, "Get started").click();
  await p.getByLabel("Your name").fill("Asha Rao");
  await p.getByLabel("Work email").fill(addr);
  await p.getByLabel("Password").fill("A-test-pass-905!");
  await btn(p, "Create account").click();
  await p
    .getByLabel("Legal business name")
    .fill("QA Studio " + crypto.randomUUID().slice(0, 4));
  await btn(p, "Create workspace").click();
  await expect(p.locator("h1")).toHaveText("Receivables overview");
}
async function invoice(p: Page) {
  await nav(p, "Customers");
  await btn(p, "New customer").click();
  await p.getByLabel("Customer name").fill("QA Fruits");
  await p.getByLabel("Billing email").fill("test@example.com");
  await p.getByLabel("Permitted reminder channels").selectOption("Email");
  await btn(p, "Create customer").click();
  await expect(p.locator("tbody")).toContainText("QA Fruits");
  await nav(p, "Invoices");
  await btn(p, "New invoice").click();
  await dialog(p)
    .getByRole("combobox", { name: "Customer", exact: true })
    .selectOption({ label: "QA Fruits" });
  await p.getByLabel("Invoice number").fill("IN-100");
  await p.getByLabel("Issue date").fill(offset(day(), -35));
  await p.getByLabel("Due date").fill(offset(day(), -5));
  await p.getByLabel("Net amount").fill("10000");
  await btn(p, "Issue invoice").click();
  await expect(p.locator("tbody")).toContainText("₹10,000");
  await btn(p, "IN-100").click();
}
test("create account and customer, post partial and final receipts, reload, export and sign out", async ({
  page: p,
}) => {
  const addr = email();
  await signup(p, addr);
  await invoice(p);
  const d = dialog(p);
  const payment = async (n: string, ref: string) => {
    await btn(d, "Record payment").click();
    await d.getByLabel("Amount (INR)").fill(n);
    await d.getByLabel("Payment reference").fill(ref);
    await btn(d, "Record payment").click();
  };
  await payment("4000", "R-1");
  await expect(d.locator(".banner")).toContainText("₹6,000");
  await p.keyboard.press("Escape");
  await p.reload();
  await expect(p.locator(".metric").first()).toContainText("₹6,000");
  await expect(p.locator(".metric").nth(1)).toContainText("₹6,000");
  await nav(p, "Customers");
  await expect(p.locator("tbody")).toContainText("₹6,000");
  await nav(p, "Reports");
  await expect(p.locator("dl")).toContainText("₹6,000");
  const download = p.waitForEvent("download");
  await btn(p, "Export balances").click();
  const file = await download;
  expect(await fs.readFile(await file.path(), "utf8")).toContain("6000.00");
  await nav(p, "Invoices");
  await btn(p, "IN-100").click();
  await payment("6001", "R-2");
  await expect(d.getByRole("alert")).toContainText("₹6,000");
  await d.getByLabel("Amount (INR)").fill("6000");
  await btn(d, "Record payment").click();
  await expect(d.locator(".pill").first()).toHaveText("Paid");
  await expect(btn(d, "Draft reminder")).toHaveCount(0);
  await p.keyboard.press("Escape");
  await nav(p, "Action centre");
  await expect(p.getByText("No matching records")).toBeVisible();
  await p.locator(".userbtn").click();
  await btn(d, "Sign out").click();
  await btn(p, "Sign in").click();
  await d.getByLabel("Work email").fill(addr);
  await d.getByLabel("Password").fill("A-test-pass-905!");
  await btn(d, "Sign in").click();
  await expect(p.locator(".metric").nth(2)).toContainText("₹10,000");
});
test("record evidence, save edited reminder, snooze, reopen and resolve", async ({
  page: p,
}) => {
  await signup(p, email());
  await invoice(p);
  const d = dialog(p);
  await btn(d, "Record blocker").click();
  await d
    .getByRole("combobox", { name: "Blocker", exact: true })
    .selectOption("Missing PO");
  await d
    .getByLabel("Evidence or known facts")
    .fill("PO not entered in confirmation");
  await btn(d, "Save blocker").click();
  await expect(d).toContainText("Request purchase order");
  await btn(d, "Draft reminder").click();
  await d.getByLabel("Message").fill("Could you confirm the PO?");
  await btn(d, "Save draft").click();
  await expect(d).toContainText("Could you confirm the PO?");
  await expect(d).toContainText("Missing PO");
  await btn(d, "Snooze").click();
  await d.getByLabel("Show again on").fill(offset(day(), 3));
  await btn(d, "Snooze").click();
  await nav(p, "Action centre");
  await expect(p.getByText("No matching records")).toBeVisible();
  await p.getByLabel("Case status").selectOption("Snoozed");
  await btn(p, "Review IN-100").click();
  await btn(d, "Reopen").click();
  await btn(d, "Resolve blocker").click();
  await d.getByLabel("What resolved the blocker?").fill("PO reviewed");
  await btn(d, "Resolve blocker").click();
  await expect(d).toContainText("Resolved blocker");
  await p.keyboard.press("Escape");
  await nav(p, "Overview");
  await expect(p.locator(".metric").last()).toContainText("₹0");
  await expect(p.locator(".metric").first()).toContainText("₹10,000");
});
test("bulk import validation, custom column mapping and re-import protection", async ({
  page: p,
}) => {
  await signup(p, email());
  await nav(p, "Invoices");
  const d = dialog(p);
  const upload = (raw: string) =>
    p
      .locator("input[type=file]")
      .setInputFiles({
        name: "test.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(raw),
      });
  const header = "Number,Customer,Issued,Due,Net\n";
  const row = 'CSV-01,"Acme, Inc",' + day() + "," + day() + ",4567.12";
  await btn(p, "Import CSV").click();
  await upload(
    header + row + "\n" + row + "\nCSV-02,Acme,invalid,invalid,oops",
  );
  await expect(d).toContainText("2 errors");
  await expect(d).toContainText("Duplicate invoice number");
  await expect(btn(d, "Import 2 invoices")).toBeDisabled();
  await upload(header.replace("Net", "Total") + row);
  await d.getByLabel("Net *").selectOption({ label: "Total" });
  await btn(d, "Import 1 invoices").click();
  await expect(p.locator("tbody")).toContainText("₹4,567.12");
  await expect(p.locator("tbody")).toContainText("Acme, Inc");
  await btn(p, "Import CSV").click();
  await upload(header + row);
  await expect(d).toContainText("Duplicate invoice number");
  await p.keyboard.press("Escape");
  await nav(p, "Overview");
  await expect(p.locator(".metric").nth(1)).toContainText("₹0");
});
test("demo, search keyboard shortcut, mobile navigation, responsive tables and zoom", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/demo");
  await expect(p.locator("h1")).toBeVisible();
  await p.keyboard.press("Control+k");
  await expect(p.getByLabel("Global search")).toBeFocused();
  await p.keyboard.type("XYZNOTFOUND");
  await expect(dialog(p)).toContainText("No results");
  await p.keyboard.press("Escape");
  await btn(p, "Expand collection trend").click();
  await expect(dialog(p).locator("tbody tr")).toHaveCount(15);
  await p.keyboard.press("Escape");
  await p.getByLabel("Collection period").selectOption("7");
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 880 });
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  for (const item of [
    "Customers",
    "Invoices",
    "Payments",
    "Action centre",
    "Reports",
    "Settings",
    "Activity log",
    "Overview",
  ]) {
    await btn(p, "Open menu").click();
    await nav(p, item);
    await expect(p.locator("h1")).toContainText(
      item === "Overview" ? "Receivables" : item,
    );
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      390,
    );
  }
  await btn(p, "New invoice").click();
  await expect(dialog(p).getByLabel("Invoice number")).toBeVisible();
  await p.keyboard.press("Escape");
  await p.locator(".metric").nth(1).click();
  await expect(p.getByLabel("Invoice filter")).toHaveValue("Overdue");
  expect(errors).toEqual([]);
});
test("automated checks on sample dashboard and public page", async ({
  page: p,
}) => {
  for (const [route, width] of [
    ["/demo", 1440],
    ["/demo", 390],
    ["/welcome", 1440],
    ["/welcome", 375],
  ] as const) {
    await p.setViewportSize({ width, height: 900 });
    await p.goto(route);
    await p.waitForSelector("h1");
    await p.evaluate(() => document.fonts.ready);
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
    ).toEqual([]);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
  }
});
test("HTTP validation, origin check and unavailable integration actions", async ({
  request,
}) => {
  const url = "/api/workspace";
  expect((await request.post(url, { data: { op: "read" } })).status()).toBe(
    403,
  );
  const headers = { origin: "http://127.0.0.1:3022", "x-cleardue": "1" };
  for (const op of ["send", "webhook", "drop", "setRole"]) {
    expect((await request.post(url, { headers, data: { op } })).status()).toBe(
      400,
    );
  }
  expect(
    (
      await request.post(url, {
        headers,
        data: { op: "switch", space: crypto.randomUUID() },
      })
    ).status(),
  ).toBe(401);
});
