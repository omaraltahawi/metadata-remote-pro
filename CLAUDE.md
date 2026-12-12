# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Metadata Remote (mdrm) is a web-based audio tag editor for headless servers. It has a Flask + Mutagen backend and a vanilla-JS frontend with no build step, and it ships as an Alpine Docker image. It edits files in place under `MUSIC_DIR` (default `/music`). This repo is a fork of `wow-signal-dev/metadata-remote`. Its own image is `ghcr.io/omaraltahawi/metadata-remote-pro` (built by CI from `main`), but many URLs, the MusicBrainz User-Agent and the help modal still point upstream. It is AGPL-3.0, and every source file starts with the license header, which new files should copy.

## Commands

There is no linter or JS build. Automated tests live in `tests/`: Python tests for path safety, write failures, WAV tags, root files, audio info, folder rules, surah matching and reciter-name suggestions (stdlib `unittest`, run with `python -m unittest discover tests`), and a JS test of the filters' Arabic matching (`node --test` from the repo root, no npm install needed). Python tests import `tests/support.py` first: it points `MUSIC_DIR` at a temp folder and has `make_wav()`, which builds test WAVs with the stdlib, so tests need no ffmpeg. Everything else is tested by hand (see the checklist in `CONTRIBUTING.md`).

```bash
# Local setup. CONTRIBUTING.md says `pip install flask`, which is not enough: you need mutagen and Pillow.
python3 -m venv venv && . venv/bin/activate && pip install -r requirements.txt

# Dev server on :8338 (debug=False; templates auto-reload; JS/CSS are served as-is, so just refresh)
MUSIC_DIR=/path/to/test/music python app.py

# Production-style server (what the container runs)
MUSIC_DIR=/path/to/test/music gunicorn --config gunicorn_config.py app:app

# Docker: build from source (edit the volume path in docker-compose.local.yml first)
docker compose -f docker-compose.local.yml up --build
```

To exercise the API without a browser, use Flask's test client. `MUSIC_DIR` must be set before `app` is imported, because `config.py` reads it at import time:

```bash
MUSIC_DIR=/tmp/music python -c "from app import app; c=app.test_client(); print(c.get('/tree/').get_json())"
```

To generate throwaway test files: `ffmpeg -f lavfi -i "sine=duration=1" -metadata title=T "01 - T.mp3"`. The same command works for all nine formats (`.flac`, `.ogg`, `.opus`, `.m4a`, `.m4b`, `.wma`, `.wv`, `.wav`). For WAV, ffmpeg writes RIFF INFO tags rather than ID3.

CI (`.github/workflows/docker-publish.yml`) only builds and pushes multi-arch images (amd64/arm64/armv7) to GHCR on pushes and PRs to `main`. It runs no tests. Changes to the Dockerfile must still build on Alpine for ARMv7: Pillow needs `zlib-dev` and `jpeg-dev` in the builder stage.

## Backend architecture

`app.py` contains every route. It's one large module with no blueprints, and most routes carry inline business logic (batch categorization, history recording, undo/redo dispatch). `core/` holds the helpers.

**Request path handling.** Each route joins the client's relative path onto `MUSIC_DIR`, then calls `core.file_utils.validate_path()`, which raises `ValueError` if the result falls outside `MUSIC_DIR`. Routes catch that and return 403. Every new route that takes a path must do the same, including when it derives a folder from a file path, and should get a case in `tests/test_paths.py`. The frontend always sends paths relative to `MUSIC_DIR`. The backend stores and reports absolute paths internally, including in history.

**Metadata layer.** `core/metadata/mutagen_handler.py` (the `mutagen_handler` singleton) is the real format abstraction. Everything else calls into it:
- `tag_mappings` maps the 9 semantic "standard" fields (`title, artist, album, albumartist, date, genre, composer, track, disc`) to each format's native key. Examples: ID3 `TIT2`, Vorbis `TITLE` (FLAC is lowercased), MP4 `©nam`, ASF `WM/AlbumTitle`, APEv2 `Title`.
- Format names don't match between layers. `mutagen_handler.detect_format()` returns `mp3|ogg|flac|mp4|asf|wav|wavpack`, with Opus reported as `ogg` and M4A/M4B as `mp4`. `file_utils.get_file_format()` returns a `base_format` taken from the file extension (`opus`, `m4b`, `wv`, `wma`…). `FORMAT_METADATA_CONFIG` in `config.py` is keyed by the extension-style names.
- `read_metadata()` returns all 9 standard fields, with empty ones as `''`. `read_existing_metadata()` returns only the fields that are present. `discover_all_metadata()` (alias `get_all_fields()`) returns every non-standard field, keyed by its native ID (`TXXX:MOOD`, `----:com.apple.iTunes:X`, `WM/Foo`, `TSSE`…). The UI calls these "extended" fields.
- Custom fields are written as TXXX (ID3), uppercase Vorbis comments, MP4 freeform `----:com.apple.iTunes:` atoms, `WM/`-prefixed ASF attributes, or raw APEv2 keys. `normalize_field_name()` maps user input such as "label" or "bpm" onto real ID3 frames (`id3_text_frames`) before it falls back to TXXX. Its reverse map, `frame_to_field`, is used when redoing field creation.
- Writing a field as `.m4b` also sets `stik=2` and `pgap` (audiobook flags). The UI relabels some fields for M4B, for example composer as "Narrator".
- `core/metadata/normalizer.py` and `core/album_art/ogg.py` are imported but never used, so the live mappings are the ones in `MutagenHandler`.

