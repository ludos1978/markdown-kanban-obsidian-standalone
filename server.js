const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const http = require('http');
const WebSocket = require('ws');
const chokidar = require('chokidar');
const { StandaloneKanbanAdapter } = require('./src/standalone/standaloneAdapter');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Configuration
const PORT = process.env.PORT || 3456;
const DEFAULT_FILE = process.argv[2] || null;

// Store active connections
const connections = new Map();

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/src', express.static(path.join(__dirname, 'src')));

// WebSocket connection handler
wss.on('connection', (ws) => {
    const connectionId = Date.now().toString();
    const adapter = new StandaloneKanbanAdapter(ws);
    connections.set(connectionId, { ws, adapter });
    
    ws.on('close', () => {
        connections.delete(connectionId);
    });
    
    // Load default file if provided
    if (DEFAULT_FILE) {
        setTimeout(() => {
            adapter.loadFile(path.resolve(DEFAULT_FILE));
        }, 100);
    }
});


// API Routes
app.get('/api/config', (req, res) => {
    res.json({
        enableBackups: true,
        backupInterval: 15,
        backupLocation: 'same-folder',
        maxBackupsPerFile: 10,
        openLinksInNewTab: false,
        whitespace: '4px',
        maxRowHeight: 0,
        showRowTags: false
    });
});

app.post('/api/config', express.json(), async (req, res) => {
    // In production, save to a config file
    res.json({ success: true });
});

// Serve the main HTML file
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
server.listen(PORT, () => {
    console.log(`Markdown Kanban server running at http://localhost:${PORT}`);
    if (DEFAULT_FILE) {
        console.log(`Default file: ${DEFAULT_FILE}`);
    }
});

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    wss.close();
    server.close();
    process.exit(0);
});