// WebSocket client for standalone Kanban board

class KanbanWebSocketClient {
    constructor() {
        this.ws = null;
        this.board = null;
        this.isConnected = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000;
        
        this.connect();
    }
    
    connect() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}`;
        
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => {
            console.log('WebSocket connected');
            this.isConnected = true;
            this.reconnectAttempts = 0;
            
            // Request initial configuration
            this.send({ command: 'getConfig' });
            
            // Load file from URL parameter if present
            const urlParams = new URLSearchParams(window.location.search);
            const file = urlParams.get('file');
            if (file) {
                this.loadFile(file);
            }
        };
        
        this.ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this.handleMessage(data);
            } catch (error) {
                console.error('Failed to parse message:', error);
            }
        };
        
        this.ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
        
        this.ws.onclose = () => {
            console.log('WebSocket disconnected');
            this.isConnected = false;
            this.attemptReconnect();
        };
    }
    
    attemptReconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            console.log(`Reconnecting... (attempt ${this.reconnectAttempts})`);
            
            setTimeout(() => {
                this.connect();
            }, this.reconnectDelay * this.reconnectAttempts);
        } else {
            console.error('Max reconnection attempts reached');
            this.showError('Connection lost. Please refresh the page.');
        }
    }
    
    send(data) {
        if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(data));
        } else {
            console.error('WebSocket not connected');
        }
    }
    
    handleMessage(data) {
        switch (data.command) {
            case 'loadBoard':
                this.loadBoard(data.board, data.filePath, data.fileName);
                break;
                
            case 'boardUpdated':
                this.handleBoardUpdated(data.isDirty);
                break;
                
            case 'fileSaved':
                this.handleFileSaved(data.filePath);
                break;
                
            case 'fileInfo':
                this.updateFileInfo(data.info);
                break;
                
            case 'config':
                this.applyConfig(data.config);
                break;
                
            case 'searchResults':
                this.showSearchResults(data.files);
                break;
                
            case 'error':
                this.showError(data.message);
                break;
                
            case 'info':
                this.showInfo(data.message);
                break;
                
            default:
                console.warn('Unknown command:', data.command);
        }
    }
    
    loadFile(filePath) {
        this.send({
            command: 'loadFile',
            path: filePath
        });
    }
    
    saveFile() {
        this.send({
            command: 'saveFile'
        });
    }
    
    updateBoard(board) {
        this.board = board;
        this.send({
            command: 'updateBoard',
            board: board
        });
    }
    
    undo() {
        this.send({ command: 'undo' });
    }
    
    redo() {
        this.send({ command: 'redo' });
    }
    
    searchFiles(query) {
        this.send({
            command: 'searchFiles',
            query: query
        });
    }
    
    openLink(path) {
        this.send({
            command: 'openLink',
            path: path
        });
    }
    
    loadBoard(board, filePath, fileName) {
        this.board = board;
        
        // Update UI - call existing kanban board rendering functions
        if (typeof window.renderKanbanBoard === 'function') {
            window.renderKanbanBoard(board);
        }
        
        // Update file info
        if (fileName) {
            const fileNameElement = document.getElementById('file-name');
            if (fileNameElement) {
                fileNameElement.textContent = fileName;
            }
        }
    }
    
    handleBoardUpdated(isDirty) {
        // Update UI to show dirty state
        const saveButton = document.getElementById('save-btn');
        if (saveButton) {
            saveButton.classList.toggle('dirty', isDirty);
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
            <div class="dialog-content">
                <h3>Search Results</h3>
                <div class="file-list">
                    ${files.map(file => `
                        <div class="file-item" data-path="${file.path}">
                            <span class="file-name">${file.name}</span>
                            <span class="file-dir">${file.dir}</span>
                        </div>
                    `).join('')}
                </div>
                <button class="close-btn" onclick="this.parentElement.parentElement.remove()">Close</button>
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
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.classList.add('show');
        }, 10);
        
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
}

// Initialize WebSocket client when page loads
let kanbanClient;

document.addEventListener('DOMContentLoaded', () => {
    kanbanClient = new KanbanWebSocketClient();
    
    // Expose client globally for debugging
    window.kanbanClient = kanbanClient;
});

// Override vscode API calls with WebSocket calls
window.vscode = {
    postMessage: (message) => {
        if (kanbanClient && kanbanClient.isConnected) {
            kanbanClient.send(message);
        }
    }
};

// Handle keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
            case 's':
                e.preventDefault();
                kanbanClient.saveFile();
                break;
            case 'z':
                e.preventDefault();
                kanbanClient.undo();
                break;
            case 'y':
                e.preventDefault();
                kanbanClient.redo();
                break;
        }
    }
});