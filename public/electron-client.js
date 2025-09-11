// Electron IPC client for Kanban board
console.log('electron-client.js loaded');

class ElectronKanbanClient {
    constructor() {
        this.board = null;
        this.isReady = false;
        
        this.setupEventListeners();
        this.initialize();
    }
    
    async initialize() {
        try {
            // Get initial configuration
            const config = await window.electronAPI.getConfig();
            this.applyConfig(config);
            
            this.isReady = true;
            console.log('Electron Kanban client ready');
            
        } catch (error) {
            console.error('Failed to initialize:', error);
        }
    }
    
    setupEventListeners() {
        if (!window.electronAPI) {
            console.error('Electron API not available');
            return;
        }
        
        console.log('Setting up Electron event listeners...');
        
        // Listen to main process events
        window.electronAPI.onBoardLoaded((event, data) => {
            console.log('Received board-loaded event:', data);
            this.loadBoard(data.board, data.filePath, data.fileName);
        });
        
        window.electronAPI.onBoardUpdated((event, data) => {
            this.handleBoardUpdated(data.isDirty);
        });
        
        window.electronAPI.onFileSaved((event, data) => {
            this.handleFileSaved(data.filePath);
        });
        
        window.electronAPI.onFileChanged((event, data) => {
            // File was changed externally
            this.loadBoard(data.board);
            this.showInfo('File was updated externally');
        });
        
        window.electronAPI.onFileInfo((event, data) => {
            this.updateFileInfo(data);
        });
        
        window.electronAPI.onError((event, message) => {
            this.showError(message);
        });
        
        window.electronAPI.onInfo((event, message) => {
            this.showInfo(message);
        });
    }
    
    async loadFile(filePath) {
        try {
            await window.electronAPI.loadFile(filePath);
        } catch (error) {
            this.showError(`Failed to load file: ${error.message}`);
        }
    }
    
    async saveFile() {
        try {
            // Get the current board state from the UI
            if (window.currentBoard) {
                // First update the board in the main process
                await window.electronAPI.updateBoard(window.currentBoard);
            }
            // Then save the file
            await window.electronAPI.saveFile();
        } catch (error) {
            this.showError(`Failed to save file: ${error.message}`);
        }
    }
    
    async updateBoard(board) {
        this.board = board;
        try {
            await window.electronAPI.updateBoard(board);
        } catch (error) {
            this.showError(`Failed to update board: ${error.message}`);
        }
    }
    
    async undo() {
        try {
            await window.electronAPI.undo();
        } catch (error) {
            this.showError(`Undo failed: ${error.message}`);
        }
    }
    
    async redo() {
        try {
            await window.electronAPI.redo();
        } catch (error) {
            this.showError(`Redo failed: ${error.message}`);
        }
    }
    
    async openFileDialog() {
        try {
            await window.electronAPI.openFileDialog();
        } catch (error) {
            this.showError(`Failed to open file: ${error.message}`);
        }
    }
    
    async searchFiles(query) {
        try {
            const result = await window.electronAPI.searchFiles(query);
            if (result.success) {
                this.showSearchResults(result.files);
            } else {
                this.showError(result.error || 'Search failed');
            }
        } catch (error) {
            this.showError(`Search failed: ${error.message}`);
        }
    }
    
    async openLink(path) {
        try {
            await window.electronAPI.openLink(path);
        } catch (error) {
            this.showError(`Failed to open link: ${error.message}`);
        }
    }
    
