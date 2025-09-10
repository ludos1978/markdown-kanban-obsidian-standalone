// Basic UI functions that were missing from the original webview

// Global variables
let kanbanConfig = {
    enableBackups: true,
    backupInterval: 15,
    backupLocation: 'same-folder',
    maxBackupsPerFile: 10,
    openLinksInNewTab: false,
    whitespace: '4px',
    maxRowHeight: 0,
    showRowTags: false
};

// File bar menu functions
function toggleFileBarMenu(event, button) {
    event.preventDefault();
    event.stopPropagation();
    
    const dropdown = button.parentNode.querySelector('.file-bar-menu-dropdown');
    const isVisible = dropdown.style.display === 'block';
    
    // Close all dropdowns first
    document.querySelectorAll('.file-bar-menu-dropdown').forEach(d => d.style.display = 'none');
    
    if (!isVisible) {
        dropdown.style.display = 'block';
    }
    
    // Close dropdown when clicking outside
    setTimeout(() => {
        const closeHandler = (e) => {
            if (!dropdown.contains(e.target) && !button.contains(e.target)) {
                dropdown.style.display = 'none';
                document.removeEventListener('click', closeHandler);
            }
        };
        document.addEventListener('click', closeHandler);
    }, 0);
}

// Action functions
function undo() {
    if (window.kanbanClient) {
        window.kanbanClient.undo();
    }
}

function redo() {
    if (window.kanbanClient) {
        window.kanbanClient.redo();
    }
}

function selectFile() {
    if (window.kanbanClient) {
        window.kanbanClient.openFileDialog();
    }
    
    // Close menu
    document.querySelectorAll('.file-bar-menu-dropdown').forEach(d => d.style.display = 'none');
}

function manualRefresh() {
    if (window.kanbanClient) {
        // In Electron, this could reload the current file
        window.kanbanClient.saveFile().then(() => {
            window.kanbanClient.showInfo('File refreshed');
        });
    }
}

// Layout functions
function setColumnWidth(width) {
    const root = document.documentElement;
    switch (width) {
        case 'small':
            root.style.setProperty('--column-width', '250px');
            break;
        case 'medium':
            root.style.setProperty('--column-width', '350px');
            break;
        case 'wide':
            root.style.setProperty('--column-width', '450px');
            break;
    }
    
    // Close menu
    document.querySelectorAll('.file-bar-menu-dropdown').forEach(d => d.style.display = 'none');
}

function setLayoutRows(rows) {
    const kanbanBoard = document.getElementById('kanban-board');
    if (kanbanBoard) {
        kanbanBoard.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
        kanbanBoard.setAttribute('data-rows', rows);
    }
    
    // Close menu
    document.querySelectorAll('.file-bar-menu-dropdown').forEach(d => d.style.display = 'none');
}

function setRowHeight(height) {
    const root = document.documentElement;
    root.style.setProperty('--row-height', height);
    
    // Close menu
    document.querySelectorAll('.file-bar-menu-dropdown').forEach(d => d.style.display = 'none');
}

// Column folding
function toggleAllColumns() {
    const columns = document.querySelectorAll('.kanban-column');
    const foldBtn = document.getElementById('global-fold-btn');
    const foldIcon = document.getElementById('global-fold-icon');
    
    let allFolded = true;
    let allUnfolded = true;
    
    columns.forEach(column => {
        const isFolded = column.classList.contains('folded');
        if (isFolded) allUnfolded = false;
        if (!isFolded) allFolded = false;
    });
    
    if (allUnfolded) {
        // Fold all
        columns.forEach(column => column.classList.add('folded'));
        foldBtn.className = 'global-fold-btn fold-all';
        foldIcon.textContent = '▷';
    } else {
        // Unfold all
        columns.forEach(column => column.classList.remove('folded'));
        foldBtn.className = 'global-fold-btn fold-none';
        foldIcon.textContent = '▽';
    }
}

// Sorting
function performSort() {
    // Basic sort implementation - could be enhanced
    const columns = document.querySelectorAll('.kanban-column');
    columns.forEach(column => {
        const cards = Array.from(column.querySelectorAll('.kanban-card'));
        cards.sort((a, b) => {
            const titleA = a.querySelector('.card-title')?.textContent || '';
            const titleB = b.querySelector('.card-title')?.textContent || '';
            return titleA.localeCompare(titleB);
        });
        
        const cardContainer = column.querySelector('.kanban-cards');
        if (cardContainer) {
            cards.forEach(card => cardContainer.appendChild(card));
        }
    });
}

