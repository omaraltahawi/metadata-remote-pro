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
Artist and album artist values already used in the library, so a reciter is
spelled the same way everywhere. The background thread in folder_rules calls
refresh(); writes through the app call note() so new names show up at once.
"""
import os
import threading
from collections import Counter

from config import MUSIC_DIR, AUDIO_EXTENSIONS, SHOW_HIDDEN_FILES, logger
from core.metadata.mutagen_handler import mutagen_handler
from core.text_match import words

_index = {}   # file path -> (mtime or None, artist, albumartist)
_lock = threading.Lock()


def refresh():
    """Re-read artist names of files that changed since the last refresh; forget deleted files."""
    seen = set()
    for root, _, files in os.walk(MUSIC_DIR):
        for name in files:
            if (name.startswith('.') and not SHOW_HIDDEN_FILES) or not name.lower().endswith(AUDIO_EXTENSIONS):
                continue
            path = os.path.join(root, name)
            seen.add(path)
            try:
                mtime = os.path.getmtime(path)
                with _lock:
                    cached = _index.get(path)
                if cached and cached[0] == mtime:
                    continue
                tags = mutagen_handler.read_metadata(path)
            except Exception:
                continue  # unreadable file: leave it out
            with _lock:
                _index[path] = (mtime, tags.get('artist', '').strip(), tags.get('albumartist', '').strip())
    with _lock:
        for path in [p for p in _index if p not in seen]:
            del _index[path]
    logger.info(f"Library names indexed from {len(seen)} file(s)")


def note(path, tags):
    """Record artist / album artist values the app just wrote to `path`."""
    if 'artist' not in tags and 'albumartist' not in tags:
        return
    with _lock:
        known = path in _index
        _, artist, albumartist = _index.get(path, (None, '', ''))
        try:
            # An unknown file keeps mtime None so refresh() still reads its other field
            mtime = os.path.getmtime(path) if known else None
        except OSError:
            mtime = None
        _index[path] = (mtime, tags.get('artist', artist).strip(), tags.get('albumartist', albumartist).strip())


def names():
    """Counter of names -> number of files that use them."""
    counts = Counter()
    with _lock:
        for _, artist, albumartist in _index.values():
            for name in {artist, albumartist} - {''}:
                counts[name] += 1
    return counts


def suggest(texts, limit=5):
    """
    Library names as inference candidates: names sharing words with `texts`
    (filename, folder names) first, then the most used ones.
    """
    context = set(words(' '.join(texts)))
    ranked = []
    for name, count in names().items():
        name_words = set(words(name))
        shared = len(name_words & context) / len(name_words) if name_words else 0
        confidence = 50 + round(45 * shared) if shared else 40
        ranked.append((confidence, count, name))
    ranked.sort(reverse=True)
    return [{'value': name, 'confidence': confidence, 'source': 'library', 'evidence': ['used_in_library']}
            for confidence, _, name in ranked[:limit]]