    loadBoard(board, filePath, fileName) {
        console.log('loadBoard called with:', { board, filePath, fileName });
        this.board = board;
        
        // Update UI - use original VSCode extension rendering system
        console.log('Setting currentBoard global variable...');
        
        // Force board to be valid if it has columns (be more lenient)
        if (board && board.columns && Array.isArray(board.columns) && board.columns.length > 0) {
            board.valid = true;
            console.log('Forced board to be valid - has columns:', board.columns.length);
        }
        
        // Initialize cache system properly (matching webview.js expectations)
        if (!window.cachedBoard) {
            window.cachedBoard = JSON.parse(JSON.stringify(board)); // Deep clone
            window.currentBoard = window.cachedBoard; // Keep for compatibility
            window.savedBoardState = JSON.parse(JSON.stringify(board)); // Reference for unsaved detection
            window.hasUnsavedChanges = false;
            console.log('Initialized board cache system');
        } else {
            // Always update the cached board when receiving updates from backend
            window.cachedBoard = JSON.parse(JSON.stringify(board)); 
            
            // If this is a save confirmation (no unsaved changes), update the saved reference
            if (!window.hasUnsavedChanges) {
                window.savedBoardState = JSON.parse(JSON.stringify(board));
            }
        }
        
        window.currentBoard = window.cachedBoard;
        currentBoard = window.cachedBoard; // Also set the local variable in boardRenderer.js
        
        console.log('About to call original renderBoard...');
        console.log('typeof renderBoard:', typeof renderBoard);
        
        // Use the original renderBoard function which includes all UI elements
        try {
            renderBoard();
            console.log('renderBoard called successfully');
        } catch (error) {
            console.error('Error calling renderBoard:', error);
            // Fallback to simplified rendering
            try {
                renderKanbanBoard(board);
                console.log('Fallback renderKanbanBoard called successfully');
                
                // Ensure cached board is available even in fallback mode
                window.cachedBoard = JSON.parse(JSON.stringify(board));
                window.currentBoard = window.cachedBoard;
                console.log('Ensured cached board is available in fallback mode');
            } catch (fallbackError) {
                console.error('Error calling fallback renderKanbanBoard:', fallbackError);
            }
        }
        
        // Update file info
        if (fileName) {
            const fileNameElement = document.getElementById('file-name');
            if (fileNameElement) {
                fileNameElement.textContent = fileName;
                console.log('Updated file name to:', fileName);
            } else {
                console.error('file-name element not found');
            }
        }
    }
    
    handleBoardUpdated(isDirty) {
        // Update UI to show dirty state
        const saveButton = document.getElementById('save-btn');
        if (saveButton) {
            saveButton.classList.toggle('dirty', isDirty);
        }
        
        // Update other UI elements that show dirty state
        const refreshBtn = document.getElementById('refresh-btn');
        if (refreshBtn) {
            refreshBtn.classList.toggle('dirty', isDirty);
        }
    }
    
    handleFileSaved(filePath) {
        this.showInfo('File saved successfully');
        this.handleBoardUpdated(false);
    }
    
    updateFileInfo(info) {
        // Update file info in UI
        const fileNameElement = document.getElementById('file-name');
        if (fileNameElement) {
            fileNameElement.textContent = info.name;
            fileNameElement.title = info.path;
        }
    }
    
    applyConfig(config) {
        // Apply configuration to UI
        window.kanbanConfig = config;
        
        // Update CSS variables if needed
        if (config.whitespace) {
            document.documentElement.style.setProperty('--kanban-whitespace', config.whitespace);
        }
    }
    
    showSearchResults(files) {
        // Create and show search results dialog
        const dialog = document.createElement('div');
        dialog.className = 'search-results-dialog';
        dialog.innerHTML = `
            <div class="dialog-overlay" onclick="this.parentElement.remove()"></div>
            <div class="dialog-content">
                <div class="dialog-header">
                    <h3>Search Results</h3>
                    <button class="close-btn" onclick="this.closest('.search-results-dialog').remove()">×</button>
                </div>
                <div class="file-list">
                    ${files.map(file => `
                        <div class="file-item" data-path="${file.path}">
                            <span class="file-name">${file.name}</span>
                            <span class="file-dir">${file.dir}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
        
        // Add click handlers
        dialog.querySelectorAll('.file-item').forEach(item => {
            item.addEventListener('click', () => {
                const path = item.dataset.path;
                this.loadFile(path);
                dialog.remove();
            });
        });
        
        document.body.appendChild(dialog);
    }
    
