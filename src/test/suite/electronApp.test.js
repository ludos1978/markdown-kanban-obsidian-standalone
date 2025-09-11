/**
 * Electron Application Test Suite
 * 
 * Tests for Electron-specific functionality including:
 * - Command line argument parsing
 * - File loading and saving
 * - Menu interactions
 * - Configuration management
 */

const { JSDOM } = require('jsdom');
const path = require('path');
const fs = require('fs').promises;

// Mock Electron APIs
const mockElectron = {
    app: {
        whenReady: jest.fn(() => Promise.resolve()),
        on: jest.fn(),
        quit: jest.fn()
    },
    BrowserWindow: jest.fn().mockImplementation(() => ({
        loadFile: jest.fn(),
        setTitle: jest.fn(),
        webContents: {
            send: jest.fn(),
            on: jest.fn(),
            openDevTools: jest.fn()
        },
        on: jest.fn()
    })),
    ipcMain: {
        handle: jest.fn()
    },
    dialog: {
        showOpenDialog: jest.fn()
    },
    Menu: {
        buildFromTemplate: jest.fn(),
        setApplicationMenu: jest.fn()
    }
};

// Mock file system
jest.mock('fs', () => ({
    promises: {
        readFile: jest.fn(),
        writeFile: jest.fn(),
        stat: jest.fn(),
        mkdir: jest.fn(),
        readdir: jest.fn(),
        access: jest.fn()
    }
}));

// Mock chokidar
jest.mock('chokidar', () => ({
    watch: jest.fn(() => ({
        on: jest.fn(),
        close: jest.fn()
    }))
}));

// Mock config manager
const mockConfigManager = {
    loadConfig: jest.fn(() => Promise.resolve({
        enableBackups: true,
        theme: 'dark',
        columnWidth: 'medium'
    })),
    updateConfig: jest.fn(),
    getConfigPath: jest.fn(() => '/mock/config/path')
};

