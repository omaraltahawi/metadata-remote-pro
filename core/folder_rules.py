# Metadata Remote - Intelligent audio metadata editor
# Copyright (C) 2025 Dr. William Nelson Leonard
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Affero General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

"""
Folder rules: every audio file directly inside a rule folder always gets the
rule's values (e.g. album and artist), including files copied in later.

A rule is stored as a hidden JSON file inside its folder, so it moves with the
folder and lives on the user's mounted volume. A background thread re-checks
rule folders every SCAN_INTERVAL seconds.
"""
import os
import json
import time
import threading
from contextlib import suppress

from config import MUSIC_DIR, AUDIO_EXTENSIONS, SHOW_HIDDEN_FILES, logger
from core import library_names
from core.file_utils import fix_file_ownership
from core.history import history, create_batch_metadata_action
from core.metadata.mutagen_handler import mutagen_handler
from core.metadata.writer import apply_metadata_to_file

RULE_FILE = '.metadata-remote-rule.json'
RULE_FIELDS = ('album', 'albumartist', 'artist', 'genre', 'date')
SCAN_INTERVAL = 30      # seconds between checks of rule folders
SETTLE_SECONDS = 30     # skip files changed more recently: they may still be copying
REDISCOVER_EVERY = 20   # scans; finds rule folders renamed or copied outside the app

# Serializes the scanner with write requests (app.py holds it during POST/DELETE)
write_lock = threading.Lock()

_rule_folders = set()   # absolute paths of folders that have a rule file
_checked = {}           # file path -> mtime when it last matched its rule


def read_rule(folder):
    """Return the rule for an absolute folder path, or {} if it has none."""
    try:
        with open(os.path.join(folder, RULE_FILE), encoding='utf-8') as f:
            rule = json.load(f)
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as e:
        logger.warning(f"Ignoring unreadable folder rule in {folder}: {e}")
        return {}
    if not isinstance(rule, dict):
        return {}
    return {k: str(rule[k]).strip() for k in RULE_FIELDS if str(rule.get(k) or '').strip()}


def save_rule(folder, rule):
    """Write the rule file, or delete it when the rule is empty."""
    path = os.path.join(folder, RULE_FILE)
    if rule:
        tmp = path + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(rule, f, ensure_ascii=False, indent=2)
        os.replace(tmp, path)
        fix_file_ownership(path)
        _rule_folders.add(folder)
    else:
        with suppress(FileNotFoundError):
            os.remove(path)
        _rule_folders.discard(folder)
    # Re-check every file in the folder against the new rule
    for p in [p for p in _checked if os.path.dirname(p) == folder]:
        _checked.pop(p, None)


def apply_rule(folder, rule):
    """
    Write the rule's values into the audio files of `folder` that differ from it.
    The caller must hold write_lock. Returns (files_updated, files_pending, errors).
    """
    updated, pending, errors = 0, 0, []
    changes_by_field = {}  # field -> [(path, old, new)] for history
    for name in sorted(os.listdir(folder)):
        path = os.path.join(folder, name)
        if (name.startswith('.') and not SHOW_HIDDEN_FILES) or \
                not name.lower().endswith(AUDIO_EXTENSIONS) or not os.path.isfile(path):
            continue
        mtime = os.path.getmtime(path)
        if _checked.get(path) == mtime:
            continue
        if time.time() - mtime < SETTLE_SECONDS:
            pending += 1
            continue
        try:
            current = mutagen_handler.read_metadata(path)
            changes = {f: v for f, v in rule.items() if current.get(f, '') != v}
            if changes:
                apply_metadata_to_file(path, changes)
                for f, v in changes.items():
                    changes_by_field.setdefault(f, []).append((path, current.get(f, ''), v))
                updated += 1
        except Exception as e:
            logger.error(f"Folder rule could not update {path}: {e}")
            errors.append(f"{name}: {e}")
        # Remember the file even after an error, so a broken file isn't retried every scan
        with suppress(OSError):
            _checked[path] = os.path.getmtime(path)

    for field, file_changes in changes_by_field.items():
        action = create_batch_metadata_action(folder, field, rule[field], file_changes)
        action.description = 'Folder rule: ' + action.description
        history.add_action(action)
    if updated:
        logger.info(f"Folder rule updated {updated} file(s) in {folder}")
    return updated, pending, errors


def folder_renamed(old_folder, new_folder):
    """Keep the rule index in step with a folder renamed through the app."""
    for folder in list(_rule_folders):
        if folder == old_folder or folder.startswith(old_folder + os.sep):
            _rule_folders.discard(folder)
            _rule_folders.add(new_folder + folder[len(old_folder):])


def discover():
    """Walk the library for rule files and rebuild the index."""
    global _rule_folders
    found = {root for root, _, files in os.walk(MUSIC_DIR) if RULE_FILE in files}
    with write_lock:
        # Keep rules saved while the walk was running; drop folders whose rule is gone
        _rule_folders = {f for f in found | _rule_folders if os.path.isfile(os.path.join(f, RULE_FILE))}
        for p in [p for p in _checked if os.path.dirname(p) not in _rule_folders]:
            _checked.pop(p, None)


def scan_once():
    """Apply every rule once."""
    for folder in list(_rule_folders):
        rule = read_rule(folder)
        if not rule:
            continue
        with write_lock:
            try:
                apply_rule(folder, rule)
            except OSError as e:  # folder renamed or removed outside the app
                logger.warning(f"Folder rule skipped {folder}: {e}")


def _run():
    scans = 0
    while True:
        try:
            if scans % REDISCOVER_EVERY == 0:
                discover()
                # Same library walk cadence keeps the reciter-name suggestions current
                library_names.refresh()
            scan_once()
        except Exception:
            logger.exception("Folder rule scan failed")
        scans += 1
        time.sleep(SCAN_INTERVAL)


def start_scanner():
    """Start the background thread (called once per server process)."""
    threading.Thread(target=_run, name='folder-rules', daemon=True).start()
    logger.info(f"Folder rule scanner started (every {SCAN_INTERVAL}s)")
