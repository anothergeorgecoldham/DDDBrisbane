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
  await page.getByRole("button", { name: "Enter silently" }).click();
  await expect(page.locator("#entry-options")).toBeHidden();
  await expect(page.locator("#entrance-title")).toHaveText("Which door do we trust?", { timeout: 5000 });
  await expect(page.locator("#entrance")).not.toBeVisible({ timeout: 7000 });
  await expect(page.locator("#title")).toBeFocused();
});

test("four door outcomes are simulated locally and selection invalidates old results", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("./#doors");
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

test("replay includes every act, keyboard controls, focus containment and restoration", async ({ page }) => {
  await skipEntrance(page);
  await page.getByRole("button", { name: "Replay the talk" }).click();
  await expect(page.locator("#replay-title")).toBeFocused();
  await expect(page.locator("#replay-title")).toHaveText("Authentication for humans.");
  await expect(page.locator("#replay-next")).toBeInViewport();
  await expect(page.locator("#close-replay")).toBeInViewport();
  for (let i = 1; i < 10; i++) {
    await page.keyboard.press("ArrowRight");
    const elapsed = [0, 45, 90, 145, 205, 295, 340, 430, 485, 550][i];
    await expect(page.locator("#replay-progress")).toHaveAttribute("value", String(elapsed));
    await expect(page.locator("#replay-image")).toBeVisible();
    expect(await page.locator("#replay-script").innerText()).not.toBe("");
  }
  await expect(page.locator("#replay-next")).toBeDisabled();
  await page.keyboard.press("Home");
  await expect(page.locator("#replay-prev")).toBeDisabled();
  await page.keyboard.press("End");
  await expect(page.locator("#replay-position")).toHaveText("10 / 10");
  await page.locator("#replay-select").selectOption("4");
  await expect(page.locator("#replay-chapter")).toHaveText("Try the two doors");
  await expect(page.locator("#replay-script")).toContainText("Password + real:");
  await page.locator("#close-replay").focus();
  await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(() => document.activeElement.closest("#replay-dialog") !== null)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#replay-dialog")).not.toBeVisible();
  await expect(page.locator("#replay")).toBeFocused();
});

test("small screens and zoom-sized layouts keep content and controls usable", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./#doors");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const replayBox = await page.locator("#replay").boundingBox();
  expect(replayBox.x + replayBox.width).toBeLessThanOrEqual(320);
  await page.locator("#replay").click();
  await expect(page.locator("#replay-next")).toBeInViewport();
  await expect(page.locator("#close-replay")).toBeInViewport();
});

test("reduced motion bypasses entrance; pause stops cinematic movement", async ({ page }) => {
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

test("sound is gesture-only, can be muted during the intro, and resumes only when chosen", async ({ page }) => {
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
  await page.locator("#replay").click();
  await expect(page.locator("#replay-sound")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#replay-sound").click();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#replay-sound")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#replay-sound").click();
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
});

test("missing audio and narration have explicit, readable fallbacks", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", { value: undefined });
    Object.defineProperty(window, "webkitAudioContext", { value: undefined });
    Object.defineProperty(window, "speechSynthesis", { value: undefined });
  });
  await skipEntrance(page);
  await page.locator("#sound").click();
  await expect(page.locator("#audio-status")).toContainText("unavailable");
  await page.locator("#replay").click();
  await expect(page.locator("#narrate")).toBeDisabled();
  await expect(page.locator("#narrate-playback")).toBeDisabled();
  await expect(page.locator("#speech-status")).toContainText("Device narration is unavailable");
  await expect(page.locator("#replay-script")).not.toBeEmpty();
  await page.locator("#replay-sound").click();
  await expect(page.locator("#replay-audio-status")).toContainText("unavailable");
});

