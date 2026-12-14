/*
 * Metadata Remote - Intelligent audio metadata editor
 * Copyright (C) 2025 Dr. William Nelson Leonard
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

// Interface translation: exact strings, messages with numbers, {name} fills. Run with `node --test`.
const assert = require('node:assert');
const path = require('node:path');

function load(lang) {
    const file = path.join(__dirname, '../static/js/i18n.js');
    delete require.cache[file];
    global.window = {};
    global.localStorage = { getItem: () => lang, setItem() {} };
    global.navigator = { language: 'en-US' };
    global.document = { documentElement: {}, addEventListener() {} };
    require(file);
    return window.MetadataRemote.I18n;
}

const ar = load('ar');
assert.strictEqual(document.documentElement.dir, 'rtl');
assert.strictEqual(ar.t('Save'), 'حفظ');
assert.strictEqual(ar.t('Applied to 12 files!'), 'طُبّق على الملفات: 12');
assert.strictEqual(ar.t('Sort by: Size'), 'ترتيب حسب: الحجم');
assert.strictEqual(ar.t('Enter {name}', { name: 'MOOD' }), 'أدخل MOOD');
assert.strictEqual(ar.t('Track is "{v}" now', { v: '7' }), 'رقم المقطع الآن: "7"');
assert.strictEqual(ar.t('Could not number 2 file(s):\na.mp3\nb.mp3'), 'تعذّر ترقيم الملفات: 2\na.mp3\nb.mp3');
assert.strictEqual(ar.t('A message from the server'), 'A message from the server');  // no translation: stays English

const en = load('en');
assert.strictEqual(document.documentElement.dir, 'ltr');
assert.strictEqual(en.t('Save'), 'Save');
assert.strictEqual(en.t('Enter {name}', { name: 'MOOD' }), 'Enter MOOD');
