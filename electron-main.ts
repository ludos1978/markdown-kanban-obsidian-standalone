import { app, BrowserWindow, ipcMain, dialog, Menu, shell } from 'electron';
import * as path from 'path';
import { promises as fs } from 'fs';
import * as chokidar from 'chokidar';
import { MarkdownKanbanParser } from './src/markdownParser';
import { BoardOperations } from './src/standalone/boardOperationsStandalone';
const ConfigManager = require('./config-manager');

class ElectronKanbanApp {
    constructor() {
        this.mainWindow = null;
        // TypeScript parser uses static methods
        this.parser = MarkdownKanbanParser;
        this.boardOperations = new BoardOperations();
        this.configManager = new ConfigManager();
        this.currentDocument = null;
        this.currentBoard = null;
        this.config = null;
        this.undoStack = [];
        this.redoStack = [];
        this.fileWatcher = null;
        this.isUpdatingFromApp = false;

        this.setupApp();
        this.setupIPC();
    }

    setupApp() {
        // Handle app ready
        app.whenReady().then(() => {
            this.createWindow();
            this.createMenu();

            // Load file from command line argument if provided
            const args = process.argv.slice(2);
            console.log('All arguments:', args);
            
            // Find the actual markdown file (skip node-specific args like -r, register flags, etc.)
            const fileArg = args.find(arg => 
                !arg.startsWith('-') && 
                !arg.includes('ts-node') && 
                !arg.includes('register') &&
                !arg.includes('transpile-only') &&
                arg.endsWith('.md')
            );
            
            if (fileArg) {
                console.log('Loading file from command line:', fileArg);
                setTimeout(() => {
                    this.loadFile(path.resolve(fileArg));
                }, 500);
            }
        });

        // Handle window closed
        app.on('window-all-closed', () => {
            if (process.platform !== 'darwin') {
                app.quit();
            }
        });

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) {
                this.createWindow();
            }
        });

        // Handle file open from OS
        app.on('open-file', (event, filePath) => {
            event.preventDefault();
            if (this.mainWindow) {
                this.loadFile(filePath);
            }
        });
    }

    createWindow() {
        this.mainWindow = new BrowserWindow({
            width: 1200,
            height: 800,
            minWidth: 800,
            minHeight: 600,
            icon: path.join(__dirname, 'imgs/logo.png'),
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                enableRemoteModule: false,
                preload: path.join(__dirname, 'electron-preload.js')
            }
        });

        // Load the HTML file
        this.mainWindow.loadFile('public/index.html');

        // Open DevTools for debugging (disabled for now)
        // this.mainWindow.webContents.openDevTools();
        
        // Add debugging for main process
        this.mainWindow.webContents.on('did-finish-load', () => {
            console.log('Window loaded successfully');
        });
        
        // Forward renderer console messages to main process
        this.mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
            console.log(`[RENDERER ${level}]:`, message);
            if (line && sourceId) {
                console.log(`  at ${sourceId}:${line}`);
            }
        });

        // Handle window closed
        this.mainWindow.on('closed', () => {
            this.mainWindow = null;
            if (this.fileWatcher) {
                this.fileWatcher.close();
                this.fileWatcher = null;
            }
        });
    }

    createMenu() {
        const template = [
            {
                label: 'File',
                submenu: [
                    {
                        label: 'Open...',
                        accelerator: 'CmdOrCtrl+O',
                        click: () => this.openFileDialog()
                    },
                    {
                        label: 'Save',
                        accelerator: 'CmdOrCtrl+S',
                        click: () => this.saveFile()
                    },
                    { type: 'separator' },
                    {
                        label: 'Quit',
                        accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
                        click: () => app.quit()
                    }
                ]
            },
            {
                label: 'Edit',
                submenu: [
                    {
                        label: 'Undo',
                        accelerator: 'CmdOrCtrl+Z',
                        click: () => this.undo()
                    },
                    {
                        label: 'Redo',
                        accelerator: 'CmdOrCtrl+Y',
                        click: () => this.redo()
                    }
                ]
            },
            {
                label: 'View',
                submenu: [
                    { role: 'reload' },
                    { role: 'forceReload' },
                    { role: 'toggleDevTools' },
                    { type: 'separator' },
                    { role: 'resetZoom' },
                    { role: 'zoomIn' },
                    { role: 'zoomOut' },
                    { type: 'separator' },
                    { role: 'togglefullscreen' }
                ]
            }
        ];

        const menu = Menu.buildFromTemplate(template);
        Menu.setApplicationMenu(menu);
    }

    setupIPC() {
        // Handle file operations
        ipcMain.handle('load-file', async (event, filePath) => {
            return await this.loadFile(filePath);
        });

        ipcMain.handle('save-file', async (event) => {
            return await this.saveFile();
        });

        ipcMain.handle('update-board', async (event, newBoard) => {
            return await this.updateBoard(newBoard);
        });

        // Handle undo/redo
        ipcMain.handle('undo', async (event) => {
            return this.undo();
        });

        ipcMain.handle('redo', async (event) => {
            return this.redo();
        });

        // Handle file dialogs
        ipcMain.handle('open-file-dialog', async (event) => {
            return await this.openFileDialog();
        });

        ipcMain.handle('search-files', async (event, query) => {
            return await this.searchFiles(query);
        });

        // Handle configuration
        ipcMain.handle('get-config', async (event) => {
            return await this.getConfig();
        });
        
        ipcMain.handle('update-config', async (event, updates) => {
            return await this.updateConfig(updates);
        });
        
        ipcMain.handle('open-config-file', async (event) => {
            return await this.openConfigFile();
        });

        // Handle links
        ipcMain.handle('open-link', async (event, linkPath) => {
            return await this.openLink(linkPath);
        });
    }

    async loadFile(filePath) {
        console.log('loadFile called with:', filePath);
        try {
            console.log('Reading file...');
            const content = await fs.readFile(filePath, 'utf8');
            console.log('File read successfully, content length:', content.length);
            
            this.currentDocument = {
                path: filePath,
                content: content,
                isDirty: false
            };

            // Parse markdown to board
            console.log('Parsing markdown...');
            this.currentBoard = this.parser.parseMarkdown(content);
            console.log('Board parsed:', this.currentBoard);
            
            // Update window title
            this.mainWindow.setTitle(`Kanban: ${path.basename(filePath)}`);
            
            // Setup file watcher
            this.setupFileWatcher(filePath);
            
            // Send to renderer
            console.log('Sending board-loaded event to renderer...');
            this.mainWindow.webContents.send('board-loaded', {
                board: this.currentBoard,
                filePath: filePath,
                fileName: path.basename(filePath)
            });

            // Send file info
            const stats = await fs.stat(filePath);
            console.log('Sending file-info event to renderer...');
            this.mainWindow.webContents.send('file-info', {
                path: filePath,
                name: path.basename(filePath),
                dir: path.dirname(filePath),
                size: stats.size,
                modified: stats.mtime
            });

            console.log('loadFile completed successfully');
            return { success: true, filePath };

        } catch (error) {
            console.error('Failed to load file:', error);
            this.mainWindow.webContents.send('error', `Failed to load file: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    async saveFile() {
        if (!this.currentDocument || !this.currentBoard) {
            return { success: false, error: 'No file loaded' };
        }

        try {
            this.isUpdatingFromApp = true;
            const markdown = this.parser.generateMarkdown(this.currentBoard);
            await fs.writeFile(this.currentDocument.path, markdown, 'utf8');
            
            this.currentDocument.content = markdown;
            this.currentDocument.isDirty = false;
            
            this.mainWindow.webContents.send('file-saved', {
                filePath: this.currentDocument.path
            });

            this.mainWindow.webContents.send('board-updated', { isDirty: false });

            // Reset flag after a short delay to avoid race condition with file watcher
            setTimeout(() => {
                this.isUpdatingFromApp = false;
            }, 100);

            return { success: true };

        } catch (error) {
            console.error('Failed to save file:', error);
            this.mainWindow.webContents.send('error', `Failed to save file: ${error.message}`);
            this.isUpdatingFromApp = false;
            return { success: false, error: error.message };
        }
    }

    async updateBoard(newBoard) {
        if (!this.currentDocument) {
            return { success: false, error: 'No file loaded' };
        }

        try {
            // Save current state for undo
            this.undoStack.push({
                board: JSON.parse(JSON.stringify(this.currentBoard)),
                content: this.currentDocument.content
            });

            // Clear redo stack
            this.redoStack = [];

            // Update board
            this.currentBoard = newBoard;
            this.currentDocument.isDirty = true;

            // Update window title to show dirty state
            const fileName = path.basename(this.currentDocument.path);
            this.mainWindow.setTitle(`Kanban: ${fileName} •`);

            this.mainWindow.webContents.send('board-updated', { isDirty: true });

            return { success: true };

        } catch (error) {
            console.error('Failed to update board:', error);
            return { success: false, error: error.message };
        }
    }

    undo() {
        if (this.undoStack.length === 0) {
            this.mainWindow.webContents.send('info', 'Nothing to undo');
            return { success: false };
        }

        // Save current state to redo stack
        this.redoStack.push({
            board: JSON.parse(JSON.stringify(this.currentBoard)),
            content: this.currentDocument.content
        });

        // Restore previous state
        const previousState = this.undoStack.pop();
        this.currentBoard = previousState.board;
        this.currentDocument.content = previousState.content;

        // Send to renderer
        this.mainWindow.webContents.send('board-loaded', {
            board: this.currentBoard
        });

        return { success: true };
    }

    redo() {
        if (this.redoStack.length === 0) {
            this.mainWindow.webContents.send('info', 'Nothing to redo');
            return { success: false };
        }

        // Save current state to undo stack
        this.undoStack.push({
            board: JSON.parse(JSON.stringify(this.currentBoard)),
            content: this.currentDocument.content
        });

        // Restore next state
        const nextState = this.redoStack.pop();
        this.currentBoard = nextState.board;
        this.currentDocument.content = nextState.content;

        // Send to renderer
        this.mainWindow.webContents.send('board-loaded', {
            board: this.currentBoard
        });

        return { success: true };
    }

    async openFileDialog() {
        console.log('openFileDialog called');
        try {
            const result = await dialog.showOpenDialog(this.mainWindow, {
                properties: ['openFile'],
                filters: [
                    { name: 'Markdown files', extensions: ['md', 'markdown'] },
                    { name: 'All files', extensions: ['*'] }
                ]
            });

            console.log('Dialog result:', result);

            if (!result.canceled && result.filePaths.length > 0) {
                await this.loadFile(result.filePaths[0]);
                return { success: true, filePath: result.filePaths[0] };
            }

            return { success: false, canceled: true };

        } catch (error) {
            console.error('Open file dialog error:', error);
            return { success: false, error: error.message };
        }
    }

    async searchFiles(query) {
        try {
            const cwd = this.currentDocument ? 
                path.dirname(this.currentDocument.path) : 
                process.cwd();
            
            const files = await this.findMarkdownFiles(cwd, query);
            
            return {
                success: true,
                files: files.map(f => ({
                    path: f,
                    name: path.basename(f),
                    dir: path.dirname(f)
                }))
            };

        } catch (error) {
            console.error('Search files error:', error);
            return { success: false, error: error.message };
        }
    }

    async findMarkdownFiles(dir, pattern, depth = 0) {
        if (depth > 5) return [];

        const files = [];
        try {
            const entries = await fs.readdir(dir, { withFileTypes: true });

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
        } catch (error) {
            console.error(`Error reading directory ${dir}:`, error);
        }

        return files;
    }

    async openLink(linkPath) {
        if (this.currentDocument) {
            const docDir = path.dirname(this.currentDocument.path);
            const fullPath = path.resolve(docDir, linkPath);
            
            try {
                await fs.access(fullPath);
                await this.loadFile(fullPath);
                return { success: true };
            } catch (error) {
                // If file doesn't exist, try to open with system default
                shell.openPath(fullPath);
                return { success: true };
            }
        }
        return { success: false, error: 'No current document' };
    }

    async getConfig() {
        if (!this.config) {
            this.config = await this.configManager.loadConfig();
        }
        return this.config;
    }
    
    async updateConfig(updates) {
        try {
            this.config = await this.configManager.updateConfig(updates);
            return { success: true, config: this.config };
        } catch (error) {
            console.error('Failed to update config:', error);
            return { success: false, error: error.message };
        }
    }
    
    async openConfigFile() {
        try {
            const configPath = this.configManager.getConfigPath();
            await shell.openPath(configPath);
            return { success: true, path: configPath };
        } catch (error) {
            console.error('Failed to open config file:', error);
            return { success: false, error: error.message };
        }
    }

    setupFileWatcher(filePath) {
        // Close existing watcher
        if (this.fileWatcher) {
            this.fileWatcher.close();
        }

        this.fileWatcher = chokidar.watch(filePath, {
            persistent: true,
            ignoreInitial: true
        });

        this.fileWatcher.on('change', async () => {
            if (this.isUpdatingFromApp) {
                return; // Ignore changes we made ourselves
            }

            try {
                const content = await fs.readFile(filePath, 'utf8');
                const board = this.parser.parseMarkdown(content);
                
                this.currentDocument.content = content;
                this.currentBoard = board;
                
                this.mainWindow.webContents.send('file-changed', {
                    board: board,
                    content: content
                });

            } catch (error) {
                console.error('File watch error:', error);
            }
        });
    }
}

// Create the app
new ElectronKanbanApp();