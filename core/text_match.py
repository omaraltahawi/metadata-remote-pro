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
Word matching that ignores spelling differences, for names written many ways
(surah names, reciter names) in Arabic and in English transliteration.
"""
import re

# Same Arabic rules as UIUtils.normalizeForSearch (Lucene's Arabic normalizer)
_TASHKEEL = re.compile('[ً-ٰٟـ]')
_ALEF_FORMS = re.compile('[آأإٱ]')
_APOSTROPHES = re.compile("['‘’`ʿʾ]")
_LATIN_ARTICLES = {'al', 'an', 'ar', 'as', 'ash', 'at', 'ad', 'adh', 'az', 'ath', 'el', 'ul'}


def words(text):
    """
    Split text into normalized words:
    - Arabic: no diacritics or tatweel, one alef, ى → ي, ة → ه, and no leading ال
    - English: lowercase, no apostrophes, ee → i, oo/ou → u, no doubled letters,
      no trailing h after a vowel, and articles (al-, an-, ash-, ...) dropped
    Digits are not words.
    """
    text = _TASHKEEL.sub('', text.lower())
    text = _ALEF_FORMS.sub('ا', text).replace('ى', 'ي').replace('ة', 'ه')
    text = _APOSTROPHES.sub('', text)
    result = []
    for word in re.findall(r'[^\W\d_]+', text):
        if word.isascii():
            word = word.replace('ee', 'i').replace('oo', 'u').replace('ou', 'u')
            word = re.sub(r'(.)\1+', r'\1', word)
            if len(word) > 3 and word.endswith('h') and word[-2] in 'aiu':
                word = word[:-1]
            if word in _LATIN_ARTICLES or len(word) == 1:
                continue
        elif len(word) > 3 and word.startswith('ال'):
            word = word[2:]
        result.append(word)
    return result
