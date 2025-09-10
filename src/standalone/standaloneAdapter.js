// Adapter to run the Kanban board in standalone mode

const path = require('path');
const fs = require('fs');
const { MarkdownKanbanParser } = require('./markdownParserStandalone');
const { BoardOperations } = require('./boardOperationsStandalone');
const vscode = require('./vscodeShims');

class StandaloneKanbanAdapter {
    constructor(websocket) {
        this.ws = websocket;
        this.parser = new MarkdownKanbanParser();
        this.boardOperations = new BoardOperations();
        this.currentDocument = null;
        this.currentBoard = null;
        this.undoStack = [];
        this.redoStack = [];
        
        this.setupMessageHandlers();
    }
    
    setupMessageHandlers() {
        this.ws.on('message', async (message) => {
            try {
                const data = JSON.parse(message);
                await this.handleMessage(data);
            } catch (error) {
                this.sendError(error.message);
            }
        });
    }
    
    async handleMessage(data) {
        switch (data.command) {
            case 'loadFile':
                await this.loadFile(data.path);
                break;
                
            case 'updateBoard':
                await this.updateBoard(data.board);
                break;
                
            case 'saveFile':
                await this.saveFile();
                break;
                
            case 'undo':
                this.undo();
                break;
                
            case 'redo':
                this.redo();
                break;
                
            case 'searchFiles':
                await this.searchFiles(data.query);
                break;
                
            case 'openLink':
                await this.openLink(data.path);
                break;
                
            case 'getConfig':
                this.sendConfig();
                break;
                
            default:
                this.sendError(`Unknown command: ${data.command}`);
        }
    }
    
    async loadFile(filePath) {
        try {
            const content = fs.readFileSync(filePath, 'utf8');
            this.currentDocument = new vscode.TextDocument(filePath, content);
            
            // Parse the markdown to extract kanban board
            const board = this.parser.parseMarkdown(content);
            this.currentBoard = board;
            
            // Send board data to client
            this.ws.send(JSON.stringify({
                command: 'loadBoard',
                board: board,
                filePath: filePath,
                fileName: path.basename(filePath)
            }));
            
            // Send file info
            this.sendFileInfo(filePath);
            
        } catch (error) {
            this.sendError(`Failed to load file: ${error.message}`);
        }
    }
    
    async updateBoard(newBoard) {
        if (!this.currentDocument) {
            this.sendError('No file loaded');
            return;
        }
        
        try {
            // Save current state for undo
            this.undoStack.push({
                board: JSON.parse(JSON.stringify(this.currentBoard)),
                content: this.currentDocument.getText()
            });
            
            // Clear redo stack when new change is made
            this.redoStack = [];
            
            // Convert board back to markdown
            const newContent = this.parser.boardToMarkdown(newBoard);
            
            // Update document
            this.currentDocument._content = newContent;
            this.currentDocument.isDirty = true;
            this.currentBoard = newBoard;
            
            // Send update confirmation
            this.ws.send(JSON.stringify({
                command: 'boardUpdated',
                isDirty: true
            }));
            
        } catch (error) {
            this.sendError(`Failed to update board: ${error.message}`);
        }
    }
    
    async saveFile() {
        if (!this.currentDocument) {
            this.sendError('No file loaded');
            return;
        }
        
        try {
            await this.currentDocument.save();
            
            this.ws.send(JSON.stringify({
                command: 'fileSaved',
                filePath: this.currentDocument.uri.fsPath
            }));
            
        } catch (error) {
            this.sendError(`Failed to save file: ${error.message}`);
        }
    }
    
    undo() {
        if (this.undoStack.length === 0) {
            this.ws.send(JSON.stringify({
                command: 'info',
                message: 'Nothing to undo'
            }));
            return;
        }
        
        // Save current state to redo stack
        this.redoStack.push({
            board: JSON.parse(JSON.stringify(this.currentBoard)),
            content: this.currentDocument.getText()
        });
        
        // Restore previous state
        const previousState = this.undoStack.pop();
        this.currentBoard = previousState.board;
        this.currentDocument._content = previousState.content;
        
        // Send updated board to client
        this.ws.send(JSON.stringify({
            command: 'loadBoard',
            board: this.currentBoard
        }));
    }
    
    redo() {
        if (this.redoStack.length === 0) {
            this.ws.send(JSON.stringify({
                command: 'info',
                message: 'Nothing to redo'
            }));
            return;
        }
        
        // Save current state to undo stack
        this.undoStack.push({
            board: JSON.parse(JSON.stringify(this.currentBoard)),
            content: this.currentDocument.getText()
        });
        
        // Restore next state
        const nextState = this.redoStack.pop();
        this.currentBoard = nextState.board;
        this.currentDocument._content = nextState.content;
        
        // Send updated board to client
        this.ws.send(JSON.stringify({
            command: 'loadBoard',
            board: this.currentBoard
        }));
    }
    
    async searchFiles(query) {
        try {
            const cwd = process.cwd();
            const files = await this.findMarkdownFiles(cwd, query);
            
            this.ws.send(JSON.stringify({
                command: 'searchResults',
                files: files.map(f => ({
                    path: f,
                    name: path.basename(f),
                    dir: path.dirname(f)
                }))
            }));
            
        } catch (error) {
            this.sendError(`Search failed: ${error.message}`);
        }
    }
    
    async findMarkdownFiles(dir, pattern, depth = 0) {
        if (depth > 5) return []; // Limit search depth
        
        const files = [];
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            
            if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
                const subFiles = await this.findMarkdownFiles(fullPath, pattern, depth + 1);
                files.push(...subFiles);
            } else if (entry.isFile() && entry.name.endsWith('.md')) {
                if (!pattern || entry.name.toLowerCase().includes(pattern.toLowerCase())) {
                    files.push(fullPath);
                }
            }
        }
        
        return files;
    }
    
    async openLink(linkPath) {
        // Resolve the path relative to current document
        if (this.currentDocument) {
            const docDir = path.dirname(this.currentDocument.uri.fsPath);
            const fullPath = path.resolve(docDir, linkPath);
            
            if (fs.existsSync(fullPath)) {
                await this.loadFile(fullPath);
            } else {
                this.sendError(`File not found: ${fullPath}`);
            }
        }
    }
    
    sendFileInfo(filePath) {
        const stats = fs.statSync(filePath);
        
        this.ws.send(JSON.stringify({
            command: 'fileInfo',
            info: {
                path: filePath,
                name: path.basename(filePath),
                dir: path.dirname(filePath),
                size: stats.size,
                modified: stats.mtime
            }
        }));
    }
    
    sendConfig() {
        // Send configuration
        const config = vscode.workspace.getConfiguration('markdown-kanban');
        
        this.ws.send(JSON.stringify({
            command: 'config',
            config: {
                enableBackups: config.get('enableBackups', true),
                backupInterval: config.get('backupInterval', 15),
                backupLocation: config.get('backupLocation', 'same-folder'),
                maxBackupsPerFile: config.get('maxBackupsPerFile', 10),
                openLinksInNewTab: config.get('openLinksInNewTab', false),
                whitespace: config.get('whitespace', '4px'),
                maxRowHeight: config.get('maxRowHeight', 0),
                showRowTags: config.get('showRowTags', false)
            }
        }));
    }
    
    sendError(message) {
        this.ws.send(JSON.stringify({
            command: 'error',
            message: message
        }));
    }
}

module.exports = { StandaloneKanbanAdapter };