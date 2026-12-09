<div align="center">

# RoomScale

**Plan real rooms from tape-measure numbers, in 2D and 3D.**

![Python](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-000000?logo=threedotjs&logoColor=white)

</div>

RoomScale is a local web app for planning real rooms with **exact dimensions**. You sketch a room, enter the numbers from your tape measure, and the app works out the true geometry (walls, corners, doors, windows, ceiling, beams) and shows it in a 2D plan and a 3D view. There are no accounts: everything is stored on your own machine.

## ✨ Features

- **Rectangle or free-form rooms**: make a quick box from width x length, or click corners to draw any floor shape (angle snap, Shift to turn it off, Esc to cancel). Double-click a wall to add a corner; drag corners to move them.
- **Sketch vs. truth**: the drawing is only a sketch. The measured lengths you type are treated as exact, and the app rebuilds the real shape from them. Measured walls show an `M` badge.
- **Closure gap, never hidden**: if your numbers don't close the shape, a banner shows the gap (for example "The walls don't meet by 3.2 cm"). You pick which wall absorbs it.
- **Diagonals**: measure corner to corner to pin down a skewed room; the backend then fits the corners with least squares.
- **Doors, windows, ceilings and beams**: add openings per wall, and set ceiling height, slopes and beams in the side panels.
- **Metric or imperial input**: lengths can be typed in mm, cm, m, inches or feet.
- **AI provider profiles**: add Ollama, OpenAI, Anthropic, Google, OpenRouter or any OpenAI-compatible endpoint in Settings and test the connection. API keys go in the OS keychain, never in project files.

## ⚙️ How it works

```
Browser (React + TypeScript + React Three Fiber)
  ├─ Project list
  ├─ 2D plan editor + 3D room view
  └─ Settings (AI provider profiles)
        │  HTTP/JSON  (Vite on :5173, API on :8000)
Local Python backend (FastAPI)
  ├─ geometry/   room validation, reconcile (traverse or least squares), derived zones
  ├─ ai/         provider profiles and adapters; keys in the OS keychain
  ├─ api/        /projects, /rooms/validate|derived|reconcile, /providers, /settings
  └─ storage/    project JSON files + a small SQLite file for settings
        │
~/RoomBuilder/   (or $ROOMBUILDER_DATA_DIR)
```

Reconcile is a pure function of the sketch. Without diagonals it walks each wall at its measured length and lets one closure wall take up the gap. With diagonals it runs a least-squares fit over the corner positions.

## 🚀 Getting started

Needs Python 3.14, Node, and pnpm.

**Mac**

```bash
python3.14 -m venv venv
venv/bin/python -m pip install -e "backend[dev]"
cd frontend && pnpm install
```

**Windows**

```powershell
py -3.14 -m venv venv
venv\Scripts\python -m pip install -e "backend[dev]"
cd frontend; pnpm install
```

### Run

From the project root, using the venv interpreter:

```bash
venv/bin/python scripts/dev.py          # Windows: venv\Scripts\python scripts\dev.py
```

This starts the backend (port 8000) and the frontend (http://localhost:5173). Ctrl-C stops both.

### Where your data lives

Projects are plain JSON in `~/RoomBuilder` (Windows: `C:\Users\<you>\RoomBuilder`). Set `ROOMBUILDER_DATA_DIR` to use another folder.

To move a project between machines (until export/import is built), copy `projects/<id>.json` from the data folder on one machine into the same `projects/` folder on the other.

### Adding AI providers

Open **Settings** in the app and add a provider profile. To use Ollama running on another PC on your network:

1. On that PC, set the environment variable `OLLAMA_HOST=0.0.0.0` and restart Ollama.
2. In Windows Firewall, allow inbound TCP 11434 on **Private** networks.
3. In the profile, use `http://<pc-ip>:11434` as the URL.

### Running tests

```bash
cd backend && ../venv/bin/python -m pytest -q       # backend
cd frontend && pnpm vitest run                       # frontend unit tests
cd frontend && pnpm exec playwright install chromium # once
cd frontend && pnpm exec playwright test             # end-to-end (starts its own servers and a temp data folder)
```

The e2e config picks the venv interpreter for your OS automatically. Playwright starts its own server on port 5173, so stop `dev.py` first.

## 📁 Project layout

```
RoomScale/
├── backend/
│   ├── pyproject.toml          # Python package "roombuilder" and its dependencies
│   ├── roombuilder/
│   │   ├── main.py             # FastAPI app factory
│   │   ├── api/                # HTTP routes: projects, rooms, providers, settings
│   │   ├── geometry/           # room model, validation, reconcile, derived zones
│   │   ├── ai/                 # provider profiles, keychain secrets, provider adapters
│   │   └── storage/            # project JSON files and SQLite settings
│   └── tests/                  # pytest suite
├── frontend/
│   ├── package.json            # Vite / React / three.js app and scripts
│   ├── src/
│   │   ├── api/                # typed client for the backend
│   │   ├── projects/           # project list page
│   │   ├── room/               # plan editor, 3D view, store, units, side panels
│   │   ├── settings/           # AI provider settings
│   │   └── ui/                 # shared UI bits (confirm dialog)
│   └── e2e/                    # Playwright end-to-end tests
├── shared/fixtures/            # test cases shared by backend and frontend
├── scripts/dev.py              # starts backend and frontend together
└── docs/superpowers/           # design spec and build plan
```

## 🗺️ Status

- **Done:** Phase 0 (project skeleton, storage, launcher) and Phase 1 (room drawer with exact measurements, 3D view, AI provider profiles).
- **Later:** photo capture, catalog / IKEA items, AI fill, polish (undo/redo, export/import, data-folder setting).

### Known limits

- No undo/redo yet.
- The visuals (2D plan, 3D view) are only checked by hand; the automated tests cover behavior, not looks.
- The 3D view can show cosmetic artifacts at some corners.
- IKEA/catalog, photo capture, and AI fill are not built yet.
