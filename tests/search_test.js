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

// Filter matching must ignore Arabic spelling variants. Run with `node --test`.
const assert = require('node:assert');
const path = require('node:path');

global.window = {};
require(path.join(__dirname, '../static/js/ui/utilities.js'));
const norm = window.MetadataRemote.UI.Utilities.normalizeForSearch;
const finds = (name, typed) => norm(name).includes(norm(typed));

assert.ok(finds('ألف ليلة وليلة', 'الف'));        // hamza above alef
assert.ok(finds('إسماعيل ياسين', 'اسماعيل'));     // hamza below alef
assert.ok(finds('آمال ماهر', 'امال'));            // madda
assert.ok(finds('مُحَمَّد عبده', 'محمد'));          // diacritics in the tag
assert.ok(finds('محمد عبده', 'مُحَمَّد'));          // diacritics in the search
assert.ok(finds('على بلد المحبوب', 'علي'));       // alef maqsura
assert.ok(finds('رسالة من تحت الماء', 'رساله'));  // ta marbuta
assert.ok(finds('Umm Kulthum', 'KULTHUM'));       // Latin stays case-insensitive
assert.ok(!finds('أنت عمري', 'ألف'));
