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

"""Paths from the browser must never reach files outside MUSIC_DIR."""
import os
import unittest

from support import MUSIC  # sets MUSIC_DIR; must come before app imports
from core.file_utils import validate_path
from app import app


class PathValidationTest(unittest.TestCase):
    def test_validate_path(self):
        self.assertEqual(validate_path(MUSIC + '/'), MUSIC)
        self.assertEqual(validate_path(os.path.join(MUSIC, 'a/b.mp3')), os.path.join(MUSIC, 'a/b.mp3'))
        for bad in ['../music2/x.mp3', '../../etc/passwd', '/etc/passwd']:
            with self.assertRaises(ValueError, msg=bad):
                validate_path(os.path.join(MUSIC, bad))

    def test_folder_routes_reject_traversal(self):
        client = app.test_client()
        requests = [
            ('/metadata/create-field', {'filepath': '../outside/y.mp3', 'field_name': 'X',
                                        'field_value': 'x', 'apply_to_folder': True}),
            ('/apply-field-to-folder', {'folderPath': '../outside', 'field': 'album', 'value': 'x'}),
            ('/apply-art-to-folder', {'folderPath': '../outside', 'art': 'AAAA'}),
            ('/folder-rule', {'folderPath': '../outside', 'fields': {'album': 'x'}}),
            ('/title-from-filename', {'path': '../outside'}),
        ]
        for url, body in requests:
            self.assertEqual(client.post(url, json=body).status_code, 403, url)

    def test_music_folder_itself_cannot_be_renamed(self):
        r = app.test_client().post('/rename-folder', json={'oldPath': '', 'newName': 'gone'})
        self.assertEqual(r.status_code, 400)
        self.assertTrue(os.path.isdir(MUSIC))


if __name__ == '__main__':
    unittest.main()
