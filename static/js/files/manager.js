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
 * File Management Module for Metadata Remote
 * Handles file loading, metadata loading, and filename operations
 */

(function() {
    // Create namespace if it doesn't exist
    window.MetadataRemote = window.MetadataRemote || {};
    window.MetadataRemote.Files = window.MetadataRemote.Files || {};
    
    // Create shortcuts
    const State = window.MetadataRemote.State;
    const t = window.MetadataRemote.I18n.t;
    const API = window.MetadataRemote.API;
    const UIUtils = window.MetadataRemote.UI.Utilities;
    const AudioPlayer = window.MetadataRemote.Audio.Player;
    
    // Store callbacks that will be set during initialization
    let selectFileItemCallback = null;
    let showInferenceSuggestionsCallback = null;
    let hideInferenceSuggestionsCallback = null;
    
    window.MetadataRemote.Files.Manager = {
        /**
         * Initialize the files manager with required callbacks
         * @param {Object} callbacks - Object containing callback functions
         */
        init(callbacks) {
            selectFileItemCallback = callbacks.selectFileItem;
            showInferenceSuggestionsCallback = callbacks.showInferenceSuggestions;
            hideInferenceSuggestionsCallback = callbacks.hideInferenceSuggestions;
            
            // Set up the new file controls instead of the old filter box
            this.setupFileControls();
            this.setupHeaderPanel('files-rule-btn', 'folder-rule-panel', (panel) => {
                panel.querySelectorAll('[data-rule-field]').forEach(input => {
                    input.value = State.currentRule[input.dataset.ruleField] || '';
                });
                panel.querySelector('[data-rule-field]').focus();
                this.loadLibraryNames();
            }, () => this.saveFolderRule());
            document.getElementById('folder-rule-save').addEventListener('click', () => this.saveFolderRule());

            this.setupHeaderPanel('files-tracks-btn', 'surah-track-panel', () => this.previewSurahTracks());
            document.getElementById('surah-track-apply').addEventListener('click', () => this.applySurahTracks());

            document.getElementById('title-from-filename-file').addEventListener('click', (e) => this.titleFromFilename(e.currentTarget, false));
            document.getElementById('title-from-filename-folder').addEventListener('click', (e) => this.titleFromFilename(e.currentTarget, true));
        },

        /**
         * Set the title from the filename, for the open file or every file in its folder
         * (one undoable history entry; files whose title already matches are skipped)
         */
        async titleFromFilename(button, wholeFolder) {
            if (!State.currentFile) return;
            if (wholeFolder && !confirm(t('Set the title of every file in this folder from its filename?'))) return;
            const ButtonStatus = window.MetadataRemote.UI.ButtonStatus;
            const folder = State.currentFile.substring(0, State.currentFile.lastIndexOf('/'));  // '' for the music folder
            ButtonStatus.showButtonStatus(button, '', 'processing');
            try {
                const result = await API.titleFromFilename(wholeFolder ? folder : State.currentFile);
                if (result.filesUpdated) {
                    window.MetadataRemote.History.Manager.loadHistory();
                    // Show the new title (before the status below: loadFile clears all button statuses)
                    await this.loadFile(State.currentFile, State.selectedListItem);
                }
                ButtonStatus.showButtonStatus(button, '', result.errors.length ? 'warning' : 'success', 2000);
                if (result.errors.length) {
                    UIUtils.showStatus(`Could not set the title of ${result.errors.length} file(s):\n${result.errors.join('\n')}`, 'error');
                }
            } catch (err) {
                console.error('Error setting title from filename:', err);
                ButtonStatus.showButtonStatus(button, err.message || 'Error', 'error');
            }
        },

        /**
         * Set up the folder rule panel (📌 in the files header)
         */
        /**
         * Wire a files-header button (📌, 🔢) to its panel under the header.
         * Keys stay inside the panel, so Tab moves between its controls instead of
         * switching panes; Escape closes it; Enter in a box calls onSubmit.
         * Only one panel is open at a time.
         */
        setupHeaderPanel(buttonId, panelId, onOpen, onSubmit = null) {
            const button = document.getElementById(buttonId);
            const panel = document.getElementById(panelId);
            if (!button || !panel) return;

            button.addEventListener('click', () => {
                if (panel.classList.contains('active')) {
                    this.closeHeaderPanels();
                    return;
                }
                if (!State.selectedTreeItem) return;  // no folder open yet
                this.closeHeaderPanels(false);
                panel.classList.add('active');
                button.setAttribute('aria-expanded', 'true');
                onOpen(panel);
            });
            panel.querySelector('[data-panel-close]').addEventListener('click', () => this.closeHeaderPanels());

            panel.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                    e.preventDefault();
                    this.closeHeaderPanels();
                } else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && onSubmit) {
                    e.preventDefault();
                    onSubmit();
                }
            });
        },

        /**
         * Close the open files-header panel
         * @param {boolean} returnFocus - Move focus back to the panel's header button
         */
        closeHeaderPanels(returnFocus = true) {
            document.querySelectorAll('.files .folder-rule-panel.active').forEach(panel => {
                panel.classList.remove('active');
                const button = document.querySelector(`[aria-controls="${panel.id}"]`);
                button.setAttribute('aria-expanded', 'false');
                if (returnFocus) button.focus();
            });
        },

        /**
         * Offer the artist names already used in the library in the rule's artist boxes
         */
        async loadLibraryNames() {
            try {
                const data = await API.getLibraryNames();
                const list = document.getElementById('library-names');
                list.replaceChildren(...data.names.map(name => {
                    const option = document.createElement('option');
                    option.value = name;
                    return option;
                }));
            } catch (err) {
                console.error('Error loading library names:', err);  // suggestions are optional
            }
        },

        /**
         * Show the track numbers suggested from the surah names in the folder's filenames
         */
        async previewSurahTracks() {
            const list = document.getElementById('surah-track-list');
            const button = document.getElementById('surah-track-apply');
            list.textContent = t('Reading filenames...');
            button.disabled = true;
            try {
                const data = await API.previewSurahTracks(State.currentPath);
                list.replaceChildren();
                data.files.forEach(file => {
                    const name = document.createElement('span');
                    name.className = 'surah-track-file';
                    name.textContent = file.file;
                    const result = document.createElement('span');
                    if (!file.track) {
                        result.textContent = t('no surah name found');
                        result.className = 'surah-track-none';
                    } else {
                        result.textContent = `${file.track} · ${file.surah}` + (file.changed ? '' : ' ✓');
                        result.className = file.changed ? 'surah-track-new' : 'surah-track-same';
                        result.title = file.changed ? t('Track is "{v}" now', { v: file.current || t('empty') }) : t('Already set');
                    }
                    list.append(name, result);
                });
                const count = data.files.filter(f => f.changed).length;
                button.querySelector('.btn-status-content').textContent =
                    t(count ? `Set ${count} track number(s)` : 'Nothing to change');
                button.disabled = count === 0;
                (count ? button : document.querySelector('#surah-track-panel [data-panel-close]')).focus();
            } catch (err) {
                list.textContent = err.message || t('Error reading the folder');
            }
        },

        /**
         * Write the suggested track numbers (one undoable history entry)
         */
        async applySurahTracks() {
            const button = document.getElementById('surah-track-apply');
            const ButtonStatus = window.MetadataRemote.UI.ButtonStatus;
            const folderPath = State.currentPath;
            ButtonStatus.showButtonStatus(button, 'Saving...', 'processing');
            try {
                const result = await API.applySurahTracks(folderPath);
                window.MetadataRemote.History.Manager.loadHistory();
                // Refresh what's on screen first: loadFile clears all button statuses
                const openFolder = State.currentFile && State.currentFile.substring(0, State.currentFile.lastIndexOf('/'));
                if (result.filesUpdated && openFolder === folderPath && State.selectedListItem) {
                    await this.loadFile(State.currentFile, State.selectedListItem);
                }
                await this.previewSurahTracks();
                ButtonStatus.showButtonStatus(button, `Numbered ${result.filesUpdated} file(s)`,
                    result.errors.length ? 'warning' : 'success', 4000);
                if (result.errors.length) {
                    UIUtils.showStatus(`Could not number ${result.errors.length} file(s):\n${result.errors.join('\n')}`, 'error');
                }
            } catch (err) {
                console.error('Error setting track numbers:', err);
                ButtonStatus.showButtonStatus(button, err.message || 'Error', 'error');
            }
        },

        /**
         * Highlight the 📌 button when the open folder has a rule
         */
        updateRuleButton() {
            const button = document.getElementById('files-rule-btn');
            if (!button) return;
            const values = Object.values(State.currentRule);
            button.classList.toggle('active', values.length > 0);
            button.title = t(values.length
                ? `Folder rule: ${values.join(', ')}`
                : 'Folder rule: tag every file in this folder');
        },

        /**
         * Save the folder rule from the panel and apply it to the files already there
         */
        async saveFolderRule() {
            const button = document.getElementById('folder-rule-save');
            const ButtonStatus = window.MetadataRemote.UI.ButtonStatus;
            const folderPath = State.currentPath;
            const fields = {};
            document.querySelectorAll('#folder-rule-panel [data-rule-field]').forEach(input => {
                fields[input.dataset.ruleField] = input.value.trim();
            });

            ButtonStatus.showButtonStatus(button, 'Saving...', 'processing');
            try {
                const result = await API.saveFolderRule(folderPath, fields);
                const hasRule = Object.keys(result.rule).length > 0;
                window.MetadataRemote.Navigation.Tree.setRuleBadge(folderPath, hasRule);
                if (folderPath !== State.currentPath) return;  // another folder was opened meanwhile
                State.currentRule = result.rule;
                this.updateRuleButton();

                if (result.filesUpdated) {
                    window.MetadataRemote.History.Manager.loadHistory();
                    // Show the new values if the open file is in this folder
                    // (before the status below: loadFile clears all button statuses)
                    const openFolder = State.currentFile && State.currentFile.substring(0, State.currentFile.lastIndexOf('/'));
                    if (openFolder === folderPath && State.selectedListItem) {
                        await this.loadFile(State.currentFile, State.selectedListItem);
                    }
                }

                let message = hasRule ? `Tagged ${result.filesUpdated} file(s)` : 'Rule removed';
                // Files changed in the last 30 s (maybe still copying) are tagged by the next scan
                if (result.filesPending) message += `, ${result.filesPending} pending`;
                ButtonStatus.showButtonStatus(button, message, result.errors.length ? 'warning' : 'success', 4000);
                if (result.errors.length) {
                    UIUtils.showStatus(`Folder rule could not tag ${result.errors.length} file(s):\n${result.errors.join('\n')}`, 'error');
                }
            } catch (err) {
                console.error('Error saving folder rule:', err);
                ButtonStatus.showButtonStatus(button, err.message || 'Error', 'error');
            }
        },

        /**
         * One-line summary of a file's audio properties
         * @param {Object} info - audio_info from the metadata response
         * @returns {string} e.g. "3:42 · 44.1 kHz · 16-bit · stereo · 912 kbps · 25.3 MB"
         */
        formatAudioInfo(info) {
            const parts = [];
            if (info.length) {
                const total = Math.round(info.length);
                const h = Math.floor(total / 3600);
                const m = Math.floor((total % 3600) / 60);
                const s = String(total % 60).padStart(2, '0');
                parts.push(h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`);
            }
            if (info.codec) parts.push(info.codec);
            if (info.sample_rate) parts.push(`${info.sample_rate / 1000} kHz`);
            if (info.bits_per_sample) parts.push(`${info.bits_per_sample}-bit`);
            if (info.channels) parts.push({ 1: 'mono', 2: 'stereo' }[info.channels] || `${info.channels} channels`);
            if (info.bitrate) parts.push(`${Math.round(info.bitrate / 1000)} kbps`);
            if (info.size) parts.push(this.formatFileSize(info.size));
            return parts.join(' · ');
        },
        
        /**
         * Set up filter and sort controls for files pane
         */
        setupFileControls() {
            // Filter button toggle
            const filterBtn = document.getElementById('files-filter-btn');
            const filterContainer = document.getElementById('files-filter');
            const filterInput = document.getElementById('files-filter-input');
            
            if (filterBtn && filterContainer && filterInput) {
                filterBtn.addEventListener('click', () => {
                    const isActive = filterContainer.classList.contains('active');
                    
                    // Close any open sort dropdown
                    document.getElementById('files-sort-dropdown').classList.remove('active');
                    State.activeSortDropdown = null;
                    
                    filterContainer.classList.toggle('active');
                    filterBtn.classList.toggle('active');
                    State.activeFilterPane = isActive ? null : 'files';
                    
                    if (!isActive) {
                        filterInput.focus();
                        State.focusedPane = 'files';
                    }
                });
                
                // Filter input handler
                filterInput.addEventListener('input', (e) => {
                    State.filesFilter = e.target.value;
                    // Re-render the file list with the new filter
                    this.renderFileList();
                });
            }
            
            // Sort field button
            const sortBtn = document.getElementById('files-sort-btn');
            const sortDropdown = document.getElementById('files-sort-dropdown');
            const sortDirection = document.getElementById('files-sort-direction');
            const sortIndicator = document.getElementById('files-sort-indicator');
            
            if (sortBtn && sortDropdown) {
                sortBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    
                    // Close filter if open
                    filterContainer.classList.remove('active');
                    filterBtn.classList.remove('active');
                    State.activeFilterPane = null;
                    
                    const isActive = sortDropdown.classList.contains('active');
                    sortDropdown.classList.toggle('active');
                    State.activeSortDropdown = isActive ? null : 'files';
                    State.focusedPane = 'files';
                });
                
                // Sort direction toggle
                sortDirection.addEventListener('click', (e) => {
                    e.stopPropagation();
                    State.filesSort.direction = State.filesSort.direction === 'asc' ? 'desc' : 'asc';
                    this.updateSortUI();
                    this.renderFileList();
                });
                
                // Sort options
                sortDropdown.querySelectorAll('.sort-option').forEach(option => {
                    option.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const sortBy = option.dataset.sort;
                        
                        // Use smart defaults for direction based on field
                        State.filesSort.method = sortBy;
                        // Date and size typically start descending (newest/largest first)
                        State.filesSort.direction = (sortBy === 'date' || sortBy === 'size') ? 'desc' : 'asc';
                        
                        this.updateSortUI();
                        this.renderFileList();
                        sortDropdown.classList.remove('active');
                        State.activeSortDropdown = null;
                    });
                });
            }
            
            // Close dropdowns on outside click
            document.addEventListener('click', (e) => {
                if (!e.target.closest('#files-sort-dropdown') && !e.target.closest('#files-sort-btn')) {
                    sortDropdown.classList.remove('active');
                    if (State.activeSortDropdown === 'files') {
                        State.activeSortDropdown = null;
                    }
                }
            });
        },
        
        /**
         * Update the sort UI to reflect current state
         */
        updateSortUI() {
            const sortBtn = document.getElementById('files-sort-btn');
            const sortIndicator = document.getElementById('files-sort-indicator');
            const sortDropdown = document.getElementById('files-sort-dropdown');
            
            if (!sortBtn || !sortIndicator || !sortDropdown) return;
            
            // Update button title
            const fieldNames = {
                name: 'Name',
                date: 'Date',
                type: 'Type',
                size: 'Size'
            };
            sortBtn.title = t(`Sort by: ${fieldNames[State.filesSort.method] || 'Name'}`);
            
            // Update direction indicator
            sortIndicator.textContent = State.filesSort.direction === 'asc' ? '▲' : '▼';
            
            // Update active option in dropdown
            sortDropdown.querySelectorAll('.sort-option').forEach(option => {
                option.classList.toggle('active', option.dataset.sort === State.filesSort.method);
            });
        },

        /**
         * Format file size in human-readable format
         * @param {number} bytes - Size in bytes
         * @returns {string} Formatted size
         */
        formatFileSize(bytes) {
            if (bytes === 0) return '0 B';
            const k = 1024;
            const sizes = ['B', 'KB', 'MB', 'GB'];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
        },
        
        /**
         * Format Unix timestamp to readable date
         * @param {number} timestamp - Unix timestamp
         * @returns {string} Formatted date
         */
        formatDate(timestamp) {
            if (!timestamp) return 'Unknown';
            const date = new Date(timestamp * 1000);
            return date.toLocaleDateString();
        },
        
        /**
         * Load and display files in a folder
         * @param {string} folderPath - Path to the folder
         */
        async loadFiles(folderPath) {
            State.currentPath = folderPath;
            document.getElementById('file-count').textContent = t('(loading...)');
            
            AudioPlayer.stopPlayback();
            
            try {
                const data = await API.loadFiles(folderPath);

                // Store the raw file data
                State.currentFiles = data.files;
                State.currentRule = data.rule || {};
                this.closeHeaderPanels(false);
                this.updateRuleButton();
                
                // Update count before filtering
                document.getElementById('file-count').textContent = `(${data.files.length})`;
                
                // Render the file list (which will apply filtering and sorting)
                this.renderFileList();
                
                // Update sort UI to reflect current state
                this.updateSortUI();
                
            } catch (err) {
                console.error('Error loading files:', err);
                State.currentRule = {};
                this.updateRuleButton();
                UIUtils.showStatus('Error loading files', 'error');
                document.getElementById('file-count').textContent = t('(error)');
            }
        },
        
        /**
         * Sort files based on current sort settings
         * @param {Array} files - Files to sort
         * @returns {Array} Sorted files
         */
        sortFiles(files) {
            return [...files].sort((a, b) => {
                let aVal, bVal;
                
                switch (State.filesSort.method) {
                    case 'name':
                        aVal = a.name.toLowerCase();
                        bVal = b.name.toLowerCase();
                        break;
                    case 'date':
                        // Need to get file dates from backend
                        // For now, use 0 as placeholder
                        aVal = a.date || 0;
                        bVal = b.date || 0;
                        break;
                    case 'type':
                        const aExt = a.name.split('.').pop().toLowerCase();
                        const bExt = b.name.split('.').pop().toLowerCase();
                        aVal = aExt;
                        bVal = bExt;
                        break;
                    case 'size':
                        // Need to get file sizes from backend
                        // For now, use 0 as placeholder
                        aVal = a.size || 0;
                        bVal = b.size || 0;
                        break;
                    default:
                        aVal = a.name.toLowerCase();
                        bVal = b.name.toLowerCase();
                }
                
                if (State.filesSort.direction === 'asc') {
                    return aVal > bVal ? 1 : -1;
                } else {
                    return aVal < bVal ? 1 : -1;
                }
            });
        },
        
        /**
         * Sort and render files (called from UI controls)
         */
        sortAndRenderFiles() {
            this.renderFileList();
        },
        
        /**
         * Render the file list with current filter and sort settings
         */
        renderFileList() {
            const list = document.getElementById('file-list');
            list.innerHTML = '';
            
            if (!State.currentFiles || State.currentFiles.length === 0) {
                const li = document.createElement('li');
                li.textContent = t('No audio files found');
                li.className = 'file-list-empty';
                list.appendChild(li);
                return;
            }
            
            // Apply filter
            const filterValue = UIUtils.normalizeForSearch(State.filesFilter).trim();
            let filteredFiles = State.currentFiles;
            
            if (filterValue.length > 0) {
                filteredFiles = State.currentFiles.filter(file => 
                    UIUtils.normalizeForSearch(file.name).includes(filterValue)
                );
            }
            
            // Update file count to show filtered count
            document.getElementById('file-count').textContent = `(${filteredFiles.length})`;
            
            // Apply sorting
            const sortedFiles = this.sortFiles(filteredFiles);
            
            // Render each file
            sortedFiles.forEach(file => {
                const li = document.createElement('li');
                li.dataset.filepath = file.path;
                
                const fileInfo = document.createElement('div');
                fileInfo.className = 'file-info';
                
                const nameDiv = document.createElement('div');
                nameDiv.className = 'file-name';
                nameDiv.appendChild(document.createTextNode(file.name));
                
                // Add format badge
                const badgeHtml = UIUtils.getFormatBadge(file.name);
                nameDiv.insertAdjacentHTML('beforeend', badgeHtml);
                
                fileInfo.appendChild(nameDiv);

                // Show date or size when sorted by those fields
                if (State.filesSort.method === 'date' || State.filesSort.method === 'size') {
                    const metaDiv = document.createElement('div');
                    metaDiv.className = 'file-meta';
                    
                    if (State.filesSort.method === 'date' && file.date) {
                        metaDiv.textContent = this.formatDate(file.date);
                    } else if (State.filesSort.method === 'size' && file.size) {
                        metaDiv.textContent = this.formatFileSize(file.size);
                    }
                    
                    fileInfo.appendChild(metaDiv);
                }
                
                if (file.folder !== '.') {
                    const folderDiv = document.createElement('div');
                    folderDiv.className = 'file-folder';
                    folderDiv.textContent = file.folder;
                    fileInfo.appendChild(folderDiv);
                }
                
                li.appendChild(fileInfo);
                
                const playButton = document.createElement('div');
                playButton.className = 'play-button';
                playButton.innerHTML = '<span class="play-icon">▶</span><span class="pause-icon">❚❚</span><span class="play-spinner"></span>';
                
                const isWMA = file.name.toLowerCase().endsWith('.wma');
                
                if (isWMA) {
                    playButton.classList.add('disabled');
                    playButton.disabled = true;
                    playButton.title = t('WMA playback not supported in browsers');
                } else {
                    playButton.onclick = (e) => {
                        e.stopPropagation();
                        AudioPlayer.togglePlayback(file.path, playButton);
                    };
                }
                li.appendChild(playButton);
                
                li.onclick = (e) => {
                    if (!e.target.closest('.play-button')) {
                        this.loadFile(file.path, li);
                    }
                };
                list.appendChild(li);
            });
        },

        /**
         * Load metadata for a specific file
         * @param {string} filepath - Path to the file
         * @param {HTMLElement} listItem - The list item element
         */
        async loadFile(filepath, listItem) {
            // Increment request ID to track this as the latest request
            const requestId = ++State.loadFileRequestId;
            
            // Stop any current playback when selecting a different file
            AudioPlayer.stopPlayback();
            
            // Hide all inference suggestions
            const fields = ['title', 'artist', 'album', 'albumartist', 'date', 'genre', 'composer', 'track', 'disc'];
            fields.forEach(field => {
                if (window.MetadataRemote.Metadata.Inference) {
                    window.MetadataRemote.Metadata.Inference.hideInferenceSuggestions(field);
                }
            });
            
            // Clean up TransitionController monitoring for all fields
            if (window.MetadataRemote.Metadata.TransitionController) {
                window.MetadataRemote.Metadata.TransitionController.stopAllMonitoring();
            }
            
            if (State.loadFileDebounceTimer) {
                clearTimeout(State.loadFileDebounceTimer);
                State.loadFileDebounceTimer = null;
            }
            
            selectFileItemCallback(listItem);
            
            State.currentFile = filepath;
            State.originalFilename = filepath.split('/').pop();
            document.getElementById('current-filename').textContent = State.originalFilename;
            document.getElementById('audio-info').textContent = '';
            document.getElementById('no-file-message').style.display = 'none';
            document.getElementById('metadata-section').style.display = 'block';
            
            // Show loading indicator
            document.getElementById('metadata-loading-indicator').style.display = 'flex';
            document.getElementById('metadata-content-wrapper').style.display = 'none';

            // Clear all button statuses when loading a new file
            window.MetadataRemote.UI.ButtonStatus.clearAllButtonStatuses();
            
            this.cancelFilenameEdit();
            UIUtils.hideStatus();
            
            document.querySelectorAll('.apply-field-controls').forEach(controls => {
                controls.classList.remove('visible');
            });
            
            if (listItem.classList.contains('keyboard-focus')) {
                UIUtils.showStatus('Loading metadata...', 'success');
            }
            
            State.currentAlbumArt = null;
            State.pendingAlbumArt = null;
            
            UIUtils.setFormEnabled(false);
            
            try {
                const data = await API.getMetadata(filepath);
                
                if (requestId !== State.loadFileRequestId) {
                    // A newer request has been made, discard this response
                    return;
                }
                    State.originalMetadata = {
                        title: data.title || '',
                        artist: data.artist || '',
                        album: data.album || '',
                        albumartist: data.albumartist || '',
                        date: data.date || '',
                        genre: data.genre || '',
                        composer: data.composer || '',
                        track: data.track || '',
                        disc: data.disc || ''
                    };
                    
                    
                    // Store all fields data if available, but don't overwrite standard fields
                    if (data.all_fields) {
                        const standardFields = ['title', 'artist', 'album', 'albumartist', 'date', 'genre', 'composer', 'track', 'disc'];
                        Object.entries(data.all_fields).forEach(([fieldId, fieldInfo]) => {
                            if (fieldInfo.value !== undefined && fieldInfo.value !== null) {
                                // Only store non-standard fields to avoid overwriting standard field values
                                if (!standardFields.includes(fieldId)) {
                                    State.originalMetadata[fieldId] = fieldInfo.value;
                                }
                            }
                        });
                    }
                    
                    // Standard field values will be set when fields are rendered
                    // Just ensure metadata is properly stored in State
                    State.metadata = data;
                    document.getElementById('audio-info').textContent = this.formatAudioInfo(data.audio_info || {});
                
                // Render dynamic fields
                if (window.MetadataRemote.Metadata && window.MetadataRemote.Metadata.Editor) {
                    window.MetadataRemote.Metadata.Editor.renderMetadataFields(data);
                }
                
                // Hide loading indicator and show content
                document.getElementById('metadata-loading-indicator').style.display = 'none';
                document.getElementById('metadata-content-wrapper').style.display = '';
                
                // Handle format limitations
                const formatLimitations = data.formatLimitations || {};
                const format = data.format || '';
                
                // Show format-specific warnings
                if (formatLimitations.hasLimitedMetadata) {
                    UIUtils.showStatus(`Note: ${format.toUpperCase()} files have limited metadata support`, 'warning');
                    
                    // Disable unsupported fields
                    if (data.supportedFields) {
                        const allFields = ['title', 'artist', 'album', 'albumartist', 'date', 'genre', 'composer', 'track', 'disc'];
                        allFields.forEach(field => {
                            const input = document.getElementById(field);
                            const controls = document.querySelector(`.apply-field-controls[data-field="${field}"]`);
                            
                            if (!input) {
                                return;
                            }
                            
                            if (!data.supportedFields.includes(field)) {
                                input.disabled = true;
                                input.style.opacity = '0.5';
                                input.title = t(`${format.toUpperCase()} format does not support this field`);
                                if (controls) {
                                    controls.style.display = 'none';
                                }
                            } else {
                                input.disabled = false;
                                input.style.opacity = '1';
                                input.title = '';
                                if (controls) {
                                    controls.style.display = '';
                                }
                            }
                        });
                    }
                }
                
                // Handle album art
                const artDisplay = document.getElementById('art-display');
                const deleteBtn = document.querySelector('.delete-art-btn');
                const saveImageBtn = document.querySelector('.save-image-btn');
                const applyFolderBtn = document.querySelector('.apply-folder-btn');
                const uploadBtn = document.querySelector('.upload-btn');
                
                // Only handle album art if elements exist
                if (!artDisplay) {
                    console.error('Album art display element not found!');
                } else {
                
                // Check if format supports album art
                if (!formatLimitations.supportsAlbumArt) {
                    artDisplay.innerHTML = `<div class="album-art-placeholder" style="opacity: 0.5;">${t(`Album art not supported for ${format.toUpperCase()}`)}</div>`;
                    if (deleteBtn) deleteBtn.style.display = 'none';
                    if (saveImageBtn) saveImageBtn.style.display = 'none';
                    if (applyFolderBtn) applyFolderBtn.style.display = 'none';
                    if (uploadBtn) {
                        uploadBtn.disabled = true;
                        uploadBtn.style.opacity = '0.5';
                        uploadBtn.title = t(`${format.toUpperCase()} format does not support embedded album art`);
                    }
                } else {
                    if (uploadBtn) {
                        uploadBtn.disabled = false;
                        uploadBtn.style.opacity = '1';
                        uploadBtn.title = '';
                    }
                    
                    if (data.hasArt && data.art) {
                        State.currentAlbumArt = data.art;
                        const albumArtSrc = `data:image/jpeg;base64,${data.art}`;
                        // Calculate and display metadata
                        const AlbumArt = window.MetadataRemote.Metadata.AlbumArt;
                        if (AlbumArt && AlbumArt.displayAlbumArtWithMetadata) {
                            AlbumArt.displayAlbumArtWithMetadata(albumArtSrc, artDisplay);
                        } else {
                            // Fallback if module not loaded
                            artDisplay.innerHTML = `<img src="${albumArtSrc}" class="album-art">`;
                        }
                        if (deleteBtn) deleteBtn.style.display = 'block';
                        if (saveImageBtn) saveImageBtn.style.display = 'none';
                        if (applyFolderBtn) applyFolderBtn.style.display = 'none';
                    } else {
                        artDisplay.innerHTML = `<div class="album-art-placeholder">${t('No album art')}</div>`;
                        if (deleteBtn) deleteBtn.style.display = 'none';
                        if (saveImageBtn) saveImageBtn.style.display = 'none';
                        if (applyFolderBtn) applyFolderBtn.style.display = 'none';
                    }
                }
                } // Close the else block for artDisplay check
                
                UIUtils.setFormEnabled(true);
                
                if (listItem.classList.contains('keyboard-focus')) {
                    UIUtils.hideStatus();
                }
            } catch (err) {
                // Check if this is still the most recent request before showing error
                if (requestId === State.loadFileRequestId) {
                    console.error('Error loading metadata:', err);
                    UIUtils.showStatus('Error loading metadata', 'error');
                    UIUtils.setFormEnabled(true);
                    
                    // Hide loading indicator on error
                    document.getElementById('metadata-loading-indicator').style.display = 'none';
                    document.getElementById('metadata-content-wrapper').style.display = '';
                }
            }
        },
        
        /**
         * Cancel filename editing and restore display
         */
        cancelFilenameEdit() {
            document.getElementById('current-filename').style.display = 'inline';
            document.querySelector('.filename-edit').style.display = 'none';
        },
        
        /**
         * Reset filename input to original value
         */
        resetFilename() {
            document.getElementById('filename-input').value = State.originalFilename;
        },
        
        /**
         * Save the new filename
         * @param {Function} showButtonStatus - Callback to show button status
         * @param {Function} loadFilesCallback - Callback to reload files
         * @param {Function} loadHistoryCallback - Callback to reload history
         */
        async saveFilename(showButtonStatus, loadFilesCallback, loadHistoryCallback) {
            const button = document.querySelector('.filename-save');
            const newName = document.getElementById('filename-input').value.trim();
            if (!newName || newName === State.originalFilename) {
                this.cancelFilenameEdit();
                return;
            }
            
            UIUtils.setFormEnabled(false);
            showButtonStatus(button, 'Renaming...', 'processing');
            
            try {
                const result = await API.renameFile(State.currentFile, newName);
                
                if (result.status === 'success') {
                    State.currentFile = result.newPath;
                    State.originalFilename = newName;
                    document.getElementById('current-filename').textContent = newName;
                    this.cancelFilenameEdit();
                    showButtonStatus(button, 'Renamed!', 'success');
                    loadFilesCallback(State.currentPath);
                    loadHistoryCallback();
                    
                    // Restore focus to filename display after successful save
                    document.getElementById('current-filename').focus();
                } else {
                    showButtonStatus(button, result.error || 'Error', 'error');
                }
            } catch (err) {
                console.error('Error renaming file:', err);
                showButtonStatus(button, 'Error', 'error');
            }
            
            UIUtils.setFormEnabled(true);
        }
    };
})();
