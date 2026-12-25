import { expect, type Page, test } from "@playwright/test";
import { bare, hevy, raw } from "./fake.ts";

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
    const head = page.locator("#story .is"), iron = () => page.locator("#top").evaluate((e) => getComputedStyle(e).getPropertyValue("--plate"));
    await expect(page.locator("#story h1")).toHaveText("Your old max is your warm-up now.");
    await expect(head).toHaveText("185 is Walt's max");
    const hot = await iron();
    await expect(head).toHaveText("185 is Walt's warm-up", { timeout: 12_000 });
    await expect(page.locator("#story .on")).toHaveText("Our sample lifter, Dec 22, 2026: 5 reps in the third set");
    expect(await iron()).not.toBe(hot);
    await page.locator("#story input").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#story .on")).toContainText("Dec 15, 2026");
    await page.locator("#story input").fill("0");
    await expect(head).toHaveText("185 is too heavy");
    expect(bad).toEqual([]);
  });
  test("counts on the page are the counts in the log", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#field .lead2")).toContainText("set a new bench max 12 times in three years");
    await expect(page.locator("#chart .lanes li")).toHaveCount(12);
    await expect(page.locator("#discs span")).toHaveCount(52);
    await expect(page.locator("#discs span:not(.no)")).toHaveCount(48);
  });
  test("every button changes something", async ({ page }) => {
    await page.goto("/");
    await page.locator("#rack").getByRole("button", { name: "Done, next is 135" }).click();
    await expect(page.locator("#rack .on")).toHaveText("25 off, 45 on, each side");
    await page.locator("#chart").getByRole("button", { name: /^135/ }).click();
    await expect(page.locator("#bio-w")).toHaveText("135");
    await page.getByRole("button", { name: "Why some glow twice" }).click();
    await expect(page.locator("#summer-note")).toContainText("without a bench");
    await page.locator("#prev").click();
    await expect(page.locator("#day .d")).not.toContainText("Dec 22, 2026");
    await page.locator("#next").click();
    await expect(page.locator("#day")).toContainText("245 is your new max");
  });
});

