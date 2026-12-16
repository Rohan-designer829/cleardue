import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const ctx = await browser.newContext();
const page = await ctx.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.error(m.text().slice(0, 300));
});
page.on("pageerror", (e) => console.error(e));
await page.goto(process.env.PREVIEW || "http://127.0.0.1:3022/demo");
await page.getByText("Receivables overview").waitFor({ timeout: 7000 });
await page.evaluate(() => document.fonts.ready);
for (const width of [1440, 1280, 768, 390, 320]) {
  await page.setViewportSize({ width, height: width > 900 ? 980 : 900 });
  await page.screenshot({ path: "test-results/overview-" + width + ".png" });
  console.log(
    width,
    await page.evaluate(() => [
      document.documentElement.scrollWidth,
      Array.from(
        document.querySelectorAll(
          ".agelegend button,.metric,.headtools,.pagehead,.workspace",
        ),
      )
        .filter((el) => el.scrollWidth > el.clientWidth)
        .map((e) => e.className),
    ]),
  );
  if (width === 1440 || width === 390) {
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    console.log(
      "axe",
      JSON.stringify(
        violations.map((v) => [
          v.id,
          v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
        ]),
      ).slice(0, 800),
    );
  }
}
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto("http://127.0.0.1:3022/welcome");
await page.waitForSelector(".hero");
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "test-results/welcome.png" });
await browser.close();
