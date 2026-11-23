# Room Builder

A local web app for planning real rooms with **exact dimensions**. You draw a room, enter tape-measure numbers, and the app works out the true geometry (walls, corners, doors, windows, ceiling, beams) and shows it in 2D and 3D. React + TypeScript + Vite frontend, FastAPI backend, everything stored as JSON files on your machine.

## Status

- Done: Phase 0 (project skeleton, storage, launcher) and Phase 1 (room drawer with exact measurements, 3D view, AI provider profiles).
- Later: photo capture, catalog / IKEA items, AI fill, polish (undo/redo, export/import, data-folder setting).

## Setup

Needs Python 3.14, Node, and pnpm.

**Mac**

```bash
python3 -m venv venv
venv/bin/python -m pip install -e "backend[dev]"
cd frontend && pnpm install
```

**Windows**

```powershell
py -3.14 -m venv venv
venv\Scripts\python -m pip install -e "backend[dev]"
cd frontend; pnpm install
```

## Run

From the project root, using the venv interpreter:

```bash
venv/bin/python scripts/dev.py          # Windows: venv\Scripts\python scripts\dev.py
```

This starts the backend (port 8000) and the frontend (http://localhost:5173). Ctrl-C stops both.

## Where your data lives

Projects are plain JSON in `~/RoomBuilder` (Windows: `C:\Users\<you>\RoomBuilder`). Set `ROOMBUILDER_DATA_DIR` to use another folder.

To move a project between machines (until export arrives in Phase 5): copy `projects/<id>.json` from the data folder on one machine into the same `projects/` folder on the other.

## Adding AI providers

Open **Settings** in the app and add a provider profile.

- API keys are stored in the OS keychain (macOS Keychain / Windows Credential Manager), never in the project files.
- **Ollama on the 5090 PC, used from the Mac:**
  1. On the PC, set the environment variable `OLLAMA_HOST=0.0.0.0` and restart Ollama.
  2. In Windows Firewall, allow inbound TCP 11434 on **Private** networks.
  3. In the profile on the Mac, use `http://<pc-ip>:11434` as the URL.

## Using the room drawer

- **Rectangle room** makes a quick box from width x length; **Draw room** lets you click corners (click the first corner to close; Shift turns off angle snap; Esc cancels). Double-click a wall to add a corner; drag corners to move them.
- Think of the drawing as a **sketch** and your tape measurements as the **exact** truth: the app rebuilds the real shape from the numbers you enter.
- Select a wall and type its tape-measure length. Measured walls show an `M` badge.
- **Closure gap:** real walls rarely meet perfectly. If your numbers do not close the shape, a banner shows the gap (e.g. "The walls don't meet by 3.2 cm").
- **Absorbing wall:** pick one wall to take up the gap (banner button, or select a wall and use "Use this wall to absorb the gap"). The banner then reads "Wall N absorbs the X gap".
- **Diagonals:** measure corner to corner (Add diagonal, pick two non-adjacent corners) to pin down a skewed room.
- Select a wall to add doors and windows; set ceiling height, slopes and beams in the side panels.

## Running tests

```bash
cd backend && ../venv/bin/python -m pytest -q       # backend
cd frontend && pnpm vitest run                       # frontend unit tests
cd frontend && pnpm exec playwright install chromium # once
cd frontend && pnpm exec playwright test             # end-to-end (starts its own servers and a temp data folder)
```

On Windows the e2e launcher path in `frontend/playwright.config.ts` must be `..\venv\Scripts\python`. Playwright starts its own server on port 5173, so stop `dev.py` first.

## Known limits

- No undo/redo yet.
- The visuals (2D plan, 3D view) are only checked by hand; the automated tests cover behavior, not looks.
- The 3D view can show cosmetic artifacts at some corners.
- IKEA/catalog, photo capture, and AI fill are not built yet.
