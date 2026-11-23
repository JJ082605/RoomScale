# Room Builder — Design Spec

**Date:** 2026-11-22
**Status:** Draft for review

## 1. Goal

Room Builder is a web app for planning real rooms. You build an **exact** 3D model of a room by drawing it, typing measurements, or taking photos and then measuring one wall. Then you furnish it with real products, either by placing them yourself or by asking an AI to fill the room the way a professional interior designer would. The AI works from your inspiration photos, budget, room purpose and the furniture you already own, picks furniture and lights, matches colors, and shows a lit 3D preview.

**Who it's for:** a personal tool first, for planning real rooms. It may become a product later. That possibility is why IKEA-specific code is kept isolated (§5.3).

**Success criteria**
- **Exact rooms:** dimensions in the model match the tape measure to the millimeter, and if the measurements don't close up, the app says so instead of hiding it.
- **Valid layouts:** an AI-filled room never breaks a hard rule. Nothing overlaps, no door swing is blocked, nothing ignores the ceiling height, and a walkway reaches everything.
- **Designed, not random:** results look intentionally designed, with a coherent color palette, sensible scale and clear focal points. Every item comes with a short design rationale.
- **Free by default:** it works with local AI models (Ollama on the user's RTX 5090 PC or Mac) at no cost, and with paid APIs when the user wants better results.

## 2. Decisions log

| Topic | Decision |
|---|---|
| Platform | Web app: React + TypeScript frontend, plus a local Python (FastAPI) backend |
| Storage | Local-first, no accounts. Each machine has its own data; projects move between them by export/import |
| Room input (v1) | Draw any floor shape with exact typed lengths; doors with swing area, windows, sloped ceilings, beams |
| Room input (photos, v1) | 15–40 ordinary photos → capture service on the 5090 PC → draft room with walls, ceiling height, doors, windows, slopes and best-effort beams → the user measures at least one wall to scale it, then confirms (§4A) |
| Photo model | MapAnything, in its version licensed for commercial use, by default. Other models are switchable, and personal-use-only ones are labeled |
| Photo upload | Drag and drop only |
| Furniture visuals | Real 3D models where available, always scaled to the exact listed size |
| Catalog source | IKEA, by on-demand scraping (paste a link, or the AI runs a search). The user accepted that this breaks IKEA's terms; the code is isolated in one adapter. IKEA country is a setting |
| AI providers | Bring your own, configured in the UI: Ollama (any host), OpenAI, Anthropic, Google, OpenRouter, any OpenAI-compatible. Free local models are the default |
| AI layout method | The AI writes rules; deterministic code places the furniture; a render-and-critique loop refines it |
| AI persona | A professional interior designer: color theory (60-30-10 split, ΔE color matching), scale, balance, focal points, clearances, layered lighting |
| Review pauses | Off by default; a "review each step" toggle turns them on |
| Budget | Chosen per run: hard cap, or target ±10% |
| Lighting | AI picks real fixtures; rules place them; a three.js preview with a time-of-day slider. Not exact lux calculations |
| Build order | Skeleton → room drawer → photo capture → catalog → AI fill → polish |

## 3. Architecture

```
Browser (React + TS + React Three Fiber)
  ├─ 2D floor-plan editor + 3D view
  ├─ Photo capture: upload, guide, draft review + scale/verify
  ├─ Catalog browser / paste-link import
  ├─ AI fill wizard + design board
  ├─ Settings (providers, task routing, IKEA country, units)
  └─ Renderer service (screenshots for critique step)
        │  HTTP/JSON + server-sent events (progress)
Local Python backend (FastAPI)
  ├─ geometry/      room validation, closure, height field, keep-out zones
  ├─ catalog/       product store, model resolution, source adapters (ikea/, manual/)
  ├─ color/         palette extraction, product color, ΔE matching, harmony
  ├─ design/        designer rules (measurable checks + prompt guidance)
  ├─ ai/            provider adapters, task routing, schema-validated calls
  ├─ pipeline/      AI fill orchestration (steps 1–6 + lighting)
  ├─ solver/        deterministic layout solver
  ├─ lighting/      rule-based lighting planner
  ├─ capture/       client for the capture worker, draft import, scale reconciliation
  └─ storage/       SQLite + data folder, project JSON with schema versions
        │  HTTP (LAN), address set in settings
Capture worker (separate Python 3.12 service, native Windows on the 5090 PC)
  ├─ preprocess/    EXIF orientation + focal length, blur filter, resize
  ├─ reconstruct/   pluggable: MapAnything (commercial-OK, default), VGGT-1B-Commercial, DA3 …
  ├─ structure/     RANSAC floor/ceiling/walls, polygon tracing, right-angle snap, slopes, beams
  └─ openings/      Grounding DINO + SAM 3 detection → placed onto wall planes
```

**One command starts both.** The backend serves the API, and in production builds it also serves the static frontend. In development, Vite proxies `/api` to FastAPI.

**Tech choices**
- **Backend:** Python 3.14 (the existing venv), FastAPI, Pydantic v2, httpx, Shapely, NumPy, scikit-image (Lab conversion and CIEDE2000), selectolax or BeautifulSoup for HTML parsing, keyring, SQLite via the standard library or SQLModel, pytest + Hypothesis.
- **Frontend:** Node 26 + pnpm, Vite, React, TypeScript, @react-three/fiber, @react-three/drei, zustand, Vitest, Playwright.
- **Capture worker:** Python 3.12 in its own environment on the Windows PC, with PyTorch's CUDA 12.8+ build (5090 support) and PyTorch's built-in attention (SDPA). It must **not** install xformers or flash-attn, which break 5090 setups. FastAPI provides the job API.
- **Version caveat:** check each dependency's Python 3.14 wheel availability when setting up the main backend.

## 4. Room model and drawer

**Data**
- **Units:** all lengths are integer millimeters. The display switches between cm and inches.
- **`Room`:**
  - `walls`: a counter-clockwise floor polygon of `{x, y}` vertices; each edge is a wall with a `thickness`.
  - `ceiling_height`: the default height.
  - `surfaces`: wall color, floor material and color, and ceiling color. These feed color matching (§7).
- **`Door`:** `wall_id`, `offset` from the wall's start corner, `width`, `height`, `hinge` (left/right), `swing` (in/out). The swing arc becomes a keep-out zone.
- **`Window`:** `wall_id`, `offset`, `width`, `sill_height`, `height`. The area in front becomes a "keep low" zone.
- **`CeilingSlope`:** `wall_id`, `knee_height`, plus `angle` or `rise`.
- **`Beam`:** a floor-plan line segment with a `width` and a `drop` (how far it hangs below the ceiling).
- **Derived data:**
  - **Height field:** the maximum available height at any floor point.
  - **Keep-out and keep-low zones.**
  - **Wall descriptors:** length, whether it has a door or window, and whether it's the longest wall. The AI's rules refer to these.

**Drawer UX**
- **Layout:** a 2D top-down editor with the 3D view beside it, updating live.
- **Starting a room:** a rectangle template (width × length), or click corners to draw any shape. Snapping to 90° and 45° is on by default.
- **Exact lengths:** click a wall to type its exact length. Lengths are always labeled.
- **Openings:** drag doors and windows onto a wall, then type exact offsets and sizes.
- **Ceiling:** slopes and beams are edited in a ceiling panel.

**Closure gap.** When typed lengths don't make the outline close, the app shows the gap (e.g. "the walls don't meet by 3.2 cm"). The user then picks which wall absorbs it, or enters a diagonal measurement that settles the shape. It is never fudged silently.

**Checks:** walls must not cross each other, openings must fit on their wall, and openings must not overlap each other.

**Out of scope for v1:** multiple rooms, curved walls, and floor-level changes.

## 4A. Photo capture

The output is a **draft** `Room` in the same format as a hand-drawn one. It is only treated as exact after the user scales and confirms it.

### 4A.1 Capture and upload

- **Guide:** the app shows a short capture guide:
  - 15–40 overlapping photos at chest height.
  - Walk the edge of the room facing inward.
  - Get every corner, door and window, and include the floor and ceiling edges.
  - Use good lighting.
- **Upload:** drag and drop into the app. No phone or QR upload in v1.
- **Job:** the backend sends the photos to the capture worker and streams progress to the UI.

### 4A.2 Capture worker

- **Where it runs:** a separate service on the 5090 PC (native Windows, Python 3.12). Its address is a setting.
- **API:** `POST /jobs` (photos) → `GET /jobs/{id}` (status) → `GET /jobs/{id}/result`.
- **When unreachable:** photo capture is shown as unavailable and the manual drawer still works. No fallback model runs on the Mac in v1.
- **Model choice:** reconstruction models sit behind one interface. The default is **MapAnything with its commercial-use (Apache) checkpoint**. VGGT-1B-Commercial and Depth Anything 3 variants can be selected in settings.
- **License labels:** models whose weights are personal-use only (e.g. DA3-Giant/Large/Nested, Pi3, MASt3R, SpatialLM) are labeled "personal use only" in the picker and are never the default.

### 4A.3 Processing

1. **Preprocess:** apply the EXIF rotation, take the camera focal length from EXIF when it's there, drop blurry frames (variance of Laplacian under a threshold), and resize.
2. **Reconstruct:** produce a point cloud, camera poses and per-image depth.
3. **Structure:**
   - **Floor and ceiling:** RANSAC fits the floor plane (the "up" direction comes from the camera poses) and the ceiling plane.
   - **Walls:** vertical wall planes are projected to 2D lines, ordered, and intersected into a polygon.
   - **Right-angle snap:** corners within 5° of square snap to 90°. It can be turned off.
   - **Ceiling height:** the floor-to-ceiling distance.
   - **Slopes:** angled planes next to the ceiling become `CeilingSlope`.
   - **Beams:** ceiling-adjacent protrusions become `Beam`, always marked low-confidence.
4. **Openings:**
   - **Detect:** Grounding DINO with the prompts "door" and "window", plus SAM 3 masks, run on each frame.
   - **Place:** each mask is lifted to 3D with the depth and assigned to the nearest wall plane.
   - **Merge:** detections are merged across frames into `offset`, `width`, `sill_height` and `height`. Door hinge and swing direction default to unknown, and the user sets them.
5. **Result:** a draft `Room`, a confidence value for each element, a downsampled point cloud for the overlay, and the camera poses.

### 4A.4 Scale and verify (required)

- **Review screen:** the draft opens in the drawer over a top-down view of the point cloud, with the source photos next to it.
- **Scale:** the user **must** tape-measure at least one wall, and the whole room is scaled from it.
- **Cross-check:** measuring a second wall or a diagonal is recommended.
  - **Reconciliation:** with two or more measurements, the scale is solved by least squares.
  - **Disagreements:** each mismatch is shown, e.g. "photos and tape differ by 4 cm on wall B".
  - **Why this matters:** no published one-wall-scaled accuracy figures exist. The estimate is 2–5% error per wall before correction.
- **Ceiling height:** measured, or the estimate is accepted with a flag.
- **Unverified flags:**
  - Every detected element stays `unverified` until the user confirms or edits it.
  - The room shows a status (draft or verified).
  - The AI fill runs on rooms with unverified elements but shows a warning.

## 5. Catalog and source adapters

### 5.1 Product record

| Field | Contents |
|---|---|
| Identity | `source`, `source_id` (article number), `name`, `url` |
| Price | `price`, `currency`, `price_fetched_at`, plus price history |
| Size | assembled `w × d × h` in mm, plus optional extras (seat height, mattress size, ...) |
| Category | from a fixed list: bed, sofa, armchair, desk, chair, storage, dresser, wardrobe, nightstand, table, coffee_table, shelf, rug, mirror, plant, floor_lamp, table_lamp, desk_lamp, ceiling_light, wall_light, ... |
| Look | color tags, material tags, measured `colors` (§7.2), cached `images` |
| Lamps only | `lumens`, `color_temp_k`, bulb type. Per-category defaults apply when the page doesn't list them |
| Model | `model_ref`, if a 3D model is available |

### 5.2 Choosing the 3D model

The listed size is always the truth. The app takes the first available option:
1. The source's own GLB model
2. A GLB the user imported
3. A free stand-in model for the category (CC0 or CC-BY, e.g. Poly Haven, with attribution stored)
4. A box with the product photo

The chosen model is scaled to the listed size. If its own size differs from the listing by more than 2%, the app flags it.

### 5.3 Adapter interface (the isolation boundary)

```python
class SourceAdapter(Protocol):
    id: str
    def search(self, query: str, filters: SearchFilters) -> list[ProductSummary]: ...
    def fetch(self, url_or_id: str) -> Product: ...
    def fetch_model(self, product: Product) -> bytes | None: ...
```

- **At launch:** two adapters, `ikea` and `manual`.
- **Isolation rule:** core code must not import anything from `catalog/adapters/ikea/`.
- **Adding sources later:** Wayfair or a licensed source can be added as another adapter.

### 5.4 IKEA adapter

- **On demand only:** it runs on a pasted link or an AI search. No bulk crawling.
- **Polite traffic:** a pause between requests, and responses are cached for 7 days unless the user clicks refresh.
- **Country setting:** the IKEA country site is chosen in settings. Prices and currency follow it.
- **Graceful failure:** on a parse failure it opens the manual-entry form pre-filled with whatever was found.
- **Endpoints:** the exact pages and endpoints are chosen during implementation by inspecting the live site.
- **Tests:** they use saved page fixtures. A separate `live-check` script reports when the site's structure changes.

## 6. AI fill pipeline

### 6.1 Inputs

- **Room:** from §4.
- **Inspiration photos:** 1–10.
- **Budget:** an amount, plus a mode chosen per run (hard cap, or target ±10%).
- **Owned furniture:** from the catalog or a quick custom box with dimensions and color. Each item is either `locked` or `movable`.
- **Purpose:** a room type plus free text (e.g. "bedroom + home office, lots of storage").

### 6.2 Steps

Every AI output is JSON that must match a Pydantic schema. If it doesn't, the AI is told the validation error and tries once more. If that also fails, the user sees a clear error. Progress streams to the UI. When "review each step" is on, the pipeline pauses after steps 1, 2 and 3.

1. **Style brief (vision).** The palette is measured in code (§7.1), and the vision model labels it and adds style tags, materials, density and lighting mood. The model assigns 60-30-10 roles to the colors and may suggest a wall paint color. The user can edit the brief.
2. **Shopping list (text).** The input is the purpose, a summary of the room, the owned items, the budget and the brief. For each item, the output gives:
   - **Category.**
   - **Size limits** worked out from the room (e.g. the height under a slope).
   - **Color role** (dominant, secondary or accent).
   - **Budget share.**
   - **Light slots:** reserved for the lighting step.
3. **Shopping (adapter + vision + code).**
   - **Search:** each item is searched through the adapter.
   - **Score:** candidates are scored on style fit (vision model on the product photo), color fit (ΔE to the item's role color, §7.3), size fit and price.
   - **Budget pass:** a plain-code pass enforces the budget mode by swapping cheaper candidates in or out.
4. **Layout rules (text).** The AI writes rules from a fixed vocabulary. It never writes coordinates. Examples: `against_wall`, `facing`, `near`, `centered_on`, `clearance`, `not_blocking`, `focal_point`, `group` (conversation area), `on_rug`, `on_surface`, plus a priority for each rule.
5. **Solver (deterministic).**
   - **Hard rules, never broken:**
     - Items stay inside the polygon and don't overlap.
     - Door swing zones stay clear.
     - The height field is respected.
     - Locked items stay put.
     - A walkway of at least 75 cm (configurable) connects the door to the access side of every item.
   - **Soft goals, scored by weight:** the AI's rules plus the designer rules (§8).
   - **Method:**
     1. Wall-snapped and grid candidate positions.
     2. Greedy placement, largest and highest-priority items first.
     3. Simulated annealing on the soft score, with a fixed seed so results repeat.
   - **Rotation:** limited to wall-aligned directions.
   - **Report:** the solver lists the soft rules it couldn't meet and why.
6. **Critique (vision).**
   - **Input:** the browser renders a top-down view and two room views.
   - **Review:** the model scores the result against a designer checklist (§8.3) and the inspiration photos.
   - **Output:** rule changes, after which the solver runs again.
   - **Limits:** at most 2 rounds. It can be turned off.

After the solver, the lighting planner (§9) places fixtures. The result can then be edited by hand: each item has "why this?", swap and regenerate.

### 6.3 The design board

The design board is the result view, laid out like a designer's presentation:
- **Palette:** swatches showing their 60-30-10 roles and any suggested paint color.
- **Mood:** the style summary.
- **Items:** each with its photo, price, color role and a one-line rationale.
- **Lighting plan.**
- **Totals:** the total cost against the budget.
- **Unmet goals:** the soft goals the solver couldn't meet.

## 7. Color matching

### 7.1 Palette from inspiration photos

- **Clustering:** pixels are converted to CIELAB and clustered with k-means (k = 6–8 per photo). Results are merged across photos, with near-duplicates (ΔE < 5) combined.
- **Output:** a palette with the share of each color, in code. It does not rely on the model's description.
- **Classification:** each color is labeled neutral (low chroma) or chromatic, and wood tones are labeled light, mid or dark.
- **Role assignment:** the vision model assigns 60-30-10 roles to the palette colors.
  - **Dominant, 60%:** walls, floor, large pieces.
  - **Secondary, 30%:** upholstery, textiles, medium pieces.
  - **Accent, 10%:** small decor, cushions, lamps.

### 7.2 Product color

- **Image:** the product photo has its near-white background removed (IKEA photos are mostly on white).
- **Clustering:** k-means with k = 3 in Lab.
- **Result:** the dominant color plus secondary colors, cached on the product.

### 7.3 Matching and harmony

- **Fit score:** CIEDE2000 ΔE from a product's dominant color to its assigned role color. Default bands: ΔE < 10 is a strong match, < 20 acceptable.
- **Neutrals:** they fit any role loosely, with a reduced penalty.
- **Accent harmony:** accents may also score as complementary or analogous to the dominant hue, if the style brief allows it.
- **Room-level checks:**
  - **Proportions:** the overall color proportions of the furnished room should roughly match 60-30-10 (estimated from product colors weighted by visible surface area).
  - **Wood tones:** at most 2 wood-tone families unless the style is "eclectic".
  - **Room surfaces:** existing wall and floor colors and owned furniture count toward the palette.

## 8. Designer rules

These are configurable defaults based on common interior-design guidelines. Each rule is either checked by code, which feeds the solver's soft score and the design board, or given to the AI as guidance in prompts and the critique checklist. The numbers are tunable and live in one config file.

### 8.1 Checked by code (soft goals unless marked)

- **Walkways:** main path ≥ 90 cm preferred; 75 cm is the hard minimum (§6.2).
- **Bed access:** ≥ 60 cm beside the bed on each accessible side, 75 cm preferred.
- **Living area:** sofa to coffee table 40–50 cm; coffee table length about ⅔ of the sofa's.
- **Desk:** a 90 cm zone behind the desk to pull out the chair.
- **Storage fronts:** dresser and wardrobe fronts ≥ 75 cm clear for doors and drawers.
- **Nightstands:** top within ±10 cm of the mattress top.
- **Rugs:**
  - **Bedroom:** the rug extends ≥ 45 cm beyond the bed's sides.
  - **Living area:** at least the front legs of the seating sit on the rug.
- **Floor coverage:** the furniture footprint is about 30–50% of the floor area. This is a rough rule of thumb, not a hard limit.
- **Visual balance:** visual weight, approximated as footprint × height × color darkness, is roughly balanced across the room's halves.
- **Focal point:** one focal point is identified (bed wall, a window with a view, or the sofa/TV wall) and the main grouping faces it.

### 8.2 Guidance for the AI (in prompts)

- **Scale:** furniture scale suits the room size.
- **Conversation areas:** seating is grouped for conversation.
- **Materials:** a mix of materials and textures that follows the brief.
- **Odd groupings:** decor comes in odd-numbered groups.
- **Lamp color temperature:**
  - **Bedroom and living spaces:** 2700–3000 K.
  - **Desk and task lighting:** 3500–4000 K.
- **Restraint:** avoid filling every wall.

### 8.3 Critique checklist (scored 1–5)

Color harmony, balance, focal point, scale and proportion, flow, lighting layers, and fidelity to the inspiration style. The critique step returns these scores plus rule changes.

## 9. Lighting

**Planner, using rules**
- **Ambient:**
  - **Lumen target:** the total target is roughly floor area × a target light level for the room type ÷ an efficiency factor. This sets how many ceiling fixtures are needed and how bright each one is.
  - **Placement:** centered in the room or its zones, away from beams.
  - **Under slopes:** wall lights instead.
- **Task:** desk → desk lamp; each nightstand → table lamp; sofa or armchair → reading floor lamp.
- **Accent:** decided by the brief's mood (dark corners, wall lights).
- **Buying:** fixtures are bought through the same search and budget steps, using the reserved light slots.

**Preview (three.js)**
- **Fixtures:** each one is a light with the color of its color temperature and an intensity based on its lumens.
- **Time of day:** a slider for day (sun and sky through the real window openings), evening and night.
- **Controls:** each fixture can be turned on or off and dimmed.
- **Shadows:** only on the main lights, for performance.
- **Not exact:** this shows mood, not exact light levels.
- **Later:** a high-quality path-traced "photo mode".

## 10. AI providers and settings

**Profiles**
- **Fields:** `{name, type, base_url, api_key_ref}`.
- **Types:** `ollama`, `openai`, `anthropic`, `google`, `openrouter`, `openai_compatible`.
- **Test connection:** lists the available models.
- **Keys:** stored in the OS password store via `keyring`, never in plain files.

**Routing**
- **Jobs:** five, each with a primary model and fallbacks:
  - `style_vision`
  - `shopping_text`
  - `ranking_vision`
  - `rules_text`
  - `critique_vision`
- **Fallbacks:** if a host is unreachable (e.g. the PC is off), the next model on the list is used.
- **Presets:** "All local (PC)", "Local (Mac, small)", "Best quality (API)" and "Mixed".
- **Vision check:** before a run, the app checks that every vision job has a model that can read images.

**Implementation**
- **One internal call:** `complete(messages, images, json_schema) -> dict`.
- **Adapters:**
  - **OpenAI-compatible:** OpenAI, OpenRouter, Ollama `/v1`, LM Studio, and Google's compatible endpoint.
  - **Anthropic.**
  - **Ollama native:** for its structured output.
- **No big all-in-one library.** Each provider's structured-output support is checked against its current docs during implementation.

**Usage log:** tokens used and estimated cost per run.

**README section:** how to make Ollama on the PC reachable over the home network.

## 11. Storage

**Data folder**, location set in settings:
- **`catalog.db` (SQLite):** products, price history, AI run logs, settings (no API keys).
- **`projects/<name>.json`:** room, placements, style brief, run history. It has a `schema_version` and migration functions.
- **Asset folders:** `models/`, `images/`, `inspiration/`.

**Editing:** autosave after every change, plus undo/redo in the frontend.

**Exports:**
- **Shopping list (CSV):** item, article number, quantity, price, link and total.
- **Images:** screenshots (PNG).
- **3D file:** the whole room as GLB.
- **Project file:** export and import, to move between Mac and PC.

## 12. Testing

- **Geometry:** validity checks, closure-gap handling, height field and keep-out zones (pytest).
- **Solver:** randomized tests (Hypothesis) over hundreds of random rooms and item sets, asserting that no hard rule is ever broken.
- **Photo capture:**
  - **Structure fitting:** tested on synthetic point clouds generated from known floor plans, with noise and gaps. It must recover the corners and lengths within tolerance.
  - **Scale reconciliation:** unit tests.
  - **Real-room benchmark:** 2–3 of the user's own rooms with tape-measured true dimensions, scoring wall-length error after scaling and the door/window detection rate.
  - **Worker API:** tested with a stub reconstruction model.
- **Color:** known-value tests for the Lab conversion and ΔE; palette extraction on fixture images.
- **Designer rules:** a pass and a fail example for each rule.
- **IKEA adapter:** saved page fixtures; a separate `live-check` script.
- **AI providers:** recorded responses; schema-repair tests.
- **AI quality benchmark:** 5–10 fixed rooms with inputs, scored on:
  - **Hard-rule violations:** must be 0.
  - **Unmet soft goals.**
  - **Budget accuracy.**
  - **Color-fit score.**
  - **Critique checklist scores.**
  - **Invalid-output rate per model.**

  This is how local models and APIs get compared.
- **Frontend:** Vitest for state and geometry; a Playwright end-to-end test of draw room → add door → place item → save → reopen.

## 13. Build phases

1. **Phase 0, skeleton:** repository layout, one-command development start, and the provider settings page with test connection.
2. **Phase 1, room:** drawer (rectangle and any shape), exact lengths and the closure gap, doors, windows, slopes and beams, surfaces, and the live 3D view.
3. **Phase 2, photo capture:**
   - **Worker:** the capture worker on the PC (setup, job API, MapAnything, structure fitting, openings).
   - **Backend and UI:** drag-and-drop upload and the capture guide, draft import, and the scale-and-verify screen.
4. **Phase 3, catalog:** product store, IKEA adapter (paste a link and search), manual entry, model resolution, product color extraction, and basic manual drag-and-rotate placement.
5. **Phase 4, AI fill:** pipeline steps 1–6, color matching, designer rules, lighting planner and preview, and the design board.
6. **Phase 5, polish:** snapping, undo/redo, exports, swap and regenerate, and the benchmark harnesses.

Each phase gets its own implementation plan.

## 14. Risks and open items

- **IKEA importer breakage:** IKEA can change its site at any time. Mitigations: the `live-check` script and the manual-entry fallback. The importer must be replaced before any product launch.
- **Local model quality:** structured output and visual judgment may be weak on local models. Mitigations: schema repair, the code-measured palette and solver, and the benchmark to pick models.
- **Photo-based measurement:** accuracy at the few-centimeter level is unproven. Plain white walls and clutter break plane fitting. Mitigations: the required measurement step, the cross-check against a second measurement, and unverified flags. Beams in particular are best-effort.
- **Capture worker setup:** 5090/Windows install traps (xformers silently downgrading torch, no flash-attn wheels). Mitigation: pin torch cu128+, use SDPA only, and document the exact install in the README. If a chosen model needs Linux-only dependencies, it is moved to WSL2.
- **Accidental non-commercial dependency:** many top reconstruction and layout models have non-commercial weights. Mitigation: the default stays commercial-OK and the model picker shows license labels.
- **Python 3.14 wheels:** compatibility for the main backend's geometry and color dependencies needs checking at setup.
- **Unverified:** whether Wayfair's 3D API is still active (a future adapter).

## 15. Out of scope (v1)

Multiple rooms or whole apartments, curved walls, iPhone LiDAR (RoomPlan) import, cloud accounts and sync, exact lux calculations, photoreal rendering, and catalogs other than IKEA and manual entry.