test("narration uses the selected voice and ignores stale callbacks after navigation", async ({ page }) => {
  await page.addInitScript(() => {
    class TestUtterance { constructor(text) { this.text = text; } }
    const voices = [{ name: "Test Australian voice", lang: "en-AU", voiceURI: "test-au" }];
    window.spokenUtterances = [];
    window.speechCancellations = 0;
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: TestUtterance });
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => voices,
      addEventListener() {},
      cancel() { window.speechCancellations++; },
      speak(utterance) { window.spokenUtterances.push(utterance); },
    } });
  });
  await skipEntrance(page);
  await page.locator("#replay").click();
  await page.locator("#voice").selectOption("test-au");
  await page.locator("#narrate").click();
  expect(await page.evaluate(() => ({
    voice: window.spokenUtterances[0].voice.voiceURI,
    text: window.spokenUtterances[0].text,
  }))).toEqual({ voice: "test-au", text: expect.stringContaining("Authentication for humans.") });
  expect(await page.evaluate(() => window.spokenUtterances[0].text.includes("(A distant bell"))).toBe(false);
  await expect(page.locator("#narrate")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#replay-next").click();
  await expect(page.locator("#narrate")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#narrate").click();
  await page.evaluate(() => window.spokenUtterances[0].onend());
  await expect(page.locator("#narrate")).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.spokenUtterances[1].onerror({ error: "voice-unavailable" }));
  await expect(page.locator("#speech-status")).toContainText("voice-unavailable");
  await expect(page.locator("#narrate")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#narrate").click();
  const cancellations = await page.evaluate(() => window.speechCancellations);
  await page.locator("#close-replay").click();
  await expect.poll(() => page.evaluate(() => window.speechCancellations)).toBeGreaterThan(cancellations);
});

