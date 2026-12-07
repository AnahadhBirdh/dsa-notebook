/// <reference lib="dom" />
// My Progress (PROMPTS-PART33.md, Phase 122 + the final check), with no real GFG / LeetCode calls:
// empty state → mark 2 problems today → streak 1, today's heatmap cell shade 2, Easy count → reload
// keeps it → export, clear, import brings it back → undo one: counts drop, the streak stays.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { PracticeRegistry } from "../../src/types/registry";

const reg = JSON.parse(
  readFileSync(join(process.cwd(), "src/data/practice-registry.json"), "utf8"),
) as PracticeRegistry;
// Class 5 has InterviewBit problems (ticked by hand): LOOP_CMPL and NESTED_CMPL, both easy
const cls = reg.classes.find((c) =>
  c.problems.some((p) => p.url?.includes("interviewbit.com/problems/loopcmpl")),
)!;
const two = cls.problems
  .filter((p) => p.url?.includes("interviewbit.com"))
  .slice(0, 2);

async function tick(page: Page, name: string) {
  page.once("dialog", (d) => void d.accept());
  await page
    .locator(`.ps-class[data-class="${cls.id}"] .ps-problem`, { hasText: name })
    .first()
    .getByRole("button", { name: `Mark done: ${name}` })
    .click();
}

