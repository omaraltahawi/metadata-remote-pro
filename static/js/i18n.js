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

/**
 * Interface language (English or Arabic).
 *
 * English text is the key: t('Save') returns the Arabic when the page is in
 * Arabic, else the English. Loaded in <head> before every other script, so it
 * sets lang/dir before the page paints and translates the template's static
 * text before app.js runs. Messages from the server stay in English.
 */

(function() {
    'use strict';

    window.MetadataRemote = window.MetadataRemote || {};

    const STORAGE_KEY = 'metadataRemote.lang';

    const AR = {
        // Header
        'Tag editor for recitations': 'محرر وسوم التلاوات',
        'Language': 'اللغة',
        'Toggle theme (Alt+T)': 'تبديل المظهر (Alt+T)',
        'Theme toggle': 'تبديل المظهر',
        'Show keyboard shortcuts': 'اختصارات لوحة المفاتيح',

        // Folders and files panes
        'Folders': 'المجلدات',
        'Files': 'الملفات',
        'Filter folders (/)': 'تصفية المجلدات (/)',
        'Filter files (/)': 'تصفية الملفات (/)',
        'Filter folders...': 'تصفية المجلدات…',
        'Filter files...': 'تصفية الملفات…',
        'Sort': 'ترتيب',
        'Click to reverse order': 'عكس الترتيب',
        'Name': 'الاسم',
        'Date Modified': 'تاريخ التعديل',
        'Date': 'التاريخ',
        'Size': 'الحجم',
        'Type': 'النوع',
        '(loading...)': '(جارٍ التحميل…)',
        '(error)': '(خطأ)',
        'No audio files found': 'لا توجد ملفات صوتية',
        'Files directly in the music folder': 'الملفات الموجودة في مجلد الموسيقى مباشرة',
        'Save folder name': 'حفظ اسم المجلد',
        'Cancel rename': 'إلغاء إعادة التسمية',
        'WMA playback not supported in browsers': 'المتصفحات لا تشغّل ملفات WMA',
        'limited metadata, no album art': 'بيانات محدودة، بلا صورة',
        'Error loading folders': 'تعذّر تحميل المجلدات',
        'Error loading files': 'تعذّر تحميل الملفات',
        'Error loading metadata': 'تعذّر تحميل البيانات',
        'Error playing audio file': 'تعذّر تشغيل الملف الصوتي',
        'Invalid name': 'اسم غير صالح',
        'Reserved name': 'اسم محجوز',
        'Network error': 'خطأ في الشبكة',

        // Folder rule and track numbers
        'Folder rule': 'قاعدة المجلد',
        'Folder rule: tag every file in this folder': 'قاعدة المجلد: وسم كل ملف في هذا المجلد',
        'Track numbers from surah names': 'أرقام المقاطع من أسماء السور',
        'Every file in this folder, including files added later, gets:': 'كل ملف في هذا المجلد، ومنها ما يُضاف لاحقًا، يأخذ:',
        'Album artist': 'فنان الألبوم',
        'Save rule': 'حفظ القاعدة',
        'Close': 'إغلاق',
        'Empty boxes are left alone. Empty them all to remove the rule.': 'الحقول الفارغة لا تُغيَّر. أفرغها كلها لحذف القاعدة.',
        'Track number from the surah named in each filename:': 'رقم المقطع من اسم السورة في اسم كل ملف:',
        'Apply': 'تطبيق',
        'Reading filenames...': 'جارٍ قراءة أسماء الملفات…',
        'no surah name found': 'لا يوجد اسم سورة',
        'Already set': 'مضبوط من قبل',
        'empty': 'فارغ',
        'Track is "{v}" now': 'رقم المقطع الآن: "{v}"',
        'Nothing to change': 'لا شيء للتغيير',
        'Error reading the folder': 'تعذّرت قراءة المجلد',
        'Rule removed': 'حُذفت القاعدة',

        // Editor
        'Select a file to edit its metadata': 'اختر ملفًا لتحرير بياناته',
        'Metadata for:': 'بيانات الملف:',
        'Enter new filename': 'اسم الملف الجديد',
        'Save': 'حفظ',
        'Reset': 'استعادة',
        'Loading metadata...': 'جارٍ تحميل البيانات…',
        'No album art': 'لا توجد صورة',
        'Upload': 'رفع صورة',
        'Apply to file': 'تطبيق على الملف',
        'Apply to folder': 'تطبيق على المجلد',
        'Delete': 'حذف',
        'Apply changes:': 'تطبيق التغييرات:',
        'Extended metadata fields': 'حقول إضافية',
        'Add new metadata field': 'إضافة حقل جديد',
        'Field name': 'اسم الحقل',
        'e.g., RATING, MOOD': 'مثل RATING أو MOOD',
        'Only letters, numbers, and underscores allowed': 'حروف وأرقام وشرطة سفلية فقط',
        'Content': 'المحتوى',
        'Enter initial value': 'القيمة',
        'Save to File': 'حفظ في الملف',
        'Save to Folder': 'حفظ في المجلد',
        'Cancel': 'إلغاء',
        'Save all fields to file': 'حفظ كل الحقول في الملف',
        'Click to view/edit': 'اضغط للعرض والتحرير',
        'Apply to': 'تطبيق على',
        'File': 'ملف',
        'Folder': 'مجلد',
        'Apply to folder?': 'تطبيق على المجلد؟',
        'Yes': 'نعم',
        'No': 'لا',
        'Unsupported Content type': 'نوع محتوى غير مدعوم',
        'Delete from:': 'حذف من:',
        'Delete field from:': 'حذف الحقل من:',
        'file': 'الملف',
        'folder': 'المجلد',

        // Standard fields
        'Title': 'العنوان',
        'Artist': 'الفنان',
        'Album': 'الألبوم',
        'Album Artist': 'فنان الألبوم',
        'Composer': 'الملحن',
        'Genre': 'التصنيف',
        'Track #': 'رقم المقطع',
        'Disc #': 'رقم القرص',
        'Year': 'السنة',
        'Enter title': 'العنوان',
        'Enter artist': 'الفنان',
        'Enter album': 'الألبوم',
        'Enter album artist': 'فنان الألبوم',
        'Enter composer': 'الملحن',
        'Enter genre': 'التصنيف',
        'Enter track number': 'رقم المقطع',
        'Enter CD number': 'رقم القرص',
        'Enter year': 'السنة',
        'Author (Album Artist)': 'المؤلف (فنان الألبوم)',
        'Author (Artist)': 'المؤلف (الفنان)',
        'Narrator (Composer)': 'الراوي (الملحن)',
        'Book Title (Album)': 'عنوان الكتاب (الألبوم)',

        // Button and error messages
        'Saving...': 'جارٍ الحفظ…',
        'Saved!': 'تم الحفظ',
        'Error': 'خطأ',
        'Applying...': 'جارٍ التطبيق…',
        'Applying to folder...': 'جارٍ التطبيق على المجلد…',
        'Deleting...': 'جارٍ الحذف…',
        'Deleted!': 'تم الحذف',
        'No art': 'لا صورة',
        'Album art not supported for this format': 'هذه الصيغة لا تدعم الصور',
        'Saving to file...': 'جارٍ الحفظ في الملف…',
        'Saved to file!': 'حُفظ في الملف',
        'Failed to save': 'تعذّر الحفظ',
        'Error saving field': 'تعذّر حفظ الحقل',
        'Failed to apply to folder': 'تعذّر التطبيق على المجلد',
        'Error applying to folder': 'تعذّر التطبيق على المجلد',
        'Renaming...': 'جارٍ إعادة التسمية…',
        'Renamed!': 'تمت إعادة التسمية',
        'Field name is required': 'اسم الحقل مطلوب',
        'Field name must be 50 characters or less': 'اسم الحقل 50 حرفًا على الأكثر',
        'Field name contains invalid characters': 'في اسم الحقل أحرف غير مسموح بها',
        'Field names cannot contain = or ~ characters': 'لا يجوز أن يحتوي اسم الحقل على = أو ~',
        'Field names must contain only letters, numbers, underscores, or spaces': 'اسم الحقل حروف وأرقام وشرطة سفلية ومسافات فقط',
        'Field already exists': 'الحقل موجود من قبل',
        'Failed to create field': 'تعذّر إنشاء الحقل',
        'Error creating field': 'تعذّر إنشاء الحقل',
        'Failed to delete field': 'تعذّر حذف الحقل',
        'Error deleting field from folder': 'تعذّر حذف الحقل من المجلد',
        'Error loading suggestions': 'تعذّر تحميل الاقتراحات',
        'No suggestions available': 'لا توجد اقتراحات',

        // History
        'Editing History': 'سجل التعديلات',
        'Clear all history': 'مسح السجل كله',
        'Clear History': 'مسح السجل',
        'Clearing...': 'جارٍ المسح…',
        'Loading history...': 'جارٍ تحميل السجل…',
        'Select an action to view details': 'اختر عملية لعرض تفاصيلها',
        'No editing history yet': 'لا توجد تعديلات بعد',
        'Error loading history': 'تعذّر تحميل السجل',
        'Error loading details': 'تعذّر تحميل التفاصيل',
        'Undo': 'تراجع',
        'Redo': 'إعادة',
        'Action Type': 'نوع العملية',
        'Changes': 'التغييرات',
        'Rename Details': 'إعادة التسمية',
        'Album Art Change': 'تغيير الصورة',
        'Replaced existing album art': 'استُبدلت الصورة',
        'Added new album art': 'أُضيفت صورة جديدة',
        'Removed album art': 'حُذفت الصورة',
        'Are you sure you want to clear all editing history? This action cannot be undone.': 'هل تريد مسح سجل التعديلات كله؟ لا يمكن التراجع عن ذلك.',
        'metadata change': 'تعديل بيانات',
        'clear field': 'تفريغ حقل',
        'album art change': 'تغيير صورة',
        'album art delete': 'حذف صورة',
        'batch metadata': 'تعديل مجلد',
        'batch album art': 'صورة لمجلد',
        'delete field': 'حذف حقل',
        'batch delete field': 'حذف حقل من مجلد',
        'create field': 'إنشاء حقل',
        'batch create field': 'إنشاء حقل في مجلد',
        'file rename': 'إعادة تسمية ملف',

        // Help
        'Navigation': 'التنقل',
        'Navigate items': 'التنقل بين العناصر',
        'Jump pages': 'صفحة لأعلى أو لأسفل',
        'Expand / Load': 'فتح / تحميل',
        'Play file': 'تشغيل الملف',
        'Switch panes': 'التبديل بين الأقسام',
        'Editing': 'التحرير',
        'Edit field': 'تحرير حقل',
        'Exit edit': 'إنهاء التحرير',
        'Delete field': 'حذف حقل',
        'Save to file': 'حفظ في الملف',
        'Navigate to': 'انتقل إلى',
        'Save to folder': 'حفظ في المجلد',
        'Sorting': 'الترتيب',
        'Reverse sort': 'عكس الترتيب',
        'General': 'عام',
        'Cancel / Close': 'إلغاء / إغلاق',
        'Toggle theme': 'تبديل المظهر',
        'Renaming': 'إعادة التسمية',
        'Rename file': 'إعادة تسمية ملف',
        'to name →': 'إلى الاسم ثم',
        'Rename folder': 'إعادة تسمية مجلد',
        'View on GitHub': 'عرض على GitHub',

        // Long-text editor
        'Enter field content...': 'محتوى الحقل…',
        'Field content editor': 'محرر محتوى الحقل',
        'Apply changes to current file': 'تطبيق التغييرات على هذا الملف',
        'Apply changes to all files in folder': 'تطبيق التغييرات على كل ملفات المجلد',
        'Reset to original content': 'استعادة المحتوى الأصلي',
        'Cancel and close': 'إلغاء وإغلاق',

        // Title from filename
        'Title from filename': 'العنوان من اسم الملف',
        "Set this file's title from its filename": 'جعل اسم الملف عنوانًا لهذا الملف',
        "Set every file's title in this folder from its filename": 'جعل اسم كل ملف في هذا المجلد عنوانًا له',
        'Set the title of every file in this folder from its filename?': 'هل تجعل اسم كل ملف في هذا المجلد عنوانًا له؟'
    };

    // Messages with numbers or names in them. Counts go after a colon so no plural forms are needed.
    const AR_PATTERNS = [
        [/^Sort by: (.+)$/, (m, name) => 'ترتيب حسب: ' + (AR[name] || name)],
        [/^Applied to (\d+) files!$/, 'طُبّق على الملفات: $1'],
        [/^Numbered (\d+) file\(s\)$/, 'رُقّمت الملفات: $1'],
        [/^Set (\d+) track number\(s\)$/, 'تعيين أرقام المقاطع: $1'],
        [/^Tagged (\d+) file\(s\), (\d+) pending$/, 'وُسمت الملفات: $1، والمنتظرة: $2'],
        [/^Tagged (\d+) file\(s\)$/, 'وُسمت الملفات: $1'],
        [/^Folder rule: (.+)$/, 'قاعدة المجلد: $1'],
        [/^Could not number (\d+) file\(s\):\n([\s\S]*)$/, 'تعذّر ترقيم الملفات: $1\n$2'],
        [/^Could not set the title of (\d+) file\(s\):\n([\s\S]*)$/, 'تعذّر تعيين عنوان الملفات: $1\n$2'],
        [/^Folder rule could not tag (\d+) file\(s\):\n([\s\S]*)$/, 'تعذّر على قاعدة المجلد وسم الملفات: $1\n$2'],
        [/^Files Affected \((\d+)\)$/, 'الملفات المتأثرة ($1)'],
        [/^Field: (.+)$/, 'الحقل: $1'],
        [/^\.\.\.and (\d+) more files$/, '…وملفات أخرى: $1'],
        [/^(\w+) format does not support this field$/, 'صيغة $1 لا تدعم هذا الحقل'],
        [/^(\w+) format does not support embedded album art$/, 'صيغة $1 لا تدعم الصور المضمّنة'],
        [/^Album art not supported for (\w+)$/, 'صيغة $1 لا تدعم الصور'],
        [/^Enter (.+)$/, 'أدخل $1']
    ];

    function detectLang() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved === 'ar' || saved === 'en') return saved;
        } catch (e) {
            // storage blocked: fall back to the browser language
        }
        return /^ar\b/i.test(navigator.language || '') ? 'ar' : 'en';
    }

    const lang = detectLang();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';

    /**
     * Translate an English UI string; {name} placeholders are filled from vars.
     */
    function t(text, vars) {
        let out = text;
        if (lang === 'ar' && typeof text === 'string') {
            if (Object.prototype.hasOwnProperty.call(AR, text)) {
                out = AR[text];
            } else {
                for (const [pattern, replacement] of AR_PATTERNS) {
                    if (pattern.test(text)) {
                        out = text.replace(pattern, replacement);
                        break;
                    }
                }
            }
        }
        if (vars) {
            out = out.replace(/\{(\w+)\}/g, (m, key) => (key in vars ? vars[key] : m));
        }
        return out;
    }

    /**
     * Translate the text and title/placeholder/aria-label attributes under root.
     * Elements marked data-no-i18n (key caps, for example) are left alone.
     */
    function translateTree(root) {
        if (lang === 'en') return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(node => {
            const parent = node.parentElement;
            if (!parent || parent.closest('script, style, [data-no-i18n]')) return;
            const raw = node.nodeValue;
            const key = raw.trim().replace(/\s+/g, ' ');
            if (!key) return;
            const translated = t(key);
            if (translated !== key) node.nodeValue = raw.replace(raw.trim(), () => translated);
        });
        root.querySelectorAll('[title], [placeholder], [aria-label]').forEach(el => {
            if (el.closest('[data-no-i18n]')) return;
            ['title', 'placeholder', 'aria-label'].forEach(attr => {
                const value = el.getAttribute(attr);
                if (value) el.setAttribute(attr, t(value));
            });
        });
    }

    function setLang(next) {
        if (next === lang) return;
        try {
            localStorage.setItem(STORAGE_KEY, next);
        } catch (e) {
            return;  // cannot remember the choice, so a reload would not change anything
        }
        // shortcut: reloads the page (unsaved edits are lost); switch live if that ever matters
        location.reload();
    }

    document.addEventListener('DOMContentLoaded', () => {
        translateTree(document.body);
        document.querySelectorAll('.lang-switch [data-lang]').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
            button.addEventListener('click', () => setLang(button.dataset.lang));
        });
    });

    window.MetadataRemote.I18n = { lang, t, translateTree, setLang };
})();