test("pending audio startup does not block the intro", async ({ page }) => {
  await page.addInitScript(() => {
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio {
      resume() { return new Promise(() => {}); }
    };
  });
  await page.goto("./");
  await page.locator("#enter-sound").click();
  await expect(page.locator("#entrance")).toHaveClass(/running/);
  await expect(page.locator("#audio-status")).toContainText("Sound playback is unavailable");
  await expect(page.locator("#sound")).toHaveAttribute("aria-pressed", "false");
  await page.locator("#skip-intro").click();
  await expect(page.locator("#title")).toBeFocused();
});
test("story works without JavaScript and all original art and resources survive", async ({ browser, baseURL }, testInfo) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: testInfo.project.use.viewport });
  const page = await context.newPage();
  await page.goto(baseURL);
  await expect(page.locator("main .act")).toHaveCount(10);
  await expect(page.getByText("Text alternative / all four outcomes")).toBeVisible();
  await expect(page.locator("#lab-controls")).toBeHidden();
  await expect(page.locator(".pdf-fallback")).toBeVisible();
  await expect(page.locator("#entrance")).not.toBeVisible();
  expect(await page.locator("main img").evaluateAll((images) => new Set(images.map((image) => image.getAttribute("src"))).size)).toBe(20);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test("project base path, PDF, images, fonts and public contact links are intact", async ({ page, request }) => {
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

test("accessible reading, interaction and replay surfaces have no automated violations", async ({ page }) => {
  await skipEntrance(page);
  for (const target of ["#top", "#doors", "#daylight"]) {
    await page.locator(target).scrollIntoViewIfNeeded();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  }
  await page.locator("#replay").click();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("cinematic frames fit desktop and mobile without horizontal overflow", async ({ page }, testInfo) => {
  const shot = async (name) => {
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
    await testInfo.attach(name, { path: testInfo.outputPath(`${name}.png`), contentType: "image/png" });
    if (process.env.SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, `${testInfo.project.name}-${name}.png`) });
  };
  await page.goto("./");
  await page.evaluate(() => document.fonts.ready);
  await shot("entry-gate");
  await page.locator("#enter-silently").click();
  await page.waitForTimeout(1200);
  await shot("cold-open");
  await page.locator("#skip-intro").click();
  await page.waitForTimeout(1500);
  await shot("hero");
  for (const [id, name] of [["doors", "two-doors"], ["daylight", "finale"]]) {
    await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shot(name);
  }
  await page.locator("#replay").click();
  await page.waitForTimeout(1700);
  await shot("replay");
});

test("ten-minute replay advances, pauses, resumes, completes and supports manual navigation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("./");
  await page.locator("#replay").click();
  await expect(page.locator("#replay-progress")).toHaveAttribute("max", "600");
  await page.locator("#replay-title").press("Space");
  await expect(page.locator("#replay-play")).toHaveAttribute("aria-pressed", "true");
  await page.clock.fastForward(46000);
  await expect(page.locator("#replay-position")).toHaveText("2 / 10");
  await expect(page.locator("#replay-time")).toHaveText("0:46 / 10:00");
  await page.locator("#replay-play").click();
  await page.clock.fastForward(90000);
  await expect(page.locator("#replay-time")).toHaveText("0:46 / 10:00");
  await page.locator("#replay-play").click();
  await page.clock.fastForward(55000);
  await expect(page.locator("#replay-position")).toHaveText("3 / 10");
  await page.locator("#replay-next").click();
  await expect(page.locator("#replay-play")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#replay-time")).toHaveText("2:25 / 10:00");
  await page.locator("#replay-play").click();
  await page.clock.fastForward(455000);
  await expect(page.locator("#replay-time")).toHaveText("10:00 / 10:00");
  await expect(page.locator("#speech-status")).toContainText("Replay complete");
  await expect(page.locator("#replay-play")).toHaveText("Play again");
  await page.locator("#replay-play").click();
  await expect(page.locator("#replay-position")).toHaveText("1 / 10");
  await page.locator("#close-replay").click();
  await expect(page.locator("#replay-dialog")).not.toBeVisible();
  await page.clock.fastForward(60000);
  await page.locator("#replay").click();
  await expect(page.locator("#replay-time")).toHaveText("0:00 / 10:00");
  await expect(page.locator("#replay-play")).toHaveAttribute("aria-pressed", "false");
});

test("timed narration waits for speech and stalled voices fall back without blocking", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.addInitScript(() => {
    window.spokenUtterances = [];
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: class { constructor(text) { this.text = text; } } });
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => [], addEventListener() {}, cancel() {},
      speak(utterance) { window.spokenUtterances.push(utterance); },
    } });
  });
  await page.goto("./");
  await page.locator("#replay").click();
  await page.locator("#narrate-playback").check();
  await page.locator("#replay-play").click();
  await page.evaluate(() => window.spokenUtterances[0].onstart());
  await page.clock.fastForward(46000);
  await expect(page.locator("#replay-position")).toHaveText("1 / 10");
  await expect(page.locator("#replay-time")).toHaveText("0:45 / 10:00");
  await page.evaluate(() => window.spokenUtterances[0].onend());
  await page.clock.fastForward(250);
  await expect(page.locator("#replay-position")).toHaveText("2 / 10");
  await page.clock.fastForward(8250);
  await expect(page.locator("#speech-status")).toContainText("voice did not start");
  await expect(page.locator("#narrate-playback")).not.toBeChecked();
  await page.clock.fastForward(45000);
  await expect(page.locator("#replay-position")).toHaveText("3 / 10");
});

test("hidden tabs pause replay without elapsed-time jumps", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("./");
  await page.locator("#replay").click();
  await page.locator("#replay-play").click();
  await page.clock.fastForward(10000);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#replay-play")).toHaveAttribute("aria-pressed", "false");
  await page.clock.fastForward(120000);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator("#replay-time")).toHaveText("0:10 / 10:00");
  await page.locator("#replay-play").click();
  await page.clock.fastForward(10000);
  await expect(page.locator("#replay-time")).toHaveText("0:20 / 10:00");
});
