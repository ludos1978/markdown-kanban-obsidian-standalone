// VSCode API shims for standalone mode
// These provide compatible interfaces without VSCode dependencies

const path = require('path');
const fs = require('fs');

class Uri {
    constructor(fsPath) {
        this.fsPath = fsPath;
        this.path = fsPath;
        this.scheme = 'file';
    }
    
    static file(path) {
        return new Uri(path);
    }
    
    static parse(uriString) {
        if (uriString.startsWith('file://')) {
            return new Uri(uriString.substring(7));
        }
        return new Uri(uriString);
    }
    
    toString() {
        return `file://${this.fsPath}`;
    }
    
    with(change) {
        const newUri = new Uri(this.fsPath);
        if (change.path) newUri.fsPath = change.path;
        return newUri;
    }
}

class TextDocument {
    constructor(uri, content, languageId = 'markdown') {
        this.uri = uri instanceof Uri ? uri : Uri.file(uri);
        this._content = content;
        this.languageId = languageId;
        this.fileName = this.uri.fsPath;
        this.version = 1;
        this.isDirty = false;
        this.isClosed = false;
        this.isUntitled = false;
    }
    
    getText(range) {
        return this._content;
    }
    
    get lineCount() {
        return this._content.split('\n').length;
    }
    
    lineAt(line) {
        const lines = this._content.split('\n');
        return {
            text: lines[line] || '',
            range: { start: { line, character: 0 }, end: { line, character: lines[line]?.length || 0 } }
        };
    }
    
    save() {
        fs.writeFileSync(this.uri.fsPath, this._content);
        this.isDirty = false;
        return Promise.resolve(true);
    }
}

class WorkspaceConfiguration {
    constructor(config = {}) {
        this._config = config;
    }
    
    get(key, defaultValue) {
        const keys = key.split('.');
        let value = this._config;
        for (const k of keys) {
            value = value?.[k];
        }
        return value !== undefined ? value : defaultValue;
    }
    
    update(key, value) {
        const keys = key.split('.');
        let obj = this._config;
        for (let i = 0; i < keys.length - 1; i++) {
            if (!obj[keys[i]]) obj[keys[i]] = {};
            obj = obj[keys[i]];
        }
        obj[keys[keys.length - 1]] = value;
        return Promise.resolve();
    }
    
    has(key) {
        return this.get(key) !== undefined;
    }
    
    inspect(key) {
        const value = this.get(key);
        return {
            key,
            defaultValue: undefined,
            globalValue: value,
            workspaceValue: undefined,
            workspaceFolderValue: undefined
        };
    }
}

const workspace = {
    workspaceFolders: [{
        uri: Uri.file(process.cwd()),
        name: path.basename(process.cwd()),
        index: 0
    }],
    
    getConfiguration(section) {
        // Load config from file or use defaults
        const config = {
            'markdown-kanban': {
                enableBackups: true,
                backupInterval: 15,
                backupLocation: 'same-folder',
                maxBackupsPerFile: 10,
                openLinksInNewTab: false,
                whitespace: '4px',
                maxRowHeight: 0,
                showRowTags: false
            }
        };
        return new WorkspaceConfiguration(config[section] || {});
    },
    
    async openTextDocument(uri) {
        const filePath = typeof uri === 'string' ? uri : uri.fsPath;
        const content = fs.readFileSync(filePath, 'utf8');
        return new TextDocument(filePath, content);
    },
    
    async saveAll() {
        return true;
    },
    
    onDidChangeConfiguration: {
        event: () => {},
        dispose: () => {}
    },
    
    onDidChangeTextDocument: {
        event: () => {},
        dispose: () => {}
    },
    
    onDidSaveTextDocument: {
        event: () => {},
        dispose: () => {}
    }
};

const window = {
    showInformationMessage(message) {
        console.log('INFO:', message);
        return Promise.resolve();
    },
    
    showErrorMessage(message) {
        console.error('ERROR:', message);
        return Promise.resolve();
    },
    
    showWarningMessage(message) {
        console.warn('WARNING:', message);
        return Promise.resolve();
    },
    
    showOpenDialog(options) {
        // In standalone mode, return null
        // The web UI will handle file selection
        return Promise.resolve(null);
    },
    
    activeTextEditor: null,
    
    onDidChangeActiveTextEditor: {
        event: () => {},
        dispose: () => {}
    }
};

const commands = {
    registerCommand(name, callback) {
        // Store commands for potential use
        return { dispose: () => {} };
    },
    
    executeCommand(name, ...args) {
        console.log(`Command: ${name}`, args);
        return Promise.resolve();
    }
};

class ExtensionContext {
    constructor() {
        this.extensionUri = Uri.file(__dirname);
        this.extensionPath = __dirname;
        this.globalState = new Map();
        this.workspaceState = new Map();
        this.subscriptions = [];
        this.extensionMode = 'production';
        this.storageUri = Uri.file(path.join(__dirname, '.storage'));
        this.globalStorageUri = Uri.file(path.join(__dirname, '.storage', 'global'));
        this.logUri = Uri.file(path.join(__dirname, '.logs'));
    }
    
    asAbsolutePath(relativePath) {
        return path.join(this.extensionPath, relativePath);
    }
}

module.exports = {
    Uri,
    TextDocument,
    workspace,
    window,
    commands,
    ExtensionContext,
    WorkspaceConfiguration,
    ViewColumn: {
        One: 1,
        Two: 2,
        Three: 3
    },
    ConfigurationTarget: {
        Global: 1,
        Workspace: 2,
        WorkspaceFolder: 3
    }
};