// Font size toggle
function toggleCardFontSize() {
    const body = document.body;
    const currentSize = body.classList.contains('large-font') ? 'large' : 
                      body.classList.contains('small-font') ? 'small' : 'normal';
    
    body.classList.remove('large-font', 'small-font');
    
    switch (currentSize) {
        case 'normal':
            body.classList.add('small-font');
            break;
        case 'small':
            body.classList.add('large-font');
            break;
        case 'large':
        default:
            // Back to normal
            break;
    }
}

// Drag and drop handlers (basic implementations)
function handleEmptyCardDragStart(event) {
    event.dataTransfer.setData('text/plain', 'empty-card');
    event.dataTransfer.effectAllowed = 'copy';
}

function handleEmptyCardDragEnd(event) {
    // Reset any visual feedback
}

function handleClipboardMouseDown(event) {
    // Could check clipboard content here
}

function handleClipboardDragStart(event) {
    // Try to get clipboard content
    navigator.clipboard.readText().then(text => {
        event.dataTransfer.setData('text/plain', `clipboard:${text}`);
    }).catch(() => {
        event.dataTransfer.setData('text/plain', 'clipboard:');
    });
    event.dataTransfer.effectAllowed = 'copy';
}

function handleClipboardDragEnd(event) {
    hideClipboardPreview();
}

function showClipboardPreview() {
    const preview = document.getElementById('clipboard-preview');
    const body = document.getElementById('clipboard-preview-body');
    
    navigator.clipboard.readText().then(text => {
        body.textContent = text.substring(0, 200) + (text.length > 200 ? '...' : '');
        preview.style.display = 'block';
    }).catch(() => {
        body.textContent = 'No clipboard content available';
        preview.style.display = 'block';
    });
}

function hideClipboardPreview() {
    const preview = document.getElementById('clipboard-preview');
    preview.style.display = 'none';
}

// Search functionality (basic implementation)
const kanbanSearch = {
    isActive: false,
    
    handleSearchInput(event) {
        const query = event.target.value;
        // Basic search implementation
        console.log('Search:', query);
    },
    
    toggleCaseSensitive() {
        const btn = document.getElementById('search-case-btn');
        btn.classList.toggle('active');
    },
    
    toggleWholeWords() {
        const btn = document.getElementById('search-word-btn');
        btn.classList.toggle('active');
    },
    
    toggleRegex() {
        const btn = document.getElementById('search-regex-btn');
        btn.classList.toggle('active');
    },
    
    previousResult() {
        console.log('Previous search result');
    },
    
    nextResult() {
        console.log('Next search result');
    },
    
    closeSearch() {
        const panel = document.getElementById('search-panel');
        panel.style.display = 'none';
        this.isActive = false;
    }
};

// Placeholder for board rendering - this would need to be implemented based on the original VSCode extension
function renderKanbanBoard(board) {
    console.log('Rendering kanban board:', board);
    
    // Basic implementation to show we have data
    const fileNameEl = document.getElementById('file-name');
    if (fileNameEl && board.title) {
        fileNameEl.textContent = board.title || 'Kanban Board';
    }
    
    // This is where the full kanban board rendering would go
    // For now, just log the structure
    if (board.columns) {
        console.log(`Board has ${board.columns.length} columns:`);
        board.columns.forEach((col, i) => {
            console.log(`  Column ${i}: ${col.title} (${col.tasks.length} tasks)`);
        });
    }
}

// Add CSS for notifications if not already present
const style = document.createElement('style');
style.textContent = `
    .notification {
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        border-radius: 4px;
        z-index: 10000;
        max-width: 400px;
        word-wrap: break-word;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    
    .notification.info {
        background-color: #007bff;
        color: white;
    }
    
    .notification.error {
        background-color: #dc3545;
        color: white;
    }
    
    .search-results-dialog {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 10001;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    
    .dialog-overlay {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.5);
    }
    
    .dialog-content {
        background: white;
        border-radius: 8px;
        padding: 20px;
        max-width: 500px;
        max-height: 400px;
        overflow-y: auto;
        position: relative;
        box-shadow: 0 8px 32px rgba(0,0,0,0.3);
    }
    
    .dialog-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 15px;
        padding-bottom: 10px;
        border-bottom: 1px solid #eee;
    }
    
    .close-btn {
        background: none;
        border: none;
        font-size: 20px;
        cursor: pointer;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    
    .file-item {
        padding: 10px;
        border-bottom: 1px solid #eee;
        cursor: pointer;
        transition: background-color 0.2s;
    }
    
    .file-item:hover {
        background-color: #f5f5f5;
    }
    
    .file-name {
        font-weight: bold;
        display: block;
    }
    
    .file-dir {
        font-size: 0.9em;
        color: #666;
        margin-top: 2px;
        display: block;
    }
`;
document.head.appendChild(style);