# Authentication for humans

The static DDD Brisbane 2026 talk companion for George Coldham's **Why passkeys finally make sense**. Thirteen full-height scroll scenes follow Toby from a city at dusk, through a simulated two-door choice, into daylight.

## Read and explore

The complete story, the [original slides](passkeys-slides.pdf), sources and contact links are available without JavaScript. The original 20 `scene-*.webp` assets remain in the repository; the narrative uses single-image or text-only scenes rather than small inset collages. JavaScript progressively adds:

- An eight-second, immediately skippable entrance, with a silent-first sound choice.
- Full-height, image-led scenes and image-free pauses with a wide, slowly moving atmospheric light field and three-depth lantern wakes. Light and particle intensity change with the story; chapter progress and the story-light meter are illustrative, not security telemetry.
- A local-only password/passkey illustration using reserved example domains. No credential fields, real sign-in, WebAuthn calls, analytics or submitted data.
- Optional synthesised sound, started only after the visitor chooses it, with a persistent sound toggle. Spoken narration and timed replay are intentionally not included.

Reduced motion bypasses the entrance, stops the animated background and keeps the story readable; **Pause motion** provides the same control at any time. Hidden tabs pause the world and audio. No external runtime dependencies or font requests are needed. Fraunces is self-hosted under the [SIL Open Font License](fonts/OFL.txt); the existing 1080 x 608 artwork and PDF are unchanged.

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

Playwright checks Chromium desktop (1440 x 900) and mobile (390 x 844), Firefox desktop, and WebKit desktop and mobile, plus a 320px layout in each project. Coverage includes all four door outcomes, full-height image and text scenes, focus restoration, reduced motion, audio opt-in/fallbacks (including stalled startup), no-JavaScript reading, automated axe accessibility, project-relative assets and the PDF. On Linux, missing browser libraries can be installed with `npx playwright install-deps firefox webkit`. WebKit testing is not a substitute for Safari on an Apple device. Screenshots are attached to the test results; set `SCREENSHOT_DIR` to retain named review frames elsewhere. Automated audio checks do not replace listening or a manual screen-reader pass.

## Publishing

GitHub Pages remains at `https://anothergeorgecoldham.github.io/DDDBrisbane/`, served from `main` at `/`. All assets use project-relative paths. There is no build or deployment change; feature-branch work does not publish the redesign. Only a separately approved merge to `main` would change the live site.

The production reference was Michelle Sandford's [immersive-story-pitch skill](.github/skills/immersive-story-pitch/SKILL.md), its source and benchmark frames, with upstream [Impeccable](https://github.com/pbakaus/impeccable/blob/main/skill/SKILL.src.md) typography and polish guidance. The skill and its reference assets are copied from [Michelle's repository](https://github.com/codess-aus/DDDBrisbane-From-Friction-To-Flow/tree/d0981014c8ca16f2795be401eb664e80f1532be5/.github/skills/immersive-story-pitch) under its [MIT licence](.github/skills/immersive-story-pitch/LICENSE); the upstream `SKILL.MD` filename is normalized to `SKILL.md` for discovery. The city, copper-light identity, narrative and implementation are specific to this talk.
