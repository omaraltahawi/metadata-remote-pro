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
 * UI Utility Functions for Metadata Remote
 * General UI helpers and formatting utilities
 */

(function() {
    // Create namespace if it doesn't exist
    window.MetadataRemote = window.MetadataRemote || {};
    window.MetadataRemote.UI = window.MetadataRemote.UI || {};
    
    window.MetadataRemote.UI.Utilities = {
        /**
         * Show status message (legacy function - kept for compatibility)
         * @param {string} message - Status message
         * @param {string} type - Status type
         */
        showStatus(message, type) {
            // Legacy function - kept for compatibility but hidden - status is now hidden by CSS
            const t = window.MetadataRemote.I18n.t;
            message = t(message);
            const status = document.getElementById('status');
            if (status) {
                status.textContent = message;
                status.className = `status ${type}`;
            }
            
            // For errors, also show an alert since the status element is hidden
            if (type === 'error') {
                alert(`${t('Error')}: ${message}`);
            }
        },
    
        /**
         * Hide status message (legacy function - kept for compatibility)
         */
        hideStatus() {
            // Legacy function - kept for compatibility
            const status = document.getElementById('status');
            status.style.display = 'none';
        },
    
        /**
         * Enable or disable all form inputs and buttons
         * @param {boolean} enabled - Whether to enable or disable
         */
        setFormEnabled(enabled) {
            const inputs = document.querySelectorAll('#metadata-form input');
            const buttons = document.querySelectorAll('button');
            
            inputs.forEach(input => input.disabled = !enabled);
            buttons.forEach(button => {
                // Skip history panel buttons
                if (button.classList.contains('history-btn') || 
                    button.classList.contains('history-clear-btn')) {
                    return;
                }
                if (!button.classList.contains('btn-status') || !button.classList.contains('processing')) {
                    // Don't re-enable buttons that are disabled due to format restrictions
                    if (enabled && button.title && button.title.includes('does not support embedded album art')) {
                        return; // Skip re-enabling this button
                    }
                    button.disabled = !enabled;
                }
            });
        },
    
        /**
         * Get format badge HTML with visual indicators
         * @param {string} filename - The filename
         * @returns {string} HTML string for format badge
         */
        getFormatBadge(filename) {
            const ext = filename.split('.').pop().toUpperCase();
            let badgeHtml = `<span class="format-badge">${ext}</span>`;
            // WAV and WavPack: few standard fields and no embedded art
            if (ext === 'WAV' || ext === 'WV') {
                const note = window.MetadataRemote.I18n.t('limited metadata, no album art');
                badgeHtml += `<span class="format-warn" title="${note}" aria-label="${note}">⚠</span>`;
            }
            return badgeHtml;
        },

        /**
         * Normalize text for filter matching, so "الف" finds "ألف".
         * Same rules as Lucene's Arabic normalizer: alef forms → ا, ى → ي, ة → ه,
         * and diacritics (tashkeel) and tatweel removed.
         * @param {string} text - Text to normalize
         * @returns {string} Normalized, lowercased text
         */
        normalizeForSearch(text) {
            return text.toLowerCase()
                .replace(/[ً-ٰٟـ]/g, '')
                .replace(/[آأإٱ]/g, 'ا')
                .replace(/ى/g, 'ي')
                .replace(/ة/g, 'ه');
        }
    };
})();