for (const vp of [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]) {
  test(`My Progress at ${vp.width}: the final check`, async ({ page }) => {
    await page.setViewportSize(vp);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/**", (r) =>
      r.fulfill({ json: /calendar/.test(r.request().url()) ? {} : [] }),
    );

    // linked from the Practice page; empty state
    await page.goto("/#/practice");
    await page.getByRole("link", { name: "My Progress →" }).click();
    await expect(page).toHaveURL(/#\/practice\/progress$/);
    await expect(
      page.getByRole("heading", { name: "Nothing solved yet" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Go to Problem sheet" }).click();
    await expect(page).toHaveURL(/#\/practice\/problems$/);

    // mark 2 problems today
    await page.locator(`.ps-class[data-class="${cls.id}"] summary`).click();
    for (const p of two) await tick(page, p.name);
    await page.goto("/#/practice/progress");

    const stat = (k: string) =>
      page.locator(".pp-stats > div", { hasText: k }).locator("dd");
    const check = async (n: number) => {
      await expect(page.locator(".pp-solved-line strong")).toHaveText(
        `${n} / 505`,
      );
      await expect(stat("Current streak")).toHaveText("1 🔥");
      await expect(page.locator(".pp-tile.is-easy .pp-tile__num")).toHaveText(
        new RegExp(`^${n}/`),
      );
      const today = page.locator(".pp-heat__cell.is-today");
      await expect(today).toHaveAttribute("data-count", String(n));
      await expect(today).toHaveClass(new RegExp(`\\bs${n === 1 ? 1 : 2}\\b`));
    };
    await check(2);
    await expect(page.locator(".pp-heat .pp-card__title")).toContainText(
      "2 submissions in the past year",
    );
    await expect(page.locator('.pp-badge[data-badge="first"]')).toHaveClass(
      /is-earned/,
    );
    await expect(
      page.locator('.pp-badge[data-badge="streak-3"]'),
    ).toContainText("Solve on 3 days in a row");
    await expect(page.locator(".pp-recent li")).toHaveCount(2);
    await page.getByRole("tab", { name: "By class" }).click();
    await expect(page.locator(".pp-byclass li")).toHaveCount(66);
    await expect(
      page.locator(`.pp-byclass li[data-class="${cls.id}"] .pp-byclass__count`),
    ).toHaveText(`2/${cls.problems.length}`);
    await page.getByRole("radio", { name: "This Sem" }).click();
    await expect(page.locator(".pp-byclass li")).toHaveCount(44);

    // the cell readout
    await page.locator(".pp-heat__cell.is-today").click();
    await expect(page.locator(".pp-heat__readout")).toHaveText(
      /^2 submissions on \d+ \w{3} \d{4}$/,
    );

    // refresh keeps it
    await page.reload();
    await check(2);

    // export → clear → import
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export progress" }).click();
    const file = await (await download).path();
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Nothing solved yet" }),
    ).toBeVisible();
    await page.getByTestId("import-file").setInputFiles(file);
    await expect(page.locator(".pp-status").first()).toHaveText(
      "Progress imported (merged with what was here).",
    );
    await check(2);

    // undo one: counts drop, the streak stays (another solve today)
    await page.goto("/#/practice/problems");
    await page.locator(`.ps-class[data-class="${cls.id}"] summary`).click();
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: `Undo: ${two[0]!.name}` }).click();
    await page.goto("/#/practice/progress");
    await check(1);

    // no sideways page scroll on My Progress itself (the heatmap scrolls inside its card)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);

    // Phase 124: a problem listed in two classes (Prime Number: Class 1 and Class 10) is one solve,
    // shown ✓ in both classes
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem("dsa-progress-v1")!) as {
        solved: Record<string, unknown>;
      };
      d.solved["gfg:prime-number2314"] = {
        doneAt: new Date().toISOString(),
        day: null,
        how: "gfg-import",
      };
      localStorage.setItem("dsa-progress-v1", JSON.stringify(d));
    });
    await page.reload();
    await expect(page.locator(".pp-solved-line strong")).toHaveText("2 / 505");
    await page.goto("/#/practice/problems");
    for (const id of [
      "prev-class-1-intro-to-datastructures-algorithms-and-optimisations",
      "prev-class-10-loops-3",
    ]) {
      const row = page.locator(`.ps-class[data-class="${id}"]`);
      await row.locator("summary").click();
      await expect(
        row
          .locator(".ps-problem", { hasText: "Prime Number" })
          .first()
          .locator(".ps-status"),
      ).toHaveText("✓ GFG");
      await expect(row.locator(".ps-class__count")).toContainText(
        /[1-9]\/\d+ done/,
      );
    }

    // no sideways page scroll (the heatmap scrolls inside its card)
    const over = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(over).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("night theme: the page uses the night tokens", async ({ page }) => {
  await page.route("**/api/**", (r) => r.fulfill({ json: [] }));
  await page.goto("/#/practice/progress");
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "night";
    localStorage.setItem(
      "dsa-progress-v1",
      JSON.stringify({ version: 1, solved: {} }),
    );
  });
  const bg = await page
    .locator(".pp-card")
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  const panel = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--panel")
      .trim(),
  );
  expect(panel).not.toBe("#ffffff");
  expect(bg).not.toBe("rgb(255, 255, 255)");
});

for (const width of [375, 1440])
  test(`the heatmap at ${width} (Phases 125–126): the sites' own activity, drawn inside its card`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const d = new Date();
    d.setDate(d.getDate() - 40);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await page.route("**/api/gfg-solved?**", (r) =>
      r.fulfill({ json: [{ slug: "prime-number2314", date: day }] }),
    );
    await page.route("**/api/leetcode-recent?**", (r) =>
      r.fulfill({ json: [] }),
    );
    await page.route("**/api/gfg-calendar?**", (r) =>
      r.fulfill({ json: { [day]: 1 } }),
    );
    await page.route("**/api/leetcode-calendar?**", (r) =>
      r.fulfill({ json: { [day]: 8 } }),
    );
    await page.goto("/#/practice/progress");
    await page.getByLabel("GeeksforGeeks username").fill("anahadh");
    await page.getByLabel("LeetCode username").fill("AnahadhBirdh");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".pp-heat .pp-heat__title")).toContainText(
      "9 submissions in the past year",
    );
    // Phase 126: nothing in the readout until a day is hovered or tapped; today's cell inside the
    // card and in view (a narrow card starts scrolled to the right); no label overflow
    await expect(page.locator(".pp-heat__readout")).toHaveText("");
    const box = await page.evaluate(() => {
      const sc = document
        .querySelector(".pp-heat__scroll")!
        .getBoundingClientRect();
      const t = document
        .querySelector(".pp-heat__cell.is-today")!
        .getBoundingClientRect();
      return {
        inside: t.left >= sc.left && t.right <= sc.right,
        outline: getComputedStyle(
          document.querySelector(".pp-heat__cell.is-today")!,
        ).boxShadow,
      };
    });
    expect(box.inside).toBe(true);
    expect(box.outline).toContain("inset");
    const weeks = await page
      .locator(".pp-heat__months span")
      .evaluateAll((els) =>
        els.map((e) => Number((e as HTMLElement).dataset.week)),
      );
    const gaps = weeks.slice(1).map((w, i) => w - weeks[i]!);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(5);
    const cell = page.locator(`.pp-heat__cell[data-day="${day}"]`);
    await expect(cell).toHaveAttribute("data-count", "9");
    await expect(cell).toHaveClass(/\bs4\b/);
    await expect(
      page.locator(".pp-stats > div", { hasText: "Active days" }).locator("dd"),
    ).toHaveText("1");
    await expect(page.locator(".pp-solved-line strong")).toHaveText("1 / 505");
    // the "what is counted" tooltip
    await page.getByRole("button", { name: "What is counted" }).focus();
    await expect(page.getByRole("tooltip")).toHaveText(
      "Activity from GeeksforGeeks + LeetCode + problems you ticked here.",
    );
    await expect(page.getByRole("tooltip")).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    // hover → the readout; leaving the grid clears it
    await page.locator(`.pp-heat__cell[data-day="${day}"]`).hover();
    await expect(page.locator(".pp-heat__readout")).toHaveText(
      /^9 submissions on \d+ \w{3} \d{4}$/,
    );
    await page.locator(".pp-heat__title").hover();
    await expect(page.locator(".pp-heat__readout")).toHaveText("");
  });
