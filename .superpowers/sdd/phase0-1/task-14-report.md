# Task 14 report
Status: DONE_WITH_CONCERNS
Counts: backend 89 passed; vitest 89 passed (12 files); Playwright e2e 1 passed.
Files: frontend/playwright.config.ts, frontend/e2e/room.spec.ts, README.md; PlanScene.tsx got two data-testids.
data-testids added (PlanScene.tsx): `wall-{n}` on wall polygon (click target), `wall-label-{n}` on length label text. (`door-{id}` already existed.)
3D: headless Chromium had WebGL; a real `canvas` element was asserted visible.
Concerns:
1. Typing a tape value equal to the drawn length (e.g. 400 on a 400 wall) stores no measurement (LengthField skips commit when mm === valueMm), so no M badge. The test enters a throwaway value first. Arguably an app bug: confirming a measurement that matches the sketch should still mark it measured.
2. Vite dev server can full-reload the page when the lazy 3D chunk first loads, discarding unsaved edits; the test waits for the canvas before editing. May affect a first-ever load in real use.
3. Playwright config path is Mac/Linux (`../venv/bin/python`); Windows needs `..\venv\Scripts\python` (noted in config comment and README).

## Fix round 1
- LengthField: new optional `storedMm` prop (null = nothing stored); compares against stored value, skip rule on text==shown only when something is stored. WallPanel passes `stored ?? null`. New WallPanel test added.
- vite.config.ts: optimizeDeps.include three, @react-three/fiber, @react-three/drei.
- e2e workarounds removed (throwaway value, early canvas wait); canvas still asserted at end.
- playwright.config: temp dir created once (env guard), removed in e2e/global-teardown.ts; python path by process.platform. README updated (python3.14, auto interpreter).
- Results: `pnpm vitest run` 90 passed (12 files); `pnpm build` ok; `pnpm exec playwright test` 1 passed (run twice); backend pytest 89 passed.
