# Review package: base-t14 -> head-t14 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Only in head-t14: README.md
Only in frontend: e2e
Only in frontend: playwright.config.ts
Files frontend/src/room/PlanScene.tsx and frontend/src/room/PlanScene.tsx differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t14/README.md head-t14/README.md
--- base-t14/README.md	1969-12-31 19:00:00
+++ head-t14/README.md	2026-11-22 22:20:59
@@ -0,0 +1,82 @@
+# Room Builder
+
+A local web app for planning real rooms with **exact dimensions**. You draw a room, enter tape-measure numbers, and the app works out the true geometry (walls, corners, doors, windows, ceiling, beams) and shows it in 2D and 3D. React + TypeScript + Vite frontend, FastAPI backend, everything stored as JSON files on your machine.
+
+## Status
+
+- Done: Phase 0 (project skeleton, storage, launcher) and Phase 1 (room drawer with exact measurements, 3D view, AI provider profiles).
+- Later: photo capture, catalog / IKEA items, AI fill, polish (undo/redo, export/import, data-folder setting).
+
+## Setup
+
+Needs Python 3.14, Node, and pnpm.
+
+**Mac**
+
+```bash
+python3 -m venv venv
+venv/bin/python -m pip install -e "backend[dev]"
+cd frontend && pnpm install
+```
+
+**Windows**
+
+```powershell
+py -3.14 -m venv venv
+venv\Scripts\python -m pip install -e "backend[dev]"
+cd frontend; pnpm install
+```
+
+## Run
+
+From the project root, using the venv interpreter:
+
+```bash
+venv/bin/python scripts/dev.py          # Windows: venv\Scripts\python scripts\dev.py
+```
+
+This starts the backend (port 8000) and the frontend (http://localhost:5173). Ctrl-C stops both.
+
+## Where your data lives
+
+Projects are plain JSON in `~/RoomBuilder` (Windows: `C:\Users\<you>\RoomBuilder`). Set `ROOMBUILDER_DATA_DIR` to use another folder.
+
+To move a project between machines (until export arrives in Phase 5): copy `projects/<id>.json` from the data folder on one machine into the same `projects/` folder on the other.
+
+## Adding AI providers
+
+Open **Settings** in the app and add a provider profile.
+
+- API keys are stored in the OS keychain (macOS Keychain / Windows Credential Manager), never in the project files.
+- **Ollama on the 5090 PC, used from the Mac:**
+  1. On the PC, set the environment variable `OLLAMA_HOST=0.0.0.0` and restart Ollama.
+  2. In Windows Firewall, allow inbound TCP 11434 on **Private** networks.
+  3. In the profile on the Mac, use `http://<pc-ip>:11434` as the URL.
+
+## Using the room drawer
+
+- **Rectangle room** makes a quick box from width x length; **Draw room** lets you click corners (click the first corner to close; Shift turns off angle snap; Esc cancels). Double-click a wall to add a corner; drag corners to move them.
+- Think of the drawing as a **sketch** and your tape measurements as the **exact** truth: the app rebuilds the real shape from the numbers you enter.
+- Select a wall and type its tape-measure length. Measured walls show an `M` badge.
+- **Closure gap:** real walls rarely meet perfectly. If your numbers do not close the shape, a banner shows the gap (e.g. "The walls don't meet by 3.2 cm").
+- **Absorbing wall:** pick one wall to take up the gap (banner button, or select a wall and use "Use this wall to absorb the gap"). The banner then reads "Wall N absorbs the X gap".
+- **Diagonals:** measure corner to corner (Add diagonal, pick two non-adjacent corners) to pin down a skewed room.
+- Select a wall to add doors and windows; set ceiling height, slopes and beams in the side panels.
+
+## Running tests
+
+```bash
+cd backend && ../venv/bin/python -m pytest -q       # backend
+cd frontend && pnpm vitest run                       # frontend unit tests
+cd frontend && pnpm exec playwright install chromium # once
+cd frontend && pnpm exec playwright test             # end-to-end (starts its own servers and a temp data folder)
+```
+
+On Windows the e2e launcher path in `frontend/playwright.config.ts` must be `..\venv\Scripts\python`. Playwright starts its own server on port 5173, so stop `dev.py` first.
+
+## Known limits
+
+- No undo/redo yet.
+- The visuals (2D plan, 3D view) are only checked by hand; the automated tests cover behavior, not looks.
+- The 3D view can show cosmetic artifacts at some corners.
+- IKEA/catalog, photo capture, and AI fill are not built yet.
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t14/frontend/e2e/room.spec.ts head-t14/frontend/e2e/room.spec.ts
--- base-t14/frontend/e2e/room.spec.ts	1969-12-31 19:00:00
+++ head-t14/frontend/e2e/room.spec.ts	2026-11-22 22:20:43
@@ -0,0 +1,60 @@
+import { expect, test } from '@playwright/test'
+
+test('draw room, measure, absorb gap, add door, save, reopen', async ({ page }) => {
+  page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('E2E') : d.accept()))
+  await page.goto('/')
+  await page.getByRole('button', { name: 'New project' }).click()
+  await expect(page.getByText('E2E').first()).toBeVisible()
+
+  // wait for the lazy 3D chunk first so a dev-server reload can't wipe unsaved edits
+  await expect(page.locator('canvas').first()).toBeVisible()
+  await page.getByRole('button', { name: 'Rectangle room' }).click()
+  await page.getByLabel('Width', { exact: true }).fill('400')
+  await page.getByLabel('Length', { exact: true }).fill('300')
+  await page.getByRole('button', { name: 'Create' }).click()
+
+  const measure = async (n: number, cm: string) => {
+    await page.getByTestId(`wall-${n}`).click()
+    await expect(page.getByRole('heading', { name: `Wall ${n}`, exact: true })).toBeVisible()
+    const f = page.getByLabel('Length (tape measure)')
+    // typing the value the drawing already has stores nothing, so enter a different one first
+    if (parseFloat(cm) === parseFloat(await f.inputValue())) {
+      await f.fill('1'); await f.press('Enter')
+    }
+    await f.fill(cm)
+    await f.press('Enter')
+    await expect(page.getByTestId(`wall-label-${n}`)).toContainText('M')
+  }
+  await measure(1, '400')
+  await measure(2, '300')
+  await measure(3, '400')
+  await measure(4, '303.2')
+
+  const banner = page.getByRole('status').filter({ hasText: /walls don't meet|absorbs/ })
+  await expect(banner).toContainText('3.2 cm')
+  await expect(banner).toContainText("The walls don't meet")
+
+  await page.getByTestId('wall-2').click()
+  await page.getByRole('button', { name: 'Use this wall to absorb the gap' }).click()
+  await expect(banner).toContainText('Wall 2 absorbs the 3.2 cm gap')
+
+  await page.getByTestId('wall-1').click()
+  await page.getByRole('button', { name: 'Add door' }).click()
+  await expect(page.locator('[data-testid^="door-"]')).toHaveCount(1)
+
+  // wait for autosave to land on the server
+  const id = new URL(page.url()).pathname.split('/').pop()
+  await expect
+    .poll(async () => {
+      const r = await page.request.get(`/api/projects/${id}`)
+      return (await r.json()).room?.doors?.length
+    })
+    .toBe(1)
+
+  await page.reload()
+  await expect(page.getByTestId('wall-label-1')).toContainText('400.0 cm')
+  await expect(page.getByTestId('wall-label-1')).toContainText('M')
+  await expect(page.locator('[data-testid^="door-"]')).toHaveCount(1)
+  await expect(page.getByRole('status').filter({ hasText: 'Wall 2 absorbs the 3.2 cm gap' })).toBeVisible()
+  await expect(page.locator('canvas').first()).toBeVisible()
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t14/frontend/playwright.config.ts head-t14/frontend/playwright.config.ts
--- base-t14/frontend/playwright.config.ts	1969-12-31 19:00:00
+++ head-t14/frontend/playwright.config.ts	2026-11-22 22:19:48
@@ -0,0 +1,21 @@
+import fs from 'node:fs'
+import os from 'node:os'
+import path from 'node:path'
+import { defineConfig } from '@playwright/test'
+
+const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roombuilder-e2e-'))
+
+export default defineConfig({
+  testDir: './e2e',
+  timeout: 60_000,
+  workers: 1,
+  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
+  webServer: {
+    // Windows: use ..\venv\Scripts\python instead.
+    command: '../venv/bin/python ../scripts/dev.py',
+    url: 'http://localhost:5173',
+    reuseExistingServer: false,
+    timeout: 60_000,
+    env: { ...(process.env as Record<string, string>), ROOMBUILDER_DATA_DIR: dataDir },
+  },
+})
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json base-t14/frontend/src/room/PlanScene.tsx head-t14/frontend/src/room/PlanScene.tsx
--- base-t14/frontend/src/room/PlanScene.tsx	2026-11-22 22:17:15
+++ head-t14/frontend/src/room/PlanScene.tsx	2026-11-22 22:19:48
@@ -76,21 +76,21 @@
   {room.walls.map((w, i) => {
     const [a, b] = wallEnds(i)
     const f = wallFrame(a, b)
     const t = w.thickness
     const o = { x: f.out.x * t, y: f.out.y * t }
     const quad = [a, b, { x: b.x + o.x, y: b.y + o.y }, { x: a.x + o.x, y: a.y + o.y }]
     const closure = sketch.closure_wall_id === w.id
     const hot = tool === 'absorb'
     return (
       <g key={w.id}>
-        <polygon points={poly(quad.map(S))}
+        <polygon data-testid={`wall-${i + 1}`} points={poly(quad.map(S))}
           fill={issueIds.has(w.id) ? RED : isSel('wall', w.id) ? '#2563eb' : hot ? '#f59e0b' : closure ? '#a78bfa' : '#6b7280'}
           fillOpacity={0.85} stroke="none" />
       </g>
     )
   })}
 
   {/* doors */}
   {room.doors.map((d) => {
     const w = along(d.wall_id, d.offset)
     if (!w) return null
@@ -164,21 +164,21 @@
     )
   })}
 
   {/* length labels */}
   {room.walls.map((w, i) => {
     const [a, b] = wallEnds(i)
     const f = wallFrame(a, b)
     const mid = S({ x: (a.x + b.x) / 2 + f.inn.x * 250, y: (a.y + b.y) / 2 + f.inn.y * 250 })
     const measured = sketch.wall_measurements[w.id] !== undefined
     return (
-      <text key={w.id} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
+      <text key={w.id} data-testid={`wall-label-${i + 1}`} x={mid.x} y={mid.y} fontSize={12} textAnchor="middle" dominantBaseline="middle"
         fill={issueIds.has(w.id) ? RED : 'currentColor'} style={{ pointerEvents: 'none' }}>
         {formatLength(wallLength(room, w.id), unit)}
         {measured && <tspan dx={4} fontSize={9} fontWeight="bold" fill="#16a34a">M</tspan>}
       </text>
     )
   })}
 
   {/* corner handles */}
   {tool !== 'draw' && room.walls.map((w) => {
     const p = S(drag?.id === w.id ? drag.to : w.start)
