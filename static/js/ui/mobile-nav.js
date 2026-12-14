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
 * Phone layout: one pane at a time (folders → files → editor).
 *
 * CSS shows the pane named by body[data-mobile-view] ("files" or "editor";
 * none means folders) when the screen is 760px wide or less. Tapping a folder
 * that has audio files opens the files screen, tapping a file opens the editor,
 * and the back buttons and the phone's back gesture go back one screen.
 */

(function() {
    'use strict';

    window.MetadataRemote = window.MetadataRemote || {};
    window.MetadataRemote.UI = window.MetadataRemote.UI || {};

    const State = window.MetadataRemote.State;
    const phone = window.matchMedia('(max-width: 760px)');
    const fileList = document.getElementById('file-list');

    // A folder was tapped: open the files screen once its files have rendered
    let waitingForFiles = false;

    function currentView() {
        return document.body.dataset.mobileView || 'folders';
    }

    function show(view) {
        if (view === 'folders') {
            delete document.body.dataset.mobileView;
        } else {
            document.body.dataset.mobileView = view;
        }
        if (view !== 'editor') {
            State.focusedPane = view;
        } else {
            document.querySelector('.metadata').scrollTop = 0;
        }
    }

    // One screen deeper; a history entry lets the back gesture return
    function push(view) {
        if (currentView() === view) return;
        show(view);
        history.pushState({ mobileView: view }, '');
    }

    function back(view) {
        if (history.state && history.state.mobileView) {
            history.back();  // popstate shows the previous screen
        } else {
            show(view);
        }
    }

    window.addEventListener('popstate', (e) => {
        show((e.state && e.state.mobileView) || 'folders');
    });

    // A reload starts on the folders screen, so drop a screen left over in history
    if (history.state && history.state.mobileView) {
        history.replaceState(null, '');
    }

    // Capture phase: the tree's click handler stops propagation
    document.addEventListener('click', (e) => {
        if (!phone.matches) return;

        const backButton = e.target.closest('[data-mobile-back]');
        if (backButton) {
            back(backButton.dataset.mobileBack);
            return;
        }

        if (e.target.closest('#folder-tree .tree-item-content') && !e.target.closest('.tree-rename-edit')) {
            waitingForFiles = true;
            return;
        }

        const fileItem = e.target.closest('#file-list li[data-filepath]');
        if (fileItem && !e.target.closest('.play-button')) {
            push('editor');
        }
    }, true);

    // Folders with only subfolders stay on the folders screen (the tap expands them)
    new MutationObserver(() => {
        if (!waitingForFiles || !fileList.firstElementChild) return;
        waitingForFiles = false;
        if (phone.matches && fileList.querySelector('li[data-filepath]')) {
            push('files');
        }
    }).observe(fileList, { childList: true });

    window.MetadataRemote.UI.MobileNav = { show, push, back };
})();
