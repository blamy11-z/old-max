import { expect, type Page, test } from "@playwright/test";
import { hevy, raw } from "./fake.ts";

const clean = (page: Page) => {
  const bad: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") bad.push(m.text()); });
  page.on("pageerror", (e) => bad.push(String(e)));
  return bad;
};
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test.describe("front page", () => {
  test("185 cools from max to warm-up on its own, and the handle takes it back", async ({ page }) => {
    const bad = clean(page);
    await page.goto("/");
    const head = page.locator("#story h1"), ground = () => page.locator("#top").evaluate((e) => getComputedStyle(e).backgroundColor);
    await expect(head).toHaveText("185 is your max");
    const hot = await ground();
    await expect(head).toHaveText("185 is your warm-up", { timeout: 12_000 });
    await expect(page.locator("#story .on")).toHaveText("Sample log. Dec 22, 2026: 5 reps, third set");
    expect(await ground()).not.toBe(hot);
    await page.locator("#story input").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#story .on")).toContainText("Dec 15, 2026");
    await page.locator("#story input").fill("0");
    await expect(head).toHaveText("185 is too heavy");
    expect(bad).toEqual([]);
  });
  test("counts on the page are the counts in the log", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#tuesday h2")).toHaveText("Six sets on Tuesday. Five used to be the max.");
    await expect(page.locator("#ladder .row")).toHaveCount(6);
    await expect(page.locator("#ladder .row.old")).toHaveCount(5);
    await expect(page.locator("#discs span")).toHaveCount(52);
    await expect(page.locator("#discs span:not(.no)")).toHaveCount(49);
  });
  test("every button changes something", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "When it was the max" }).click();
    await expect(page.locator("#ladder .row.old.then")).toHaveCount(5);
    // The point of the switch: every old max glows again.
    const glow = () => page.locator("#ladder .row.old svg > g").evaluateAll((g) => g.map((e) => getComputedStyle(e).fill));
    await expect.poll(glow).toEqual(Array(5).fill("rgb(240, 90, 34)"));
    await page.getByRole("button", { name: "On Dec 22" }).click();
    await expect(page.locator("#ladder .row.then")).toHaveCount(0);
    await expect.poll(async () => new Set(await glow()).size).toBe(5);
    await page.locator("#chart").getByRole("button", { name: /^135/ }).click();
    await expect(page.locator("#bio-w")).toHaveText("135");
    await page.getByRole("button", { name: "Show the summer he stopped" }).click();
    await expect(page.locator("#summer-note")).toContainText("without a bench");
    await page.locator("#prev").click();
    await expect(page.locator("#day .d")).not.toContainText("Dec 22, 2026");
    await page.locator("#next").click();
    await expect(page.locator("#day")).toContainText("245 is your new max");
  });
});

test.describe("sign-in", () => {
  test("connect, read, reload, read only what is new, disconnect", async ({ page, context }) => {
    const bad = clean(page), h = await hevy(page, { list: raw.slice(1) });
    await page.goto("/app");
    await expect(page.locator("h1")).toHaveText("The bar is empty");
    await page.getByRole("link", { name: "Connect Hevy" }).click();
    await expect(page.locator(".menu summary")).toHaveText("Walt's log", { timeout: 20_000 });
    expect(page.url()).toBe("http://localhost:4519/app");
    await expect(page.locator(".dayhead h2")).toContainText("Dec 19, 2026");
    for (const c of await context.cookies()) expect([c.name, c.httpOnly, c.secure]).toEqual([c.name, true, true]);
    const kept = await page.evaluate(() => new Promise<string>((ok) => { const r = indexedDB.open("old-max"); r.onsuccess = () => { const g = r.result.transaction("log").objectStore("log").get("mine"); g.onsuccess = () => ok(JSON.stringify(g.result)); }; }));
    expect(kept).not.toContain("private note");
    expect(kept).not.toContain("access-");

    h.list = raw; h.events = [{ type: "updated", workout: raw[0] }]; h.asked.length = 0;
    await page.reload();
    await expect(page.locator(".dayhead h2")).toContainText("Dec 19, 2026");
    expect(h.asked).toEqual([]);
    await page.locator(".menu summary").click();
    await page.getByRole("button", { name: "Read Hevy again" }).click();
    await expect(page.locator("#status")).toContainText("1 new workout from Hevy.");
    expect(h.asked).not.toContain("/v1/workouts");
    await page.locator("[data-go='1']").click();
    await expect(page.locator(".dayhead h2")).toContainText("Dec 22, 2026");

    await page.locator(".menu summary").click();
    await page.getByRole("button", { name: "Disconnect and delete" }).click();
    await page.getByRole("button", { name: "Keep it" }).click();
    await page.locator(".menu summary").click();
    await page.getByRole("button", { name: "Disconnect and delete" }).click();
    await page.getByRole("button", { name: "Yes, delete it" }).click();
    await expect(page.locator(".note2")).toContainText("The log is deleted");
    expect((await context.cookies()).filter((c) => c.name.startsWith("__Host-"))).toEqual([]);
    await page.reload();
    await expect(page.locator("h1")).toHaveText("The bar is empty");
    expect(bad).toEqual([]);
  });
  test("the next person on the same browser never sees the last one's log", async ({ page }) => {
    const h = await hevy(page);
    await page.goto("/api/connect");
    await expect(page.locator(".menu summary")).toHaveText("Walt's log", { timeout: 20_000 });
    h.who = { id: "doreen", name: "Doreen" }; h.list = raw.slice(-12);
    await page.goto("/api/connect");
    await expect(page.locator(".menu summary")).toHaveText("Doreen's log", { timeout: 20_000 });
    await page.locator(".menu summary").click();
    await expect(page.locator(".menu .drop")).toContainText("12 workouts since Jan 9, 2024");
  });
  test("no, too late and not open yet are said in words", async ({ page, context }) => {
    await hevy(page);
    const says = (v: string) => context.addCookies([{ name: "hevy_says", value: v, url: "http://localhost:4520" }]);
    await says("no"); await page.goto("/api/connect");
    await expect(page.getByRole("alert")).toContainText("You said no on Hevy");
    await says("other"); await page.goto("/api/connect");
    await expect(page.getByRole("alert")).toContainText("already used");
    await context.addCookies([{ name: "om_closed", value: "1", url: "http://localhost:4519" }]);
    await page.goto("/api/connect");
    await expect(page.getByRole("alert")).toContainText("not open on this copy");
  });
  test("a busy Hevy is waited for, a silent one is reported", async ({ page }) => {
    await page.clock.install();
    let slow = 3;
    const h = await hevy(page, { list: raw.slice(0, 30), fail: (p) => (p === "/v1/workouts" && slow-- > 0 ? 429 : undefined) });
    await page.goto("/api/connect");
    await expect(page.locator(".count")).toContainText("Hevy asked us to slow down");
    // Each refusal is met by a new minute of waiting, and the answer in between comes in real time.
    for (let i = 0; i < 4; i++) { await page.clock.runFor(61_000); await page.waitForTimeout(400); }
    await expect(page.locator(".menu summary")).toHaveText("Walt's log", { timeout: 20_000 });
    h.fail = () => 503;
    await page.locator(".menu summary").click();
    await page.getByRole("button", { name: "Read Hevy again" }).click();
    for (let i = 0; i < 4; i++) { await page.clock.runFor(3_000); await page.waitForTimeout(300); }
    await expect(page.locator("#status")).toContainText("Hevy did not answer. Your log here is unchanged.");
    await expect(page.locator(".apphero h1")).toBeVisible();
  });
});

