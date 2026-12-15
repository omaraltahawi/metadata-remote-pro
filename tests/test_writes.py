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

"""Failed writes are reported, WAV INFO tags are read, root files are listed, audio info is sent."""
import os
import unittest
import urllib.parse

from support import MUSIC, make_wav  # sets MUSIC_DIR; must come before app imports
from app import app
from core.history import history


class WriteTest(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_failed_writes_are_reported(self):
        make_wav(os.path.join(MUSIC, 'Mixed', 'good.wav'))
        with open(os.path.join(MUSIC, 'Mixed', 'bad.mp3'), 'wb') as f:
            f.write(b'not audio' * 100)

        r = self.client.post('/apply-field-to-folder', json={'folderPath': 'Mixed', 'field': 'album', 'value': 'X'})
        result = r.get_json()
        self.assertEqual(result['status'], 'partial')
        self.assertEqual(result['filesUpdated'], 1)
        self.assertEqual(len(result['errors']), 1)

        actions_before = len(history.get_all_actions())
        r = self.client.post('/metadata/Mixed/bad.mp3', json={'album': 'Y'})
        self.assertEqual(r.status_code, 500)
        self.assertEqual(len(history.get_all_actions()), actions_before, 'failed write must not enter history')

    def test_wav_riff_info_is_read_and_id3_wins(self):
        make_wav(os.path.join(MUSIC, 'Info', 'song.wav'), info={'INAM': 'عنوان', 'IART': 'فنان'})
        data = self.client.get('/metadata/Info/song.wav').get_json()
        self.assertEqual((data['title'], data['artist']), ('عنوان', 'فنان'))
        self.assertEqual(data['existing_standard_fields'].get('title'), 'عنوان')

        self.client.post('/metadata/Info/song.wav', json={'title': 'جديد'})
        self.assertEqual(self.client.get('/metadata/Info/song.wav').get_json()['title'], 'جديد')

    def test_audio_info(self):
        make_wav(os.path.join(MUSIC, 'Info', 'tone.wav'))
        info = self.client.get('/metadata/Info/tone.wav').get_json()['audio_info']
        self.assertEqual((info['sample_rate'], info['channels'], info['bits_per_sample']), (8000, 1, 16))
        self.assertAlmostEqual(info['length'], 0.1, places=2)
        self.assertGreater(info['size'], 0)

    def test_files_in_music_root_are_listed(self):
        make_wav(os.path.join(MUSIC, 'root.wav'))
        self.assertTrue(self.client.get('/tree/').get_json()['hasAudio'])
        names = [f['name'] for f in self.client.get('/files/').get_json()['files']]
        self.assertIn('root.wav', names)



class TitleFromFilenameTest(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def title(self, rel):
        return self.client.get('/metadata/' + urllib.parse.quote(rel)).get_json()['title']

    def test_filename_rule(self):
        from app import title_from_filename
        for name, title in [('01 - Song.mp3', 'Song'), ('001 الفاتحة.wav', 'الفاتحة'), ('1. Intro.flac', 'Intro'),
                            ('1984 - Live.mp3', '1984 - Live'), ('Surah Yasin.m4a', 'Surah Yasin'), ('001.mp3', '001')]:
            self.assertEqual(title_from_filename(name), title, name)

    def test_one_file(self):
        make_wav(os.path.join(MUSIC, 'Titles1', '01 - الفاتحة.wav'))
        make_wav(os.path.join(MUSIC, 'Titles1', '02 - البقرة.wav'))
        result = self.client.post('/title-from-filename', json={'path': 'Titles1/01 - الفاتحة.wav'}).get_json()
        self.assertEqual(result['filesUpdated'], 1)
        self.assertEqual(self.title('Titles1/01 - الفاتحة.wav'), 'الفاتحة')
        self.assertEqual(self.title('Titles1/02 - البقرة.wav'), '')  # the other file is left alone

    def test_folder_skips_matching_titles_and_undoes(self):
        make_wav(os.path.join(MUSIC, 'Titles2', '036 يس.wav'))
        make_wav(os.path.join(MUSIC, 'Titles2', '067 الملك.wav'), info={'INAM': 'الملك'})
        result = self.client.post('/title-from-filename', json={'path': 'Titles2'}).get_json()
        self.assertEqual(result, {'status': 'success', 'filesUpdated': 1, 'errors': []})
        self.assertEqual(self.title('Titles2/036 يس.wav'), 'يس')

        self.client.post(f"/history/{history.get_all_actions()[0]['id']}/undo")
        self.assertEqual(self.title('Titles2/036 يس.wav'), '')

    def test_missing_file(self):
        self.assertEqual(self.client.post('/title-from-filename', json={'path': 'nope.mp3'}).status_code, 404)


if __name__ == '__main__':
    unittest.main()
