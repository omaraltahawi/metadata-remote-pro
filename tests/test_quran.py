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

"""Surah names in filenames become track numbers; reciter names come from the library."""
import os
import unittest
import urllib.parse
from collections import defaultdict
from unittest import mock

from support import MUSIC, make_wav  # sets MUSIC_DIR; must come before app imports
from app import app
from core import inference, library_names
from core.history import history
from core.quran import SURAHS, EXTRA_SPELLINGS, find_surah
from core.text_match import words


class SurahMatchTest(unittest.TestCase):
    def test_table_is_complete_and_unambiguous(self):
        self.assertEqual([n for n, _, _ in SURAHS], list(range(1, 115)))
        owners = defaultdict(set)
        for number, arabic, english in SURAHS:
            for spelling in [arabic, english] + EXTRA_SPELLINGS.get(number, []):
                owners[''.join(words(spelling))].add(number)
        self.assertEqual({k: v for k, v in owners.items() if len(v) > 1}, {})
        for number, arabic, english in SURAHS:
            self.assertEqual((find_surah(arabic), find_surah(english)), (number, number))

    def test_filenames(self):
        cases = {
            'سورة البقرة - مشاري العفاسي': 2,
            '002 - Al-Baqarah': 2,
            'سُورَةُ الفَاتِحَة': 1,            # diacritics
            'النبأ': 78, 'سبأ': 34, 'إبراهيم': 14,  # common spellings of the canonical names
            'Surah Yaseen': 36, 'Ta-Ha': 20, 'Aal-e-Imran': 3,
            'An-Nisa': 4, 'Surat An-Nas': 114,
            'ق': 50,
            'سورة محمد - محمد صديق المنشاوي': 47,  # "سورة" marks which محمد is the surah
            'البقرة - عبد الرحمن السديس': None,     # البقرة or الرحمن? Don't guess
            'random track 05': None,
        }
        for name, number in cases.items():
            self.assertEqual(find_surah(name), number, name)

    def test_reciter_name_shared_by_siblings_is_ignored(self):
        names = ['البقرة - عبد الرحمن السديس', 'الفاتحة - عبد الرحمن السديس', 'يس - عبد الرحمن السديس']
        self.assertEqual([find_surah(n, names) for n in names], [2, 1, 36])


class SurahTrackRouteTest(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_preview_and_apply(self):
        folder = os.path.join(MUSIC, 'Sudais')
        for name in ['البقرة - عبد الرحمن السديس', 'الفاتحة - عبد الرحمن السديس', 'مقدمة - عبد الرحمن السديس']:
            make_wav(os.path.join(folder, name + '.wav'))

        preview = self.client.get('/surah-tracks?folder=Sudais').get_json()['files']
        self.assertEqual([(f['track'], f['surah'], f['changed']) for f in preview],
                         [('2', 'البقرة', True), ('1', 'الفاتحة', True), ('', '', False)])

        result = self.client.post('/surah-tracks', json={'folderPath': 'Sudais'}).get_json()
        self.assertEqual((result['status'], result['filesUpdated']), ('success', 2))
        path = urllib.parse.quote('Sudais/البقرة - عبد الرحمن السديس.wav')
        self.assertEqual(self.client.get('/metadata/' + path).get_json()['track'], '2')
        self.assertTrue(history.get_all_actions()[0]['description'].startswith('Set track numbers'))

        again = self.client.post('/surah-tracks', json={'folderPath': 'Sudais'}).get_json()
        self.assertEqual(again['filesUpdated'], 0, 'tracks already set are left alone')

        self.client.post(f"/history/{history.get_all_actions()[0]['id']}/undo")
        self.assertEqual(self.client.get('/metadata/' + path).get_json()['track'], '')

    def test_track_suggestion_in_editor(self):
        make_wav(os.path.join(MUSIC, 'Single', 'سورة الملك.wav'))
        suggestions = self.client.get('/infer/' + urllib.parse.quote('Single/سورة الملك.wav') + '/track').get_json()
        self.assertEqual(suggestions['suggestions'][0]['value'], '67')

    def test_path_is_validated(self):
        self.assertEqual(self.client.get('/surah-tracks?folder=../outside').status_code, 403)
        self.assertEqual(self.client.post('/surah-tracks', json={'folderPath': '../outside'}).status_code, 403)


class LibraryNamesTest(unittest.TestCase):
    def test_names_from_library_are_suggested_first(self):
        for i in range(2):
            make_wav(os.path.join(MUSIC, 'Afasy', f'{i}.wav'), info={'IART': 'مشاري راشد العفاسي'})
        make_wav(os.path.join(MUSIC, 'Other', 'x.wav'), info={'IART': 'ماهر المعيقلي'})
        library_names.refresh()
        self.assertEqual(library_names.names()['مشاري راشد العفاسي'], 2)

        # A folder named with a shorter spelling suggests the spelling the library already uses
        make_wav(os.path.join(MUSIC, 'مشاري العفاسي', 'سورة يس.wav'))
        client = app.test_client()
        r = client.get('/infer/' + urllib.parse.quote('مشاري العفاسي/سورة يس.wav') + '/artist').get_json()
        values = [s['value'] for s in r['suggestions']]
        self.assertEqual(values[0], 'مشاري راشد العفاسي')
        self.assertIn('مشاري العفاسي', values, 'the folder name is a reciter candidate too')
        self.assertNotIn(os.path.basename(MUSIC), values, 'the music folder itself is not')
        self.assertIn('مشاري راشد العفاسي', client.get('/library-names').get_json()['names'])

        # A name written through the app is suggested right away, before the next refresh
        client.post('/metadata/' + urllib.parse.quote('Other/x.wav'), json={'artist': 'ماهر بن حمد المعيقلي'})
        self.assertIn('ماهر بن حمد المعيقلي', library_names.names())
        self.assertNotIn('ماهر المعيقلي', library_names.names())

    def test_musicbrainz_can_be_turned_off(self):
        with mock.patch.object(inference, 'MUSICBRAINZ_ENABLED', False):
            self.assertFalse(inference.inference_engine._should_query_musicbrainz('artist', [], {}))


if __name__ == '__main__':
    unittest.main()
