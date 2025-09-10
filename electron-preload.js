const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
    // File operations
    loadFile: (filePath) => ipcRenderer.invoke('load-file', filePath),
    saveFile: () => ipcRenderer.invoke('save-file'),
    updateBoard: (board) => ipcRenderer.invoke('update-board', board),
    
    // Undo/Redo
    undo: () => ipcRenderer.invoke('undo'),
    redo: () => ipcRenderer.invoke('redo'),
    
    // File dialogs and search
    openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
    searchFiles: (query) => ipcRenderer.invoke('search-files', query),
    
    // Configuration
    getConfig: () => ipcRenderer.invoke('get-config'),
    
    // Links
    openLink: (path) => ipcRenderer.invoke('open-link', path),
    
    // Event listeners (safe way to listen to main process events)
    onBoardLoaded: (callback) => ipcRenderer.on('board-loaded', callback),
    onBoardUpdated: (callback) => ipcRenderer.on('board-updated', callback),
    onFileSaved: (callback) => ipcRenderer.on('file-saved', callback),
    onFileChanged: (callback) => ipcRenderer.on('file-changed', callback),
    onFileInfo: (callback) => ipcRenderer.on('file-info', callback),
    onError: (callback) => ipcRenderer.on('error', callback),
    onInfo: (callback) => ipcRenderer.on('info', callback),
    
    // Remove listeners
    removeListener: (channel, callback) => ipcRenderer.removeListener(channel, callback),
    removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
});

// Legacy compatibility: provide a simple vscode-like API for existing code
contextBridge.exposeInMainWorld('vscode', {
    postMessage: (message) => {
        // Convert VSCode-style messages to Electron IPC calls
        // Handle both command and type formats from original extension
        const command = message.command || message.type;
        switch (command) {
            case 'loadFile':
                return ipcRenderer.invoke('load-file', message.path);
            case 'saveFile':
                return ipcRenderer.invoke('save-file');
            case 'updateBoard':
                return ipcRenderer.invoke('update-board', message.board);
            case 'undo':
                return ipcRenderer.invoke('undo');
            case 'redo':
                return ipcRenderer.invoke('redo');
            case 'openFileDialog':
            case 'selectFile': // Original extension uses 'selectFile'
                return ipcRenderer.invoke('open-file-dialog');
            case 'searchFiles':
                return ipcRenderer.invoke('search-files', message.query);
            case 'getConfig':
                return ipcRenderer.invoke('get-config');
            case 'openLink':
                return ipcRenderer.invoke('open-link', message.path);
            default:
                console.warn('Unknown vscode command:', command);
        }
    }
});