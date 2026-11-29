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
Surah names, and finding which surah a filename (or title) names.
"""
from collections import Counter

from core.text_match import words

# (number, Arabic name, transliteration) as given by quran.com's metadata
# (fetched through quran.ai's fetch_quran_metadata). Do not edit by hand.
SURAHS = [
    (1, 'الفاتحة', 'Al-Fatihah'), (2, 'البقرة', 'Al-Baqarah'), (3, 'آل عمران', "Ali 'Imran"),
    (4, 'النساء', 'An-Nisa'), (5, 'المائدة', "Al-Ma'idah"), (6, 'الأنعام', "Al-An'am"),
    (7, 'الأعراف', "Al-A'raf"), (8, 'الأنفال', 'Al-Anfal'), (9, 'التوبة', 'At-Tawbah'),
    (10, 'يونس', 'Yunus'), (11, 'هود', 'Hud'), (12, 'يوسف', 'Yusuf'),
    (13, 'الرعد', "Ar-Ra'd"), (14, 'ابراهيم', 'Ibrahim'), (15, 'الحجر', 'Al-Hijr'),
    (16, 'النحل', 'An-Nahl'), (17, 'الإسراء', 'Al-Isra'), (18, 'الكهف', 'Al-Kahf'),
    (19, 'مريم', 'Maryam'), (20, 'طه', 'Taha'), (21, 'الأنبياء', 'Al-Anbya'),
    (22, 'الحج', 'Al-Hajj'), (23, 'المؤمنون', "Al-Mu'minun"), (24, 'النور', 'An-Nur'),
    (25, 'الفرقان', 'Al-Furqan'), (26, 'الشعراء', "Ash-Shu'ara"), (27, 'النمل', 'An-Naml'),
    (28, 'القصص', 'Al-Qasas'), (29, 'العنكبوت', "Al-'Ankabut"), (30, 'الروم', 'Ar-Rum'),
    (31, 'لقمان', 'Luqman'), (32, 'السجدة', 'As-Sajdah'), (33, 'الأحزاب', 'Al-Ahzab'),
    (34, 'سبإ', 'Saba'), (35, 'فاطر', 'Fatir'), (36, 'يس', 'Ya-Sin'),
    (37, 'الصافات', 'As-Saffat'), (38, 'ص', 'Sad'), (39, 'الزمر', 'Az-Zumar'),
    (40, 'غافر', 'Ghafir'), (41, 'فصلت', 'Fussilat'), (42, 'الشورى', 'Ash-Shuraa'),
    (43, 'الزخرف', 'Az-Zukhruf'), (44, 'الدخان', 'Ad-Dukhan'), (45, 'الجاثية', 'Al-Jathiyah'),
    (46, 'الأحقاف', 'Al-Ahqaf'), (47, 'محمد', 'Muhammad'), (48, 'الفتح', 'Al-Fath'),
    (49, 'الحجرات', 'Al-Hujurat'), (50, 'ق', 'Qaf'), (51, 'الذاريات', 'Adh-Dhariyat'),
    (52, 'الطور', 'At-Tur'), (53, 'النجم', 'An-Najm'), (54, 'القمر', 'Al-Qamar'),
    (55, 'الرحمن', 'Ar-Rahman'), (56, 'الواقعة', "Al-Waqi'ah"), (57, 'الحديد', 'Al-Hadid'),
    (58, 'المجادلة', 'Al-Mujadila'), (59, 'الحشر', 'Al-Hashr'), (60, 'الممتحنة', 'Al-Mumtahanah'),
    (61, 'الصف', 'As-Saf'), (62, 'الجمعة', "Al-Jumu'ah"), (63, 'المنافقون', 'Al-Munafiqun'),
    (64, 'التغابن', 'At-Taghabun'), (65, 'الطلاق', 'At-Talaq'), (66, 'التحريم', 'At-Tahrim'),
    (67, 'الملك', 'Al-Mulk'), (68, 'القلم', 'Al-Qalam'), (69, 'الحاقة', 'Al-Haqqah'),
    (70, 'المعارج', "Al-Ma'arij"), (71, 'نوح', 'Nuh'), (72, 'الجن', 'Al-Jinn'),
    (73, 'المزمل', 'Al-Muzzammil'), (74, 'المدثر', 'Al-Muddaththir'), (75, 'القيامة', 'Al-Qiyamah'),
    (76, 'الانسان', 'Al-Insan'), (77, 'المرسلات', 'Al-Mursalat'), (78, 'النبإ', 'An-Naba'),
    (79, 'النازعات', "An-Nazi'at"), (80, 'عبس', "'Abasa"), (81, 'التكوير', 'At-Takwir'),
    (82, 'الإنفطار', 'Al-Infitar'), (83, 'المطففين', 'Al-Mutaffifin'), (84, 'الإنشقاق', 'Al-Inshiqaq'),
    (85, 'البروج', 'Al-Buruj'), (86, 'الطارق', 'At-Tariq'), (87, 'الأعلى', "Al-A'la"),
    (88, 'الغاشية', 'Al-Ghashiyah'), (89, 'الفجر', 'Al-Fajr'), (90, 'البلد', 'Al-Balad'),
    (91, 'الشمس', 'Ash-Shams'), (92, 'الليل', 'Al-Layl'), (93, 'الضحى', 'Ad-Duhaa'),
    (94, 'الشرح', 'Ash-Sharh'), (95, 'التين', 'At-Tin'), (96, 'العلق', "Al-'Alaq"),
    (97, 'القدر', 'Al-Qadr'), (98, 'البينة', 'Al-Bayyinah'), (99, 'الزلزلة', 'Az-Zalzalah'),
    (100, 'العاديات', "Al-'Adiyat"), (101, 'القارعة', "Al-Qari'ah"), (102, 'التكاثر', 'At-Takathur'),
    (103, 'العصر', "Al-'Asr"), (104, 'الهمزة', 'Al-Humazah'), (105, 'الفيل', 'Al-Fil'),
    (106, 'قريش', 'Quraysh'), (107, 'الماعون', "Al-Ma'un"), (108, 'الكوثر', 'Al-Kawthar'),
    (109, 'الكافرون', 'Al-Kafirun'), (110, 'النصر', 'An-Nasr'), (111, 'المسد', 'Al-Masad'),
    (112, 'الإخلاص', 'Al-Ikhlas'), (113, 'الفلق', 'Al-Falaq'), (114, 'الناس', 'An-Nas'),
]

# Common English spellings the normalization in text_match.words doesn't already cover
EXTRA_SPELLINGS = {
    3: ['Imran'], 9: ['Tauba'], 17: ['Bani Israil'], 21: ['Anbiya'], 51: ['Zariyat'],
    58: ['Mujadala'], 60: ['Mumtahina'], 62: ['Juma'], 74: ['Muddathir'], 92: ['Lail'],
    93: ['Dhuha'], 94: ['Inshirah'], 99: ['Zilzal'], 106: ['Quraish'],
    108: ['Kausar', 'Kauthar'], 111: ['Lahab'],
}

SURAH_NAMES = {number: arabic for number, arabic, _ in SURAHS}

# Joined normalized words of every spelling -> surah number
KEYS = {}
for _number, _arabic, _english in SURAHS:
    for _spelling in [_arabic, _english] + EXTRA_SPELLINGS.get(_number, []):
        KEYS[''.join(words(_spelling))] = _number
_LONGEST = max(len(words(s)) for _, a, e in SURAHS for s in (a, e))

# "سورة" / "surah" right before a name marks it as the surah, not part of a person's name
_MARKERS = {''.join(words(m)) for m in ('سورة', 'سوره', 'Surah', 'Sura', 'Surat')}


def _match_at(tokens, i):
    """The surah whose name starts at tokens[i], preferring longer names."""
    for length in range(_LONGEST, 0, -1):
        if i + length <= len(tokens):
            number = KEYS.get(''.join(tokens[i:i + length]))
            if number:
                return number
    return None


def _only_match(tokens):
    found = {n for n in (_match_at(tokens, i) for i in range(len(tokens))) if n}
    return found.pop() if len(found) == 1 else None


def find_surah(text, siblings=()):
    """
    Number of the surah named in `text`, or None when there is none or it's unclear.
    `siblings` are the other filenames in the same folder: words that all of them
    share (usually the reciter's name, which may contain a surah name such as محمد)
    are ignored.
    """
    tokens = words(text)
    for i, token in enumerate(tokens):
        if token in _MARKERS:
            number = _match_at(tokens, i + 1)
            if number:
                return number

    others = [s for s in siblings if s != text]
    if len(others) >= 2:
        common = None
        for sibling in others:
            sibling_words = Counter(words(sibling))
            common = sibling_words if common is None else common & sibling_words
        rest = list(tokens)
        for word, count in common.items():
            for _ in range(count):
                if word in rest:
                    rest.remove(word)
        # Only the words this file doesn't share count: falling back to all of them
        # would find the surah inside the reciter's name (e.g. "مقدمة - عبد الرحمن السديس")
        return _only_match(rest)

    return _only_match(tokens)
