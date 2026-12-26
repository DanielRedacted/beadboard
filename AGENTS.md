# AGENTS.md

Guide for coding agents working on Beadboard. Read this first, then `graphify-out/GRAPH_REPORT.md`.

## What this is

A Tauri v2 desktop app (macOS, Windows, and Linux x64 as a .deb for ChromeOS) for designing Perler, water-fuse bead and LEGO 1×1 mosaics, plus strung bead bracelets. The frontend is plain JavaScript ES modules in `src/` with no bundler and no framework. Rust (`src-tauri/`) only registers plugins and a print command. The user is non-technical, so UX and data safety matter more than cleverness.

## Use the code graph before reading files

`graphify-out/graph.json` is a knowledge graph of this repo. It holds about 500 nodes: functions, modules, config and README concepts, with call and import edges and named communities. Querying it is much cheaper than opening files to find your way around.

1. **Orient:** skim `graphify-out/GRAPH_REPORT.md` for communities, hub nodes and surprising links.
2. **Ask:** use the CLI, and keep `--budget` small; raise it only if the output says it truncated.

```
graphify query "how is a photo turned into palette colors" --budget 800
graphify explain "drawCells()"          # a node and its neighbours
graphify path "startStroke()" "saveDesign()"   # how A reaches B
graphify affected "geom()" --depth 2    # what breaks if you change this
graphify god-nodes --top 10             # hubs: change these with care
```

Exit codes: 0 means an answer, 3 means the name is ambiguous (candidates are listed), and 4 means no match. On 4, retry with words that appear in node labels; the matcher does substring matching with no synonyms.

3. **Then read** only the files and line ranges the graph points at (`src=… loc=L…`).

**Skip the graph** for a single exact lookup such as "where is X defined". There, `grep` is as fast. The graph pays off for "how does X flow to Y", "what depends on X" and first-time orientation.

### Community map

| Community | Main files |
|---|---|
| UI Controller & Canvas Events | `src/app.js`: state, actions, pointer/touch input; `src/touch.js`: touchscreen adapter for Linux/ChromeOS |
| Home Screen | `src/app.js`: `home()`, `mediumRows()`, My designs / My images / templates |
| Board & Type Switching | `src/app.js`: `setType()`, `setBoard()`, `applyBoard()`, design stash |
| Design Open & Sync | `src/app.js`: `openDesign()`, `normalize()`, `syncUI()`, autosave |
| Drawing Strokes & Undo | `src/app.js`: strokes, fill/pick, undo snapshots |
| Theme & 3D View | `src/app.js`: theme, drawing, LEGO 3D minimap |
| App Shell & Editor Layout | `src/index.html`: header, tool rail, settings bar, stage, dialogs |
| Board Settings & Presets | `src/board.js` (settings bar, template cards), `src/presets.js` |
| Palette & Color Dialog | `src/palette.js`: swatches, add/edit color dialog |
| Core Logic Tests | `src/core.js` + `core.test.js`: pure grid, stack, color and validation logic |
| Design Export & Rendering | `src/render.js`, `src/iso.js`, `src/export.js`, `src/print.js` |
| Design Storage & Persistence | `src/store.js`: app-data files (designs, palettes, images), backups, file pickers |
| Bracelet Builder | `src/bracelet.js`: strand + 3D loop drawing, side panel, bead/wrist/fit dialogs; math in `src/core.js` |
| App Menu & Shortcuts | `src/menu.js`: one spec drives native menus, fallback menu and shortcuts |
| Auto-Update & Releases | `src/updater.js`, `scripts/release.mjs`, README release notes |
| Release CI Workflow / Test CI Workflow | `.github/workflows/release.yml`, `.github/workflows/ci.yml` |
| Tauri Config / Tauri Capabilities | `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json` |

`geom()`, `initBracelet()`, `initPalette()`, `home()` and `setType()` are the most-connected nodes. Run `graphify affected` on them before changing their signatures.

## Keep the graph current

The graph is committed so every machine and every agent shares it. Stale graphs mislead, so update it in the same commit as your change.

- **After code changes (`.js`, `.mjs`, `.rs`, `.json`, `.toml`, `.yml`):** run `graphify update .` and commit `graphify-out/` with your change. It re-parses only changed files, needs no LLM and keeps community names.
- **After deleting or moving code**, the update may refuse to shrink the graph. If the shrink is intended, run `graphify update . --force`.
- **After doc changes (`README.md`, `src/index.html`):** those need semantic extraction, which costs LLM tokens. Run the graphify skill's `--update` flow in an agent that has it, or `graphify extract . --backend gemini` with `GEMINI_API_KEY` set. Doc results are cached by content hash in `graphify-out/cache/semantic/`, which is committed, so unchanged docs are never re-extracted on any machine.
- **New communities named "Community N"** after a big change: run `graphify label . --missing-only` to name only the new ones.
- `.graphifyignore` excludes this file from the graph; describing the graph inside the graph adds cost and no value.
- Commit only what `.gitignore` lets through in `graphify-out/`. Interpreter paths, stat caches, backups and `graph.html` stay local. Regenerate the HTML with `graphify export html` when you want the visual.

