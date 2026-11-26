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

"""Shared test setup. Import this before anything from the app."""
import os
import struct
import sys
import tempfile
import wave

# config.py reads MUSIC_DIR at import time, and every test module shares one import
MUSIC = os.path.join(tempfile.mkdtemp(), 'music')
os.makedirs(MUSIC)
os.environ['MUSIC_DIR'] = MUSIC
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def make_wav(path, info=None, age=0):
    """Write a tiny WAV with the stdlib, optionally with RIFF INFO tags, `age` seconds old."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(b'\0\0' * 800)
    if info:
        body = b'INFO'
        for chunk_id, text in info.items():
            data = text.encode('utf-8') + b'\0'
            body += chunk_id.encode() + struct.pack('<I', len(data)) + data + b'\0' * (len(data) % 2)
        with open(path, 'r+b') as f:
            f.seek(0, 2)
            f.write(b'LIST' + struct.pack('<I', len(body)) + body)
            size = f.tell() - 8
            f.seek(4)
            f.write(struct.pack('<I', size))
    if age:
        then = os.path.getmtime(path) - age
        os.utime(path, (then, then))
    return path