test.describe("export file", () => {
  const csv = ['"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"'];
  [["1 Oct 2026, 18:00", 95], ["8 Oct 2026, 18:00", 100], ["15 Oct 2026, 18:00", 135], ["22 Oct 2026, 18:00", 155], ["5 Dec 2026, 18:00", 185]].forEach(([d, top], i) => {
    if (i > 3) csv.push(`"Push","${d}","${d}","","Bench Press (Barbell)","","","0","normal","135","8","","",""`);
    csv.push(`"Push","${d}","${d}","","Bench Press (Barbell)","","","1","normal","${top}","3","","",""`, `"Push","${d}","${d}","","Plank","","","0","normal","","","","60",""`);
  });
  const open = async (page: Page, name: string, text: string) => {
    const wait = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose the file" }).click();
    await (await wait).setFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
  };
  test("opens, stays after a reload, and is deleted on request", async ({ page }) => {
    await page.goto("/app");
    await open(page, "photo.csv", "a,b\n1,2");
    await expect(page.getByRole("alert")).toContainText("This is not a Hevy export");
    await open(page, "workouts.csv", csv.join("\n"));
    await expect(page.locator(".menu summary")).toHaveText("Your export file");
    await expect(page.locator(".apphero h1")).toContainText("135 is your");
    await expect(page.locator(".aside").first()).toContainText("No weight to follow: Plank");
    await page.reload();
    await expect(page.locator(".menu summary")).toHaveText("Your export file");
    await page.locator(".menu summary").click();
    await page.getByRole("button", { name: "Delete this log" }).click();
    await page.getByRole("button", { name: "Yes, delete it" }).click();
    await expect(page.locator("h1")).toHaveText("The bar is empty");
  });
});

test.describe("inside a log", () => {
  test("weights, lifts, kilograms and the picture", async ({ page }) => {
    const bad = clean(page);
    await page.goto("/app?log=sample");
    await page.locator(".apphero .chain").getByRole("button", { name: "225" }).click();
    await expect(page.locator(".apphero h1")).toContainText("225 is");
    const down = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save as a picture" }).click();
    expect((await down).suggestedFilename()).toBe("old-max-225.png");
    await page.getByRole("link", { name: "Every lift" }).click();
    await expect(page.locator(".lifts li")).toHaveCount(10);
    await page.locator(".lifts a").first().click();
    await expect(page.locator("h1")).toContainText("Bench Press");
    await expect(page.locator(".table tbody tr")).toHaveCount(12);
    await page.locator(".menu summary").click();
    await page.getByRole("button", { name: "Kilograms" }).click();
    await expect(page.locator(".table th").first()).toHaveText("Weight, kg");
    await page.reload();
    await expect(page.locator(".table th").first()).toHaveText("Weight, kg");
    expect(bad).toEqual([]);
  });
  test("the sample never replaces your own log", async ({ page }) => {
    await hevy(page, { list: raw.slice(0, 20) });
    await page.goto("/api/connect");
    await expect(page.locator(".menu summary")).toHaveText("Walt's log", { timeout: 20_000 });
    await page.goto("/app?log=sample");
    await expect(page.locator(".menu summary")).toHaveText("Walt's sample log");
    await page.goto("/app");
    await expect(page.locator(".menu summary")).toHaveText("Walt's log");
  });
});

for (const [w, h] of [[390, 844], [768, 1024], [1024, 768], [1904, 840]] as const) test(`nothing sticks out at ${w} by ${h}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  for (const u of ["/", "/app", "/app?log=sample", "/app?log=sample#/lifts", "/app?log=sample#/lift/bench", "/app?log=sample#/max/bench/185", "/privacy", "/terms", "/nowhere"]) {
    await page.goto("about:blank"); await page.goto(u); await page.waitForTimeout(250);
    expect([u, await wide(page)]).toEqual([u, 0]);
  }
});