## Commands

```
npm install
npm run dev        # run the app (Tauri dev)
npm test           # node --test: logic tests for src/core.js. Keep them passing; add a case for new core logic.
npm run release -- X.Y.Z "notes"   # the ONLY way to bump versions and ship
```

A local `npm run build` needs the updater signing key in the environment; see README.

## Rules

- **Commits:** plain, human-style messages. **No AI attribution of any kind** (no `Co-Authored-By` trailers, no "Generated with" lines) in commits, tags, release notes or PRs. This is the maintainer's standing instruction.
- **Never commit secrets:** the updater key lives in `~/.tauri/` and in Actions secrets. Only the *public* key belongs in `tauri.conf.json`.
- **Never touch real user data.** The live app data is in `~/Library/Application Support/com.beadboard.desktop/`. For in-app tests run `npm run tauri dev -- --config '{"identifier":"com.beadboard.selftest"}'`, which uses a separate folder; delete it afterwards.
- **Don't change the bundle identifier** (`com.beadboard.desktop`). It is the data folder's name, and existing installs would appear empty.
- **Versions** live in `tauri.conf.json`, `package.json`, `package-lock.json`, `Cargo.toml` and `Cargo.lock`. Only `scripts/release.mjs` changes them. A release must be newer than the installed version or the updater ignores it.
- **Design files are user data:** `src/core.js` → `validateDesign()` guards every load. When you change the data model, keep old files loading by adding a default in `normalize()` in `src/app.js`, not a breaking change.

## Product decisions already made (don't relitigate)

