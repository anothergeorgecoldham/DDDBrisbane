const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const path = require("node:path");

async function skipEntrance(page) {
  await page.goto("./");
  await page.getByRole("button", { name: "Skip intro" }).click();
}

test("cold open is skippable, silent by default, timed, and restores focus", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#entrance")).toBeVisible();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#intro-light")).toBeVisible();
  await page.getByRole("button", { name: "Enter silently" }).click();
  await expect(page.locator("#entry-options")).toBeHidden();
  await expect(page.locator("#entrance-title")).toHaveText("Which place can we trust?", { timeout: 5000 });
  await expect(page.locator("#entrance")).not.toBeVisible({ timeout: 7000 });
  await expect(page.locator("#title")).toBeFocused();
});

test("four door outcomes are simulated locally without decorative door animation", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("./#doors");
  await expect(page.locator("#doors .door-stage img")).toBeVisible();
  expect(await page.locator("#doors .door-stage img").evaluate((image) => getComputedStyle(image).transform)).toBe("none");
  for (const [door, method, outcome, title] of [
    ["real", "password", "verified", "The real service checks the secret."],
    ["imitation", "password", "exposed", "The imitation can take the secret."],
    ["real", "passkey", "verified", "The right place can verify the proof."],
    ["imitation", "passkey", "blocked", "This key does not belong to that place."],
  ]) {
    await page.locator(`input[name="door"][value="${door}"]`).check();
    await page.locator(`input[name="method"][value="${method}"]`).check();
    await page.getByRole("button", { name: "Try this door" }).click();
    await expect(page.locator("#doors")).toHaveAttribute("data-outcome", outcome);
    await expect(page.locator("#result-title")).toHaveText(title);
  }
  await page.locator('input[name="method"][value="password"]').check();
  await expect(page.locator("#doors")).not.toHaveAttribute("data-outcome");
  expect(requests.every((url) => url.startsWith("http://127.0.0.1:4173/DDDBrisbane/"))).toBe(true);
  expect(await page.locator('input[type="password"],input[type="text"],input[type="email"],form').count()).toBe(0);
});

test("speech narration and timed replay are fully removed", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", { get() { throw new Error("Narration must not be accessed"); } });
  });
  await skipEntrance(page);
  await expect(page.locator("#replay-dialog, #replay, #narrate, #voice")).toHaveCount(0);
  expect(await page.locator("body").innerText()).not.toMatch(/narrat|voice choice|replay the talk/i);
  expect(await page.locator("script[src='story.js']").evaluate(async (script) => (await (await fetch(script.src)).text()).match(/speechSynthesis|SpeechSynthesis|narrat|replay-dialog/i))).toBeNull();
});

test("image-led and text-only story scenes fill a viewport without collage in act two", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await skipEntrance(page);
  await expect(page.locator("main .act")).toHaveCount(13);
  await expect(page.locator("#chapter-number")).toHaveText("01 / 13");
  expect(await page.locator("#secret img").count()).toBe(1);
  for (const id of ["top", "burden", "secret", "proof", "doors", "explanation", "distinct", "separate-proof", "back-to-task", "ceremony", "custody", "recovery", "daylight"]) {
    const height = await page.locator(`#${id}`).evaluate((scene) => scene.getBoundingClientRect().height);
    expect(height, `${id} should occupy at least one viewport`).toBeGreaterThanOrEqual(900);
  }
  for (const id of ["explanation", "back-to-task", "ceremony"]) {
    await expect(page.locator(`#${id} img`)).toHaveCount(0);
  }
});

test("small screens and zoom-sized layouts keep content and navigation usable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./#doors");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const link = await page.locator(".chapter-nav a").first().boundingBox();
  expect(link.width).toBeGreaterThanOrEqual(44);
  expect(link.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator("#doors")).toBeInViewport();
  await page.locator("#secret").scrollIntoViewIfNeeded();
  expect(await page.locator("#secret").evaluate((scene) => scene.getBoundingClientRect().height)).toBeGreaterThanOrEqual(640);
});

test("reduced motion bypasses the intro and pause motion stops ambient effects", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect(page.locator("#entrance")).not.toBeVisible();
  await expect(page.locator("#embers")).toBeHidden();
  expect(await page.locator(".hero .world-art").evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator("#motion")).toHaveText("Pause motion");
  await page.locator("#motion").click();
  await expect(page.locator("#embers")).toBeHidden();
  await expect(page.locator("body")).toHaveClass("paused");
});

