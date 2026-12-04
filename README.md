# Authentication for humans

The static DDD Brisbane 2026 talk companion for George Coldham's **Why passkeys finally make sense**. Ten scroll-driven acts follow Toby from a city at dusk, through a simulated two-door choice, into daylight.

## Read and replay

The full story, all 20 original `scene-*.webp` images, the [original slides](passkeys-slides.pdf), sources and contact links are available without JavaScript. JavaScript progressively adds:

- An eight-second, immediately skippable entrance, with a silent-first sound choice.
- Scroll-linked camera movement, staggered act entrances, three-depth lantern wakes, traced copper thresholds and travelling proof paths. Light and particle intensity change with the story; chapter progress and the story-light meter are illustrative, not security telemetry.
- A local-only password/passkey illustration using reserved example domains. No credential fields, real sign-in, WebAuthn calls, analytics or submitted data.
- A persistent **Replay the talk** dialog with large scene art, recaps, scripts, act selection and elapsed progress. Choose **Play 10-minute replay**, or read at your own pace. Previous/Next, arrow keys, Page Up/Down and Home/End switch to manual mode; Space on the script/title toggles playback, and Escape closes. Focus stays in the dialog and returns to its opener.
- Opt-in synthesised sound and device narration with voice choice, including sound controls inside replay. **Narrate playback** reads each act automatically; **Read this act** reads manually. The nominal durations total 600 seconds in `data-seconds`; playback waits for narration to finish before changing acts, so slower voices can extend the running time. Pausing stops speech; resuming re-reads the current act when automatic narration is selected. Unresponsive voices produce an explicit fallback rather than blocking playback indefinitely. Sound is ducked while reading.

Reduced motion bypasses the entrance and disables animation, but the optional timed replay still works. **Pause motion** stops the ambient effects with the text visible; hidden tabs pause the world and audio and stop replay until you explicitly resume. No external runtime dependencies or font requests are needed. Fraunces is self-hosted under the [SIL Open Font License](fonts/OFL.txt); the existing 1080 x 608 artwork and PDF are unchanged. The production pass reframes the same coherent artwork rather than inventing mismatched scenes or upscaling it.

## Local preview and verification

Serve this directory with any static server. For the exact GitHub Pages project base path:

```sh
node tests/server.cjs
# Open http://127.0.0.1:4173/DDDBrisbane/
```

The test server is development-only. Install the test tools and Chromium once, then run:

```sh
npm ci
npx playwright install chromium firefox webkit
npm test
```

Playwright checks Chromium desktop (1440 x 900) and mobile (390 x 844), Firefox desktop, and WebKit desktop and mobile, plus a 320px layout in each project. Coverage includes all four door outcomes, manual and timed replay, pause/resume, narration boundaries and stalled voices, focus restoration, reduced motion, audio opt-in/fallbacks (including stalled startup), narration voice selection/cancellation/error handling, no-JavaScript reading, automated axe accessibility, project-relative assets and the PDF. On Linux, missing browser libraries can be installed with `npx playwright install-deps firefox webkit`. WebKit testing is not a substitute for Safari on an Apple device. Screenshots are attached to the test results; set `SCREENSHOT_DIR` to retain named review frames elsewhere. Automated audio checks do not replace listening, a manual screen-reader pass or testing a real device's speech voices.

## Publishing

GitHub Pages remains at `https://anothergeorgecoldham.github.io/DDDBrisbane/`, served from `main` at `/`. All assets use project-relative paths. There is no build or deployment change; feature-branch work does not publish the redesign. Only a separately approved merge to `main` would change the live site.

The production reference was Michelle Sandford's [immersive-story-pitch skill](https://github.com/codess-aus/DDDBrisbane-From-Friction-To-Flow/blob/main/.github/skills/immersive-story-pitch/SKILL.MD), its source and benchmark frames, with upstream [Impeccable](https://github.com/pbakaus/impeccable/blob/main/skill/SKILL.src.md) typography and polish guidance. The city, copper-light identity, narrative and implementation are specific to this talk; reference artwork is not redistributed.
