# Graph Report - jess-gift  (2026-12-24)

## Corpus Check
- 27 files · ~27,122 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .icns 1, .ico 1)

## Summary
- 500 nodes · 1069 edges · 24 communities (19 shown, 5 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 98 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `70dbca99`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Bracelet Builder
- core.js
- Release CI Workflow
- render.js
- UI Controller & Canvas Events
- Auto-Update & Releases
- Design Storage & Persistence
- Palette & Color Dialog
- Tauri Config
- App shell (#app)
- flush
- App Menu & Shortcuts
- openDesign
- Board & Type Switching
- Test CI Workflow
- board.js
- home
- Drawing Strokes & Undo
- Tauri Capabilities
- Rust Print Command
- Beadboard
- App Icon

## God Nodes (most connected - your core abstractions)
1. `geom()` - 24 edges
2. `initBracelet()` - 23 edges
3. `initPalette()` - 19 edges
4. `home()` - 18 edges
5. `draw()` - 14 edges
6. `openDesign()` - 14 edges
7. `mediumRows()` - 14 edges
8. `setType()` - 14 edges
9. `drawCells()` - 13 edges
10. `syncUI()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Design file designs/<id>.json` --conceptually_related_to--> `validateDesign()`  [INFERRED]
  README.md → src/core.js
- `Updater signing key (~/.tauri/beadboard.key)` --references--> `TAURI_SIGNING_PRIVATE_KEY`  [INFERRED]
  README.md → .github/workflows/release.yml
- `Recommended string length (wrist + fit + pi x mean bead diameter)` --conceptually_related_to--> `recommended()`  [INFERRED]
  README.md → src/bracelet.js
- `Recommended string length (wrist + fit + pi x mean bead diameter)` --implements--> `stringLength()`  [INFERRED]
  README.md → src/core.js
- `Browser fallback mode (localStorage, downloads, in-window menu bar)` --references--> `fallbackMenu()`  [INFERRED]
  README.md → src/menu.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Design data persistence (app-data folder, design files, backup, revert, export)** — readme_data_location, readme_bundle_identifier, readme_design_file_format, readme_backup_file, readme_revert_to_saved, readme_export_design_file [EXTRACTED 1.00]
- **Release pipeline (release script, Actions build, signing key, published download)** — readme_release_process, readme_github_actions, readme_signing_key, readme_local_build, readme_download, readme_auto_update [EXTRACTED 1.00]
- **Bracelet editor UI and data** — src_index_bracelet_section, src_index_bracelet_tray, src_index_bead_dialog, src_index_wrist_dialog, src_index_fit_dialog, src_index_bracelet_result, readme_bracelet_palette_file [INFERRED 0.85]
- **Photo-to-template flow (upload, place, convert, underlay)** — src_index_upload_button, src_index_file_inputs, src_index_place_bar, src_index_setup_panel, src_index_photo_toggle, src_photo [INFERRED 0.85]
- **Auto-update flow (check, banner, background download, restart)** — readme_auto_update, readme_signing_key, src_index_update_banner, src_index_update_pill, src_index_notes_dialog, src_updater [INFERRED 0.85]
- **In-app update flow (banner, background download, restart, release notes)** — src_index_update_banner, src_index_update_pill, src_index_notes_dialog, readme_auto_update, readme_whats_new, readme_check_for_updates_menu [INFERRED 0.85]

## Communities (24 total, 5 thin omitted)

### Community 0 - "Bracelet Builder"
Cohesion: 0.07
Nodes (53): Bracelet bead tray, Beadboard, palettes/bracelet.json (tray, wrist sizes, fit allowances), Bracelets feature, Fit allowances (snug / regular / loose), swatches(), closeDialogs(), DP (+45 more)

### Community 1 - "core.js"
Cohesion: 0.09
Nodes (33): baseSamples(), beadsToFit(), boardCenter(), clamp(), clearColor(), dims(), each(), emptyCells() (+25 more)

### Community 2 - "Release CI Workflow"
Cohesion: 0.05
Nodes (44): needs, runs-on, steps, strategy, outputs, runs-on, steps, GH_TOKEN (+36 more)

### Community 3 - "render.js"
Cohesion: 0.13
Nodes (37): clampView(), paint(), label(), labels(), luminance(), maxHeight(), stackable(), top() (+29 more)

### Community 4 - "UI Controller & Canvas Events"
Cohesion: 0.07
Nodes (28): actions, applyTheme(), ctx, cv, draw3D(), handTools, isoCtx, isoCv (+20 more)

### Community 5 - "Auto-Update & Releases"
Cohesion: 0.05
Nodes (39): TAURI_SIGNING_PRIVATE_KEY, devDependencies, @tauri-apps/cli@^2, name, private, scripts, build, dev (+31 more)

### Community 6 - "Design Storage & Persistence"
Cohesion: 0.12
Nodes (20): Backup file designs/<id>.bak, Where data lives (app-data folder), Design file designs/<id>.json, File > Export Design File, File > Revert to Saved, ensureDirs(), getDesign(), KINDS (+12 more)

### Community 7 - "Palette & Color Dialog"
Cohesion: 0.17
Nodes (25): averageBox(), counts(), parseColor(), removeColor(), rgbToHex(), Add/Edit color dialog (#color-dlg), Highlight chip (#hl-chip), Palette panel (#palette, #swatches) (+17 more)

### Community 8 - "Tauri Config"
Cohesion: 0.09
Nodes (22): app, security, windows, withGlobalTauri, build, frontendDist, bundle, active (+14 more)

### Community 9 - "App shell (#app)"
Cohesion: 0.14
Nodes (18): app.js (main script), App shell (#app), Editor canvas (#editor), Hidden file inputs (#photo-file, #import-file), Edit by hand tools (#hand-tools: pencil/stack/erase/fill/picker), Home button (#btn-home), Home screen (#home), Ironed preview toggle (#btn-ironed) (+10 more)

### Community 10 - "flush"
Cohesion: 0.29
Nodes (8): choose(), closeDialogs(), flush(), rename(), save(), status(), timeNow(), updater

### Community 11 - "App Menu & Shortcuts"
Cohesion: 0.15
Nodes (17): Menu bar (#menubar), about(), actions, appMenu(), buildMenu(), fallbackMenu(), fullSpec(), handles (+9 more)

### Community 12 - "openDesign"
Cohesion: 0.19
Nodes (14): bracelet, canRotate(), endPlacing(), fit(), highlight(), loadPhoto(), openDesign(), restore() (+6 more)

### Community 13 - "Board & Type Switching"
Cohesion: 0.18
Nodes (15): applyBoard(), baseLayer(), baseOf(), check(), copyCells(), grid(), hiddenLoss(), needGrid() (+7 more)

### Community 14 - "Test CI Workflow"
Cohesion: 0.14
Nodes (13): jobs, test, name, on, pull_request, push, branches, run (+5 more)

### Community 15 - "board.js"
Cohesion: 0.18
Nodes (9): initSetup(), render(), SAMPLE, BRACELET, MEDIA, mediumLabel(), PARTS, typeKey() (+1 more)

### Community 16 - "home"
Cohesion: 0.25
Nodes (14): create(), el(), fail(), home(), keepImage(), keyable(), mediumPalette(), mediumRows() (+6 more)

### Community 17 - "Drawing Strokes & Undo"
Cohesion: 0.19
Nodes (17): applyAt(), cancelStroke(), changed(), draw(), dropUndo(), endStroke(), instant(), lift() (+9 more)

### Community 19 - "Tauri Capabilities"
Cohesion: 0.33
Nodes (5): description, identifier, permissions, $schema, windows

## Knowledge Gaps
- **9 isolated node(s):** `beadboard`, `Bracelet strand canvas (#br-line)`, `Bracelet 3D loop canvas (#br-loop)`, `Three-way choice dialog (#choice-dlg: Cancel / Change a copy / Change it)`, `Pan tool & Fit button (data-tool=hand, #btn-fit)` (+4 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 147 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Automatic update checking` connect `Auto-Update & Releases` to `Bracelet Builder`?**
  _High betweenness centrality (0.216) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `initBracelet()` (e.g. with `fitSettings()` and `homeRows()`) actually correct?**
  _`initBracelet()` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `beadboard`, `Bracelet strand canvas (#br-line)`, `Bracelet 3D loop canvas (#br-loop)` to the rest of the system?**
  _9 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Bracelet Builder` be split into smaller, more focused modules?**
  _Cohesion score 0.07199032062915911 - nodes in this community are weakly interconnected._
- **Why does `initUpdater()` connect `Auto-Update & Releases` to `UI Controller & Canvas Events`?**
  _High betweenness centrality (0.214) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `initPalette()` (e.g. with `open()` and `render()`) actually correct?**
  _`initPalette()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `core.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09041835357624832 - nodes in this community are weakly interconnected._