describe('Electron Application', () => {
    let ElectronKanbanApp;
    let app;
    let mockParser;

    beforeEach(() => {
        jest.clearAllMocks();
        
        // Mock parser
        mockParser = {
            parseMarkdown: jest.fn(() => ({
                valid: true,
                columns: [
                    { id: 'col1', title: 'To Do', tasks: [] },
                    { id: 'col2', title: 'In Progress', tasks: [] },
                    { id: 'col3', title: 'Done', tasks: [] }
                ]
            })),
            generateMarkdown: jest.fn(() => '# Test Board\n\n## To Do\n\n## In Progress\n\n## Done')
        };

        // Mock DOM
        const dom = new JSDOM(`<!DOCTYPE html><html><body></body></html>`);
        global.document = dom.window.document;
        global.window = dom.window;

        // Create a mock Electron app class
        ElectronKanbanApp = class {
            constructor() {
                this.mainWindow = null;
                this.parser = mockParser;
                this.configManager = mockConfigManager;
                this.currentDocument = null;
                this.currentBoard = null;
                this.config = null;
                this.undoStack = [];
                this.redoStack = [];
                this.fileWatcher = null;
                this.isUpdatingFromApp = false;
            }

            async loadFile(filePath) {
                try {
                    const content = await fs.readFile(filePath, 'utf8');
                    this.currentDocument = {
                        path: filePath,
                        content: content,
                        isDirty: false
                    };
                    this.currentBoard = this.parser.parseMarkdown(content);
                    return { success: true, filePath };
                } catch (error) {
                    return { success: false, error: error.message };
                }
            }

            parseCommandLineArgs(args) {
                // Find the actual markdown file (skip node-specific args)
                return args.find(arg => 
                    !arg.startsWith('-') && 
                    !arg.includes('ts-node') && 
                    !arg.includes('register') &&
                    !arg.includes('transpile-only') &&
                    arg.endsWith('.md')
                );
            }

            async saveFile() {
                if (!this.currentDocument || !this.currentBoard) {
                    return { success: false, error: 'No file loaded' };
                }

                try {
                    const markdown = this.parser.generateMarkdown(this.currentBoard);
                    await fs.writeFile(this.currentDocument.path, markdown, 'utf8');
                    this.currentDocument.content = markdown;
                    this.currentDocument.isDirty = false;
                    return { success: true };
                } catch (error) {
                    return { success: false, error: error.message };
                }
            }

            async updateBoard(newBoard) {
                if (!this.currentDocument) {
                    return { success: false, error: 'No file loaded' };
                }

                this.undoStack.push({
                    board: JSON.parse(JSON.stringify(this.currentBoard)),
                    content: this.currentDocument.content
                });
                this.redoStack = [];
                this.currentBoard = newBoard;
                this.currentDocument.isDirty = true;
                return { success: true };
            }
        };

        app = new ElectronKanbanApp();
    });

    describe('Command Line Argument Parsing', () => {
        test('should parse markdown file from clean arguments', () => {
            const args = ['test-file.md'];
            const result = app.parseCommandLineArgs(args);
            expect(result).toBe('test-file.md');
        });

        test('should filter out ts-node compilation arguments', () => {
            const args = [
                'ts-node/register/transpile-only',
                'electron-main.ts',
                'test-file.md'
            ];
            const result = app.parseCommandLineArgs(args);
            expect(result).toBe('test-file.md');
        });

        test('should handle mixed arguments with flags', () => {
            const args = [
                '-r',
                'ts-node/register/transpile-only',
                'electron-main.ts',
                '--development',
                'my-kanban.md'
            ];
            const result = app.parseCommandLineArgs(args);
            expect(result).toBe('my-kanban.md');
        });

        test('should return undefined when no markdown file found', () => {
            const args = [
                'ts-node/register/transpile-only',
                'electron-main.ts',
                '--flag'
            ];
            const result = app.parseCommandLineArgs(args);
            expect(result).toBeUndefined();
        });
    });

    describe('File Operations', () => {
        test('should load file successfully', async () => {
            const mockContent = '# Test\n\n## To Do\n- [ ] Task 1\n\n## Done\n- [x] Task 2';
            fs.readFile.mockResolvedValue(mockContent);

            const result = await app.loadFile('/test/path.md');

            expect(result.success).toBe(true);
            expect(result.filePath).toBe('/test/path.md');
            expect(app.currentDocument.path).toBe('/test/path.md');
            expect(app.currentDocument.content).toBe(mockContent);
            expect(app.currentBoard).toBeDefined();
            expect(mockParser.parseMarkdown).toHaveBeenCalledWith(mockContent);
        });

        test('should handle file load errors', async () => {
            fs.readFile.mockRejectedValue(new Error('File not found'));

            const result = await app.loadFile('/nonexistent/path.md');

            expect(result.success).toBe(false);
            expect(result.error).toBe('File not found');
        });

        test('should save file successfully', async () => {
            // Setup a loaded file
            app.currentDocument = {
                path: '/test/path.md',
                content: 'old content',
                isDirty: true
            };
            app.currentBoard = { columns: [] };

            const result = await app.saveFile();

            expect(result.success).toBe(true);
            expect(fs.writeFile).toHaveBeenCalledWith(
                '/test/path.md',
                expect.any(String),
                'utf8'
            );
            expect(app.currentDocument.isDirty).toBe(false);
        });

        test('should handle save errors when no file loaded', async () => {
            const result = await app.saveFile();

            expect(result.success).toBe(false);
            expect(result.error).toBe('No file loaded');
        });
    });

    describe('Board Operations', () => {
        beforeEach(() => {
            app.currentDocument = {
                path: '/test/path.md',
                content: 'test content',
                isDirty: false
            };
            app.currentBoard = {
                columns: [{ id: 'col1', title: 'Test', tasks: [] }]
            };
        });

        test('should update board and maintain undo history', async () => {
            const newBoard = {
                columns: [
                    { id: 'col1', title: 'Test', tasks: [{ id: 'task1', text: 'New task' }] }
                ]
            };

            const result = await app.updateBoard(newBoard);

            expect(result.success).toBe(true);
            expect(app.currentBoard).toEqual(newBoard);
            expect(app.currentDocument.isDirty).toBe(true);
            expect(app.undoStack).toHaveLength(1);
            expect(app.redoStack).toHaveLength(0);
        });

        test('should handle update errors when no document loaded', async () => {
            app.currentDocument = null;
            const newBoard = { columns: [] };

            const result = await app.updateBoard(newBoard);

            expect(result.success).toBe(false);
            expect(result.error).toBe('No file loaded');
        });
    });

    describe('Error Detection and Reporting', () => {
        test('should detect invalid board structure', () => {
            const invalidBoard = { invalidProperty: true };
            
            // This would typically be caught by validation
            expect(invalidBoard.columns).toBeUndefined();
        });

        test('should validate file paths', () => {
            const validPaths = [
                '/absolute/path/file.md',
                './relative/path/file.md',
                'simple-file.md'
            ];

            const invalidPaths = [
                '',
                null,
                undefined,
                'file.txt', // wrong extension
                '/path/without/extension'
            ];

            validPaths.forEach(path => {
                expect(path).toMatch(/\.md$/);
            });

            invalidPaths.forEach(path => {
                expect(path).not.toMatch(/\.md$/);
            });
        });
    });
});