- All actions live in native menus (`src/menu.js` spec). The window title is the design name and the only place it shows; rename with File > Rename… or a design card's menu. The app name appears only in the OS app menu.
- Windows has no app menu, so there the title bar reads "Beadboard" on the home screen and native dialogs carry the name (`APP` in `src/store.js`). Shortcut keys on Windows are handled in `src/app.js` as well as by the native menu, because the webview can swallow menu accelerators; `run()` in `src/menu.js` drops the second delivery of one press. Tooltips in `src/index.html` are written with Mac key names and rewritten to Ctrl at startup.
- Linux builds exist for ChromeOS (Jess's Chromebook). There, ChromeOS files appear inside Linux under `/mnt/chromeos/MyFiles` only after "Share with Linux", so file dialogs start there (`START` in `src/store.js`). Opening a file goes first through ChromeOS's own Files picker: `cros_pick_file` in `src-tauri/src/lib.rs` runs `garcon --client --selectfile`, ChromeOS shares the chosen file with Linux and returns its path; if that fails, the GTK picker opens. Install is from the Terminal (`sudo apt install ./Beadboard*.deb`); ChromeOS no longer installs .deb files from Files, and Debian 11 containers are too old (no WebKitGTK 4.1). WebKitGTK before 2.52 (Debian 12 ships 2.50) sends no pointer events for touchscreen fingers: it scrolls on a drag, zooms the whole window on a pinch and turns a tap into a mouse click. Every canvas with its own gestures therefore calls `ownTouch()` (`src/touch.js`), which blocks the engine's gestures and replays fingers as pointer events when the engine doesn't send them; `src/app.js` also blocks two-finger touches window-wide so only the board zooms. A new gesture canvas needs `ownTouch()` too. Test touch changes in both modes (hide trusted touch pointer events to imitate 2.50).
- In interface text, the picture a design is made from is always an "image" (Upload image, My images, Reposition image). "Photo" is used only for a photo of her beads in the color dialog, and for iPhone HEIC photos.
- The window may open smaller than its configured size: `preventOverflow` in `tauri.conf.json` keeps it inside the screen, which matters on Windows laptops at 150% scaling (about 1280 × 620 usable). Dialog buttons are sticky so they stay in view when a dialog has to scroll at that height.
- Icons are inline SVGs in one style (24 viewBox, 1.8 stroke), never text glyphs or emoji. Section labels are sentence case. A piece whose color is close to the window background gets an outline (`drawCells()`), so white beads show on the light theme and in printed templates.
- The app opens on a full-window home screen (`home()` in `src/app.js`), shown whenever no design is open: Custom and Upload image buttons, then My designs, then My images (every uploaded image, kept once in `images/<id>.json`; clicking one starts a design), then one row of board templates per medium with that medium's palette under it. There is no New, Open or board-size dialog. The header's Home button autosaves and returns there. A new design isn't written to disk until its first change.
- Type, board size, shape, rows and image position are settings in the editor (`#setup`, `initSetup()` in `src/board.js`) and can change at any time. The bar starts open for Custom and image starts (last-used type, its first board; images preview ironed/fused) and closed otherwise. Edit > Board Settings… opens it.
- A design has one shared name, board, image and look, and separate pieces + palette per type (Perler, water-fuse, LEGO plates, LEGO tiles; `typeKey()` in `src/presets.js`). Types not showing wait in `design.stash`. Switching rebuilds only the bottom layer: from the image if nothing was hand-edited since conversion (`photo.rev === design.rev`), otherwise by closest color, and on a return only for cells changed since that type was left (`design.entry`). LEGO plates stacked above come back from the stash. Switching type clears undo; switching back is the undo.
- A board change applies to every type's pieces. If it would delete stacked plates saved for a type that isn't showing, a three-way prompt offers Change it / Change a copy / Cancel. A design that is still just its image's conversion is converted again at the new size (placement opens).
- Turning an uploaded image into a template is the main job. Upload image is the primary button; Pan is the default tool; the hand-edit tools sit in a closed "Edit by hand" group. There are no zoom buttons (pinch, ⌘-scroll or the View menu zoom; Fit stays).
- Secondary actions on home cards and home palette swatches live in a context menu (right-click, long-press, or the card's ⋯ button), not in visible buttons.
- Cells are stacks of palette indices: `[]` means empty and `null` means outside the board. Only LEGO **plates** stack, up to 8. Tiles and beads are one unit per cell. LEGO parts are plates and tiles only; old round-tile designs load as tiles (`normalize()`).
- LEGO never uses running bond or hexagon boards. Hexagon boards always use offset rows.
- The top view edits only the visible top piece. Stacking uses the Stack tool or a shift-click.
- A new image on stackable LEGO slides a layer *under* every column; on every other type it replaces the pieces after a confirm. Repositioning the same image (Reposition image / File > Reposition Image) replaces only the bottom layer. The placement preview shows the converted pieces; the image shows around the board and through the slider.
- The photo underlay has no on/off button: one slider (0–100%, with a readout) sets how much of it shows, and it starts at 0 for every design. It is not saved.
- The LEGO 3D view is a corner minimap that appears only while a column is more than one plate tall. Clicking it enlarges it; it rotates but does not pan or zoom.
- Edit > Rotate 90° turns the board, its cells and the photo underlay together. Only straight-row rectangles can rotate; offset rows and hexagons can't.
- Ironed/fused cells fill their whole cell so neighbours touch: hexagons on offset rows, rounded squares on straight rows. Offset rows are offered for square boards too (not LEGO).
- Palette swatches are drawn as the medium's piece (`data-style` from `cellStyle()`), on home and in the editor.
- There is one saved palette per medium (`palettes/<medium>.json`), and every design embeds its own palette copy. Saved palettes are edited on the home screen; "Reset to default colors" there is the only thing that rewrites one from `src/presets.js`. The default LEGO palette is limited to common, cheap 1×1 plate/tile colors. The default Perler palette is the 30 colors of the Perler Multi-Mix jar (item 17500, 11,000 beads) that Jess owns; Clear is in it but skipped for photos. The default water-fuse palette is the 24 colors of the KACAGA water fuse kit (K-09, 3600 beads) plus the 6 crystal colors of the Beados Crystal Designer Studio (item 10756) that Jess owns; crystal beads are used for photos like any other color. Neither maker names its colors, so names and hexes come from product photos.
- The bracelet bead tray starts with the 24 colors of the XSEINO red/pink series 6mm glass bead kit that Jess owns (`BRACELET.beads` in `src/presets.js`), sampled from the product photo's row of loose beads; crackle beads are marbled, frosted and ombré beads are soft blends. An empty tray is refilled from that list when the app loads, as an empty medium palette is.
- Touch mode follows the last pointer type used. A two-finger tap undoes and a three-finger tap redoes. On touch, the fill and pick tools fire when the finger lifts.
- Bracelets are a second design kind: `{ kind: 'bracelet', wristMm, fit, beads: [{ mm, hex, hex2?, mix? }] }`. Grid designs have no `kind`. In `src/app.js`, `grid()` is the open design only if it's a mosaic; mosaic-only actions use `needGrid`. Strung beads carry their own color and size, so they never depend on the tray. Lengths are stored in mm; wrists show in in or cm (`localStorage.unit`).
- Bracelet math: recommended string = wrist + fit allowance + π × (Σd²/Σd). Only the snug/regular/loose allowances are user-editable (Edit > Bracelet Fit Settings…); the π bead term is fixed. The tray, wrist sizes and allowances share `palettes/bracelet.json`.
- Bracelet side panel stays terse: the string length (breakdown in its tooltip) and one Add/“Just right” line, then Wrist and Fit as `<details>` that start collapsed with their value in the summary, then the bead tray. Don't add instruction text or repeat what the strand already shows. Two-tone beads are only marbled (seeded veins, stable per string position) or soft blend.
- Bracelets have no Print or Export Template yet. Export Design File, copy, revert and undo work as for mosaics.
- Updates: one silent check when the app opens, plus the "Check for Updates…" menu item. The version number and the manual check live in the OS menu only, never in the window. Never add periodic checks. Clicking Update downloads in the background, and on macOS also installs; the user keeps working, and a header Restart button finishes it. On Windows, install runs at Restart because the installer must close the app.
- Autosave runs about 600 ms after edits. File > Save also writes `<id>.bak`, which Revert to Saved restores. Writes are atomic: temp file, then rename.