test.describe("before a set", () => {
  test("goes up step by step, answers the set, and comes back to the same step", async ({ page }) => {
    const bad = clean(page);
    // It starts from the heaviest weight done for three reps or more last time, not from the single.
    await page.goto("/app?log=sample#/today");
    await expect(page.getByLabel("Today's weight, lb")).toHaveValue("205");
    await page.getByLabel("Today's weight, lb").fill("245"); await page.keyboard.press("Enter");
    await expect(page.locator(".src")).toHaveText("Copied from Dec 22, 2026, when you worked up to 245.");
    await expect(page.locator(".way li b")).toHaveText(["95", "135", "185", "225", "245"]);
    await expect(page.locator(".is")).toHaveText("95 × 10");
    await page.getByRole("button", { name: "Done, next is 135" }).click();
    await expect(page.locator(".on")).toHaveText("25 off, 45 on, each side");
    // The question about the set waits for the set.
    await expect(page.locator(".got")).toBeHidden();
    // A phone that locked and reloaded opens on the same step.
    await page.reload();
    await expect(page.locator(".is")).toHaveText("135 × 8");
    await page.locator(".way li").last().getByRole("button").click();
    await expect(page.locator(".is")).toHaveText("245");
    await expect(page.locator(".on")).toContainText("Your set.");
    const reps = page.locator(".reps");
    await reps.getByRole("button", { name: "2", exact: true }).click();
    await expect(page.locator(".verdict")).toContainText("Your most at 245");
    await reps.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".verdict")).toContainText("Level with your most at 245");
    await page.getByRole("button", { name: "Heavier" }).click();
    await expect(page.getByLabel("Today's weight, lb")).toHaveValue("250");
    await expect(page.locator(".verdict")).toBeHidden();
    await expect(page.locator(".knows")).toHaveText("You have never lifted this. Your max is 245.");
    await reps.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".verdict")).toContainText("250 is your new max");
    expect(bad).toEqual([]);
  });
  test("the answer reads in one column, and a double tap is one set", async ({ page }) => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("about:blank"); await page.goto("/app?log=sample#/today/bench/205/3");
      await page.locator(".reps").getByRole("button", { name: "7", exact: true }).click();
      await expect(page.locator(".verdict b")).toHaveText("Your most at 205");
      await expect(page.locator(".verdict span")).toContainText("Today's set is worth about 253 for one rep, up from 246.");
      const [box, big, small] = await Promise.all([".verdict", ".verdict b", ".verdict span"].map(async (s) => (await page.locator(s).boundingBox())!));
      expect(small!.y).toBeGreaterThanOrEqual(big!.y + big!.height);
      expect(big!.height).toBeLessThan(44);
      expect(small!.width).toBeGreaterThan(box!.width * 0.6);
    }
    await page.goto("about:blank"); await page.goto("/app?log=sample#/today/bench/205/2");
    await page.getByRole("button", { name: "Done, next is 205" }).dblclick();
    await expect(page.locator(".now .is")).toHaveText("205");
  });
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]] as const)
    test(`the question and the answer are on the screen at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/app?log=sample#/today");
      for (const next of ["135", "185", "205"]) { await page.getByRole("button", { name: `Done, next is ${next}` }).click(); await page.waitForTimeout(450); }
      await expect(page.locator(".reps")).toBeInViewport({ ratio: 1 });
      await page.locator(".reps").getByRole("button", { name: "7", exact: true }).click();
      await expect(page.locator(".verdict")).toBeInViewport({ ratio: 1 });
      const bar = page.locator("nav.main");
      await expect.poll(async () => { const v = (await page.locator(".verdict").boundingBox())!, n = (await bar.boundingBox())!; return n.y < height / 2 || v.y + v.height <= n.y; }).toBe(true);
    });
  test("a lighter weight before the first step starts from the first step", async ({ page }) => {
    await page.goto("/app?log=sample#/today");
    const w = page.getByLabel("Today's weight, lb");
    for (const to of ["135", "145", "95"]) {
      await w.fill(to); await w.press("Enter");
      await expect(page.locator(".way li").first().getByRole("button")).toHaveAttribute("aria-current", "step");
      await expect(page.locator(".way li.past")).toHaveCount(0);
    }
  });
  test("every count of reps fits on its button", async ({ page }) => {
    for (const width of [1440, 1024, 1010, 390, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("about:blank"); await page.goto("/app?log=sample#/today/bench/205/3");
      const all = await page.locator(".reps button").evaluateAll((b) => b.map((e) => { const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(), box = e.getBoundingClientRect(); return { text: e.textContent, lines: r.getClientRects().length, free: box.width - t.width }; }));
      expect(all.filter((x) => x.lines !== 1 || x.free < 3), String(width)).toEqual([]);
    }
  });
  test("the bars come back onto the screen before they move", async ({ page }) => {
    for (const [at, button] of [["/#field", "Play three years"], ["/#field", "Why some glow twice"], ["/app?log=sample#/lift/bench", "Play the whole log"], ["/app?log=sample#/lift/rdl", "Play the whole log"]] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("about:blank"); await page.goto(at);
      await page.getByRole("button", { name: button }).click();
      // The newest rod is the last to grow, and by then it has to be in sight.
      await expect(page.locator(".field canvas")).toBeInViewport({ ratio: 0.6 });
      await page.waitForTimeout(2600);
      await expect(page.locator(".lanes li").first()).toBeInViewport();
    }
  });
  test("a look at kilograms does not lose the weight or the step", async ({ page }) => {
    await page.goto("/app?log=sample#/today/bench/185");
    await page.locator(".next").click();
    const step = await page.locator(".now .is").textContent();
    for (const [unit, value] of [["Kilograms", "85"], ["Pounds", "185"]] as const) {
      await page.locator(".menu summary").click();
      await page.getByRole("button", { name: unit }).click();
      await expect(page.locator(".dial input")).toHaveValue(value);
    }
    await expect(page.locator(".now .is")).toHaveText(step!);
  });
  test("the day of a new max stands beside its rod, not on it", async ({ page }) => {
    for (const [width, at] of [[1440, "/#field"], [390, "/#field"], [1440, "/app?log=sample#/lift/bench"]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("about:blank"); await page.goto(at);
      await page.locator(".lanes").getByRole("button", { name: /^245/ }).click();
      const note = (await page.locator(".note").boundingBox())!, lane = (await page.locator(".lanes [aria-pressed=true]").boundingBox())!;
      // The rod of the last day is one thickness and a half long and ends 6 to 16 px before the numbers.
      expect(note.x + note.width).toBeLessThan(lane.x - 20);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("about:blank"); await page.goto("/#field");
    await page.locator(".lanes").getByRole("button", { name: /^205/ }).click();
    const n = (await page.locator(".note").boundingBox())!, t = (await page.locator("#field .lead2").boundingBox())!;
    expect(n.x > t.x + t.width || n.y > t.y + t.height || n.y + n.height < t.y).toBe(true);
  });
  test("the words on a low rod stay inside its own row", async ({ page }) => {
    for (const [width, at] of [[1440, "/app?log=sample#/lift/bench"], [390, "/app?log=sample#/lift/bench"], [1440, "/#field"], [390, "/#field"]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("about:blank"); await page.goto(at);
      for (const w of [90, 115, 155]) {
        const lane = page.locator(`.lanes [data-w="${w}"]`);
        await lane.evaluate((b: HTMLElement) => b.click());
        const [n, b, c] = await Promise.all([".note", `.lanes [data-w="${w}"]`, ".field canvas"].map((q) => page.locator(q).first().boundingBox()));
        expect(Math.abs(n!.y + n!.height / 2 - (b!.y + b!.height / 2)), `${w} at ${width}`).toBeLessThan(2);
        expect(n!.x, `${w} at ${width}`).toBeGreaterThanOrEqual(c!.x);
      }
    }
  });
  test("takes any number typed, any lift, and says what the plates can't make", async ({ page }) => {
    await page.goto("/app?log=sample#/today/bench/225");
    const w = page.getByLabel("Today's weight, lb");
    await w.fill("212,5"); await w.press("Enter");
    await expect(page.locator(".knows")).toHaveText("Your plates can't make 212.5. They make 210 or 215.");
    await w.fill("heavy"); await w.press("Enter");
    await expect(w).toHaveValue("212.5");
    await w.fill("99999"); await w.press("Enter");
    await expect(w).toHaveValue("2000");
    await expect(page.locator(".src")).toContainText("No warm-up near this weight in the last year of your log, so Old Max worked these steps out");
    await page.getByRole("button", { name: "Deadlift", exact: true }).click();
    await expect(page.locator(".way h3")).toContainText("The way up to");
    await page.getByLabel("Another lift").selectOption({ index: 1 });
    await expect(page.locator(".pick [aria-pressed=true]")).toHaveCount(1);
    for (const u of ["#/today/nothing/5/2", "#/today/bench/-5/99", "#/today/bench/abc"]) { await page.goto("about:blank"); await page.goto(`/app?log=sample${u}`); await expect(page.locator(".now .is")).toContainText(/\d/); }
  });
  test("keeps the step when the weight changes or another page is opened", async ({ page }) => {
    await page.goto("/app?log=sample#/today/bench/225/2");
    await expect(page.locator(".is")).toHaveText("185 × 3");
    await page.getByRole("button", { name: "Heavier" }).click();
    await expect(page.locator(".way li").nth(2).getByRole("button")).toHaveAttribute("aria-current", "step");
    await page.getByRole("link", { name: "Lifts", exact: true }).click();
    await expect(page.locator("h1")).toContainText("lifts");
    await page.getByRole("link", { name: "Today", exact: true }).click();
    await expect(page.getByLabel("Today's weight, lb")).toHaveValue("230");
    await expect(page.locator(".way li").nth(2).getByRole("button")).toHaveAttribute("aria-current", "step");
    // Another lift and back, then another page, a reload and back.
    await page.getByRole("button", { name: "Deadlift", exact: true }).click();
    await page.getByRole("button", { name: "Bench Press", exact: true }).click();
    await expect(page.locator(".way li").nth(2).getByRole("button")).toHaveAttribute("aria-current", "step");
    await page.getByRole("link", { name: "Workouts", exact: true }).click(); await page.reload();
    await page.getByRole("link", { name: "Today", exact: true }).click();
    await expect(page.locator(".way li").nth(2).getByRole("button")).toHaveAttribute("aria-current", "step");
    const w = page.getByLabel("Today's weight, lb");
    await w.fill("1,000"); await w.press("Enter");
    await expect(w).toHaveValue("1000");
    await w.fill("30"); await w.press("Enter");
    await expect(page.locator(".knows")).toHaveText("Your bar alone is 45.");
    await expect(page.locator(".on")).toHaveText("Your set. Lighter than your bar");
    await page.getByRole("button", { name: "More than 11 reps" }).click();
    await page.locator(".reps").getByRole("button", { name: "15", exact: true }).click();
    await expect(page.locator(".verdict")).toContainText("First time at 30");
  });
  test("counts plates for the bar you own, and forgets it on request", async ({ page }) => {
    await page.goto("/app?log=sample#/gym");
    await page.locator("[data-set=bar]").getByRole("button", { name: "35", exact: true }).click();
    await page.locator("[data-set=plate]").getByRole("button", { name: "25", exact: true }).click();
    await expect(page.locator(".gymbar p")).toHaveText("One of each on a 35 lb bar: 230 lb.");
    await page.getByRole("slider").fill("70");
    await expect(page.locator("output")).toHaveText("70%");
    await page.goto("/app?log=sample#/today/bench/135"); await page.reload();
    await expect(page.locator(".way li").last()).toContainText("each side");
    await page.locator(".way li").last().getByRole("button").click();
    await expect(page.locator(".now svg text", { hasText: /^25$/ })).toHaveCount(0);
    await page.goto("/app?log=sample#/gym");
    await page.getByRole("button", { name: "Back to a standard gym" }).click();
    await expect(page.locator(".gymbar p")).toContainText("45 lb bar: 290 lb.");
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
    await expect(page.locator(".note2")).toContainText("signed out of Hevy and the log is deleted");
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
  test("not even when Hevy breaks before the new log is read", async ({ page }) => {
    const h = await hevy(page);
    await page.goto("/api/connect");
    await expect(page.locator(".menu summary")).toHaveText("Walt's log", { timeout: 20_000 });
    for (const broken of ["/v1/user/info", "/v1/workouts"]) {
      h.who = { id: "doreen", name: "Doreen" }; h.fail = (p) => (p === broken ? 500 : undefined);
      await page.goto("/api/connect");
      await expect(page.getByRole("alert")).toContainText("Hevy did not answer", { timeout: 20_000 });
      await page.goto("/app");
      await expect(page.locator("h1")).toHaveText("The bar is empty", { timeout: 20_000 });
      await expect(page.locator(".menu, .apphero, .dayhead")).toHaveCount(0);
    }
    const left = await page.evaluate(() => new Promise((ok) => { const q = indexedDB.open("old-max"); q.onsuccess = () => { const g = q.result.transaction("log").objectStore("log").get("mine"); g.onsuccess = () => ok(g.result ?? null); }; }));
    expect(left).toBeNull();
  });
  test("deleting a file log ends the Hevy sign-in under it", async ({ page, context }) => {
    const h = await hevy(page, { fail: (p) => (p === "/v1/workouts" ? 500 : undefined) });
    await page.goto("/api/connect");
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible({ timeout: 20_000 });
    const wait = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose the file" }).click();
    await (await wait).setFiles({ name: "w.csv", mimeType: "text/csv", buffer: Buffer.from('"title","start_time","end_time","exercise_title","set_index","set_type","weight_lbs","reps","rpe"\n"Push","1 Oct 2026, 18:00","1 Oct 2026, 19:00","Bench Press (Barbell)","0","normal","95","5",""') });
    await expect(page.locator(".day")).toContainText("Finding a starting weight");
    await page.locator(".menu summary").click();
    await page.getByRole("button", { name: "Disconnect and delete" }).click();
    await page.getByRole("button", { name: "Yes, delete it" }).click();
    await expect(page.getByRole("alert")).toContainText("signed out of Hevy");
    expect((await context.cookies()).filter((c) => c.name.startsWith("__Host-"))).toEqual([]);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    h.fail = undefined;
    await expect(page.getByRole("link", { name: "Connect Hevy" })).toBeVisible();
  });
  test("an account without workouts and a broken address are said in words", async ({ page }) => {
    const bad = clean(page);
    await hevy(page, { list: [] });
    await page.goto("/api/connect");
    await expect(page.locator("h1")).toContainText("No workouts yet", { timeout: 20_000 });
    await expect(page).toHaveTitle("My log · Old Max");
    const [name, words, buttons] = await Promise.all([".name", ".blank .say", ".blank .acts"].map((s) => page.locator(s).boundingBox()));
    expect(words!.x).toBeGreaterThanOrEqual(name!.x - 1);
    expect(Math.abs(words!.x + words!.width / 2 - (buttons!.x + buttons!.width / 2))).toBeLessThan(2);
    await page.locator("#more").click();
    await expect(page.getByText("Up to date with Hevy.")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("h1")).toContainText("No workouts yet", { timeout: 20_000 });
    await page.goto("/app?log=sample#/lift/%");
    await expect(page.locator(".apphero h1")).toBeVisible();
    expect(bad).toEqual([]);
  });
  for (const width of [1440, 390, 360])
    test(`a log of push-ups and planks is said in words at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await hevy(page, { list: [bare] });
      await page.goto("/api/connect");
      await expect(page.locator("h1")).toHaveText("Nothing to follow yet", { timeout: 20_000 });
      const h = (await page.locator("h1").boundingBox())!;
      expect(await page.locator("h1").evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
      expect(h.x + h.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  test("every lift button shows its whole name on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/app?log=sample#/today");
    await expect(page.locator(".pick button.chip").first()).toBeVisible();
    expect(await page.locator(".pick button.chip").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))).toEqual([]);
  });
  test("exercises without a name, or with an endless one, break nothing", async ({ page }) => {
    const bad = clean(page), odd = structuredClone(raw.slice(0, 3)) as typeof raw;
    for (const w of odd) { delete (w.exercises[0] as { title?: string }).title; w.exercises[1]!.title = "Overheadpress".repeat(7); }
    await hevy(page, { list: odd });
    await page.goto("/api/connect");
    await expect(page.locator(".apphero h1")).toBeVisible({ timeout: 20_000 });
    for (const at of ["#/", "#/today", "#/lifts"]) {
      await page.goto(`/app${at}`);
      await expect(page.locator("main")).toContainText(/Unnamed exercise|Overheadpress/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), at).toBeLessThanOrEqual(0);
    }
    expect(bad).toEqual([]);
  });
  test("a reload in the middle of the first reading goes on by itself", async ({ page }) => {
    let slow = true;
    const h = await hevy(page, { fail: (p) => (slow && p === "/v1/workouts" ? 429 : undefined) });
    await page.goto("/api/connect");
    await expect(page.locator("h1")).toHaveText("Loading the bar", { timeout: 20_000 });
    await expect.poll(() => h.asked.includes("/v1/workouts")).toBe(true);
    slow = false;
    await page.reload();
    await expect(page.locator(".apphero h1")).toBeVisible({ timeout: 20_000 });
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
  test("one workout has a heaviest set, not a max to beat", async ({ page }) => {
    await page.goto("/app");
    await open(page, "one.csv", csv.slice(0, 3).join("\n"));
    await expect(page.locator(".apphero h1")).toHaveText("95 is your heaviest");
    await expect(page.locator(".day")).toContainText("Finding a starting weight");
    await page.goto("/app#/today");
    await expect(page.locator(".knows")).toContainText("Your heaviest since Oct 1, 2026.");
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
    await page.getByRole("link", { name: "Lifts", exact: true }).click();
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
  test("the last workout glows again on the days it was the max", async ({ page }) => {
    await page.goto("/app?log=sample");
    const old = page.locator(".ladder").first().locator(".row.old");
    await expect(old).toHaveCount(5);
    const glow = () => old.locator("svg > g").evaluateAll((g) => g.map((e) => getComputedStyle(e).fill));
    await page.getByRole("button", { name: "When it was the max" }).first().click();
    await expect.poll(glow).toEqual(Array(5).fill("rgb(251, 139, 71)"));
    await page.getByRole("button", { name: "That day" }).first().click();
    await expect.poll(async () => new Set(await glow()).size).toBe(5);
  });
  test("no row of a workout moves or covers another one, whichever day is shown", async ({ page }) => {
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("about:blank"); await page.goto("/app?log=sample");
      const rows = () => page.locator(".ladder").first().locator(".row").evaluateAll((r) => r.map((e) => ({ top: Math.round(e.getBoundingClientRect().top + scrollY), bottom: Math.round(e.getBoundingClientRect().bottom + scrollY) })));
      const now = await rows();
      await page.getByRole("button", { name: "When it was the max" }).click();
      await expect(page.locator(".row.then").first()).toBeVisible();
      await page.waitForTimeout(1300);
      const then = await rows();
      expect(then, String(width)).toEqual(now);
      expect(then.every((r, i) => !i || r.top >= then[i - 1]!.bottom - 1), String(width)).toBe(true);
    }
  });
  test("on a day when a weight was the max, its set says so", async ({ page }) => {
    await page.goto("/app?log=sample");
    // A set at the weight that held the top that day is never a weight somebody had passed.
    for (let i = 0; i < 90; i++) await page.getByRole("button", { name: "Earlier" }).click();
    let held = 0;
    for (let i = 0; i < 40; i++) {
      const seen = await page.locator(".row").evaluateAll((r) => r.map((e) => e.querySelector(".when .n")!.textContent!));
      held += seen.filter((t) => t.startsWith("Your max that day since")).length;
      for (const t of seen) expect(t).toMatch(/^(was your max on|Your max now|Your max that day|you passed it (on|the same day)|where you started|The heaviest so far)/);
      await page.getByRole("button", { name: "Earlier" }).click();
    }
    expect(held).toBeGreaterThan(5);
  });
  test("a phone reaches every lift from the bar at the bottom", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/app?log=sample");
    await page.getByRole("link", { name: "Lifts", exact: true }).click();
    await expect(page.locator(".lifts li")).toHaveCount(10);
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
  for (const u of ["/", "/app", "/app?log=sample", "/app?log=sample#/today", "/app?log=sample#/gym", "/app?log=sample#/lifts", "/app?log=sample#/lift/bench", "/app?log=sample#/max/bench/185", "/privacy", "/terms", "/nowhere"]) {
    await page.goto("about:blank"); await page.goto(u); await page.waitForTimeout(250);
    expect([u, await wide(page)]).toEqual([u, 0]);
  }
});
