# Review package: head-t14 -> head-t14-fix1 (no git; snapshot diff; lockfiles excluded from diff body)

## Changed files
Files README.md and README.md differ
Only in frontend/e2e: global-teardown.ts
Files frontend/e2e/room.spec.ts and frontend/e2e/room.spec.ts differ
Files frontend/playwright.config.ts and frontend/playwright.config.ts differ
Files frontend/src/room/panels/LengthField.tsx and frontend/src/room/panels/LengthField.tsx differ
Files frontend/src/room/panels/WallPanel.test.tsx and frontend/src/room/panels/WallPanel.test.tsx differ
Files frontend/src/room/panels/WallPanel.tsx and frontend/src/room/panels/WallPanel.tsx differ
Files frontend/vite.config.ts and frontend/vite.config.ts differ

## Diff
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/README.md head-t14-fix1/README.md
--- head-t14/README.md	2026-11-22 22:20:59
+++ head-t14-fix1/README.md	2026-11-22 22:22:41
@@ -7,21 +7,21 @@
 - Done: Phase 0 (project skeleton, storage, launcher) and Phase 1 (room drawer with exact measurements, 3D view, AI provider profiles).
 - Later: photo capture, catalog / IKEA items, AI fill, polish (undo/redo, export/import, data-folder setting).
 
 ## Setup
 
 Needs Python 3.14, Node, and pnpm.
 
 **Mac**
 
 ```bash
-python3 -m venv venv
+python3.14 -m venv venv
 venv/bin/python -m pip install -e "backend[dev]"
 cd frontend && pnpm install
 ```
 
 **Windows**
 
 ```powershell
 py -3.14 -m venv venv
 venv\Scripts\python -m pip install -e "backend[dev]"
 cd frontend; pnpm install
@@ -65,18 +65,18 @@
 
 ## Running tests
 
 ```bash
 cd backend && ../venv/bin/python -m pytest -q       # backend
 cd frontend && pnpm vitest run                       # frontend unit tests
 cd frontend && pnpm exec playwright install chromium # once
 cd frontend && pnpm exec playwright test             # end-to-end (starts its own servers and a temp data folder)
 ```
 
-On Windows the e2e launcher path in `frontend/playwright.config.ts` must be `..\venv\Scripts\python`. Playwright starts its own server on port 5173, so stop `dev.py` first.
+The e2e config picks the venv interpreter for your OS automatically. Playwright starts its own server on port 5173, so stop `dev.py` first.
 
 ## Known limits
 
 - No undo/redo yet.
 - The visuals (2D plan, 3D view) are only checked by hand; the automated tests cover behavior, not looks.
 - The 3D view can show cosmetic artifacts at some corners.
 - IKEA/catalog, photo capture, and AI fill are not built yet.
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/frontend/e2e/global-teardown.ts head-t14-fix1/frontend/e2e/global-teardown.ts
--- head-t14/frontend/e2e/global-teardown.ts	1969-12-31 19:00:00
+++ head-t14-fix1/frontend/e2e/global-teardown.ts	2026-11-22 22:22:41
@@ -0,0 +1,6 @@
+import fs from 'node:fs'
+
+export default function globalTeardown() {
+  const dir = process.env.ROOMBUILDER_E2E_DATA_DIR
+  if (dir) fs.rmSync(dir, { recursive: true, force: true })
+}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/frontend/e2e/room.spec.ts head-t14-fix1/frontend/e2e/room.spec.ts
--- head-t14/frontend/e2e/room.spec.ts	2026-11-22 22:20:43
+++ head-t14-fix1/frontend/e2e/room.spec.ts	2026-11-22 22:22:41
@@ -1,33 +1,27 @@
 import { expect, test } from '@playwright/test'
 
 test('draw room, measure, absorb gap, add door, save, reopen', async ({ page }) => {
   page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('E2E') : d.accept()))
   await page.goto('/')
   await page.getByRole('button', { name: 'New project' }).click()
   await expect(page.getByText('E2E').first()).toBeVisible()
 
-  // wait for the lazy 3D chunk first so a dev-server reload can't wipe unsaved edits
-  await expect(page.locator('canvas').first()).toBeVisible()
   await page.getByRole('button', { name: 'Rectangle room' }).click()
   await page.getByLabel('Width', { exact: true }).fill('400')
   await page.getByLabel('Length', { exact: true }).fill('300')
   await page.getByRole('button', { name: 'Create' }).click()
 
   const measure = async (n: number, cm: string) => {
     await page.getByTestId(`wall-${n}`).click()
     await expect(page.getByRole('heading', { name: `Wall ${n}`, exact: true })).toBeVisible()
     const f = page.getByLabel('Length (tape measure)')
-    // typing the value the drawing already has stores nothing, so enter a different one first
-    if (parseFloat(cm) === parseFloat(await f.inputValue())) {
-      await f.fill('1'); await f.press('Enter')
-    }
     await f.fill(cm)
     await f.press('Enter')
     await expect(page.getByTestId(`wall-label-${n}`)).toContainText('M')
   }
   await measure(1, '400')
   await measure(2, '300')
   await measure(3, '400')
   await measure(4, '303.2')
 
   const banner = page.getByRole('status').filter({ hasText: /walls don't meet|absorbs/ })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/frontend/playwright.config.ts head-t14-fix1/frontend/playwright.config.ts
--- head-t14/frontend/playwright.config.ts	2026-11-22 22:19:48
+++ head-t14-fix1/frontend/playwright.config.ts	2026-11-22 22:22:41
@@ -1,21 +1,23 @@
 import fs from 'node:fs'
 import os from 'node:os'
 import path from 'node:path'
 import { defineConfig } from '@playwright/test'
 
-const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roombuilder-e2e-'))
+// Config is loaded more than once (main + workers); create the temp dir only the first time.
+const dataDir = (process.env.ROOMBUILDER_E2E_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), 'roombuilder-e2e-')))
+const python = process.platform === 'win32' ? '..\\venv\\Scripts\\python' : '../venv/bin/python'
 
 export default defineConfig({
   testDir: './e2e',
   timeout: 60_000,
   workers: 1,
+  globalTeardown: './e2e/global-teardown.ts',
   use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
   webServer: {
-    // Windows: use ..\venv\Scripts\python instead.
-    command: '../venv/bin/python ../scripts/dev.py',
+    command: `${python} ../scripts/dev.py`,
     url: 'http://localhost:5173',
     reuseExistingServer: false,
     timeout: 60_000,
     env: { ...(process.env as Record<string, string>), ROOMBUILDER_DATA_DIR: dataDir },
   },
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/frontend/src/room/panels/LengthField.tsx head-t14-fix1/frontend/src/room/panels/LengthField.tsx
--- head-t14/frontend/src/room/panels/LengthField.tsx	2026-11-22 22:18:15
+++ head-t14-fix1/frontend/src/room/panels/LengthField.tsx	2026-11-22 22:22:41
@@ -5,34 +5,37 @@
 interface Props {
   label: string
   valueMm: number
   unit: Units
   /** Called with the parsed mm when it differs from valueMm. Return an error message to reject it. */
   onCommit: (mm: number) => string | null
   /** Changes when the edited element changes, to drop in-progress text. */
   resetKey?: string
   /** Accept 0 (default: lengths must be greater than zero). */
   allowZero?: boolean
+  /** The value actually stored, when it can differ from what is shown (null = nothing stored yet, so any typed value commits). */
+  storedMm?: number | null
 }
 
 /** A length input that commits only when the user edited it and the parsed value differs from the stored one. */
-export default function LengthField({ label, valueMm, unit, onCommit, resetKey, allowZero }: Props) {
+export default function LengthField({ label, valueMm, unit, onCommit, resetKey, allowZero, storedMm }: Props) {
   const [text, setText] = useState<string | null>(null)
   const [err, setErr] = useState<string | null>(null)
   useEffect(() => { setText(null); setErr(null) }, [resetKey, unit])
   const shown = formatLength(valueMm, unit)
   const commit = () => {
     if (text === null) return
-    if (text === shown) return setText(null)
+    const baseline = storedMm === undefined ? valueMm : storedMm
+    if (text === shown && baseline !== null) return setText(null)
     try {
       const mm = parseLength(text, unit, { allowZero })
-      if (mm === valueMm) { setErr(null); return setText(null) }
+      if (mm === baseline) { setErr(null); return setText(null) }
       const e = onCommit(mm)
       setErr(e)
       if (!e) setText(null)
     } catch (e) {
       setErr(e instanceof LengthParseError ? e.message : String(e))
     }
   }
   return (
     <div>
       <label>{label}
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/frontend/src/room/panels/WallPanel.test.tsx head-t14-fix1/frontend/src/room/panels/WallPanel.test.tsx
--- head-t14/frontend/src/room/panels/WallPanel.test.tsx	2026-11-22 22:06:10
+++ head-t14-fix1/frontend/src/room/panels/WallPanel.test.tsx	2026-11-22 22:22:41
@@ -40,19 +40,27 @@
     const { setRoom, input } = setup('cm', { w1: 4000 })
     fireEvent.change(input, { target: { value: '400' } })
     fireEvent.blur(input)
     expect(setRoom).not.toHaveBeenCalled()
     fireEvent.change(input, { target: { value: '401.5' } })
     fireEvent.blur(input)
     expect(setRoom).toHaveBeenCalledTimes(1)
     expect(setRoom.mock.calls[0][0].wall_measurements).toEqual({ w1: 4015 })
   })
 
+  it('typing the drawn length on an unmeasured wall records it', () => {
+    const { setRoom, input } = setup('cm', {})
+    fireEvent.change(input, { target: { value: '400' } })
+    fireEvent.blur(input)
+    expect(setRoom).toHaveBeenCalledTimes(1)
+    expect(setRoom.mock.calls[0][0].wall_measurements).toEqual({ w1: 4000 })
+  })
+
   it('shows the updated drawn length after the geometry changes', () => {
     const { input } = setup('cm', {})
     expect(input.value).toBe('400.0 cm')
     const p = project({})
     p.room = { ...p.room, walls: p.room.walls.map((w, i) => (i === 1 ? { ...w, start: { x: 4500, y: 0 } } : w)) }
     act(() => useRoomStore.setState({ project: p }))
     expect((screen.getByLabelText(/Length \(tape measure\)/) as HTMLInputElement).value).toBe('450.0 cm')
   })
 })
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/frontend/src/room/panels/WallPanel.tsx head-t14-fix1/frontend/src/room/panels/WallPanel.tsx
--- head-t14/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:17:31
+++ head-t14-fix1/frontend/src/room/panels/WallPanel.tsx	2026-11-22 22:22:41
@@ -17,21 +17,21 @@
   const stored = sketch.wall_measurements[id]
 
   const clear = () => {
     const { [id]: _gone, ...rest } = sketch.wall_measurements
     setRoom({ ...sketch, wall_measurements: rest })
   }
 
   return (
     <section className="wall-panel">
       <h3>Wall {n}</h3>
-      <LengthField label="Length (tape measure)" valueMm={stored ?? wallLength(room, id)} unit={unit} resetKey={id}
+      <LengthField label="Length (tape measure)" valueMm={stored ?? wallLength(room, id)} unit={unit} resetKey={id} storedMm={stored ?? null}
         onCommit={(mm) => (setRoom({ ...sketch, wall_measurements: { ...sketch.wall_measurements, [id]: mm } }), null)} />
       <LengthField label="Thickness" valueMm={wall.thickness} unit={unit} resetKey={id}
         onCommit={(mm) => (setRoom({ ...sketch, walls: sketch.walls.map((w) => (w.id === id ? { ...w, thickness: mm } : w)) }), null)} />
       <div className="form-actions">
         <button onClick={() => setRoom({ ...sketch, closure_wall_id: id })} disabled={sketch.closure_wall_id === id}>
           {sketch.closure_wall_id === id ? 'This wall absorbs the gap' : 'Use this wall to absorb the gap'}
         </button>
         <button onClick={clear} disabled={stored === undefined}>Clear measurement</button>
       </div>
     </section>
diff -ruN -U10 -x pnpm-lock.yaml -x package-lock.json head-t14/frontend/vite.config.ts head-t14-fix1/frontend/vite.config.ts
--- head-t14/frontend/vite.config.ts	2026-11-22 20:10:00
+++ head-t14-fix1/frontend/vite.config.ts	2026-11-22 22:22:55
@@ -1,16 +1,17 @@
 import react from '@vitejs/plugin-react'
 import { defineConfig } from 'vitest/config'
 
 // https://vite.dev/config/
 export default defineConfig({
   plugins: [react()],
+  optimizeDeps: { include: ['three', '@react-three/fiber', '@react-three/drei'] },
   server: {
     port: 5173,
     proxy: {
       '/api': 'http://127.0.0.1:8000',
     },
   },
   test: {
     environment: 'jsdom',
     include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
   },