**Empty value convention: the space placeholder.** An empty value is written as a single space `' '`, because Mutagen drops empty tags on save. Reads convert `' '` back to `''` through `_normalize_display_value`, and the frontend does the same. Clearing a field leaves the tag in place. Deleting a field is a separate operation that actually removes the tag. Preserve this distinction.

**Writes.** `core/metadata/writer.apply_metadata_to_file()` is the standard write path. It auto-repairs corrupt album art before text writes, preserves OGG/Opus art across text writes, and calls `fix_file_ownership()`, which chowns to `PUID`/`PGID`. The container runs as root, and this chown is how the files end up owned by the user. `mutagen_handler.write_metadata()`, `write_custom_field()` and `delete_field()` log failures and return `False` instead of raising. `apply_metadata_to_file()` turns that `False` into an exception, and `process_folder_files()` counts a handler that returns `False` as failed, so batch results report failed files. Single-file saves add their history entries only after the write succeeds, and undo/redo only flip `is_undone` when at least one file changed. Keep both orders when you add write paths.

**WAV tags.** Mutagen reads only ID3 in WAV files, but Windows tools and ffmpeg write RIFF INFO chunks. `mutagen_handler._read_riff_info()` (built on Mutagen's private `RiffFile`) fills standard fields that have no ID3 frame. It is read-only: edits go to ID3 and take precedence, but deleting a field that exists only in INFO leaves it showing.

**Batch ops.** `core/batch/processor.process_folder_files()` applies a function to the audio files directly in a folder (no recursion) and returns a Flask response with `status` set to `success`, `partial` or `error`. Folder routes scan the files before writing so they can split them into "update" (field existed) and "create" (field didn't exist). Each group gets its own history action type, so a single folder apply can create two history entries.

**History** (`core/history.py`, the global `history`). It's an in-memory list of `HistoryAction` objects capped at `MAX_HISTORY_ITEMS=1000`. Album-art snapshots are stored as files in a `tempfile.mkdtemp` directory, and the history keeps their paths. Undo and redo work on any action independently, not as a stack. Each action has an `is_undone` flag, and `/history/<id>/undo|redo` in `app.py` dispatches on `ActionType` with one branch per type. A new kind of edit needs all of these: a new `ActionType`, a `create_*_action` helper, and both an undo branch and a redo branch. Renames rewrite file references in history through `update_file_references()`.

**This state forces a single worker.** History, the inference cache, the MusicBrainz rate limiter and the library name index all live in process memory. That's why `gunicorn_config.py` sets `workers = 1`, and adding workers would break undo/redo. For the same reason, don't set gunicorn's `max_requests`: recycling the worker wipes this state. Everything is lost when the process restarts.

**Folder rules** (`core/folder_rules.py`). A rule makes every audio file directly inside a folder carry fixed values for album, album artist, artist, genre and/or year. This includes files copied in later, and a rule overrides later manual edits to those fields. Each rule is a hidden `.metadata-remote-rule.json` inside its folder, so it moves with the folder and lives on the user's mounted volume (users may mount several libraries under `/music`, so the `/music` root itself isn't persistent). A daemon thread re-checks rule folders every 30 s. It skips files changed in the last 30 s because they may still be copying, remembers each file's mtime so unchanged files aren't re-read, and re-walks the library every 20 scans to find rule folders renamed outside the app. Its writes go through `apply_metadata_to_file()` and are recorded as `BATCH_METADATA` history entries whose description starts with "Folder rule:". The thread is started by `post_worker_init` in `gunicorn_config.py` and in `app.py`'s `__main__`, never at import, so tests and `--check-config` don't start it; tests call `scan_once()` and `discover()` directly. `folder_rules.write_lock` serializes the scanner with requests: `app.py` holds it for every POST/DELETE (`before_request`/`teardown_request`), so code running inside a request must never take it again. Rules are saved through `POST /folder-rule`, and `GET /files/<folder>` returns the folder's rule.

**Inference** (`core/inference.py`). The engine runs local heuristics over the filename, folder and sibling files, then decides whether to query MusicBrainz. Queries are rate-limited to 1 request/s, use urllib, and are cached for an hour. `MUSICBRAINZ_LOOKUPS=false` turns them off; MusicBrainz knows little about Quran recitations, which is this fork's main use. It then merges and dedupes candidates and scores them against per-field thresholds from `config.FIELD_THRESHOLDS`. The `/infer` route returns the top 5. Track suggestions put the surah named in the filename (or title) first. Artist suggestions include the file's folder and grandparent folder (never the music folder itself) and names already used in the library. `_infer_composer` exists but isn't in the `_perform_local_inference` dispatch map, so composer suggestions come only from MusicBrainz. It also still reads `folder_parts`, which always has a single element.

**Quran helpers.** `core/quran.py` holds the 114 surah names (Arabic and transliteration) exactly as quran.com's metadata gives them; they were fetched with quran.ai's `fetch_quran_metadata`. Don't edit them by hand, and take any change from that source. `EXTRA_SPELLINGS` only adds common English spellings. `find_surah(text, siblings)` matches whole normalized words, never substrings, so `ق` or `ص` can't match inside other words. A name right after "سورة"/"Surah" wins. Otherwise, words that all sibling filenames share (usually the reciter's name, which may itself contain a surah name such as محمد or الرحمن) are ignored. When the answer is still unclear it returns `None`: a missing suggestion is better than a wrong track number. `core/text_match.words()` is the shared normalizer, with the same Arabic rules as the JS `normalizeForSearch()` plus English transliteration rules. `GET /surah-tracks?folder=` previews track numbers for a folder, and `POST /surah-tracks` writes them as one `BATCH_METADATA` history entry, skipping files already numbered.

**Library names** (`core/library_names.py`). An in-memory index of every file's artist and album artist, used for reciter-name suggestions and `GET /library-names`. The folder-rule thread calls `refresh()` with the same 20-scan cadence; it only re-reads files whose mtime changed. `apply_metadata_to_file()` calls `note()`, so names written through the app are suggested at once.

**Album art.** It travels as base64. Reads return bare base64, and the frontend wraps it as `data:image/jpeg` whatever the real type is. Uploads arrive as full data URLs. Mutagen handles every format. WAV and WV can't embed art (`no_embedded_art`). `core/album_art/processor.py` uses Pillow to detect corruption, such as trailing garbage or truncated OGG `METADATA_BLOCK_PICTURE`, and repairs it automatically on read and on write.

**Streaming.** `/stream/<path>` serves files with HTTP Range support. WavPack is transcoded on the fly through `wvunpack`, which is the only runtime binary in the image. The README mentions an FFmpeg fallback, but no code uses FFmpeg and the image doesn't include it.

## Frontend architecture

There are no modules, bundler or framework. `templates/index.html` loads about 25 plain `<script>` files **in dependency order**, and each one attaches an object to `window.MetadataRemote.<Category>.<Name>` inside an IIFE. Modules grab references such as `const State = window.MetadataRemote.State` when they load. A new file must be added to `index.html` after its dependencies, or those references will be `undefined`.

- `app.js` is the coordinator. It initializes every module with injected callbacks and defines the global functions used by inline `onclick=` handlers in the template and in generated HTML (`save()`, `saveFieldToFile()`, `applyFieldToFolder()`…). CSP allows `'unsafe-inline'` because of those handlers. `window.AudioMetadataEditor` is also exposed globally.
- `state.js` is a single mutable state object shared by everyone. It holds the current file, `originalMetadata` (the baseline for detecting changes), tree data, sort and filter settings, and timers.
- `api.js` wraps `fetch` and throws `data.message || data.error` on non-2xx responses. Some modules bypass it: inference calls `fetch` directly so it can use `AbortController`. Field IDs in the URL for `DELETE /metadata/<file>/<field_id>` have `/` replaced by `__`, and the backend reverses that. The field ID isn't otherwise URL-encoded.
- `metadata/editor.js` is about 2.1k lines and the most complex module. It renders the standard fields from `existing_standard_fields`, so fields that don't exist are hidden rather than shown empty. Track, disc and date go in a three-column group with a shared "grouped apply" bar. Extended fields come from `all_fields`, are tracked in the `dynamicFields` Map, and get random DOM IDs (`dynamic-field_xxxx`), which is why lookups use `[data-field="…"]`. The editor also handles per-field File/Folder apply, the inline delete confirmations and new-field creation. "Save to Folder" for a new field calls `/apply-field-to-folder`. The `apply_to_folder` branch of `/metadata/create-field` is never called by the UI.
- Values of 100 characters or more render as a "Click to view/edit" button that opens `field-edit-modal.js`. `transition-controller.js` switches an input to the modal when typing goes past 100 characters, and the modal back to an input when the text drops below 80.
- Keyboard handling is layered, and all of it lives under `navigation/`:
  1. `router.js` (`window.KeyboardRouter`) matches routes by key, state-machine state, pane and priority. The `contexts/pane-navigation.js` (Tab) and `contexts/list-navigation.js` (arrows, PgUp/PgDn, Enter, double-Enter to rename a folder) modules register routes on it.
  2. `state-machine.js` (`window.StateMachine`) has the states `normal`, `header_focus`, `filter_active`, `form_edit` and `inline_edit`, with whitelisted transitions. Invalid transitions only `console.warn`.
  3. `keyboard.js` holds a large legacy fallthrough handler that runs when no route matches. It covers metadata-pane arrow navigation (an explicit ordered list of IDs and selectors in `navigateMetadata()`), header icons, sort dropdowns and filter inputs.
  4. `field-edit-modal.js` holds a capture-phase listener that swallows keys while the modal is open.

  The router's pane detection looks for `#folders-list` and `#files-list`, which don't exist, so it falls back to `State.focusedPane`. Keep `focusedPane` accurate.
- `navigation/tree.js` and `files/manager.js` each manage their own filter and sort controls. Both filters compare text through `UIUtils.normalizeForSearch()`, so Arabic spelling variants match (`الف` finds `ألف`). Any new filter should use it too. `ui/filter-sort.js`, `contexts/header-navigation.js` and `contexts/form-navigation.js` are dead or stub code: FilterSort is never initialized and refers to state that doesn't exist.
- The files-pane header has two panel buttons, 📌 (folder rule) and 🔢 (track numbers from surah names). Both are wired by `setupHeaderPanel()` in `files/manager.js`, which keeps one panel open at a time. Each panel needs a `data-panel-close` button and a header button whose `aria-controls` names the panel. The panel's keydown listener stops propagation, so Tab moves between its controls instead of switching panes and the app's arrow-key handlers stay out (this is also what lets the `<datalist>` of library names work in the rule's artist boxes). The header arrow-key order is filter → sort → direction → 📌 → 🔢 in `keyboard.js`. The 📌 badge on rule folders in the tree is the CSS class `has-rule` and not a span, because folder rename finds the name with `span:last-child`. When audio files sit directly in `MUSIC_DIR`, the tree shows a `/` entry with `data-path=""` that can't expand or be renamed.
- The line under the filename (duration, sample rate, bit depth, channels, bitrate, size) comes from `audio_info` in the metadata response (`mutagen_handler.get_audio_info()`).
- Metadata inputs, the folder-rule inputs and the long-text modal use `unicode-bidi: plaintext` in `main.css`, so Arabic and Hebrew values take their direction from the text. The rename box (`#filename-input`) is deliberately excluded so filenames stay left-to-right.
- Error toasts use `alert()`. `UIUtils.showStatus` writes to `#status`, which CSS hides with `display: none !important`.
- Theming is done with CSS variables in `static/css/main.css` (`:root` for dark, `:root[data-theme="light"]` for light). The choice persists in `sessionStorage`. Alt+T toggles it.
- `static/js/architecture-README.md` is out of date. It describes 12 modules and a 300 ms debounce, while folder selection now debounces at 150 ms and file selection at 300 ms.

## Behavioral details to keep in mind

- The tree endpoint lists folders only, plus `hasAudio` for the requested folder, which drives the `/` entry. `/files/` with no path lists the `MUSIC_DIR` root, and `/rename-folder` refuses to rename `MUSIC_DIR` itself. `SHOW_HIDDEN_FILES` filters dotfiles in the file list and in folder rules, but not hidden folders in the tree.
- Supported extensions live in `config.AUDIO_EXTENSIONS` and `MIME_TYPES`, and both frontend format helpers (`ui/utilities.js` emoji and badge maps) repeat the list. Update all of them together. Lists of standard field names are also hardcoded in several places: `app.py` (several routes), `editor.js`, `files/manager.js`, `inference.js` and `keyboard.js`.
- The version string appears in several places that disagree: README and help modal say v1.2.0, `/health` says 1.0.0, and the MusicBrainz User-Agent says 1.0.
- The security model is "trusted LAN only". There's no auth, CSRF protection or rate limiting. The README tells users to put it behind a reverse proxy. `ProxyFix` trusts one hop.