    showError(message) {
        console.error(message);
        this.showNotification(message, 'error');
    }
    
    showInfo(message) {
        console.log(message);
        this.showNotification(message, 'info');
    }
    
    showNotification(message, type = 'info') {
        // Remove existing notifications
        document.querySelectorAll('.notification').forEach(n => n.remove());
        
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        // Add styles for notifications
        Object.assign(notification.style, {
            position: 'fixed',
            top: '20px',
            right: '20px',
            padding: '12px 20px',
            backgroundColor: type === 'error' ? '#dc3545' : '#007bff',
            color: 'white',
            borderRadius: '4px',
            zIndex: '10000',
            transform: 'translateX(400px)',
            transition: 'transform 0.3s ease',
            maxWidth: '400px',
            wordWrap: 'break-word'
        });
        
        document.body.appendChild(notification);
        
        // Animate in
        setTimeout(() => {
            notification.style.transform = 'translateX(0)';
        }, 10);
        
        // Auto-remove after 4 seconds
        setTimeout(() => {
            notification.style.transform = 'translateX(400px)';
            setTimeout(() => notification.remove(), 300);
        }, 4000);
    }
}

// Initialize Electron client when page loads
let kanbanClient;

document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM loaded, checking for electronAPI...');
    console.log('window.electronAPI available:', !!window.electronAPI);
    console.log('window.electronAPI contents:', window.electronAPI);
    
    if (window.electronAPI) {
        console.log('Creating ElectronKanbanClient...');
        kanbanClient = new ElectronKanbanClient();
        
        // Expose client globally for debugging and compatibility
        window.kanbanClient = kanbanClient;
        
        // Restore saved theme (setTheme function needs to be implemented)
        // const savedTheme = localStorage.getItem('kanban-theme') || 'dark';
        // setTheme(savedTheme);
        
        // Provide legacy vscode API compatibility
        if (!window.vscode) {
            window.vscode = {
                postMessage: async (message) => {
                    // Handle both command and type formats from original extension
                    const command = message.command || message.type;
                    switch (command) {
                        case 'saveFile':
                            return kanbanClient.saveFile();
                        case 'updateBoard':
                            return kanbanClient.updateBoard(message.board);
                        case 'undo':
                            return kanbanClient.undo();
                        case 'redo':
                            return kanbanClient.redo();
                        case 'openFileDialog':
                        case 'selectFile': // Original extension uses 'selectFile'
                            return kanbanClient.openFileDialog();
                        case 'searchFiles':
                            return kanbanClient.searchFiles(message.query);
                        case 'openLink':
                            return kanbanClient.openLink(message.path);
                        case 'requestBoardUpdate':
                            // Original extension requests board update - we can ignore this in Electron
                            console.log('Ignoring requestBoardUpdate - board is already loaded');
                            return Promise.resolve();
                        case 'requestFileInfo':
                            // Original extension requests file info - we can ignore this in Electron  
                            console.log('Ignoring requestFileInfo - file info is already provided');
                            return Promise.resolve();
                        default:
                            console.warn('Unknown vscode command:', command, 'Full message:', message);
                    }
                }
            };
        }
    } else {
        console.warn('Running in browser mode - Electron API not available');
        // Fall back to WebSocket client if available
        if (typeof KanbanWebSocketClient !== 'undefined') {
            kanbanClient = new KanbanWebSocketClient();
            window.kanbanClient = kanbanClient;
        }
    }
});

// Handle keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (!kanbanClient) return;
    
    if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
            case 's':
                e.preventDefault();
                kanbanClient.saveFile();
                break;
            case 'o':
                e.preventDefault();
                kanbanClient.openFileDialog();
                break;
            case 'z':
                e.preventDefault();
                if (e.shiftKey) {
                    kanbanClient.redo();
                } else {
                    kanbanClient.undo();
                }
                break;
            case 'y':
                e.preventDefault();
                kanbanClient.redo();
                break;
        }
    }
});