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

"""Files in a rule folder get the rule's tags, including files that arrive later."""
import os
import unittest

from support import MUSIC, make_wav  # sets MUSIC_DIR; must come before app imports
from app import app
from core import folder_rules
from core.history import history

OLD = 120  # seconds; older than folder_rules.SETTLE_SECONDS


class FolderRuleTest(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def tags(self, rel):
        data = self.client.get('/metadata/' + rel).get_json()
        return data['album'], data['artist']

    def age(self, rel):
        path = os.path.join(MUSIC, rel)
        os.utime(path, (os.path.getmtime(path) - OLD,) * 2)

    def test_rule_lifecycle(self):
        make_wav(os.path.join(MUSIC, 'Inbox', 'a.wav'), age=OLD)
        make_wav(os.path.join(MUSIC, 'Inbox', 'b.wav'))  # just copied in

        r = self.client.post('/folder-rule', json={'folderPath': 'Inbox', 'fields': {
            'album': 'ألف ليلة وليلة', 'artist': 'أم كلثوم', 'genre': ' ', 'title': 'not a rule field'}})
        result = r.get_json()
        self.assertEqual(result['rule'], {'album': 'ألف ليلة وليلة', 'artist': 'أم كلثوم'})
        self.assertEqual((result['filesUpdated'], result['filesPending']), (1, 1))
        self.assertEqual(self.tags('Inbox/a.wav'), ('ألف ليلة وليلة', 'أم كلثوم'))
        self.assertEqual(self.tags('Inbox/b.wav'), ('', ''), 'files still copying are left alone')

        # The UI sees the rule
        self.assertEqual(self.client.get('/files/Inbox').get_json()['rule'], result['rule'])
        tree = {i['name']: i for i in self.client.get('/tree/').get_json()['items']}
        self.assertTrue(tree['Inbox']['hasRule'])

        # Once it settles, the scanner tags it and records undoable history
        self.age('Inbox/b.wav')
        folder_rules.scan_once()
        self.assertEqual(self.tags('Inbox/b.wav'), ('ألف ليلة وليلة', 'أم كلثوم'))
        self.assertTrue(history.get_all_actions()[0]['description'].startswith('Folder rule:'))

        # The rule wins over a later manual edit
        self.client.post('/metadata/Inbox/b.wav', json={'album': 'Other'})
        self.age('Inbox/b.wav')
        folder_rules.scan_once()
        self.assertEqual(self.tags('Inbox/b.wav')[0], 'ألف ليلة وليلة')

        # Renaming the folder through the app keeps the rule working
        self.client.post('/rename-folder', json={'oldPath': 'Inbox', 'newName': 'Inbox2'})
        make_wav(os.path.join(MUSIC, 'Inbox2', 'c.wav'), age=OLD)
        folder_rules.scan_once()
        self.assertEqual(self.tags('Inbox2/c.wav'), ('ألف ليلة وليلة', 'أم كلثوم'))

        # Clearing every field removes the rule
        self.client.post('/folder-rule', json={'folderPath': 'Inbox2', 'fields': {}})
        self.assertFalse(os.path.exists(os.path.join(MUSIC, 'Inbox2', folder_rules.RULE_FILE)))
        self.assertEqual(self.client.get('/files/Inbox2').get_json()['rule'], {})

    def test_rules_are_found_after_restart(self):
        folder = os.path.join(MUSIC, 'Found')
        make_wav(os.path.join(folder, 'x.wav'), age=OLD)
        with open(os.path.join(folder, folder_rules.RULE_FILE), 'w') as f:
            f.write('{"genre": "Tarab"}')
        folder_rules.discover()
        folder_rules.scan_once()
        self.assertEqual(self.client.get('/metadata/Found/x.wav').get_json()['genre'], 'Tarab')


if __name__ == '__main__':
    unittest.main()