test("sound is opt-in and can be muted during the intro or story", async ({ page }) => {
  await page.addInitScript(() => {
    const OriginalAudio = window.AudioContext;
    window.audioContexts = [];
    window.AudioContext = class extends OriginalAudio {
      constructor(...args) { super(...args); window.audioContexts.push(this); }
    };
  });
  await page.goto("./");
  expect(await page.evaluate(() => window.audioContexts.length)).toBe(0);
  await page.locator("#enter-sound").click();
  await expect(page.locator("#entrance")).toHaveClass(/running/);
  if (await page.locator("#sound").getAttribute("aria-pressed") === "false") {
    await expect(page.locator("#audio-status")).toContainText("Sound playback is unavailable");
    await expect(page.locator("#intro-mute")).toBeHidden();
    await page.locator("#skip-intro").click();
    await expect(page.locator("#entrance")).not.toBeVisible();
    return;
  }
  await expect(page.locator("#intro-mute")).toBeVisible();
  expect(await page.evaluate(() => window.audioContexts[0].state)).toBe("running");
  await page.locator("#intro-mute").click();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.audioContexts[0].state)).toBe("suspended");
  await page.locator("#skip-intro").click();
  await page.locator("#sound").click();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#sound").click();
  expect(await page.evaluate(() => window.audioContexts[0].state)).toBe("suspended");
});

test("missing audio has an explicit, readable fallback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
  });
  await skipEntrance(page);
  await page.locator("#sound").click();
  await expect(page.locator("#audio-status")).toContainText("unavailable");
});

test("story works without JavaScript and keeps its factual explanation available", async ({ browser, baseURL }, testInfo) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: testInfo.project.use.viewport });
  const page = await context.newPage();
  await page.goto(baseURL);
  await expect(page.locator("main .act")).toHaveCount(13);
  await expect(page.getByText("All four outcomes")).toBeVisible();
  await expect(page.locator("#lab-controls")).toBeHidden();
  await expect(page.locator(".pdf-fallback")).toBeVisible();
  await expect(page.locator("#entrance")).not.toBeVisible();
  expect(await page.locator("#secret img").count()).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test("project base path, artwork, font, PDF and contact links are intact", async ({ page, request }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await skipEntrance(page);
  for (const url of ["style.css", "story.js", "fonts/fraunces.ttf", ...Array.from({ length: 20 }, (_, i) => `scene-${String(i + 1).padStart(2, "0")}.webp`)]) {
    expect((await request.get(url)).status(), url).toBe(200);
  }
  const pdf = await request.get("passkeys-slides.pdf");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  expect(await page.locator("#contact nav a").evaluateAll((links) => links.map((a) => a.href))).toEqual([
    "https://github.com/anothergeorgecoldham", "https://www.linkedin.com/in/georgecoldham", "https://sessionize.com/georgecoldham/",
  ]);
  expect(errors).toEqual([]);
});

test("accessible reading and interaction surfaces have no automated violations", async ({ page }) => {
  await skipEntrance(page);
  for (const target of ["#top", "#secret", "#proof", "#doors", "#explanation", "#daylight"]) {
    await page.locator(target).scrollIntoViewIfNeeded();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  }
});

test("full-screen compositions read clearly on desktop and mobile", async ({ page }, testInfo) => {
  const shot = async (name) => {
    const file = testInfo.outputPath(`${name}.png`);
    await page.screenshot({ path: file });
    await testInfo.attach(name, { path: file, contentType: "image/png" });
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, `${testInfo.project.name}-${name}.png`) });
  };
  await page.goto("./");
  await page.evaluate(() => document.fonts.ready);
  await shot("entry-gate");
  await page.locator("#skip-intro").click();
  await page.waitForTimeout(1000);
  for (const [id, name] of [
    ["top", "hero"],
    ["secret", "old-bargain"],
    ["proof", "different-key"],
    ["explanation", "text-only-explanation"],
    ["ceremony", "text-only-ceremony"],
    ["daylight", "finale"],
  ]) {
    await page.locator(`#${id}`).evaluate((scene) => scene.scrollIntoView({ behavior: "instant" }));
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shot(name);
  }
});
